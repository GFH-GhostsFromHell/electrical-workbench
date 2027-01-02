/*
 * One-line drawing: raceway size for a wire run, breaker fault ratings and the material list. No page code here.
 * Wire and raceway areas (mm²) are the same values as conduit-fill.html; a test keeps the two alike.
 * Correction factors and bond sizes are entered by the user, from their own Code tables.
 */
(function (root) {
'use strict';
const calc = typeof module === 'object' && module.exports ? require('./offline-calculators.js') : root.EWBOfflineCalculators;
const WIRE = {"14 AWG": 8.87, "12 AWG": 11.6, "10 AWG": 15.7, "8 AWG": 28.2, "6 AWG": 38, "4 AWG": 52.5, "3 AWG": 62, "2 AWG": 73.9, "1 AWG": 99.1, "1/0 AWG": 119, "2/0 AWG": 142, "3/0 AWG": 171, "4/0 AWG": 207, "250 kcmil": 252, "300 kcmil": 293, "350 kcmil": 332, "400 kcmil": 373, "450 kcmil": 413};
const RACEWAY = {"Rigid metal conduit": {"16 (1/2 in)": 202, "21 (3/4 in)": 354, "27 (1 in)": 573, "35 (1-1/4 in)": 985, "41 (1-1/2 in)": 1336, "53 (2 in)": 2199, "63 (2-1/2 in)": 3139, "78 (3 in)": 4839, "91 (3-1/2 in)": 6458, "103 (4 in)": 8311, "129 (5 in)": 13039, "155 (6 in)": 18811}, "Flexible metal conduit": {"16 (1/2 in)": 198, "21 (3/4 in)": 334, "27 (1 in)": 507, "35 (1-1/4 in)": 792, "41 (1-1/2 in)": 1140, "53 (2 in)": 2027, "63 (2-1/2 in)": 3167, "78 (3 in)": 4560, "91 (3-1/2 in)": 6207, "103 (4 in)": 8107}, "Rigid PVC conduit": {"16 (1/2 in)": 167, "21 (3/4 in)": 307, "27 (1 in)": 507, "35 (1-1/4 in)": 792, "41 (1-1/2 in)": 1140, "53 (2 in)": 2027, "63 (2-1/2 in)": 2951, "78 (3 in)": 4560, "91 (3-1/2 in)": 6138, "103 (4 in)": 7870, "129 (5 in)": 12439, "155 (6 in)": 17613, "200 (8 in)": 31225}, "Metallic liquid-tight flexible conduit": {"16 (1/2 in)": 196, "21 (3/4 in)": 341, "27 (1 in)": 549, "35 (1-1/4 in)": 965, "41 (1-1/2 in)": 1257, "53 (2 in)": 2068, "63 (2-1/2 in)": 3116, "78 (3 in)": 4776, "91 (3-1/2 in)": 6207, "103 (4 in)": 8107}, "Non-metallic liquid-tight flexible conduit": {"16 (1/2 in)": 188, "21 (3/4 in)": 328, "27 (1 in)": 527, "35 (1-1/4 in)": 937, "41 (1-1/2 in)": 1257, "53 (2 in)": 2098}, "EMT": {"16 (1/2 in)": 186, "21 (3/4 in)": 330, "27 (1 in)": 539, "35 (1-1/4 in)": 940, "41 (1-1/2 in)": 1288, "53 (2 in)": 2132, "63 (2-1/2 in)": 3783, "78 (3 in)": 5701, "91 (3-1/2 in)": 7451, "103 (4 in)": 9503}, "ENT": {"16 (1/2 in)": 167, "21 (3/4 in)": 304, "27 (1 in)": 506, "35 (1-1/4 in)": 894, "41 (1-1/2 in)": 1230, "53 (2 in)": 2057, "63 (2-1/2 in)": 2990}, "HDPE Schedule 40": {"16 (1/2 in)": 169, "21 (3/4 in)": 307, "27 (1 in)": 507, "35 (1-1/4 in)": 898, "41 (1-1/2 in)": 1233, "53 (2 in)": 2057, "63 (2-1/2 in)": 2935, "78 (3 in)": 4553, "103 (4 in)": 7895, "129 (5 in)": 12451, "155 (6 in)": 18027, "200 (8 in)": 31303}, "HDPE Schedule 80": {"16 (1/2 in)": 128, "21 (3/4 in)": 246, "27 (1 in)": 418, "35 (1-1/4 in)": 760, "41 (1-1/2 in)": 1054, "53 (2 in)": 1796, "63 (2-1/2 in)": 2549, "78 (3 in)": 4002, "103 (4 in)": 7023, "129 (5 in)": 11169, "155 (6 in)": 16029}};
const KA = [10, 14, 18, 22, 25, 35, 42, 50, 65, 100, 150, 200], pos = v => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };
/** Standard low-voltage interrupting rating at or above a fault level. */
const rating = (ka, volts) => pos(ka) && volts <= 750 ? KA.find(k => k + 1e-9 >= ka) ?? null : null;

/** Conductors of one set and the smallest raceway they fit: 53 % for one, 31 % for two, 40 % for three or more. */
function fill(w, x) {
  if (!(x?.live || x?.idle) || !x.size || x.high) return null; const hot = x.p === 1 ? 2 : 3, count = hot + (w.neutral ? 1 : 0) + (w.bond ? 1 : 0), out = { hot, count, limit: count === 1 ? 53 : count === 2 ? 31 : 40, type: w.raceway || '', trade: null, percent: null, sets: x.sets || 1 };
  if (!RACEWAY[w.raceway]) return out; const area = pos(w.wireArea) || WIRE[x.size], bond = w.bond ? WIRE[w.bond] : 0; if (!area || bond === undefined) return { ...out, why: 'No area is listed for ' + (area ? w.bond : x.size) + '. Enter the wire area, or use the conduit fill tool.' };
  out.area = area * (hot + (w.neutral ? 1 : 0)) + bond; const hit = Object.entries(RACEWAY[w.raceway]).find(([, a]) => out.area <= a * out.limit / 100 + 1e-9); if (!hit) return { ...out, why: 'It does not fit the largest ' + w.raceway + ' listed. Use more parallel sets.' };
  return { ...out, trade: hit[0], percent: out.area / hit[1] * 100 };
}

/** Everything on the drawing that would be bought, added up. */
function materials(E, d, r) {
  const T = E.TYPES, f = E.fmt, rows = new Map(), gaps = [], extra = 1 + (Number(d.study?.waste) || 0) / 100;
  const add = (group, item, qty, unit) => { const k = group + '|' + item + '|' + unit; const o = rows.get(k) || { group, item, qty: 0, unit }; o.qty += qty; rows.set(k, o); }, long = (group, item, m) => add(group, item, m * extra, 'm'), hash = s => /AWG/.test(s) ? '#' + s.replace(' AWG', '') : s, metal = s => s === 'aluminum' ? 'aluminum' : 'copper';
  for (const i of d.items) { const x = r.items[i.id] || {}, name = E.tag(i), ka = pos(i.kaic) ? ', ' + f(pos(i.kaic)) + ' kA' : '', v = x.v ? ', ' + f(x.v) + ' V' : '', p = (x.p === 1 ? 2 : 3) + (i.type === 'ats' && i.neut === 'switched' ? 1 : 0), amps = pos(i.rating) || x.useRating;
    if (i.type === 'transformer') { const k = pos(i.kva) || x.rating; k && x.outV ? add('Transformers', `${f(k)} kVA, ${f(x.vp)} to ${f(x.outV)} V, ${x.outP === 1 ? 'single-phase' : 'three-phase'}`, 1, 'each') : gaps.push(name + ' has no size yet'); }
    else if (E.meter(i)) { amps ? add('Panels and gear', `Meter base, ${f(amps)} A${x.p ? ', ' + (x.p === 1 ? 'single-phase' : 'three-phase') : ''}`, 1, 'each') : gaps.push(name + ' has no rating yet'); }
    else if (T[i.type].device && i.type !== 'vfd') { amps ? add('Breakers and switches', `${T[i.type].name}, ${f(amps)} A, ${p}-pole${v}${ka}`, 1, 'each') : gaps.push(name + ' has no rating yet'); }
    else if (T[i.type].bar) { if (i.type !== 'bus' || pos(i.rating)) add('Panels and gear', `${T[i.type].name}${pos(i.rating) ? ', ' + f(pos(i.rating)) + ' A' : ''}${v}${x.p ? ', ' + (x.p === 1 ? 'single-phase' : 'three-phase') : ''}${i.type === 'panel' && x.panel ? ', ' + x.panel.spaces + ' spaces' : ''}${ka}`, 1, 'each'); }
    else if (E.lcp(i)) add('Panels and gear', `Lighting control panel, ${E.lighting.SYSTEMS[i.lcp.system].short}, ${i.lcp.size} ${E.lighting.SYSTEMS[i.lcp.system].part}s, ${E.lighting.SUPPLIES[i.lcp.supply].name}`, 1, 'each');
    else if (i.type === 'vfd' || i.type === 'generator' || i.type === 'capacitor') add('Other equipment', T[i.type].name + (i.type === 'generator' && pos(i.kw) ? ', ' + f(i.kw) + ' kW' : '') + (pos(i.kva) ? ', ' + f(i.kva) + ' kVA' : pos(i.kvar) ? ', ' + f(i.kvar) + ' kvar' : x.amps ? ', ' + f(x.amps) + ' A load' : ''), 1, 'each');
    let bare = 0; if (x.panel) { const P = E.panels, kind = c => P.BREAKERS[c.type]?.short && !c.half ? ' ' + P.BREAKERS[c.type].name : ''; for (const q of x.panel.rows) if (q.breaker) add('Panel breakers', `${f(q.breaker)} A, ${q.poles}-pole${kind(q.c)}${q.c.half ? ', ' + (q.c.half === 'a' || q.c.half === 'b' ? 'half of a tandem' : 'pair in a quad') : ''}`, 1, 'each');
      for (const q of P.runs(i, x.panel)) { if (!q.size) continue; if (!q.m) { bare++; continue; } long('Branch circuit runs', `${q.wires} × ${hash(q.size)} ${metal(q.metal)} plus bond`, q.m); } const field = (i.points || []).filter(p => P.branch.typeOf(p).field).length; if (field) gaps.push(name + ': fire alarm cable is not counted'); for (const p of i.points || []) if (P.branch.count(p)) add('Devices drawn on circuits', P.branch.typeOf(p).name, P.branch.count(p), 'each'); }
    if (bare) gaps.push(name + ': ' + bare + (bare > 1 ? ' circuits have' : ' circuit has') + ' no length'); }
  for (const w of d.wires) { const x = r.wires[w.id] || {}, m = pos(w.lenM); if (!(x.live || x.idle) || !x.size || x.high) { if (m) gaps.push(E.wireName(d, w) + ' has no wire size'); continue; } if (!m) { if (w.size) gaps.push(E.wireName(d, w) + ' has no length'); continue; }
    const q = fill(w, x), sets = x.sets || 1; long('Feeder conductors', `${hash(x.size)} ${metal(w.material)}`, m * sets * (q.hot + (w.neutral ? 1 : 0))); if (w.bond) long('Feeder conductors', `${hash(w.bond)} copper bond`, m * sets); else gaps.push(E.wireName(d, w) + ' has no bond size'); if (q.trade) long('Raceway', `${q.trade} ${w.raceway}`, m * sets); }
  const order = ['Transformers', 'Panels and gear', 'Breakers and switches', 'Panel breakers', 'Other equipment', 'Feeder conductors', 'Raceway', 'Branch circuit runs', 'Devices drawn on circuits'], size = s => Number(/[\d.]+/.exec(s)?.[0]) || 0;
  return { rows: [...rows.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || size(a.item) - size(b.item) || a.item.localeCompare(b.item)), gaps: [...new Set(gaps)] };
}
/** The list as CSV. Text that a spreadsheet could run as a formula is quoted with a leading apostrophe. */
function csv(list, unit) { const cell = v => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; return '\ufeff' + [['Group', 'Item', 'Quantity', 'Unit'], ...list.rows.map(q => [q.group, q.item, amount(q, unit), q.unit === 'm' ? unit : q.unit])].map(q => q.map(cell).join(',')).join('\r\n') + '\r\n'; }
/** One raceway for mixed wires, given as sizes. The bond is taken as the largest hot, which is on the safe side for fill. */
function run(sizes, type) {
  const n = sizes.length, limit = n === 1 ? 53 : n === 2 ? 31 : 40, area = sizes.reduce((s, z) => s + (WIRE[z] || NaN), 0); if (!n || !RACEWAY[type] || !Number.isFinite(area)) return null;
  const hit = Object.entries(RACEWAY[type]).find(([, a]) => area <= a * limit / 100 + 1e-9); return { count: n, area, limit, type, trade: hit ? hit[0] : null, percent: hit ? area / hit[1] * 100 : null };
}

// ---- calculation report ----
const COLD = { 'Rigid PVC conduit': 'pvc', 'Rigid metal conduit': 'steel' };
/** Movement of a wire's raceway between its two temperatures, or null until length, raceway and temperatures are in. Throws nothing: a bad range comes back as `why`. */
function expansion(w) {
  const material = COLD[w.raceway], n = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v); if (!material || !pos(w.lenM) || n(w.tMin) === null || n(w.tMax) === null) return null;
  try { return { material, ...calc.conduitExpansion({ material, lengthM: w.lenM, minC: w.tMin, maxC: w.tMax, travelMm: pos(w.jointMm) }) }; } catch (e) { return { why: e.message }; }
}
/** How far the busiest phase is above the average, in percent, and the single-phase equipment behind it. */
function balance(E, d, r) {
  const t = E.trace(d), out = [];
  for (const n of t.order) { const i = n.item, x = r.items[i.id]; if (!x?.live || x.p !== 3 || !x.phases || !(E.TYPES[i.type].bar || E.TYPES[i.type].source || i.type === 'transformer')) continue; const mean = x.phases.reduce((a, b) => a + b, 0) / 3, top = Math.max(...x.phases); if (mean <= 0 || top - Math.min(...x.phases) < .5) continue;
    const from = []; const look = q => { for (const k of q.kids || []) { const y = r.items[k.item.id]; if (!y?.live) continue; const single = k.item.type === 'transformer' ? y.outP === 1 && y.pp === 3 : y.p === 1; if (single && !E.TYPES[k.item.type].device) from.push(E.tag(k.item)); else look(k); } }; look(n); out.push({ id: i.id, name: E.tag(i), phases: x.phases, percent: (top / mean - 1) * 100, from }); }
  return out;
}
/**
 * Every answer on the drawing with its working, for a report. Sizes rest on nameplate and entered currents, so the working can be followed by hand.
 * `seen` is what the screen shows. When it is a load flow, low voltage makes motors draw a little more, and that running figure gets its own line.
 * kind keeps four things apart: `load` (what it carries), `rating` (what was picked), `ampacity` (what a wire must carry) and `limit` (the most a device may be). `fault`, `drop` and `note` are the rest.
 */
