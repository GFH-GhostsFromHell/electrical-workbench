/*
 * One-line drawing: the branch circuits inside a panel.
 * Turns a list of circuits into load by phase, demand, breakers and starting wire sizes. No page code here.
 *
 *  - A space on the left is odd, on the right even. Each row down is the next phase, so a circuit's space sets its phase.
 *  - A continuous load needs a breaker of at least load / 0.8 (Rule 8-104, equipment not marked for 100 %).
 *  - Outlets: up to 12 on a 15 A and 16 on a 20 A two-wire circuit, breakers marked for 80 % (Rule 8-304, 2021 and 2024 Code).
 *  - Small wires are held to the Rule 14-104(2) breaker limits. Other ampacities, dwelling demand and motors come from offline-calculators.js.
 *  - With a length, the wire is made larger until the drop is 3 % or less.
 * What is wired to a breaker, shared neutrals and voltage drop by length come from one-line-branch.js.
 * Starting values for planning. They are not a Code approval.
 */
(function (root) {
'use strict';
const calc = typeof module === 'object' && module.exports ? require('./offline-calculators.js') : root.EWBOfflineCalculators, B = typeof module === 'object' && module.exports ? require('./one-line-branch.js') : root.EWBBranch;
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
// Kinds of breaker. `half` breakers put two poles in one space. `sense` ones compare the hot with its own neutral.
const BREAKERS = { std: { name: 'Standard', short: '' }, tandem: { name: 'Tandem', short: 'T', half: true }, quad: { name: 'Quad', short: 'Q', half: true }, gfci: { name: 'GFCI', short: 'GF', sense: true }, afci: { name: 'AFCI', short: 'AF', sense: true }, dual: { name: 'AFCI and GFCI', short: 'AF/GF', sense: true }, adj: { name: 'Adjustable trip', short: 'ADJ' } };
// Where a half breaker sits: one half of a space, or the inner or outer pair of a quad.
const HALVES = { a: 'Upper half', b: 'Lower half', in: 'Inner pair', out: 'Outer pair' }, TIES = { '': 'Separate handles', handle: 'Approved handle tie', common: 'Common trip' }, ORDERS = ['ABC', 'BCA', 'CAB', 'CBA', 'BAC', 'ACB'];
const pos = v => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };

/** How many phases or legs the panel has, and its voltage to neutral. */
function layout(v, p) { if (p === 3) return { np: 3, ln: v / SQ3, names: ['A', 'B', 'C'] }; if (v <= 140) return { np: 1, ln: v, names: ['L1'] }; return { np: 2, ln: Math.abs(v - 208) < 5 ? 120 : v / 2, names: ['L1', 'L2'] }; }
/** The same, with the order the bus stabs run down the panel. Blank is A, B, C. */
const wired = (panel, v, p) => { const L = layout(v, p), o = String(panel?.busOrder || ''); L.v = v; if (L.np > 1 && ORDERS.includes(o)) L.order = [...o].map(x => 'ABC'.indexOf(x)).filter(x => x < L.np); return L; };
const slotsOf = (slot, poles) => Array.from({ length: poles }, (_, k) => slot + 2 * k), phaseAt = (slot, L) => { const n = (Math.ceil(slot / 2) - 1) % L.np; return L.order ? L.order[n] : n; };
/** Every half space a breaker takes, so two tandem poles can share a space and two full breakers cannot. */
const cells = (c, poles, slot = c.slot) => c.half === 'a' || c.half === 'b' ? [slot + c.half] : c.half === 'in' ? [slot + 'b', slot + 2 + 'a'] : c.half === 'out' ? [slot + 'a', slot + 2 + 'b'] : slotsOf(slot, poles).flatMap(s => [s + 'a', s + 'b']);
const polesOf = (c, np) => Math.min(np, Math.max(1, Math.min(3, Math.round(Number(c.poles) || 1))));

function one(c, v, L, wireOhms, panel) {
  const k = KINDS[c.kind] || KINDS.other, poles = polesOf(c, L.np), volts = poles === 1 ? L.ln : v, w = poles === 3 ? SQ3 : 1, amount = (pos(c.qty) || 0) * (pos(c.each) || 0), at = c.slot ? slotsOf(c.slot, poles).map(s => phaseAt(s, L)) : Array.from({ length: poles }, (_, n) => n), drawn = B.load(panel || {}, c, L, poles, at), pf = drawn ? drawn.pf : pos(c.pf) ? Math.min(1, c.pf) : k.pf;
  const amps = drawn ? drawn.amps : c.unit === 'A' ? amount : amount * (c.unit === 'kW' ? 1000 : 1) / pf / (w * volts), va = drawn ? drawn.va : w * volts * amps, notes = [], third = drawn ? drawn.third : pos(c.third) || 0, row = { c, poles, volts, amps, va, watts: va * pf, pf, notes, third, drawn };
  const contA = drawn ? (c.kind === 'motor' ? amps : drawn.cont) : c.cont ? amps : 0; row.contAmps = contA;
  if (Number(c.poles) > L.np) notes.push('This panel has no ' + (Number(c.poles) === 3 ? 'three' : 'second') + ' phase connection, so it is worked out as ' + poles + '-pole.');
  row.breaker = pos(c.breaker); if (c.feeder) { row.amps = row.va = row.watts = row.contAmps = 0; row.drawn = null; return row; } if (!amps) return row; // a breaker with nothing on it yet keeps its own size
  let need = contA / .8 + amps - contA, wireNeed = need, why = contA > amps - .005 ? f(amps) + ' A continuous ÷ 0.8' : contA ? f(contA) + ' A continuous ÷ 0.8 + ' + f(amps - contA) + ' A' : f(amps) + ' A', breaker;
  if (c.kind === 'range' && c.unit !== 'A' && !drawn) { const kw = amount * (c.unit === 'kW' ? 1 : .001), d = 8 + Math.max(0, kw - 12) * .4; if (kw > d) { need = wireNeed = d * 1000 / (w * volts); why = 'range counted as ' + f(d) + ' kW for its own circuit (Rule 8-300)'; } }
  if (c.kind === 'motor') { const m = calc.calculate('motor', { flc: amps, conductorFactor: 1.25, ocpdFactor: 2.5 }); wireNeed = m.requiredConductorAmpacityA ?? amps * 1.25; breaker = m.branchOcpdStandardA; why = f(amps) + ' A motor: wire at 125%, breaker up to 250%'; }
  const outlets = poles !== 1 ? 0 : drawn ? drawn.outlets : c.kind === 'light' || c.kind === 'recept' ? Number(c.qty) || 0 : 0, least = c.kind === 'range' && poles > 1 ? 40 : 15; if (least === 40 && need <= 35) why += '. Range circuits start at 40 A here';
  // A long string of outlets does not talk its way onto a bigger breaker: 15 A in a single-phase panel, 20 A in a three-phase one. A size picked by hand is kept.
  const most = outlets > 12 && c.kind !== 'motor' ? L.np > 2 ? 20 : 15 : 0; if (most && need > most) why += '. Kept at ' + most + ' A, the most picked for you with this many outlets';
  breaker = breaker || most || RATINGS.find(x => x + 1e-9 >= Math.max(least, need)) || null; row.auto = breaker; row.breaker = pos(c.breaker) || breaker; row.why = why; row.need = need;
  if (pos(c.breaker) && c.kind !== 'motor' && c.breaker + .05 < need) notes.push('A ' + f(c.breaker) + ' A breaker is too small. It needs ' + f(need) + ' A (' + why + ').');
  const metal = c.material === 'aluminum' ? 'aluminum' : 'copper', table = calc.tables[metal], k75 = Math.min(1, pos(c.factor) || 1), fits = ([size, full]) => { const a = full * k75; return a + 1e-9 >= Math.max(wireNeed, c.kind === 'motor' ? 0 : row.breaker || 0) && (c.kind === 'motor' || !(SMALL[metal][size] < row.breaker)) && (c.kind !== 'motor' || Math.min(SMALL[metal][size] ?? a, a) + 1e-9 >= wireNeed); };
  const far = drawn && B.worst(panel, c, L, at, wireOhms, '14 AWG', metal), drop = size => { if (drawn) return B.worst(panel, c, L, at, wireOhms, size, metal).drop; const m = pos(c.lenM), z = m && wireOhms({ lenM: m, material: metal }, size, 1); return z ? (poles === 3 ? SQ3 : 2) * amps * (z.re * pf + z.im * Math.sqrt(1 - pf * pf)) / volts * 100 : null; };
  let i = table.findIndex(fits); if (i < 0) { notes.push('Past the largest listed wire. Draw it as its own feeder.'); return row; }
  row.least = table[i][0]; while (i < table.length - 1 && drop(table[i][0]) > 3.0001) i++; row.size = c.size && table.some(t => t[0] === c.size) ? c.size : table[i][0]; row.sized = !(c.size && row.size === c.size); row.upsized = row.sized && row.size !== row.least;
  row.drop = drop(row.size); row.partial = far ? far.partial : false; row.farM = far ? far.far : pos(c.lenM); if (row.drop > 3.0001) notes.push('Voltage drop is ' + f(row.drop) + '% on this circuit.');
  if (!row.sized && !fits(table.find(t => t[0] === row.size))) notes.push('#' + row.size.replace(' AWG', '') + ' is too small for this circuit. Start from #' + row.least.replace(' AWG', '') + '.');
  const limit = row.breaker <= 15 ? 12 : 16; if (outlets > limit) { row.full = limit; notes.push(f(outlets) + ' outlets is more than the usual ' + limit + ' on a ' + f(row.breaker) + ' A circuit (Rule 8-304). Circuit full: start a new one' + (row.breaker <= 15 && outlets <= 16 ? ', choose a 20 A breaker yourself' : '') + ', or enter the known load as one piece of equipment.'); }
  else if (most && !pos(c.breaker) && need > row.breaker + .05) notes.push('This load needs ' + f(need) + ' A (' + f(contA) + ' A of it continuous), more than its ' + f(row.breaker) + ' A breaker. Start another circuit, or choose the breaker yourself.');
  return row;
}
const f = v => String(Math.round(v * 10) / 10);

/** The whole panel at its voltage. `wireOhms` comes from the drawing engine. */
function work(panel, v, p, wireOhms) {
  const L = wired(panel, v, p), list = panel.circuits || [], out = { ...L, v, p, rows: [], phase: Array(L.np).fill(0), connected: 0, watts: 0, notes: [], s3: 0, pairs: [0, 0, 0], single: [0, 0, 0] };
  const taken = new Set();
  for (const c of list) { const row = one(c, v, L, wireOhms, panel), mine = c.slot ? cells(c, row.poles) : []; row.slots = c.slot ? [...new Set(mine.map(x => parseInt(x, 10)))] : []; row.clash = !c.slot || mine.some(s => taken.has(s)); if (row.clash) row.notes.push(c.slot ? 'Two circuits share a space. Use Balance phases.' : 'No free space was left for this circuit.'); mine.forEach(s => taken.add(s)); row.on = row.slots.length ? row.slots.map(s => phaseAt(s, L)) : Array.from({ length: row.poles }, (_, k) => k); row.demandVa = row.va * Math.min(100, Math.max(0, Number(c.demand ?? 100))) / 100; out.rows.push(row); out.connected += row.va; out.watts += row.watts; }
  let real = out.rows.reduce((s, q) => s + q.demandVa * q.pf, 0), scale = 1; out.method = panel.method === 'dwelling' && list.some(c => !c.feeder) ? 'dwelling' : 'circuits';
  const drafts = (panel.points || []).filter(p => p.draft).length; if (drafts) out.notes.push(drafts + ' unconnected board device(s) are excluded from load calculations.');
  if (out.method === 'dwelling') {
    const kw = kinds => out.rows.filter(q => kinds.includes(q.c.kind)).reduce((s, q) => s + q.watts, 0) / 1000, area = pos(panel.area);
    if (!area) out.notes.push('Enter the living area to use the dwelling method. The circuits are added up for now.');
    else { const big = out.rows.filter(q => ['dryer', 'water', 'motor', 'other'].includes(q.c.kind) && q.watts > 1500).reduce((s, q) => s + q.watts, 0) / 1000, d = calc.calculate('service/residential', { groundArea: area, rangeKw: kw(['range']), roomHeatKw: kw(['heat']), acKw: kw(['ac']), otherOver1500Kw: big, evseKw: kw(['ev']), voltage: v }); out.dwelling = d; if (real > 0) scale = d.calculatedDemandW / out.watts; else out.flat = d.calculatedDemandW; real = d.calculatedDemandW; }
  }
  for (const q of out.rows) { const s = out.dwelling ? q.va * scale : q.demandVa; q.takes = s; if (q.poles === 3) out.s3 += s; else if (q.poles === 1) out.single[q.on[0]] += s; else { const [a, b] = q.on; out.pairs[L.np === 3 ? [0, 0, 2, 1][a + b] : 0] += s; /* A-B, C-A, B-C */ } for (const x of q.on) out.phase[x] += s / q.poles; }
  if (out.flat) { out.phase = out.phase.map(() => out.flat / L.np); if (L.np === 3) out.s3 = out.flat; else out.pairs[0] = out.flat; }
  out.va = out.phase.reduce((a, b) => a + b, 0); out.pf = out.va ? Math.min(1, real / out.va) : null; if (out.flat) out.pf = 1; out.amps = out.phase.map(x => x / L.ln); out.top = Math.max(...out.amps); out.average = out.va / L.np / L.ln;
  out.unbalance = out.average ? (out.top - out.average) / out.average * 100 : 0; out.continuous = out.method !== 'dwelling';
  const last = Math.max(0, ...out.rows.flatMap(q => q.slots)); out.used = new Set([...taken].map(x => parseInt(x, 10))).size; out.spaces = Math.max(pos(panel.spaces) || 0, [12, 24, 30, 42, 60, MAX].find(n => n >= Math.max(last, 24)) || MAX); if (pos(panel.spaces)) { out.spaces = Math.max(panel.spaces, last + last % 2); if (last > panel.spaces) out.notes.push('The circuits need more than ' + panel.spaces + ' spaces.'); }
  flows(panel, out, wireOhms); out.checks = check(panel, out);
  return out;
}

const angleOf = (w, row) => B.angles(w)[row.on[0]];
/** What the branch engine needs to follow the wiring of this panel. */
const wiring = (w, ohms, more) => { const by = new Map(w.rows.map(q => [q.c.id, q])); return { L: w, legs: id => by.get(id)?.on || [], net: id => by.get(id)?.c.group || id, ohms, size: id => by.get(id)?.size || '', metal: id => by.get(id)?.c.material, ...more }; };
/** Neutral and line currents: each shared neutral, and the feeder at the panel. */
function flows(panel, w, ohms) {
  const list = new Map(); for (const q of w.rows) if (q.c.group) list.set(q.c.group, [...(list.get(q.c.group) || []), q]);
  const part = (q, k = 1) => ({ row: q, amps: q.amps * k, pf: q.pf, angle: angleOf(w, q), third: q.third });
  w.groups = [...list].map(([id, rows]) => { const mine = rows.filter(q => q.poles === 1).map(q => part(q)); return { id, rows, legs: rows.flatMap(q => q.on), ...B.neutral(mine), open: B.openNeutral(mine, w.ln) }; }).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  // Feeder: everything on the panel at its demand, added as phasors. A drawn split receptacle returns on the neutral too.
  const A = B.angles(w), line = A.map(() => [B.polar(0, 0), B.polar(0, 0)]), feed = []; let two = [B.polar(0, 0), B.polar(0, 0)];
  for (const q of w.rows) {
    const k = q.va ? (q.takes ?? q.demandVa) / q.va : 0; if (!k) continue; const base = q.amps * k / Math.sqrt(1 + (q.third / 100) ** 2), put = (leg, one, three) => { line[leg] = [B.add(line[leg][0], one), B.add(line[leg][1], three)]; };
    if (q.poles === 1) { feed.push(part(q, k)); put(q.on[0], B.polar(base, A[q.on[0]] - B.lag(q.pf)), B.polar(base * q.third / 100, 3 * A[q.on[0]])); }
    else if (q.drawn && q.poles === 2) { for (const p of q.drawn.list) { const half = p.type === 'split'; if (half) for (const leg of q.on) { const s = { row: q, amps: B.ampsOf(p, w.ln) * k, pf: p.pf, angle: A[leg], third: p.third || 0 }, b = s.amps / Math.sqrt(1 + (s.third / 100) ** 2); feed.push(s); put(leg, B.polar(b, A[leg] - B.lag(p.pf)), B.polar(b * s.third / 100, 3 * A[leg])); } else pair(q, B.ampsOf(p, w.v) * k, p.pf, put); } }
    else if (q.poles === 2) pair(q, base, q.pf, put); else for (const leg of q.on) put(leg, B.polar(base, A[leg] - B.lag(q.pf)), B.polar(0, 0));
  }
  function pair(q, amps, pf, put) { const [a, b] = q.on, V = B.add(B.polar(1, A[a]), B.polar(1, A[b] + 180)), at = Math.atan2(V.im, V.re) * 180 / Math.PI - B.lag(pf); put(a, B.polar(amps, at), B.polar(0, 0)); put(b, B.polar(amps, at + 180), B.polar(0, 0)); }
  // What the neutral carries when only one phase is on. Rule 4-018 sizes it for that, not for the balanced current, which can be nothing.
  const alone = new Map(); for (const q of feed) alone.set(q.angle, (alone.get(q.angle) || 0) + q.amps);
  w.neutral = { ...B.neutral(feed), most: Math.max(0, ...alone.values()) }; w.line = line.map(B.rms); if (w.flat) w.line = [...w.amps]; w.topLine = Math.max(0, ...w.line); w.lines = feed;
  if (panel.points?.length) w.flow = B.solve(panel, wiring(w, ohms));
}

const spacesIn = text => { const t = String(text || '').trim().toLowerCase(); if (!t) return null; if (t === 'none') return new Set(); if (t === 'all') return 'all'; const out = new Set(); for (const m of t.matchAll(/(\d+)\s*(?:-|–|to)\s*(\d+)|(\d+)/g)) for (let n = Number(m[1] || m[3]); n <= Number(m[2] || m[3]) && n <= MAX; n++) out.add(n); return out; };
const words = text => String(text || '').toLowerCase().split(/[,;/]+|\s{2,}/).map(x => x.trim()).filter(Boolean), same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/** Everything about the panel that does not add up. `level`: bad must be fixed, warn needs a look, info is worth knowing. `rule` points at one-line-rules.js. */
function check(panel, w) {
  const out = [], say = (level, text, q, rule, group) => out.push({ level, text, id: q?.c.id || null, name: q?.c.name || '', rule: rule || null, group: group || null }), points = panel.points || [], has3 = w.np === 3;
  const only = (q, types) => q.drawn ? q.drawn.list.every(p => types.includes(p.type) || B.typeOf(p).pass) : null;
  for (const g of w.groups) {
    const names = g.rows.map(q => q.c.name).join(' and '), at = g.rows[0], tie = g.rows.every(q => q.c.tie) ? g.rows[0].c.tie : '', slots = g.rows.flatMap(q => q.slots).sort((a, b) => a - b);
    if (g.rows.length < 2) { say('warn', 'Neutral ' + g.id + ' has only one circuit on it. Add another circuit, or give it its own neutral.', at, null, g.id); continue; }
    if (g.rows.some(q => q.poles > 1)) say('bad', 'Neutral ' + g.id + ' is shared with a multi-pole breaker. Share a neutral only between one-pole circuits.', at, null, g.id);
    if (w.np === 1) say('bad', 'This panel has one hot leg, so circuits cannot share a neutral.', at, null, g.id);
    else if (new Set(g.legs).size < g.legs.length) say('bad', names + ' share neutral ' + g.id + ' but are on the same phase. Their currents add: ' + f(g.amps) + ' A on the neutral, up to ' + f(g.rows.reduce((s, q) => s + (q.breaker || 0), 0)) + ' A before a breaker trips. Move one to another phase.', at, 'neutral', g.id);
    else if (g.legs.length === 2 && has3) say('info', 'Two hots and a neutral from a three-phase panel: the neutral carries ' + f(g.amps) + ' A, about as much as a hot. Count it as a current-carrying conductor.', at, 'counted', g.id);
    const free = g.rows.every(q => only(q, ['light', 'recept', 'tslot', 'gfci', 'dedicated']) ?? ['light', 'recept', 'spare'].includes(q.c.kind)), split = points.some(p => p.type === 'split' && p.on.some(id => g.rows.some(q => q.c.id === id)));
    if (!tie) say(free && !split ? 'info' : 'bad', (free && !split ? 'Separate handles are allowed here because neutral ' + g.id + ' serves only lights or receptacles that are not split. A tie is still safer to work on.' : 'Neutral ' + g.id + ' needs one handle that opens ' + names + ' together. Use a common-trip breaker or an approved handle tie.'), at, 'disconnect', g.id);
    if (g.rows.some(q => q.c.tie) && !g.rows.every(q => q.c.tie === g.rows[0].c.tie)) say('bad', 'The breakers on neutral ' + g.id + ' are not all tied the same way.', at, 'handle', g.id);
    if (tie && !slots.every((s, n) => !n || s === slots[n - 1] + 2)) say('bad', 'The tied breakers on neutral ' + g.id + ' are not side by side. Put them in spaces one above the other.', at, 'handle', g.id);
    for (const q of g.rows) if (BREAKERS[q.c.type]?.sense) say('bad', 'A one-pole ' + BREAKERS[q.c.type].name + ' breaker cannot share a neutral: the current coming back would not match and it would trip. Use a two-pole one made for a shared neutral, or a neutral of its own.', q, 'gfciNeutral', g.id);
    const thin = g.rows.filter(q => q.size).map(q => (calc.tables[q.c.material === 'aluminum' ? 'aluminum' : 'copper'].find(t => t[0] === q.size) || [])[1] * Math.min(1, pos(q.c.factor) || 1)).sort((a, b) => a - b)[0], limit = Math.min(thin || Infinity, ...g.rows.map(q => q.breaker || Infinity));
    if (new Set(g.legs).size === g.legs.length && Number.isFinite(limit) && g.amps > limit + .05) say('bad', 'Neutral ' + g.id + ' carries ' + f(g.amps) + ' A, more than the ' + f(limit) + ' A its wire is protected for. No breaker is in the neutral, so nothing would trip. Use a larger neutral or separate ones.', at, 'neutral', g.id);
    if (g.third > .05 && has3) say('warn', 'Electronic loads put ' + f(g.third) + ' A of third-harmonic current on neutral ' + g.id + '. It adds up even when the phases are balanced. Do not reduce this neutral, and count it as a current-carrying conductor.', at, 'counted', g.id);
    const over = g.open && Math.max(...g.open.map(q => q.volts)); if (over > w.ln * 1.06) say('info', 'If neutral ' + g.id + ' opens, ' + g.open.find(q => q.volts === over).row.c.name + ' would see about ' + f(over) + ' V instead of ' + f(w.ln) + ' V.', at, 'continuity', g.id);
    const through = points.filter(p => !B.typeOf(p).box && points.some(k => k.from === p.id) && [...(w.flow?.get(p.id)?.on || p.on)].filter(id => g.rows.some(q => q.c.id === id)).length > 1).length; if (through) say('info', 'Neutral ' + g.id + ' goes past ' + through + (through > 1 ? ' devices' : ' device') + '. Splice it in the box with a pigtail, so taking a device off never opens it.', at, 'continuity', g.id);
  }
  for (const p of points) {
    const mine = w.rows.filter(q => p.on.includes(q.c.id)), t = B.typeOf(p), q = mine[0], name = p.name || t.name; if (!q) continue;
    if (p.type === 'split') { if (mine.length === 1 && q.poles === 1) say('warn', name + ' has both halves on one hot. A split receptacle needs two: a two-pole breaker, or two circuits that share a neutral.', q, 'disconnect'); if (mine.length > 1) { if (!q.c.group || mine.some(z => z.c.group !== q.c.group)) say('bad', name + ' is fed by two circuits that do not share a neutral. Put them on one shared neutral.', q, 'neutral'); else if (new Set(mine.flatMap(z => z.on)).size < 2) say('bad', name + ' has both hots on the same phase.', q, 'neutral'); } }
    else if (mine.length > 1 && !t.pass) say('warn', name + ' is on ' + mine.length + ' circuits. Only a split receptacle takes two. Its load is counted on each.', q);
    if (t.amps) for (const z of mine) { const seen = z.poles > 1 && p.type !== 'split' ? w.v : w.ln; if (seen > 132) say('bad', name + ' is a 125 V device but would get ' + f(seen) + ' V here.' + (z.poles > 1 && w.ln <= 132 ? ' Use a one-pole breaker, or a split receptacle.' : ''), z, 'listing'); }
    if (t.amps) for (const z of mine) if (z.breaker > t.amps) say('bad', name + ' is rated ' + t.amps + ' A but its breaker is ' + f(z.breaker) + ' A.' + (t.amps === 15 && z.breaker === 20 ? ' Use a 20 A T-slot receptacle or a 15 A breaker.' : ''), z, 'receptacle');
    if (p.type === 'dedicated') for (const z of mine) if (z.drawn.list.filter(k => !B.typeOf(k).pass).length > 1) say('warn', name + ' is meant to be alone on its circuit, but other loads are drawn there.', z);
    if (p.type === 'gfci' && q.c.group && [...(w.flow?.get(p.id)?.on || [])].length > p.on.length) say('bad', name + ' feeds other circuits on neutral ' + q.c.group + ' through its load side, so it would trip. Splice the shared neutral ahead of it.', q, 'gfciNeutral');
  }
  for (const q of w.rows) {
    if (q.c.kind === 'recept' && !q.drawn && q.poles === 1 && w.ln > 132) say('bad', 'Regular receptacles are 125 V devices but would get ' + f(w.ln) + ' V here. Feed them from a 120 V panel through a transformer.', q, 'listing');
    if (q.c.kind === 'recept' && !q.drawn && q.poles === 1 && q.breaker === 20 && w.ln <= 132) say('info', 'Receptacles on this 20 A breaker have to be 20 A T-slot ones, not regular 15 A ones.', q, 'receptacle');
    const c = q.c, k = BREAKERS[c.type] || BREAKERS.std;
    if (q.drawn) { const n = z => q.drawn.list.filter(p => p.type === z).length; if (n('switch3') % 2) say('info', 'Three-way switches work in pairs. There ' + (n('switch3') > 1 ? 'are ' : 'is ') + n('switch3') + '.', q); if (n('switch4') && n('switch3') < 2) say('warn', 'A four-way switch goes between two three-way switches.', q); if (q.partial) say('info', 'Some wire lengths are missing, so the voltage drop is not known.', q, 'drop'); }
    if (!q.drawn && q.amps && points.some(p => p.on.includes(c.id))) say('info', 'Boxes are drawn for this circuit but no load, so its ' + f(q.amps) + ' A is not in the drawn wires. Add its devices to include it.', q);
    if (pos(panel.spaces) && q.slots.some(s => s > panel.spaces)) say('bad', c.name + ' does not fit: a ' + q.poles + '-pole breaker in space ' + c.slot + ' runs past space ' + panel.spaces + '.', q, 'handle');
    if (k.half && !c.half) say('warn', 'Pick which half of the space this ' + k.name.toLowerCase() + ' breaker pole uses.', q, 'listing');
    if (c.half && q.slots.length) { const allowed = spacesIn(panel.tandem); if (allowed === null) say('warn', 'A ' + k.name.toLowerCase() + ' breaker fits only where the panel label allows it. Enter those spaces under Label and breakers it takes.', q, 'listing'); else if (allowed !== 'all' && q.slots.some(s => !allowed.has(s))) say('bad', 'The panel does not take tandem or quad breakers in space ' + q.slots.filter(s => !allowed.has(s)).join(' or ') + '.', q, 'listing'); }
    if ((c.half === 'in' || c.half === 'out') !== (q.poles === 2) && c.half) say('bad', q.poles === 2 ? 'A two-pole circuit in a quad breaker uses the inner or outer pair.' : 'The inner and outer pairs of a quad breaker are for two-pole circuits.', q, 'handle');
    const takes = words(panel.accepts); if (takes.length && c.model && !takes.some(x => same(x, c.model))) say('bad', 'Breaker ' + c.model + ' is not on the list this panel takes (' + panel.accepts + ').', q, 'listing'); else if (panel.maker && c.maker && !same(panel.maker, c.maker)) say('bad', 'A ' + c.maker + ' breaker in a ' + panel.maker + ' panel needs proof that it is approved for it.', q, 'listing');
    if (c.volts) { const [a, b] = String(c.volts).split('/').map(Number), line = q.poles > 1 ? w.v : null; if (b ? w.ln > a * 1.001 || w.v > b * 1.001 : a && (line || w.ln) > a * 1.001) say('bad', 'A ' + c.volts + ' V breaker is not rated for this ' + f(w.v) + ' V panel.', q, 'listing'); }
    if (c.lug && q.size) { const t = calc.tables.copper.map(x => x[0]); if (t.indexOf(q.size) > t.indexOf(c.lug)) say('bad', 'The breaker terminal takes up to ' + c.lug + ', but the wire is ' + q.size + '.', q, 'listing'); }
    if (pos(c.trim) && pos(q.breaker) && c.trim > q.breaker) say('bad', 'The trip setting of ' + f(c.trim) + ' A is above the ' + f(q.breaker) + ' A frame.', q);
    if (/^3/.test(String(panel.wires)) && w.p === 3 && q.poles === 1 && c.kind !== 'spare' || /^2/.test(String(panel.wires)) && w.np === 2 && q.poles === 1 && c.kind !== 'spare') say('bad', 'This panel has no neutral, so it cannot feed a one-pole circuit.', q, 'neutral');
  }
  if (w.p === 3 && Math.abs(w.v - 240) < 8 && w.rows.some(q => q.poles === 1 && q.amps)) say('warn', 'A 240 V three-phase panel often has no 120 V neutral, or one phase at about 208 V to neutral. One-pole loads here are worked out as if it were a wye. Measure before you connect one.', null, 'neutral');
  for (const p of points) { const why = !p.draft && B.wrong(panel, p, p.from); if (why) say('bad', (p.name || B.typeOf(p).name) + ': ' + why, w.rows.find(q => p.on.includes(q.c.id)), B.typeOf(p).field ? 'fire' : null); }
  for (const q of w.rows) if (q.drawn?.list.some(p => /^smoke/.test(p.type))) { if (BREAKERS[q.c.type]?.sense) say('info', q.c.name + ' feeds a smoke alarm through a ' + BREAKERS[q.c.type].name + ' breaker. Use an alarm with its own battery, so a trip does not silence it.', q, 'smoke'); if (q.drawn.list.every(p => /^smoke/.test(p.type) || B.typeOf(p).pass)) say('info', q.c.name + ' feeds only smoke alarms. They usually go on a lighting circuit, or lights and receptacles mixed, where a trip is noticed.', q, 'smoke'); }
  for (const p of points) if (!p.draft) { const s = B.controls(panel, p), n = k => s.filter(q => q.type === k).length, q = w.rows.find(z => p.on.includes(z.c.id)); if (!s.length || !q) continue; const name = p.name || B.typeOf(p).name;
    if (B.typeOf(p).alarm) say('bad', name + ' is switched. An alarm needs power at all times, so take its hot ahead of the switch.', q, 'smoke'); else if (n('switch3') === 1 || n('switch3') > 2) say('warn', name + ' is controlled by ' + (n('switch3') === 1 ? 'one three-way switch. It needs two, or a single-pole switch.' : n('switch3') + ' three-way switches. Use two, with four-way switches between them.'), q); }
  const poles = w.rows.reduce((s, q) => s + q.poles, 0); if (pos(panel.maxCircuits) && poles > panel.maxCircuits) say('bad', poles + ' poles are used, over the ' + panel.maxCircuits + ' circuits this panel is made for.', null, 'listing');
  if (panel.mainType === 'breaker' && pos(panel.mainA)) { if (w.topLine > panel.mainA + .05) say('bad', 'The busiest phase carries ' + f(w.topLine) + ' A, over the ' + f(panel.mainA) + ' A main breaker.'); if (pos(panel.rating) && panel.mainA > panel.rating) say('bad', 'The ' + f(panel.mainA) + ' A main breaker is larger than the ' + f(panel.rating) + ' A bus.'); }
  if (pos(panel.rating) && w.topLine > panel.rating + .05) say('bad', 'The busiest phase carries ' + f(w.topLine) + ' A, over the ' + f(panel.rating) + ' A bus.');
  if (pos(panel.neutralA) && w.neutral.amps > panel.neutralA + .05) say('bad', 'The panel neutral carries ' + f(w.neutral.amps) + ' A, over its ' + f(panel.neutralA) + ' A rating.', null, 'neutral');
  else if (pos(panel.neutralA) && w.neutral.most > panel.neutralA + .05) {
    const most = w.neutral.most, less = 200 + .7 * (most - 200), may = most > 200 && less <= panel.neutralA + .05; // 70% over 200 A is allowed on linear load only, and the app cannot tell which load is linear
    say(may ? 'warn' : 'bad', 'With the other phases off, the panel neutral would carry ' + f(most) + ' A, over its ' + f(panel.neutralA) + ' A rating. Size it for the largest phase' + (may ? ', unless all of that load is linear and the part over 200 A may be taken at 70%.' : '.'), null, 'neutral');
  }
  const once = new Set(), key = q => q.id + q.text; return out.filter(q => !once.has(key(q)) && once.add(key(q))).sort((a, b) => ['bad', 'warn', 'info'].indexOf(a.level) - ['bad', 'warn', 'info'].indexOf(b.level));
}

let made = 0;
const cid = () => 'c' + Date.now().toString(36) + (made++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
const taken = (list, skip, L) => new Set(list.filter(q => !skip.includes(q) && q.slot).flatMap(q => cells(q, polesOf(q, L.np))));
/** Finds a free space on the least loaded phases for a breaker, or for `rows` one-pole breakers one above the other. Stays inside the panel when it can. */
function place(list, c, L, load, rows, most) {
  const skip = Array.isArray(c) ? c : [c], poles = rows || polesOf(c, L.np), used = taken(list, skip, L), look = end => { let best = null, score = Infinity;
    for (let s = 1; s <= end - 2 * (poles - 1); s++) { const mine = slotsOf(s, poles); if (mine.some(x => used.has(x + 'a') || used.has(x + 'b'))) continue; const heavy = mine.reduce((t, x) => t + load[phaseAt(x, L)], 0) + s * 40 /* close to even, without leaving gaps */; if (heavy < score - 1e-9) { score = heavy; best = s; } } return best; };
  return (pos(most) && look(Math.min(MAX, most))) || (c.feeder && pos(most) ? null : look(MAX));
}
const loads = (panel, v, p, ohms, skip) => { const L = wired(panel, v, p), t = Array(L.np).fill(0); for (const c of panel.circuits) if (![].concat(skip).includes(c) && c.slot) { const q = one(c, v, L, ohms, panel); cells(c, q.poles).forEach((s, n, all) => { t[phaseAt(parseInt(s, 10), L)] += q.va / all.length; }); } return t; };
function add(panel, kind, v, p, ohms, extra) {
  const k = KINDS[kind], L = wired(panel, v, p), c = { id: cid(), kind, name: k.name, poles: Math.min(L.np, k.poles[p === 3 ? 1 : 0]), qty: k.qty, each: k.each, unit: k.unit, cont: k.cont, demand: 100, breaker: null, size: '', material: 'copper', lenM: null, factor: null, slot: null, ...extra };
  panel.circuits = panel.circuits || []; const n = panel.circuits.filter(q => q.name.replace(/ \d+$/, '') === c.name).length; if (n) c.name += ' ' + (n + 1); panel.circuits.push(c); if (!c.slot) c.slot = place(panel.circuits, c, L, loads(panel, v, p, ohms, c), 0, panel.spaces); return c;
}
/**
 * Moves the outlets past the limit of a full circuit to new circuits of the same kind, as many as it takes.
 * Drawn devices move from the far end, in the order they are wired, with everything past them. All or nothing: throws and changes nothing when it cannot.
 */
function split(panel, id, v, p, ohms) {
  const i = { ...panel, ...JSON.parse(JSON.stringify({ circuits: panel.circuits || [], points: panel.points || [] })) }, L = wired(panel, v, p), made = []; let c = i.circuits.find(q => q.id === id), row = c && one(c, v, L, ohms, i), unswitched = 0;
  if (!row?.full) throw Error('This circuit is not full.');
  while (row.full) {
    if (i.circuits.length >= MAX) throw Error('A panel holds ' + MAX + ' circuits at most.');
    const next = { ...c, id: cid(), slot: null, name: c.name.replace(/ \d+$/, ''), lenM: null }; for (const k of ['group', 'tie', 'half', 'locked', 'x', 'y']) delete next[k]; if (BREAKERS[next.type]?.half) delete next.type;
    let left = row.full, move = [];
    if (row.drawn) {
      const list = B.served(i, c.id), ids = new Set(list.map(q => q.id)), order = [], walk = from => { for (const q of list) if ((ids.has(q.from) ? q.from : null) === from) { order.push(q); walk(q.id); } }; walk(null);
      const outs = q => B.typeOf(q).outlet ? B.count(q) : 0; let at = 0; while (at < order.length && outs(order[at]) <= left) left -= outs(order[at++]);
      move = order.slice(at); const q = order[at]; if (move.some(z => z.on.length > 1)) throw Error('Some of these devices are on two circuits. Move them yourself on the wiring board.');
      // One symbol can stand for more outlets than a circuit takes. Then part of it stays.
      if (left >= 1 && B.count(q) > row.full) { i.points.push({ ...q, id: q.id.slice(0, 50) + 's' + made.length, qty: Math.floor(left) }); q.qty = B.count(q) - Math.floor(left); delete q.x; delete q.y; }
      if (i.points.length > B.MOST) throw Error('A panel holds ' + B.MOST + ' drawn devices at most.');
    } else { next.qty = c.qty - left; c.qty = left; }
    const d = add(i, c.kind, v, p, ohms, next); if (!d.slot || (pos(panel.spaces) && d.slot > panel.spaces)) throw Error('There is no free space for another circuit.');
    const going = new Set(move.map(q => q.id)); unswitched += move.filter(q => B.controls(i, q).some(s => !going.has(s.id))).length;
    for (const q of i.points) if (q.sw?.some(s => going.has(s) !== going.has(q.id))) { q.sw = q.sw.filter(s => going.has(s) === going.has(q.id)); if (!q.sw.length) delete q.sw; }
    for (const q of move) { q.on = [d.id]; if (!going.has(q.from)) { q.from = null; q.lenM = null; } }
    made.push(d.id); c = d; row = one(c, v, L, ohms, i);
  }
  panel.circuits = i.circuits; if (i.points.length) panel.points = i.points; return { made, unswitched };
}
/** Takes a circuit out, with the wiring that only it used. */
function remove(panel, c) { B.dropCircuit(panel, c.id); panel.circuits = panel.circuits.filter(q => q !== c); if (c.group) { const left = panel.circuits.filter(q => q.group === c.group); if (left.length === 1) unshare(panel, left); } if (!panel.circuits.length) delete panel.circuits; }
/** Puts one-pole circuits on one shared neutral, in spaces one above the other so each lands on its own phase. */
function share(panel, list, v, p, ohms, tie = 'common') {
  const L = wired(panel, v, p); if (list.some(c => c.feeder)) throw Error('A linked feeder cannot share a branch neutral.'); if (L.np < 2) throw Error('This panel has one hot leg, so circuits cannot share a neutral.'); if (list.length < 2 || list.length > L.np) throw Error('A shared neutral takes 2' + (L.np > 2 ? ' or 3' : '') + ' circuits here, each on its own phase.'); if (list.some(c => polesOf(c, L.np) > 1)) throw Error('Only one-pole circuits can share a neutral.'); if (list.some(c => c.locked)) throw Error('Unlock these circuits first. They have to move next to each other.');
  let n = 1; while (panel.circuits.some(c => c.group === 'N' + n && !list.includes(c))) n++; const old = new Set(list.map(c => c.group).filter(Boolean)); for (const c of list) { c.group = 'N' + n; if (tie) c.tie = tie; else delete c.tie; delete c.half; if (BREAKERS[c.type]?.half) delete c.type; }
  for (const g of old) { const left = panel.circuits.filter(c => c.group === g && !list.includes(c)); if (left.length === 1) unshare(panel, left); }
  const s = place(panel.circuits, list, L, loads(panel, v, p, ohms, list), list.length, panel.spaces); if (!s) throw Error('There are not enough free spaces one above the other.'); list.forEach((c, k) => { c.slot = s + 2 * k; }); return 'N' + n;
}
function unshare(panel, list) { for (const c of list) { delete c.group; delete c.tie; } }
function replace(panel, c, v, p, ohms) { c.slot = null; if (polesOf(c, 3) > 1 && (c.half === 'a' || c.half === 'b') || polesOf(c, 3) !== 2 && (c.half === 'in' || c.half === 'out')) { delete c.half; if (BREAKERS[c.type]?.half) delete c.type; } if (c.group && polesOf(c, 3) > 1) unshare(panel, panel.circuits.filter(q => q.group === c.group)); c.slot = place(panel.circuits, c, wired(panel, v, p), loads(panel, v, p, ohms, c), 0, panel.spaces); }
/**
 * Moves a breaker to a space. A breaker already there trades places when both fit. Circuits on one shared neutral move together.
 * Returns why it cannot, or null when it is done. Nothing is changed when it cannot.
 */
function move(panel, c, slot, v, p) {
  const L = wired(panel, v, p), end = pos(panel.spaces) || MAX; if (c.locked) return 'This circuit is locked in its space.'; const team = c.group ? panel.circuits.filter(q => q.group === c.group).sort((a, b) => a.slot - b.slot) : [c], by = slot - c.slot, was = new Map(panel.circuits.map(q => [q, q.slot]));
  if (!by) return null; if (team.some(q => q.locked)) return 'A circuit on the same neutral is locked in its space.'; const target = q => q.slot + by, wants = new Set(team.flatMap(q => cells(q, polesOf(q, L.np), target(q))));
  if (team.some(q => target(q) < 1 || cells(q, polesOf(q, L.np), target(q)).some(x => parseInt(x, 10) > end))) return 'It would run past the end of the panel.';
  const others = panel.circuits.filter(q => !team.includes(q) && q.slot && cells(q, polesOf(q, L.np)).some(x => wants.has(x))); if (others.some(q => q.locked || q.group)) return 'That space is held by a locked circuit or a shared neutral.';
  for (const q of team) q.slot += by; for (const q of others) q.slot -= by;
  const all = panel.circuits.filter(q => q.slot).flatMap(q => cells(q, polesOf(q, L.np))), bad = others.some(q => q.slot < 1 || cells(q, polesOf(q, L.np)).some(x => parseInt(x, 10) > end)) || new Set(all).size < all.length;
  if (bad) { for (const [q, s] of was) q.slot = s; return 'The breakers do not fit there. Free the space first.'; } return null;
}
/**
 * New spaces for every breaker so the phases come out close to even, without changing the panel. Largest first.
 * Locked circuits, tandems, quads and feeders stay put. `base` is the volt-amperes that feeders already put on each phase; see feederLoad.
 * Circuits on a shared neutral move as one block, so they stay on different phases.
 */
function plan(panel, v, p, ohms, base) {
  const L = wired(panel, v, p), t = Array.from({ length: L.np }, (_, k) => base?.[k] || 0), q = panel.circuits.map(c => [c, one(c, v, L, ohms, panel)]), row = new Map(q), fixed = c => c.slot && (c.locked || c.half || c.feeder || (c.group && panel.circuits.some(z => z.group === c.group && z.locked))), copy = panel.circuits.map(c => ({ ...c, slot: fixed(c) ? c.slot : null })), of = new Map(copy.map((c, n) => [c, row.get(panel.circuits[n])])), units = [], seen = new Set();
  const land = (c, s) => { c.slot = s; if (s) cells(c, of.get(c).poles).forEach((x, n, all) => { t[phaseAt(parseInt(x, 10), L)] += of.get(c).va / all.length; }); };
  for (const c of copy) { if (c.slot) { land(c, c.slot); continue; } if (seen.has(c)) continue; const team = c.group ? copy.filter(z => z.group === c.group && !z.slot && of.get(z).poles === 1) : [c]; if (!team.includes(c)) team.push(c); team.forEach(z => seen.add(z)); units.push({ team, poles: team.length > 1 ? team.length : of.get(c).poles, va: team.reduce((s, z) => s + of.get(z).va, 0) }); }
  units.sort((a, b) => b.poles - a.poles || b.va - a.va);
  for (const g of units) {
    if (g.team.length < 2) { land(g.team[0], place(copy, g.team[0], L, t, 0, panel.spaces)); continue; }
    const s = place(copy, g.team, L, t, g.team.length, panel.spaces); if (!s) continue; const big = [...g.team].sort((a, b) => of.get(b).va - of.get(a).va), spots = slotsOf(s, g.team.length).sort((a, b) => t[phaseAt(a, L)] - t[phaseAt(b, L)]); big.forEach((c, n) => { land(c, spots[n]); });
  }
  const before = work(panel, v, p, ohms), after = work({ ...panel, circuits: copy }, v, p, ohms);
  if (base?.some(Boolean)) for (const w of [before, after]) { const legs = w.phase.map((x, k) => x + (base[k] || 0)), mean = legs.reduce((a, b) => a + b, 0) / legs.length; w.unbalance = mean ? (Math.max(...legs) / mean - 1) * 100 : 0; }
  return { slots: copy.map(c => c.slot), moves: copy.flatMap((c, n) => c.slot !== panel.circuits[n].slot ? [{ name: c.name, from: panel.circuits[n].slot, to: c.slot, phases: [before.rows[n].on.map(x => L.names[x]).join(''), after.rows[n].on.map(x => L.names[x]).join('')] }] : []), before, after };
}
/** Load that feeders put on each phase, from rows the drawing engine has filled in. */
const feederLoad = w => { const t = Array(w.np).fill(0); for (const q of w.rows) if (q.feed) q.on.forEach((k, n) => { t[k] += (q.feed.legs[n] || 0) * w.ln; }); return t; };
/** Gives every circuit its new space from the plan. */
function balance(panel, v, p, ohms, base) { const got = plan(panel, v, p, ohms, base); panel.circuits.forEach((c, n) => { c.slot = got.slots[n]; }); return got; }
/** Copies the drawn load into the plain load fields, for the Excel workbook and older versions of the app. The drawing stays the source. */
function sync(panel, v, p) {
  const L = wired(panel, v, p); for (const c of panel.circuits || []) { const poles = polesOf(c, L.np), at = c.slot ? slotsOf(c.slot, poles).map(s => phaseAt(s, L)) : Array.from({ length: poles }, (_, n) => n), q = B.load(panel, c, L, poles, at); if (!q) continue; const n = q.outlets || 1; c.qty = n; c.each = Math.round(q.amps / n * 1e4) / 1e4; c.unit = 'A'; c.cont = q.cont > 0; c.pf = Math.round(q.pf * 1e4) / 1e4; const far = B.worst(panel, c, L, at, () => null, '', '').far; c.lenM = pos(far); }
}
/** Lengths of branch wire to buy: conductors in each run, by size. A shared neutral is counted once. Bonds are listed as "plus bond". */
function runs(panel, w) {
  const out = [], name = q => q.c.name, done = new Set();
  for (const p of panel.points || []) { if (B.typeOf(p).field) continue; /* fire alarm wiring is not branch wiring */ const o = w.flow?.get(p.id), rows = w.rows.filter(q => o?.on.has(q.c.id) && q.breaker); if (!rows.length) continue; const size = p.size || rows.map(q => q.size).filter(Boolean).sort((a, b) => order(b) - order(a))[0], hots = rows.reduce((s, q) => s + q.poles, 0), nets = neutrals(rows, w).size; out.push({ point: p.id, wires: hots + nets, hots, neutrals: nets, size, metal: rows[0].c.material, m: pos(p.lenM), names: rows.map(name) }); }
  const boxed = id => (panel.points || []).some(p => p.on.includes(id)); for (const q of w.rows) { if (q.drawn || boxed(q.c.id) || !q.breaker || !q.size || done.has(q)) continue; const team = q.c.group ? w.rows.filter(z => z.c.group === q.c.group && !z.drawn && !boxed(z.c.id) && z.breaker && z.size) : [q]; team.forEach(z => done.add(z)); const m = team.map(z => pos(z.c.lenM)), hots = team.reduce((s, z) => s + z.poles, 0), nets = q.poles === 1 ? 1 : 0; out.push({ point: null, wires: hots + nets, hots, neutrals: nets, size: team.map(z => z.size).sort((a, b) => order(b) - order(a))[0], metal: q.c.material, m: m.every(Boolean) ? Math.max(...m) : null, names: team.map(name) }); }
  return out;
}
const order = size => calc.tables.copper.concat(calc.tables.aluminum).findIndex(t => t[0] === size);
/** Which neutrals run with these circuits. Two-pole and three-pole loads have none, unless a split receptacle is drawn on them. */
const neutrals = (rows, w) => new Set(rows.filter(q => q.poles === 1 || q.drawn?.list.some(p => p.type === 'split')).map(q => q.c.group || q.c.id));
/** Keeps only usable circuits from a saved file. */
function clean(list) {
  const n = v => pos(v), seen = v => typeof v === 'string' ? v.slice(0, 60) : '';
  const used = new Set(), own = c => { const id = typeof c.id === 'string' && /^[\w-]{1,60}$/.test(c.id) && !used.has(c.id) ? c.id : cid(); used.add(id); return id; };
  return (Array.isArray(list) ? list : []).slice(0, MAX * 2).filter(c => c && typeof c === 'object' && Object.hasOwn(KINDS, c.kind)).map(c => ({ id: own(c), kind: c.kind, name: seen(c.name) || KINDS[c.kind].name, poles: [1, 2, 3].includes(Number(c.poles)) ? Number(c.poles) : 1, qty: n(c.qty) || 0, each: n(c.each) || 0, unit: UNITS.includes(c.unit) ? c.unit : 'A', cont: c.cont === true, demand: Number.isFinite(Number(c.demand)) && c.demand !== null ? Math.min(100, Math.max(0, Number(c.demand))) : 100, breaker: n(c.breaker), size: calc.tables.copper.concat(calc.tables.aluminum).some(t => t[0] === c.size) ? c.size : '', material: c.material === 'aluminum' ? 'aluminum' : 'copper', lenM: n(c.lenM), factor: n(c.factor) ? Math.min(1, n(c.factor)) : null, slot: Number.isInteger(Number(c.slot)) && Number(c.slot) >= 1 && Number(c.slot) <= MAX ? Number(c.slot) : null, ...extras(c) }));
}
/** Details that most circuits leave out. They are kept only when they say something, so older drawings stay as they were. */
function extras(c) {
  const o = {}, text = (k, n) => { if ((typeof c[k] === 'string' || typeof c[k] === 'number') && String(c[k]).trim()) o[k] = String(c[k]).trim().slice(0, n); }, amount = (k, top) => { if (pos(c[k])) o[k] = Math.min(top, Number(c[k])); };
  if (c.type !== 'std' && Object.hasOwn(BREAKERS, c.type)) o.type = c.type; if (Object.hasOwn(HALVES, c.half)) o.half = c.half; if (c.tie && Object.hasOwn(TIES, c.tie)) o.tie = c.tie; if (c.locked === true) o.locked = true;
  text('feeder', 60); if (Number.isFinite(c.x) && Number.isFinite(c.y)) { o.x = Math.max(-10000, Math.min(10000, c.x)); o.y = Math.max(-10000, Math.min(10000, c.y)); } text('group', 12); text('maker', 40); text('model', 40); text('volts', 12); text('trip', 60); amount('pf', 1); amount('third', 300); amount('kaic', 200); amount('trim', 6000); if (calc.tables.copper.concat(calc.tables.aluminum).some(t => t[0] === c.lug)) o.lug = c.lug; return o;
}

// ---- pictures and tables, as text --------------------------------------------------------------------------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = v => v === null || v === undefined || !Number.isFinite(v) ? '—' : v >= 1000 ? Math.round(v).toLocaleString('en-CA') : String(Math.round(v * 10) / 10);
/** The panel with its cover off: breakers in their spaces, with the phase each one lands on. */
function face(w, title, main, picked) {
  const rows = Math.ceil(w.spaces / 2), RH = 26, top = 78, H = top + rows * RH + 40, out = [], at = new Map(); w.rows.forEach((q, n) => { if (q.slots.length && !q.clash) at.set(q.slots[0] + (q.c.half || ''), [q, n]); });
  const colour = ['var(--p-a)', 'var(--p-b)', 'var(--p-c)'], short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  out.push(`<rect x="3" y="3" width="394" height="${H - 6}" rx="8" class="pf-box"/><text x="200" y="24" text-anchor="middle" class="pf-title">${esc(short(title, 34))}</text><rect x="140" y="34" width="120" height="30" rx="4" class="pf-main"/><text x="200" y="54" text-anchor="middle">${main ? 'Main ' + num(main) + ' A' : 'Main lugs'}</text>`);
  for (let k = 0; k < w.np; k++) { const x = 200 + (k - (w.np - 1) / 2) * 11; out.push(`<path d="M${x} 64V${top + rows * RH + 6}" style="stroke:${colour[k]};stroke-width:4"/><text x="${x + (w.np === 2 ? (k ? 8 : -8) : (k - 1) * 8)}" y="${H - 13}" text-anchor="middle" class="pf-ph">${w.names[k]}</text>`); }
  for (let r = 0; r < rows; r++) { const y = top + r * RH; for (const side of [0, 1]) { const n = r * 2 + 1 + side, hit = w.rows.some(q => !q.clash && q.slots.includes(n) && !q.c.half), x = side ? 212 : 12; out.push(`<text x="${side ? 384 : 16}" y="${y + 17}" text-anchor="${side ? 'end' : 'start'}" class="pf-n">${n}</text><path d="M${side ? 212 : 188} ${y + 13}H${200 + (phaseAt(n, w) - (w.np - 1) / 2) * 11}" style="stroke:${colour[phaseAt(n, w)]};stroke-width:2"/>`); if (!hit) out.push(`<rect x="${side ? 212 : 34}" y="${y + 2}" width="154" height="${RH - 4}" rx="3" class="pf-empty"/>`); } }
  for (const [, [q, n]] of [...at].sort((a, b) => (b[1][0].c.half === 'out') - (a[1][0].c.half === 'out'))) { const slot = q.slots[0]; const side = slot % 2 ? 0 : 1, half = q.c.half, y = top + (Math.ceil(slot / 2) - 1) * RH + (half === 'b' || half === 'in' ? RH / 2 : 0), x = side ? 212 : 34, h = half ? (half === 'in' ? RH : half === 'out' ? RH * 2 : RH / 2) - (half === 'in' ? 3 : half === 'out' ? 4 : 3) : q.poles * RH - 4; out.push(`<g data-ckt="${n}" class="pf-ckt${q.notes.length ? ' is-warn' : ''}${picked === n ? ' is-sel' : ''}" tabindex="0" role="button" aria-label="${esc(q.c.name)}"><rect x="${x}" y="${y + 2}" width="154" height="${h}" rx="3"/><text x="${side ? x + 6 : x + 148}" y="${y + 2 + h / 2 + 5}" text-anchor="${side ? 'start' : 'end'}" class="pf-a">${q.breaker ? num(q.breaker) : '–'}</text><text x="${side ? x + 34 : x + 120}" y="${y + 2 + h / 2 + 5}" text-anchor="${side ? 'start' : 'end'}">${esc(short(q.c.name, 17))}</text></g>`); }
  return `<svg class="ol-face" viewBox="0 0 400 ${H}" role="group" aria-label="Panel ${esc(title)}, ${w.used} of ${w.spaces} spaces used">${out.join('')}</svg>`;
}
const wire = q => q.size ? '#' + q.size.replace(' AWG', '') + (q.c.material === 'aluminum' ? ' Al' : '') : '—';
/** The schedule as rows, in space order. */
const schedule = (w, unit) => [...w.rows].sort((a, b) => (a.slots[0] || 999) - (b.slots[0] || 999)).map(q => [(q.slots.join(', ') || '—') + (q.c.half ? { a: ' upper', b: ' lower', in: ' inner', out: ' outer' }[q.c.half] : ''), q.c.name + (q.c.group ? ' (neutral ' + q.c.group + ')' : ''), q.on.map(x => w.names[x]).join(' '), q.c.feeder ? (q.feed ? num(q.feed.amps) : 'See one-line') : num(q.amps), q.c.feeder ? (q.feed ? num(q.feed.va) : 'See one-line') : num(q.va), q.c.feeder ? '—' : Math.round(q.c.demand ?? 100) + '%', q.breaker ? num(q.breaker) + ' A / ' + q.poles + 'P' + (BREAKERS[q.c.type]?.short ? ' ' + BREAKERS[q.c.type].short : '') + (q.c.breaker ? '' : ' *') : '—', q.feed ? (q.feed.size ? (q.feed.sets > 1 ? q.feed.sets + ' × ' : '') + '#' + q.feed.size.replace(' AWG', '') + (q.feed.sized ? ' *' : '') : '—') : wire(q) + (q.sized ? ' *' : ''), pos(q.c.lenM) ? num(unit === 'm' ? q.c.lenM : q.c.lenM / .3048) + ' ' + unit : '—', q.drop ? num(q.drop) + '%' : '—']);
// ---- the house map ----------------------------------------------------------------------------------------------
const AREAS = [['Lights and receptacles', ['light', 'recept']], ['Appliances and equipment', ['range', 'dryer', 'water', 'other']], ['Heating and cooling', ['heat', 'ac']], ['EV chargers and motors', ['ev', 'motor']], ['Other panels and feeders', []], ['Spare', ['spare']]];
/** Every circuit once, sorted by what it is for and split into two sides of about the same height. `tall` gives the height of one circuit. */
function house(w, tall = () => 1) {
  const areaOf = q => q.c.feeder ? 4 : AREAS.findIndex(a => a[1].includes(q.c.kind)), list = w.rows.map((q, n) => ({ q, n, area: areaOf(q) })).sort((a, b) => a.area - b.area || a.n - b.n), whole = list.reduce((s, z) => s + tall(z.q), 0), sides = [[], []]; let sum = 0;
  for (const z of list) { const h = tall(z.q), side = sides[1].length || (sides[0].length && sum + h / 2 > whole / 2) ? 1 : 0, last = sides[side].at(-1); if (last?.area !== z.area) sides[side].push({ area: z.area, name: AREAS[z.area][0], rows: [] }); sides[side].at(-1).rows.push(z.q); sum += h; }
  return sides;
}
/** What a circuit feeds, by kind of device with a count. Boxes and switches are left out. Null when nothing is drawn on it yet. */
function onCircuit(q) { if (!q.drawn) return null; const n = new Map(); for (const p of q.drawn.list) if (!B.typeOf(p).pass) n.set(p.type, (n.get(p.type) || 0) + B.count(p)); return [...n].map(([type, count]) => ({ type, count })); }
// Ready circuits for shops, offices and plants. Sizes are made up to be replaced from the nameplate. `at` is the voltage to neutral they suit: 120, 277 and 347 V, or any for three-pole loads.
const SHOP = {
  bays: { name: 'LED high bays', kind: 'light', at: 'high', more: { qty: 10, each: 150, unit: 'W' } },
  office: { name: 'LED office lights', kind: 'light', at: 'low', more: { qty: 12, each: 40, unit: 'W' } },
  exit: { name: 'Exit and emergency lights', kind: 'light', at: 'low', more: { qty: 6, each: 5, unit: 'W' } },
  sign: { name: 'Outdoor sign', kind: 'light', at: 'low', more: { qty: 1, each: 1000, unit: 'W' } },
  desks: { name: 'Office receptacles', kind: 'recept', at: 'low', more: { qty: 8 } },
  rooftop: { name: 'Rooftop unit', kind: 'ac', more: { poles: 3, each: 8, unit: 'kW' } },
  heater: { name: 'Unit heater', kind: 'heat', more: { poles: 3, each: 10 } },
  cooler: { name: 'Walk-in cooler', kind: 'ac', more: { poles: 3, each: 2.5, unit: 'kW' } },
  oven: { name: 'Commercial oven', kind: 'other', more: { poles: 3, each: 12, unit: 'kW', pf: 1 } },
  compressor: { name: 'Air compressor', kind: 'motor', more: { poles: 3, each: 6, unit: 'kW' } },
  pump: { name: 'Pump', kind: 'motor', more: { poles: 3, each: 2.5, unit: 'kW' } },
  welder: { name: 'Welder', kind: 'other', more: { poles: 3, each: 10, unit: 'kW', pf: .8 }, say: 'Welders are sized by duty cycle, which is not worked out here. Enter the amps you size it for.' }
};
const highSide = L => L.np === 3 && L.ln > 250, lowSide = L => L.np === 3 && L.ln <= 132;
/** The ready circuits that suit a three-phase panel. A single-phase panel has none. */
const shopFor = (v, p) => { const L = layout(v, p); return L.np !== 3 ? [] : Object.keys(SHOP).filter(k => !SHOP[k].at || (SHOP[k].at === 'high' ? highSide(L) : lowSide(L))); };
// Made-up circuits to start from. They are not a list of what the Code asks for.
const EXAMPLES = {
  house: [['light', 'Lights, main floor'], ['light', 'Lights, upstairs'], ['recept', 'Bedrooms', { qty: 8 }], ['recept', 'Living room', { qty: 8 }], ['recept', 'Basement', { qty: 8 }], ['recept', 'Bathroom', { qty: 1 }], ['recept', 'Outdoor', { qty: 2 }], ['recept', 'Garage', { qty: 2 }], ['recept', 'Kitchen counter A', { qty: 2, breaker: 20 }], ['recept', 'Kitchen counter B', { qty: 2, breaker: 20 }], ['other', 'Fridge', { each: 700 }], ['other', 'Dishwasher', { each: 1200 }], ['other', 'Washer', { each: 1000 }], ['other', 'Furnace fan', { each: 800 }], ['range', 'Range'], ['dryer', 'Dryer', { breaker: 30 }], ['water', 'Water heater'], ['ac', 'Air conditioner']],
  shop: [['shop', 'North lights', 'bays'], ['shop', 'South lights', 'bays'], ['shop', 'Rooftop unit 1', 'rooftop'], ['shop', 'Rooftop unit 2', 'rooftop'], ['shop', 'Dock heater', 'heater'], ['shop', 'Air compressor', 'compressor'], ['shop', 'Dust collector', 'pump'], ['shop', 'Welder', 'welder']],
  small: [['shop', 'Office lights', 'office'], ['light', 'Washroom lights', { qty: 4, each: 40, unit: 'W' }], ['shop', 'Exit lights', 'exit'], ['shop', 'Outdoor sign', 'sign'], ['shop', 'Office plugs A', 'desks'], ['shop', 'Office plugs B', 'desks'], ['recept', 'Shop plugs', { qty: 6 }], ['recept', 'Lunch counter', { qty: 2, breaker: 20 }], ['other', 'Fridge', { each: 700 }], ['other', 'Computers', { each: 1000 }], ['water', 'Water heater'], ['motor', 'Exhaust fan', { poles: 3, each: .8, unit: 'kW' }], ['motor', 'Overhead door', { poles: 3, each: .8, unit: 'kW', cont: false }]]
};
/** Which example suits a panel: a house, the high-voltage side of a shop, its 120/208 V side, or none. */
const exampleFor = (v, p) => { const L = layout(v, p); return highSide(L) ? 'shop' : lowSide(L) ? 'small' : L.np === 2 && Math.abs(v - 240) <= 12 ? 'house' : ''; };
/** Adds one ready circuit, with a free space unless `extra` has one. */
const addShop = (panel, key, v, p, ohms, extra) => add(panel, SHOP[key].kind, v, p, ohms, { name: SHOP[key].name, ...SHOP[key].more, ...extra });
/** Why the example cannot go in this panel, or nothing. Feeders already in it are left alone. */
function exampleWhy(panel, v, p) {
  const key = exampleFor(v, p); if (panel.circuits?.some(c => !c.feeder)) return 'This panel already has circuits.'; if (!key) return 'The examples are for 120/240 V single-phase, 120/208 V, 277/480 V and 347/600 V panels.';
  const need = EXAMPLES[key].reduce((s, [k, , m]) => s + (k === 'shop' ? SHOP[m].more.poles || 1 : m?.poles || KINDS[k].poles[p === 3 ? 1 : 0]), 0) + (key === 'shop' ? 3 : 2), odd = need + need % 2; return pos(panel.spaces) && panel.spaces < odd ? 'The example needs a panel with ' + odd + ' spaces or more.' : '';
}
/** Fills an empty panel with the example that suits it. Returns the reason when it cannot. */
function example(panel, v, p, ohms) {
  const why = exampleWhy(panel, v, p); if (why) return why;
  for (const [kind, name, more] of EXAMPLES[exampleFor(v, p)]) if (kind === 'shop') addShop(panel, more, v, p, ohms, { name }); else add(panel, kind, v, p, ohms, { name, ...more }); return '';
}
const HEAD = ['Space', 'Circuit', 'Phase', 'Load A', 'VA', 'Demand', 'Breaker', 'Wire', 'Length', 'Drop'];
const api = { SMALL, KINDS, UNITS, MAX, BREAKERS, HALVES, TIES, ORDERS, layout, wired, phaseAt, slotsOf, cells, work, add, split, share, unshare, remove, replace, move, plan, balance, feederLoad, clean, face, schedule, HEAD, wire, runs, sync, wiring, house, onCircuit, example, exampleFor, exampleWhy, SHOP, shopFor, addShop, AREAS, branch: B };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBPanels = api;
})(typeof globalThis === 'object' ? globalThis : this);
