/*
 * One-line drawing: the branch circuits inside a panel.
 * Turns a list of circuits into load by phase, demand, breakers and starting wire sizes. No page code here.
 *
 *  - A space on the left is odd, on the right even. Each row down is the next phase, so a circuit's space sets its phase.
 *  - A continuous load needs a breaker of at least load / 0.8 (Rule 8-104, equipment not marked for 100 %).
 *  - Outlets: up to 12 on a 15 A and 16 on a 20 A two-wire circuit, breakers marked for 80 % (Rule 8-304, 2021 and 2024 Code).
 *  - Small wires are held to the Rule 14-104(2) breaker limits. Other ampacities, dwelling demand and motors come from offline-calculators.js.
 *  - With a length, the wire is made larger until the drop is 3 % or less.
 * Starting values for planning. They are not a Code approval.
 */
(function (root) {
'use strict';
const calc = typeof module === 'object' && module.exports ? require('./offline-calculators.js') : root.EWBOfflineCalculators;
const RATINGS = calc.tables.ratings, SQ3 = Math.sqrt(3), SMALL = { copper: { '14 AWG': 15, '12 AWG': 20, '10 AWG': 30 }, aluminum: { '12 AWG': 15, '10 AWG': 25 } };
// name, starting poles (single-phase, three-phase), quantity, each, unit, continuous, power factor
const KINDS = {
  light: { name: 'Lighting', poles: [1, 1], qty: 10, each: 1, unit: 'A', cont: true, pf: .95, letter: 'L' },
  recept: { name: 'Receptacles', poles: [1, 1], qty: 10, each: 1, unit: 'A', cont: false, pf: .95, letter: 'R' },
  range: { name: 'Range', poles: [2, 2], qty: 1, each: 12, unit: 'kW', cont: false, pf: 1, letter: 'Rg' },
  dryer: { name: 'Dryer', poles: [2, 2], qty: 1, each: 5, unit: 'kW', cont: false, pf: 1, letter: 'D' },
  water: { name: 'Water heater', poles: [2, 2], qty: 1, each: 3, unit: 'kW', cont: true, pf: 1, letter: 'WH' },
  heat: { name: 'Electric heating', poles: [2, 3], qty: 1, each: 3, unit: 'kW', cont: true, pf: 1, letter: 'H' },
  ac: { name: 'Air conditioning', poles: [2, 2], qty: 1, each: 16, unit: 'A', cont: false, pf: .9, letter: 'AC' },
  ev: { name: 'EV charger', poles: [2, 2], qty: 1, each: 32, unit: 'A', cont: true, pf: 1, letter: 'EV' },
  motor: { name: 'Motor', poles: [2, 3], qty: 1, each: 10, unit: 'A', cont: true, pf: .85, letter: 'M' },
  other: { name: 'Other equipment', poles: [1, 1], qty: 1, each: 1000, unit: 'W', cont: false, pf: .95, letter: 'E' },
  spare: { name: 'Spare', poles: [1, 1], qty: 0, each: 0, unit: 'A', cont: false, pf: 1, letter: 'S' }
};
const UNITS = ['A', 'W', 'kW'], MAX = 84;
const pos = v => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };

/** How many phases or legs the panel has, and its voltage to neutral. */
function layout(v, p) { if (p === 3) return { np: 3, ln: v / SQ3, names: ['A', 'B', 'C'] }; if (v <= 140) return { np: 1, ln: v, names: ['L1'] }; return { np: 2, ln: Math.abs(v - 208) < 5 ? 120 : v / 2, names: ['L1', 'L2'] }; }
const slotsOf = (slot, poles) => Array.from({ length: poles }, (_, k) => slot + 2 * k), phaseAt = (slot, np) => (Math.ceil(slot / 2) - 1) % np;
const polesOf = (c, np) => Math.min(np, Math.max(1, Math.min(3, Math.round(Number(c.poles) || 1))));

function one(c, v, L, wireOhms) {
  const k = KINDS[c.kind] || KINDS.other, poles = polesOf(c, L.np), volts = poles === 1 ? L.ln : v, w = poles === 3 ? SQ3 : 1, amount = (pos(c.qty) || 0) * (pos(c.each) || 0), pf = k.pf;
  const amps = c.unit === 'A' ? amount : amount * (c.unit === 'kW' ? 1000 : 1) / pf / (w * volts), va = w * volts * amps, notes = [], row = { c, poles, volts, amps, va, watts: va * pf, pf, notes };
  if (Number(c.poles) > L.np) notes.push('This panel has no ' + (Number(c.poles) === 3 ? 'three' : 'second') + ' phase connection, so it is worked out as ' + poles + '-pole.');
  if (!amps) return row;
  let need = c.cont ? amps / .8 : amps, wireNeed = need, why = c.cont ? f(amps) + ' A continuous ÷ 0.8' : f(amps) + ' A', breaker;
  if (c.kind === 'range' && c.unit !== 'A') { const kw = amount * (c.unit === 'kW' ? 1 : .001), d = 8 + Math.max(0, kw - 12) * .4; if (kw > d) { need = wireNeed = d * 1000 / (w * volts); why = 'range counted as ' + f(d) + ' kW for its own circuit (Rule 8-300)'; } }
  if (c.kind === 'motor') { const m = calc.calculate('motor', { flc: amps, conductorFactor: 1.25, ocpdFactor: 2.5 }); wireNeed = m.requiredConductorAmpacityA ?? amps * 1.25; breaker = m.branchOcpdStandardA; why = f(amps) + ' A motor: wire at 125%, breaker up to 250%'; }
  const outlets = (c.kind === 'light' || c.kind === 'recept') && poles === 1 ? Number(c.qty) || 0 : 0, least = c.kind === 'range' && poles > 1 ? 40 : outlets > 12 ? 20 : 15; if (least === 40 && need <= 35) why += '. Range circuits start at 40 A here';
  breaker = breaker || RATINGS.find(x => x + 1e-9 >= Math.max(least, need)) || null; row.auto = breaker; row.breaker = pos(c.breaker) || breaker; row.why = why; row.need = need;
  if (pos(c.breaker) && c.kind !== 'motor' && c.breaker + .05 < need) notes.push('A ' + f(c.breaker) + ' A breaker is too small. It needs ' + f(need) + ' A (' + why + ').');
  const metal = c.material === 'aluminum' ? 'aluminum' : 'copper', table = calc.tables[metal], k75 = Math.min(1, pos(c.factor) || 1), fits = ([size, full]) => { const a = full * k75; return a + 1e-9 >= Math.max(wireNeed, c.kind === 'motor' ? 0 : row.breaker || 0) && (c.kind === 'motor' || !(SMALL[metal][size] < row.breaker)) && (c.kind !== 'motor' || Math.min(SMALL[metal][size] ?? a, a) + 1e-9 >= wireNeed); };
  const drop = size => { const m = pos(c.lenM), z = m && wireOhms({ lenM: m, material: metal }, size, 1); return z ? (poles === 3 ? SQ3 : 2) * amps * (z.re * pf + z.im * Math.sqrt(1 - pf * pf)) / volts * 100 : null; };
  let i = table.findIndex(fits); if (i < 0) { notes.push('Past the largest listed wire. Draw it as its own feeder.'); return row; }
  row.least = table[i][0]; while (i < table.length - 1 && drop(table[i][0]) > 3.0001) i++; row.size = c.size && table.some(t => t[0] === c.size) ? c.size : table[i][0]; row.sized = !(c.size && row.size === c.size); row.upsized = row.sized && row.size !== row.least;
  row.drop = drop(row.size); if (row.drop > 3.0001) notes.push('Voltage drop is ' + f(row.drop) + '% on this circuit.');
  if (!row.sized && !fits(table.find(t => t[0] === row.size))) notes.push('#' + row.size.replace(' AWG', '') + ' is too small for this circuit. Start from #' + row.least.replace(' AWG', '') + '.');
  const limit = row.breaker <= 15 ? 12 : 16; if (outlets > limit) notes.push(f(outlets) + ' outlets is more than the usual ' + limit + ' on a ' + f(row.breaker) + ' A circuit (Rule 8-304). Split it, or enter the known load as one piece of equipment.');
  return row;
}
const f = v => String(Math.round(v * 10) / 10);

/** The whole panel at its voltage. `wireOhms` comes from the drawing engine. */
function work(panel, v, p, wireOhms) {
  const L = layout(v, p), list = panel.circuits || [], out = { ...L, v, p, rows: [], phase: Array(L.np).fill(0), connected: 0, watts: 0, notes: [], s3: 0, pairs: [0, 0, 0], single: [0, 0, 0] };
  const taken = new Set();
  for (const c of list) { const row = one(c, v, L, wireOhms); row.slots = c.slot ? slotsOf(c.slot, row.poles) : []; row.clash = !c.slot || row.slots.some(s => taken.has(s)); if (row.clash) row.notes.push(c.slot ? 'Two circuits share a space. Use Balance phases.' : 'No free space was left for this circuit.'); row.slots.forEach(s => taken.add(s)); row.on = row.slots.length ? row.slots.map(s => phaseAt(s, L.np)) : Array.from({ length: row.poles }, (_, k) => k); row.demandVa = row.va * Math.min(100, Math.max(0, Number(c.demand ?? 100))) / 100; out.rows.push(row); out.connected += row.va; out.watts += row.watts; }
  let real = out.rows.reduce((s, q) => s + q.demandVa * q.pf, 0), scale = 1; out.method = panel.method === 'dwelling' ? 'dwelling' : 'circuits';
  if (out.method === 'dwelling') {
    const kw = kinds => out.rows.filter(q => kinds.includes(q.c.kind)).reduce((s, q) => s + q.watts, 0) / 1000, area = pos(panel.area);
    if (!area) out.notes.push('Enter the living area to use the dwelling method. The circuits are added up for now.');
    else { const big = out.rows.filter(q => ['dryer', 'water', 'motor', 'other'].includes(q.c.kind) && q.watts > 1500).reduce((s, q) => s + q.watts, 0) / 1000, d = calc.calculate('service/residential', { groundArea: area, rangeKw: kw(['range']), roomHeatKw: kw(['heat']), acKw: kw(['ac']), otherOver1500Kw: big, evseKw: kw(['ev']), voltage: v }); out.dwelling = d; if (real > 0) scale = d.calculatedDemandW / out.watts; else out.flat = d.calculatedDemandW; real = d.calculatedDemandW; }
  }
  for (const q of out.rows) { const s = out.dwelling ? q.va * scale : q.demandVa; q.takes = s; if (q.poles === 3) out.s3 += s; else if (q.poles === 1) out.single[q.on[0]] += s; else { const [a, b] = q.on; out.pairs[L.np === 3 ? [0, 0, 2, 1][a + b] : 0] += s; /* A-B, C-A, B-C */ } for (const x of q.on) out.phase[x] += s / q.poles; }
  if (out.flat) { out.phase = out.phase.map(() => out.flat / L.np); if (L.np === 3) out.s3 = out.flat; else out.pairs[0] = out.flat; }
  out.va = out.phase.reduce((a, b) => a + b, 0); out.pf = out.va ? Math.min(1, real / out.va) : null; if (out.flat) out.pf = 1; out.amps = out.phase.map(x => x / L.ln); out.top = Math.max(...out.amps); out.average = out.va / L.np / L.ln;
  out.unbalance = out.average ? (out.top - out.average) / out.average * 100 : 0; out.continuous = out.method !== 'dwelling';
  const last = Math.max(0, ...out.rows.flatMap(q => q.slots)); out.used = taken.size; out.spaces = Math.max(pos(panel.spaces) || 0, [12, 24, 30, 42, 60, MAX].find(n => n >= Math.max(last, 24)) || MAX); if (pos(panel.spaces)) { out.spaces = Math.max(panel.spaces, last + last % 2); if (last > panel.spaces) out.notes.push('The circuits need more than ' + panel.spaces + ' spaces.'); }
  return out;
}

/** Finds a free space on the least loaded phase. */
function place(list, c, L, load) {
  const poles = polesOf(c, L.np), used = new Set(list.filter(q => q !== c && q.slot).flatMap(q => slotsOf(q.slot, polesOf(q, L.np)))); let best = null, score = Infinity;
  for (let s = 1; s <= MAX - 2 * (poles - 1); s++) { const mine = slotsOf(s, poles); if (mine.some(x => used.has(x))) continue; const heavy = mine.reduce((t, x) => t + load[phaseAt(x, L.np)], 0) + s * 40 /* close to even, without leaving gaps */; if (heavy < score - 1e-9) { score = heavy; best = s; } }
  return best;
}
const loads = (panel, v, p, ohms, skip) => { const L = layout(v, p), t = Array(L.np).fill(0); for (const c of panel.circuits) if (c !== skip && c.slot) { const q = one(c, v, L, ohms); slotsOf(c.slot, q.poles).forEach(s => { t[phaseAt(s, L.np)] += q.va / q.poles; }); } return t; };
function add(panel, kind, v, p, ohms, extra) {
  const k = KINDS[kind], L = layout(v, p), c = { kind, name: k.name, poles: Math.min(L.np, k.poles[p === 3 ? 1 : 0]), qty: k.qty, each: k.each, unit: k.unit, cont: k.cont, demand: 100, breaker: null, size: '', material: 'copper', lenM: null, factor: null, slot: null, ...extra };
  panel.circuits = panel.circuits || []; const n = panel.circuits.filter(q => q.name.replace(/ \d+$/, '') === c.name).length; if (n) c.name += ' ' + (n + 1); panel.circuits.push(c); c.slot = place(panel.circuits, c, L, loads(panel, v, p, ohms, c)); return c;
}
function replace(panel, c, v, p, ohms) { c.slot = null; c.slot = place(panel.circuits, c, layout(v, p), loads(panel, v, p, ohms, c)); }
/** Gives every circuit a new space, largest first, so the phases come out close to even. */
function balance(panel, v, p, ohms) {
  const L = layout(v, p), t = Array(L.np).fill(0), order = panel.circuits.map(c => [c, one(c, v, L, ohms)]).sort((a, b) => b[1].poles - a[1].poles || b[1].va - a[1].va); for (const c of panel.circuits) c.slot = null;
  for (const [c, q] of order) { c.slot = place(panel.circuits, c, L, t); if (c.slot) slotsOf(c.slot, q.poles).forEach(s => { t[phaseAt(s, L.np)] += q.va / q.poles; }); }
}
/** Keeps only usable circuits from a saved file. */
function clean(list) {
  const n = v => pos(v), seen = v => typeof v === 'string' ? v.slice(0, 60) : '';
  return (Array.isArray(list) ? list : []).slice(0, MAX).filter(c => c && typeof c === 'object' && Object.hasOwn(KINDS, c.kind)).map(c => ({ kind: c.kind, name: seen(c.name) || KINDS[c.kind].name, poles: [1, 2, 3].includes(Number(c.poles)) ? Number(c.poles) : 1, qty: n(c.qty) || 0, each: n(c.each) || 0, unit: UNITS.includes(c.unit) ? c.unit : 'A', cont: c.cont === true, demand: Number.isFinite(Number(c.demand)) && c.demand !== null ? Math.min(100, Math.max(0, Number(c.demand))) : 100, breaker: n(c.breaker), size: calc.tables.copper.concat(calc.tables.aluminum).some(t => t[0] === c.size) ? c.size : '', material: c.material === 'aluminum' ? 'aluminum' : 'copper', lenM: n(c.lenM), factor: n(c.factor) ? Math.min(1, n(c.factor)) : null, slot: Number.isInteger(Number(c.slot)) && Number(c.slot) >= 1 && Number(c.slot) <= MAX ? Number(c.slot) : null }));
}

// ---- pictures and tables, as text --------------------------------------------------------------------------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = v => v === null || v === undefined || !Number.isFinite(v) ? '—' : v >= 1000 ? Math.round(v).toLocaleString('en-CA') : String(Math.round(v * 10) / 10);
/** The panel with its cover off: breakers in their spaces, with the phase each one lands on. */
function face(w, title, main, picked) {
  const rows = Math.ceil(w.spaces / 2), RH = 26, top = 78, H = top + rows * RH + 40, out = [], at = new Map(); w.rows.forEach((q, n) => { if (q.slots.length && !q.clash) at.set(q.slots[0], [q, n]); });
  const colour = ['var(--p-a)', 'var(--p-b)', 'var(--p-c)'], short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  out.push(`<rect x="3" y="3" width="394" height="${H - 6}" rx="8" class="pf-box"/><text x="200" y="24" text-anchor="middle" class="pf-title">${esc(short(title, 34))}</text><rect x="140" y="34" width="120" height="30" rx="4" class="pf-main"/><text x="200" y="54" text-anchor="middle">${main ? 'Main ' + num(main) + ' A' : 'Main lugs'}</text>`);
  for (let k = 0; k < w.np; k++) { const x = 200 + (k - (w.np - 1) / 2) * 11; out.push(`<path d="M${x} 64V${top + rows * RH + 6}" style="stroke:${colour[k]};stroke-width:4"/><text x="${x + (w.np === 2 ? (k ? 8 : -8) : (k - 1) * 8)}" y="${H - 13}" text-anchor="middle" class="pf-ph">${w.names[k]}</text>`); }
  for (let r = 0; r < rows; r++) { const y = top + r * RH; for (const side of [0, 1]) { const n = r * 2 + 1 + side, hit = w.rows.some(q => !q.clash && q.slots.includes(n)), x = side ? 212 : 12; out.push(`<text x="${side ? 384 : 16}" y="${y + 17}" text-anchor="${side ? 'end' : 'start'}" class="pf-n">${n}</text><path d="M${side ? 212 : 188} ${y + 13}H${200 + (phaseAt(n, w.np) - (w.np - 1) / 2) * 11}" style="stroke:${colour[phaseAt(n, w.np)]};stroke-width:2"/>`); if (!hit) out.push(`<rect x="${side ? 212 : 34}" y="${y + 2}" width="154" height="${RH - 4}" rx="3" class="pf-empty"/>`); } }
  for (const [slot, [q, n]] of at) { const side = slot % 2 ? 0 : 1, y = top + (Math.ceil(slot / 2) - 1) * RH, x = side ? 212 : 34, h = q.poles * RH - 4; out.push(`<g data-ckt="${n}" class="pf-ckt${q.notes.length ? ' is-warn' : ''}${picked === n ? ' is-sel' : ''}" tabindex="0" role="button" aria-label="${esc(q.c.name)}"><rect x="${x}" y="${y + 2}" width="154" height="${h}" rx="3"/><text x="${side ? x + 6 : x + 148}" y="${y + 2 + h / 2 + 5}" text-anchor="${side ? 'start' : 'end'}" class="pf-a">${q.breaker ? num(q.breaker) : '–'}</text><text x="${side ? x + 34 : x + 120}" y="${y + 2 + h / 2 + 5}" text-anchor="${side ? 'start' : 'end'}">${esc(short(q.c.name, 17))}</text></g>`); }
  return `<svg class="ol-face" viewBox="0 0 400 ${H}" role="group" aria-label="Panel ${esc(title)}, ${w.used} of ${w.spaces} spaces used">${out.join('')}</svg>`;
}
const wire = q => q.size ? '#' + q.size.replace(' AWG', '') + (q.c.material === 'aluminum' ? ' Al' : '') : '—';
/** The schedule as rows, in space order. */
const schedule = (w, unit) => [...w.rows].sort((a, b) => (a.slots[0] || 999) - (b.slots[0] || 999)).map(q => [q.slots.join(', ') || '—', q.c.name, q.on.map(x => w.names[x]).join(' '), num(q.amps), num(q.va), Math.round(q.c.demand ?? 100) + '%', q.breaker ? num(q.breaker) + ' A / ' + q.poles + 'P' + (q.c.breaker ? '' : ' *') : '—', wire(q) + (q.sized ? ' *' : ''), pos(q.c.lenM) ? num(unit === 'm' ? q.c.lenM : q.c.lenM / .3048) + ' ' + unit : '—', q.drop ? num(q.drop) + '%' : '—']);
const HEAD = ['Space', 'Circuit', 'Phase', 'Load A', 'VA', 'Demand', 'Breaker', 'Wire', 'Length', 'Drop'];
const api = { SMALL, KINDS, UNITS, MAX, layout, work, add, replace, balance, clean, face, schedule, HEAD, wire };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBPanels = api;
})(typeof globalThis === 'object' ? globalThis : this);