function design(E, d, seen) {
  const r = E.calculate(d), f = E.fmt, T = E.TYPES, t = E.trace(d), A = v => f(v) + ' A', V3 = p => p === 3 ? '√3 × ' : '', parts = [], assume = [], missing = [], next = [], root3 = p => p === 3 ? Math.sqrt(3) : 1;
  const live = id => r.items[id]?.live, need = (id, text) => missing.push({ id, text }), section = (id, name, type) => { const s = { id, name, type, lines: [] }; parts.push(s); return (kind, what, work, value, ref) => s.lines.push({ kind, what, work: work || '', value, ref: ref || '' }); };
  const connected = n => { const x = r.items[n.item.id], own = T[n.item.type].end || (n.item.type === 'panel' && !n.kids.length) ? x.kva || 0 : 0; return own + (n.kids || []).reduce((a, k) => a + connected(k), 0); }, above = n => { let q = n.parent; while (q && q.item.type === 'switch') q = q.parent; return q; };
  for (const n of t.order) {
    const i = n.item, x = r.items[i.id], name = E.tag(i); if (!x?.live) continue;
    if (i.type === 'utility') { if (!pos(i.faultKA)) { need(i.id, name + ': fault level from the utility. Until then it is taken as unlimited, which gives the highest fault current.'); assume.push(name + ' has unlimited fault level.'); } }
    else if (i.type === 'motor') {
      const a = x.motors?.[0]?.a; if (!a) { need(i.id, name + ': full load amps'); continue; } const add = section(i.id, name, 'Motor'), up = above(n), k = pos(i.duty) || 1.25, dev = up && r.items[up.item.id];
      add('load', 'Full load current', x.estimatedFla ? 'worked out from horsepower' : 'as entered', A(a), 'Tables 44 and 45, or the nameplate');
      add('ampacity', 'Wire must carry at least', `${A(a)} × ${f(k)}`, A(a * k), i.continuous === false ? 'Rule 28-106(2), Table 27' : 'Rule 28-106(1)');
      if (x.wireTempC) add('ampacity', 'Wire insulation at the motor, at least', E.num(i.ambient) > 30 ? `${f(pos(i.wireTemp))} °C + (${f(E.num(i.ambient))} − 30) °C` : `${f(pos(i.wireTemp))} °C from Table 37`, f(x.wireTempC) + ' °C', 'Rule 28-104'); else need(i.id, name + ': room temperature and Table 37 insulation temperature, for the wire at the motor');
      add('limit', 'Overload setting, at most', `${A(a)} × ${f(x.overloadA / a)}`, A(x.overloadA), 'Rule 28-306'); if (!x.overloadKnown) { need(i.id, name + ': service factor'); assume.push(name + ' has no service factor, so its overload is held to 115%.'); }
      if (dev?.suggested && ['breaker', 'fuse'].includes(up.item.type)) add('limit', 'Fuse or breaker, at most', `${A(a)} × ${f(pos(i.ocf) || 2.5)} = ${A(a * (pos(i.ocf) || 2.5))}, standard size at or below`, A(dev.suggested), 'Rule 28-200, Table 29');
      if (x.startDip) add('drop', 'Voltage dip while starting', `${f(pos(i.start) || 6)} × full load`, f(x.startDip) + '%', 'Planning estimate');
    }
    else if (i.type === 'transformer') {
      const add = section(i.id, name, 'Transformer'), sum = connected(n), three = x.outP === 3; if (sum) add('load', 'Connected load, added as plain kVA', '', f(sum) + ' kVA');
      if (x.needKva) add('load', 'Load on its busiest phase, with power factor', `${V3(x.outP)}${f(x.outV)} V × ${A(x.outAmps)}`, f(x.needKva) + ' kVA'); else need(i.id, name + ': load below it');
      const run = seen?.items[i.id]?.needKva; if (run && x.needKva && Math.abs(run / x.needKva - 1) > .005) add('load', 'Running load at the voltages of this system', 'from load flow: motors draw more at low voltage', f(run) + ' kVA');
      if (!x.rating) continue; add('rating', x.sized ? 'Size picked, next common size' : 'Size entered', x.loading ? f(x.loading) + '% loaded' : '', f(x.rating) + ' kVA'); add('rating', 'Line voltage ratio', `${f(x.vp)} ÷ ${f(x.outV)}`, (Math.round(x.vp / x.outV * 100) / 100) + ' : 1', 'The winding ratio also depends on the connection');
      add('rating', 'Rated primary current', `${f(x.rating)} kVA ÷ (${V3(x.outP)}${f(x.vp)} V)`, A(x.fullPrimary)); add('rating', 'Rated secondary current', `${f(x.rating)} kVA ÷ (${V3(x.outP)}${f(x.outV)} V)`, A(x.fullSecondary));
      add('ampacity', 'Primary wire, at least', `${A(x.fullPrimary)} × 1.25`, A(x.fullPrimary * 1.25), 'Rule 26-256'); add('ampacity', 'Secondary wire, at least', `${A(x.fullSecondary)} × 1.25`, A(x.fullSecondary * 1.25), 'Rule 26-256');
      const up = above(n), type = up?.item.type; if (['breaker', 'fuse'].includes(type)) { const p = calc.transformerProtection({ kva: x.rating, primaryVoltage: x.vp, secondaryVoltage: x.outV, phases: x.outP, device: type }); if (!p.noListedSize) add('limit', 'Primary ' + (type === 'fuse' ? 'fuse' : 'breaker') + ', at most', `${A(x.fullPrimary)} × ${f(p.limitFactor)} = ${A(p.primaryLimitA)}${p.nextSizeUpAllowed ? ', next standard size up allowed' : ', standard size at or below'}`, A(p.maximumA), 'Rule ' + p.rule);
        const use = r.items[up.item.id].useRating; if (use) add('rating', 'Primary ' + (type === 'fuse' ? 'fuse' : 'breaker') + ' on the drawing', '', A(use)); if (use && x.primarySeen) add('note', 'That device seen from the secondary', `${A(use)} × ${f(x.vp / x.outV)}`, A(x.primarySeen), 'Rules 26-256(4), 14-100 and 14-104'); assume.push(name + ' is taken as dry type at 750 V or less, with no secondary device counted.'); }
      if (pos(i.z)) { add('fault', 'Fault at its secondary from the transformer alone', `${A(x.fullSecondary)} ÷ ${f(i.z)}%`, f(x.fullSecondary / (i.z / 100) / 1000) + ' kA', 'Unlimited supply ahead'); if (x.outFaultKA) add('fault', 'Fault at its secondary on this system', 'with everything ahead of it' + (d.motorFault ? ' and running motors' : ''), f(x.outFaultKA) + ' kA', 'Planning estimate'); } else need(i.id, name + ': impedance (%Z) from its nameplate');
      if (!pos(i.xr) || Number(i.xr) === 3) assume.push(name + ' uses an X/R ratio of 3.');
    }
    else if (T[i.type].bar && x.group) {
      const g = x.group, add = section(i.id, name, 'Motor group'), top = g.motors.reduce((a, m) => Math.max(a, m.duty === 'Continuous' ? m.flcA : 0), 0), highest = g.highestPermittedMotorBranchOcpdA;
      add('load', 'Running current of all motors', g.motors.map(m => f(m.flcA)).join(' + '), A(g.motors.reduce((a, m) => a + m.flcA, 0))); let used = false;
      add('ampacity', 'Feeder must carry at least', g.motors.map(m => { if (m.duty !== 'Continuous') return `${f(m.flcA)} × ${f(m.dutyFactor)}`; if (m.flcA === top && !used) { used = true; return `${f(m.flcA)} × 1.25`; } return f(m.flcA); }).join(' + '), A(g.splitterSupplyAmpacityA), 'Rule 28-108');
      add('limit', 'Feeder fuse or breaker, at most', `largest calculated motor device ${A(highest)} + the other motors = ${A(g.feederOcpdCalculatedMaximumA)}, standard size at or below`, A(g.feederOcpdStandardMaximumA), 'Rule 28-204(1)'); assume.push('No motors on ' + name + ' start together. If two must, Rule 28-204(2) can allow a larger feeder device: use the motor feeder worksheet.');
    }
    if (['breaker', 'fuse'].includes(i.type) && x.v <= 750 && x.faultKA && !pos(i.kaic)) need(i.id, name + ': interrupting rating. The estimated fault there is ' + f(x.faultKA) + ' kA');
    if ((i.type === 'load' || i.type === 'panel') && !i.circuits?.length && i.continuous !== true && x.amps) assume.push(name + ' is treated as not continuous. Mark it, or allow for Rule 8-104, if it can run for hours.');
  }
  // The side of a transfer switch that is off now has its sizes too.
  for (const n of [...t.order, ...d.wires.filter(w => r.wires[w.id]?.idle).map(w => ({ wire: w, item: d.items.find(i => i.id === w.to) }))]) { const w = n.wire, x = w && r.wires[w.id]; if (!(x?.live || x?.idle) || !(w.tag || pos(w.lenM) || w.size) || !x.need) continue; const add = section(w.id, E.wireName(d, w), 'Wire'), q = fill(w, x), g = expansion(w), end = n.item;
    add('load', 'Load current', x.idle ? 'when on ' + x.idle + ' power' : '', A(x.idleAmps ?? x.amps)); add('ampacity', 'Must carry at least', x.why || '', A(x.need)); if (x.high) { add('note', 'Size', 'over 750 V', 'From the cable maker', 'D17 tables'); need(w.id, E.wireName(d, w) + ': cable type and installation, to size a cable over 750 V'); }
    else if (x.size) add('rating', x.sized ? 'Starting size' : 'Size entered', x.ampacity ? A(x.ampacity) + (x.ownAmpacity ? ', your ampacity' : ' in the 75 °C column' + (pos(w.factor) && w.factor < 1 ? ' × ' + f(w.factor) : '')) : '', (x.sets > 1 ? x.sets + ' × ' : '') + x.size, 'Rules 4-004 and 4-006');
    if (x.sets > 1 && !pos(w.ampacity)) assume.push(E.wireName(d, w) + ' has parallel sets at the raceway ampacity. Underground runs need the ampacity for their own layout (Tables D8 to D11).');
    if (x.drop) add('drop', 'Voltage drop', `${f(w.lenM)} m`, f(x.drop) + '%', 'Rule 8-102'); else if (!pos(w.lenM) && w.tag && !x.high) need(w.id, E.wireName(d, w) + ': length, for voltage drop and fault current');
    if (q?.trade) add('rating', 'Raceway', `${q.count} wires, ${f(q.percent)}% of the ${q.limit}% allowed`, q.trade + ' ' + w.raceway, 'Rule 12-910, Table 8'); else if (q?.why) need(w.id, E.wireName(d, w) + ': wire area (mm²), for the raceway');
    if (g?.movementMm !== undefined) { add('note', 'Raceway growth', `${f(w.lenM)} m × ${f(g.differenceC)} °C × ${g.coefficient}`, f(g.movementMm) + ' mm', g.reference.replace('CEC 2024 ', '')); if (g.jointNeeded !== null) add('limit', 'Expansion joints', g.joints ? `${f(g.movementMm)} mm ÷ ${f(w.jointMm)} mm each` : g.jointNeeded ? 'movement is over 45 mm' : 'movement is 45 mm or less', g.joints !== null ? String(g.joints) : g.jointNeeded ? 'At least 1' : 'None', 'Rule 12-1118'); if (g.jointNeeded && !pos(w.jointMm)) need(w.id, E.wireName(d, w) + ': travel of the expansion joint, to count them'); }
  }
  const uneven = balance(E, d, r); for (const b of uneven) { const s = parts.find(p => p.id === b.id) || (parts.push({ id: b.id, name: b.name, type: 'Phase balance', lines: [] }), parts.at(-1)); s.lines.push({ kind: 'load', what: 'Phases A, B and C', work: b.from.length ? 'single-phase: ' + b.from.join(', ') : '', value: b.phases.map(f).join(' / ') + ' A, busiest ' + f(b.percent) + '% above average', ref: '' }); }
  // What to do next: mistakes first, then blanks that change an answer, then the studies.
  const bad = (seen || r).issues.find(q => q.level === 'bad'); if (!d.items.length) next.push({ text: 'Add a supply, then what it feeds.' }); if (bad) next.push({ id: bad.id, text: 'Fix: ' + bad.text });
  const find = re => missing.find(m => re.test(m.text)), ask = (re, why) => { const m = find(re); if (m) next.push({ id: m.id, text: 'Enter ' + m.text.replace(/\..*$/, '') + '.', why }); };
  if (d.items.length) { ask(/load below|full load amps/, 'Every size above it follows from this.'); ask(/impedance/, 'Fault current past a transformer needs it.'); ask(/length,/, 'Voltage drop and fault current need it.'); ask(/service factor/, 'It sets the overload.'); ask(/room temperature/, 'It decides the wire at the motor.'); ask(/fault level from/, 'It replaces the unlimited supply.');
    const s = (study, text, why) => next.push({ study, text, why }); if (find(/interrupting rating/)) s('fault', 'Check fault ratings in Short circuit.', 'It lists the next standard rating for each device.'); if (d.items.some(i => i.type === 'motor')) s('starting', 'Run Motor starting.', 'It shows the voltage dip, which decides whether a contactor holds.'); s('loadflow', 'Read Load flow for voltages everywhere.'); if (d.items.filter(i => T[i.type].device).length > 1) s('protection', 'Compare devices in Coordination.', 'The device nearest the fault should trip first.'); }
  return { parts, balance: uneven, missing: missing.filter((m, k) => missing.findIndex(q => q.id === m.id && q.text === m.text) === k), assumptions: [...new Set(assume)], next: next.slice(0, 6) };
}
const amount = (q, unit) => q.unit === 'm' ? Math.ceil((unit === 'm' ? q.qty : q.qty / .3048) - 1e-6) : q.qty;
const api = { design, balance, expansion, WIRE, RACEWAY, KA, rating, fill, run, materials, csv, amount };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBTakeoff = api;
})(typeof globalThis === 'object' ? globalThis : this);
