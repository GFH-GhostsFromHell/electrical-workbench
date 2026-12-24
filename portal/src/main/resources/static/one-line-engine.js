/*
 * One-line drawing: what is connected to what, and planning estimates for it.
 * No page code here, so the same arithmetic runs in every app and in the tests.
 *
 * Method: radial network, nominal voltages, constant power, no transformer losses.
 *  - Load: complex power added from the ends up. Single-phase loads keep their phase pair, so the highest line current is reported.
 *  - Fault: bolted, symmetrical, series impedances (three-phase zones per phase, single-phase zones around the loop).
 *  - Voltage: I(R cos + X sin) through each wire and transformer.
 *  - Sizes: OCPD arithmetic and the 75 C starting conductors come from offline-calculators.js.
 * These are planning estimates. They are not a load flow study, a coordination study, arc flash or a Code approval.
 */
(function (root) {
'use strict';
const calc = typeof module === 'object' && module.exports ? require('./offline-calculators.js') : root.EWBOfflineCalculators;
const SQRT3 = Math.sqrt(3), FT = 0.3048;
const RATINGS = calc.tables.ratings;
const KVA3 = [3, 6, 9, 15, 30, 45, 75, 112.5, 150, 225, 300, 500, 750, 1000, 1500, 2000, 2500, 3000, 3750, 5000, 7500, 10000];
const KVA1 = [1, 1.5, 2, 3, 5, 7.5, 10, 15, 25, 37.5, 50, 75, 100, 167, 250, 333, 500];
const CMIL = { 14: 4110, 12: 6530, 10: 10380, 8: 16510, 6: 26240, 4: 41740, 3: 52620, 2: 66360, 1: 83690, '1/0': 105600, '2/0': 133100, '3/0': 167800, '4/0': 211600 };
const area = size => { const [n, unit] = String(size).split(' '); return unit === 'kcmil' ? Number(n) * 1000 : CMIL[n]; };

const TYPES = {
  utility: { name: 'Utility supply', prefix: 'UTIL', source: true, props: { volts: 600, phase: 3, faultKA: null, xr: 10 } },
  generator: { name: 'Generator', prefix: 'GEN', source: true, props: { volts: 600, phase: 3, kva: 500, xd: 15 } },
  transformer: { name: 'Transformer', prefix: 'TX', props: { volts: 208, phase: 3, kva: null, z: 4, xr: 3, ocf: 1.25, pair: '' } },
  bus: { name: 'Bus / switchboard', prefix: 'BUS', bar: true, props: { rating: null } },
  panel: { name: 'Panel', prefix: 'PNL', bar: true, props: { rating: 200, amps: null, pf: .95 } },
  breaker: { name: 'Breaker', prefix: 'CB', device: true, props: { rating: null, kaic: null, open: false } },
  fuse: { name: 'Fused switch', prefix: 'FU', device: true, props: { rating: null, kaic: null, open: false } },
  switch: { name: 'Disconnect', prefix: 'SW', device: true, props: { rating: null, open: false } },
  vfd: { name: 'Drive (VFD)', prefix: 'VFD', device: true, props: { rating: null } },
  motor: { name: 'Motor', prefix: 'M', end: true, props: { fla: null, hp: null, pf: .85, eff: .9, continuous: true, duty: 1.25, ocf: 2.5 } },
  load: { name: 'Load', prefix: 'LD', end: true, props: { amps: null, kw: null, pf: .9, phase: '', pair: '' } },
  capacitor: { name: 'Capacitor', prefix: 'CAP', end: true, props: { kvar: 50 } }
};
const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; };
const C = (re = 0, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im), mul = (a, k) => C(a.re * k, a.im * k), abs = a => Math.hypot(a.re, a.im);
const turn = (a, deg) => { const r = deg * Math.PI / 180; return C(a.re * Math.cos(r) - a.im * Math.sin(r), a.re * Math.sin(r) + a.im * Math.cos(r)); };
const split = (z, xr) => { const r = z / Math.hypot(1, xr); return C(r, r * xr); };
const PAIRS = ['AB', 'BC', 'CA'];
const zero = () => ({ s3: C(), AB: C(), BC: C(), CA: C() });
const total = s => PAIRS.reduce((t, k) => add(t, s[k]), s.s3);

/** Line currents of a three-phase point, from balanced power plus power taken between phase pairs. */
function lines(s, v) {
  const conj = a => C(a.re, -a.im), balanced = mul(conj(s.s3), 1 / (SQRT3 * v));
  // Current through each pair, measured from phase A to neutral at 0 degrees.
  const [ab, bc, ca] = [30, -90, 150].map((deg, i) => turn(mul(conj(s[PAIRS[i]]), 1 / v), deg));
  const neg = a => mul(a, -1);
  return [add(add(balanced, ab), neg(ca)), add(add(turn(balanced, -120), bc), neg(ab)), add(add(turn(balanced, 120), ca), neg(bc))].map(abs);
}

/** Which wires and equipment are live, and from where. Wires may be drawn in either direction. */
function trace(d) {
  const by = new Map(d.items.map(i => [i.id, i])), near = new Map(d.items.map(i => [i.id, []])), issues = [];
  for (const w of d.wires) if (by.has(w.from) && by.has(w.to) && w.from !== w.to) { near.get(w.from).push([w, w.to]); near.get(w.to).push([w, w.from]); }
  const node = new Map(), used = new Set(), order = [];
  const queue = d.items.filter(i => TYPES[i.type].source).map(i => ({ item: i, parent: null, wire: null, depth: 0, rootId: i.id }));
  queue.forEach(n => node.set(n.item.id, n));
  while (queue.length) {
    const n = queue.shift(); order.push(n); n.kids = [];
    if (n.item.open === true || TYPES[n.item.type].end) continue;
    for (const [w, other] of near.get(n.item.id)) {
      if (used.has(w.id)) continue;
      const seen = node.get(other);
      if (seen) {
        // An open device touched from its other side is not a second supply.
        if (seen.item.open === true) continue;
        used.add(w.id); issues.push({ level: 'bad', id: other, text: tag(by.get(other)) + ' has more than one closed path to a supply. Open one switch or breaker: loops and parallel supplies are not estimated.' });
        continue;
      }
      used.add(w.id); const child = { item: by.get(other), parent: n, wire: w, depth: n.depth + 1, rootId: n.rootId }; node.set(other, child); n.kids.push(child); queue.push(child);
    }
  }
  return { by, near, node, order, issues };
}
const tag = i => i.tag || TYPES[i.type].name;

function motorAmps(i, v, p) {
  const fla = pos(i.fla); if (fla) return { a: fla, estimated: false };
  const hp = pos(i.hp); if (!hp) return null;
  return { a: hp * 746 / ((p === 3 ? SQRT3 : 1) * v * (pos(i.pf) || .85) * (pos(i.eff) || .9)), estimated: true };
}
const nextUp = (list, v) => list.find(x => x + 1e-9 >= v) ?? null;

function conductor(amps, material, sets) {
  const table = calc.tables[material === 'aluminum' ? 'aluminum' : 'copper'], top = table[table.length - 1][1];
  const n = pos(sets) || Math.max(1, Math.ceil(amps / top - 1e-9)), row = table.find(r => r[1] + 1e-9 >= amps / n);
  return row ? { size: row[0], sets: n, ampacity: row[1] * n } : null;
}

function calculate(d) {
  const t = trace(d), issues = t.issues, out = { items: {}, wires: {}, issues, zones: 0 }, R = id => out.items[id];
  const issue = (level, id, text) => issues.push({ level, id, text });
  const pairLoad = { AB: 0, BC: 0, CA: 0 };
  // Down: voltage and phases.
  for (const n of t.order) {
    const i = n.item, up = n.parent && R(n.parent.item.id), r = R(i.id) || (out.items[i.id] = {});
    r.live = true;
    if (TYPES[i.type].source) { r.v = pos(i.volts); r.p = Number(i.phase) === 1 ? 1 : 3; r.pair = 'AB'; if (!r.v) { issue('bad', i.id, tag(i) + ' needs a voltage.'); r.v = 600; } continue; }
    r.v = up.outV ?? up.v; r.p = up.outP ?? up.p; r.pair = up.outPair ?? up.pair;
    if (i.type === 'transformer') {
      r.vp = r.v; r.pp = r.p; r.outV = pos(i.volts); r.outP = Number(i.phase) === 1 ? 1 : 3;
      if (!r.outV) { issue('bad', i.id, tag(i) + ' needs a secondary voltage.'); r.outV = r.v; }
      if (r.outP === 3 && r.p === 1) { issue('bad', i.id, tag(i) + ' is three-phase but its supply is single-phase.'); r.outP = 1; }
      if (r.outP === 1 && r.p === 3) r.outPair = PAIRS.includes(i.pair) ? i.pair : PAIRS.reduce((a, b) => pairLoad[b] < pairLoad[a] ? b : a), pairLoad[r.outPair] += pos(i.kva) || 1;
    } else if (i.type === 'load' && r.p === 3 && Number(i.phase) === 1) {
      r.p = 1; r.pair = PAIRS.includes(i.pair) ? i.pair : PAIRS.reduce((a, b) => pairLoad[b] < pairLoad[a] ? b : a); pairLoad[r.pair] += 1;
    }
  }
  // Up: power, and what each point feeds.
  for (const n of [...t.order].reverse()) {
    const i = n.item, r = R(i.id), s = zero(); let own = null;
    r.motors = []; r.other = 0; r.feedsTransformer = false;
    for (const k of n.kids) {
      const c = R(k.item.id), from = c.s; s.s3 = add(s.s3, from.s3); for (const p of PAIRS) s[p] = add(s[p], from[p]);
      r.motors.push(...(k.item.type === 'transformer' ? [] : c.motors)); r.other += k.item.type === 'transformer' ? 1 : c.other;
    }
    const take = (a, pf, lead) => {
      const v = r.v, kva = (r.p === 3 ? SQRT3 : 1) * v * a, q = Math.sqrt(Math.max(0, 1 - pf * pf)) * (lead ? -1 : 1), p = C(kva * pf, kva * q);
      if (r.p === 3) s.s3 = add(s.s3, p); else s[r.pair] = add(s[r.pair], p); own = a;
    };
    const pf = Math.min(1, pos(i.pf) || .9);
    if (i.type === 'motor') {
      const m = motorAmps(i, r.v, r.p); if (m) { take(m.a, pf); r.estimatedFla = m.estimated; r.motors.push({ item: i, a: m.a }); } else issue('warn', i.id, tag(i) + ' needs its full load amps (or horsepower).');
    } else if (i.type === 'load' || i.type === 'panel') {
      const a = pos(i.amps) || (pos(i.kw) ? pos(i.kw) * 1000 / ((r.p === 3 ? SQRT3 : 1) * r.v * pf) : null);
      if (a) { take(a, pf); r.other += 1; } else if (i.type === 'load') issue('warn', i.id, tag(i) + ' needs its amps or kW.');
    } else if (i.type === 'capacitor' && pos(i.kvar)) take(pos(i.kvar) * 1000 / ((r.p === 3 ? SQRT3 : 1) * r.v), 0, true);
    r.s = s; const sum = total(s); r.kva = abs(sum) / 1000; r.kw = sum.re / 1000; r.pf = r.kva ? r.kw / r.kva : null;
    const current = (v, p) => p === 3 ? lines(s, v) : [abs(sum) / v];
    r.phases = current(r.v, r.p); r.amps = Math.max(...r.phases);
    if (i.type === 'transformer') {
      r.outPhases = current(r.outV, r.outP); r.outAmps = Math.max(...r.outPhases);
      // A three-phase bank is limited by its most loaded phase.
      r.needKva = r.outP === 3 ? SQRT3 * r.outV * r.outAmps / 1000 : r.kva;
      r.suggestedKva = r.needKva ? nextUp(r.outP === 3 ? KVA3 : KVA1, r.needKva) : null; r.sized = !pos(i.kva); r.rating = pos(i.kva) || r.suggestedKva;
      if (r.rating) {
        r.fullPrimary = r.rating * 1000 / ((r.outP === 3 ? SQRT3 : 1) * r.vp); r.fullSecondary = r.rating * 1000 / ((r.outP === 3 ? SQRT3 : 1) * r.outV); r.loading = r.needKva / r.rating * 100;
        if (r.loading > 100.05) issue('bad', i.id, tag(i) + ' is overloaded: ' + f(r.needKva) + ' kVA on ' + f(r.rating) + ' kVA. Next size: ' + (r.suggestedKva ?? 'none listed') + ' kVA.');
      }
      if (!pos(i.z)) issue('warn', i.id, tag(i) + ' has no impedance (%Z), so faults past it are left out.');
    }
    if (own === null && !n.kids.length && TYPES[i.type].bar !== true && !TYPES[i.type].end && !TYPES[i.type].source && i.open !== true) issue('info', i.id, tag(i) + ' feeds nothing yet.');
  }
  // Sizes: a wire or device is set by the equipment on its load side, or by a transformer right above it.
  const device = n => TYPES[n.item.type].device;
  const below = n => { while (device(n) && n.item.type !== 'vfd' && n.kids.length === 1) n = n.kids[0]; return n; };
  const above = n => { let p = n.parent; while (p && p.item.type === 'switch') p = p.parent; return p; };
  const high = v => v > 750;
  function basis(n) {
    const end = below(n), r = R(end.item.id), i = end.item, up = above(n), motor = r.motors;
    if (i.type === 'transformer' && r.fullPrimary) {
      const k = r.outP, one = calc.calculate('transformer', { kva: r.rating, primaryVoltage: r.vp, secondaryVoltage: r.outV, phases: k, primaryOcpdFactor: pos(i.ocf) || 1.25 });
      return { need: r.fullPrimary * 1.25, why: '125% of ' + tag(i) + ' rated primary current (' + f(r.fullPrimary) + ' A)', ocpd: one.primaryOcpdStandardA, ocpdWhy: Math.round((pos(i.ocf) || 1.25) * 100) + '% of rated primary current, standard size at or below', ...(high(r.vp) && { ocpd: null, ocpdWhy: 'Above 750 V, so size it from Rule 26-250. 125% of rated primary is ' + f(r.fullPrimary * 1.25) + ' A' }) };
    }
    if (up && up.item.type === 'transformer' && R(up.item.id).fullSecondary) {
      const u = R(up.item.id), one = calc.calculate('transformer', { kva: u.rating, primaryVoltage: u.vp, secondaryVoltage: u.outV, phases: u.outP });
      return { need: u.fullSecondary * 1.25, why: '125% of ' + tag(up.item) + ' rated secondary current (' + f(u.fullSecondary) + ' A)', ocpd: high(u.outV) ? null : one.secondaryOcpdStandardA, ocpdWhy: high(u.outV) ? 'Above 750 V, so size it from Rule 26-250' : '125% of rated secondary current, standard size at or below' + (group(end) ? '. The motor group alone allows up to ' + group(end).feederOcpdStandardMaximumA + ' A' : '') };
    }
    if (i.type === 'motor' && motor.length) {
      const duty = pos(i.duty) || 1.25, one = calc.calculate('motor', { flc: motor[0].a, conductorFactor: duty, ocpdFactor: pos(i.ocf) || 2.5 });
      return { need: motor[0].a * duty, why: f(motor[0].a) + ' A × ' + duty, ocpd: one.branchOcpdStandardA, ocpdWhy: Math.round((pos(i.ocf) || 2.5) * 100) + '% of motor amps, standard size at or below' };
    }
    const one = group(end);
    if (one) {
      return { need: one.splitterSupplyAmpacityA, why: 'motor group: 125% of the largest continuous motor plus the others', ocpd: one.feederOcpdStandardMaximumA, ocpdWhy: 'largest motor branch device plus the other motor amps, standard size at or below' };
    }
    const largest = Math.max(0, ...motor.map(m => m.a)), need = Math.max(r.amps + largest * .25, 0);
    if (!need) return null;
    return { need, why: largest ? 'load current plus 25% of the largest motor' : 'load current as entered. Add any continuous-load allowance yourself', ocpd: high(r.v) ? null : nextUp(RATINGS, need), ocpdWhy: 'next standard size at or above the load' };
  }
  /** Motors only, more than one: the app's own Section 28 group worksheet. */
  function group(n) {
    const r = R(n.item.id); if (r.motors.length < 2 || r.other || hasTransformer(n)) return null;
    return calc.calculate('multi-motor-detailed', { motors: r.motors.map(m => ({ flc: m.a, continuous: m.item.continuous !== false, dutyFactor: pos(m.item.duty) || 1.25, branchOcpdFactor: pos(m.item.ocf) || 2.5 })) });
  }
  const hasTransformer = n => n.item.type === 'transformer' || n.kids.some(hasTransformer);
  // Down again: impedance, faults and voltage.
  for (const n of t.order) {
    const i = n.item, r = R(i.id), up = n.parent && R(n.parent.item.id);
    if (TYPES[i.type].source) {
      r.z = C(); r.drop = 0; r.faultKnown = false;
      if (i.type === 'generator') { const k = pos(i.kva), x = pos(i.xd); if (k && x) { r.z = C(0, x / 100 * r.v * r.v / (k * 1000)); r.faultKnown = true; if (r.kva > k + .01) issue('bad', i.id, tag(i) + ' is overloaded: ' + f(r.kva) + ' kVA on ' + f(k) + ' kVA.'); } }
      else if (pos(i.faultKA)) { r.z = split(r.v / ((r.p === 3 ? SQRT3 : 1) * pos(i.faultKA) * 1000), pos(i.xr) || 10); r.faultKnown = true; }
      if (!r.faultKnown) issue('info', i.id, tag(i) + ' has no fault level, so it is treated as unlimited. Faults past a transformer are then the highest they could be.');
    } else {
      let z = up.outZ ?? up.z, drop = up.outDrop ?? up.drop, known = up.outKnown ?? up.faultKnown; const w = n.wire, wr = out.wires[w.id] = { live: true, amps: r.amps, phases: r.phases, v: up.outV ?? up.v, p: up.outP ?? up.p, down: i.id };
      const one = r.p === 1 && wr.p === 3; // a single-phase load tapped from a three-phase point
      const b = basis(n); if (b) Object.assign(wr, { need: b.need, why: b.why });
      const aluminum = w.material === 'aluminum', chosen = w.size ? { size: w.size, sets: pos(w.sets) || 1 } : b && !high(wr.v) && conductor(b.need, w.material, w.sets);
      if (chosen) {
        const row = calc.tables[aluminum ? 'aluminum' : 'copper'].find(x => x[0] === chosen.size);
        wr.size = chosen.size; wr.sets = chosen.sets; wr.sized = !w.size; wr.ampacity = pos(w.ampacity) || (row ? row[1] * chosen.sets : null); wr.ownAmpacity = !!pos(w.ampacity);
        if (b && wr.ampacity && wr.ampacity + .05 < b.need) issue('bad', w.id, wireName(d, w) + ': ' + chosen.size + ' is good for ' + f(wr.ampacity) + ' A, but ' + f(b.need) + ' A is needed (' + b.why + ').');
        const m = pos(w.lenM), cm = area(chosen.size);
        if (m && cm) {
          const feet = m / FT, base = C((aluminum ? 21.2 : 12.9) * feet / (cm * chosen.sets), .00005 * feet / chosen.sets), loop = r.p === 1 || wr.p === 1, zw = loop ? mul(base, 2) : base;
          const pf = r.pf === null ? 1 : Math.abs(r.pf), sin = Math.sqrt(Math.max(0, 1 - pf * pf)); wr.dropV = (loop ? 1 : SQRT3) * r.amps * (zw.re * pf + zw.im * sin); wr.drop = wr.dropV / wr.v * 100; drop += wr.drop;
          z = add(one ? mul(z, 2) : z, zw); if (wr.drop > 3) issue('warn', w.id, wireName(d, w) + ' drops ' + f(wr.drop) + '% on its own.'); r.tapped = one; if (one) wr.tapped = true;
        }
      } else if (b && high(wr.v)) wr.high = true; else if (b) issue('warn', w.id, wireName(d, w) + ' needs ' + f(b.need) + ' A, which is past the largest listed conductor. Enter parallel sets.');
      r.z = z; r.drop = drop; r.faultKnown = known;
      if (TYPES[i.type].device) {
        const b2 = basis(n); if (b2) { r.suggested = b2.ocpd; r.why = b2.ocpdWhy; }
        const rate = pos(i.rating); r.useRating = rate || (i.type === 'breaker' || i.type === 'fuse' ? r.suggested : null); r.sized = !rate;
        if (rate && r.amps > rate + .05) issue('bad', i.id, tag(i) + ' is rated ' + f(rate) + ' A but carries ' + f(r.amps) + ' A.');
        const end = below(n); if (rate && r.suggested && ['breaker', 'fuse'].includes(i.type) && rate > r.suggested && (end.item.type === 'motor' || end.item.type === 'transformer')) issue('warn', i.id, tag(i) + ' is ' + f(rate) + ' A. The starting size here is ' + f(r.suggested) + ' A (' + b2.ocpdWhy + ').');
      }
      if (TYPES[i.type].bar && pos(i.rating) && r.amps > pos(i.rating) + .05) issue('bad', i.id, tag(i) + ' is rated ' + f(pos(i.rating)) + ' A but carries ' + f(r.amps) + ' A.');
    }
    const ohms = abs(r.z), three = r.p === 3; r.faultKA = ohms > 0 ? r.v / ((three ? SQRT3 : 1) * ohms) / 1000 : null;
    if (i.type === 'transformer') {
      const zp = pos(i.z), k = r.rating; r.outKnown = r.faultKnown; r.outDrop = r.drop;
      if (zp && k) {
        const ratio = (r.outV / r.vp) ** 2, own = split(zp / 100 * r.outV * r.outV / (k * 1000), pos(i.xr) || 3), single = r.outP === 1 && r.pp === 3; r.outZ = add(mul(r.z, ratio * (single ? 2 : 1)), own);
        r.outFaultKA = r.outV / ((r.outP === 3 ? SQRT3 : 1) * abs(r.outZ)) / 1000;
        const pf = r.pf === null ? 1 : Math.abs(r.pf), sin = Math.sqrt(Math.max(0, 1 - pf * pf)), pct = split(zp, pos(i.xr) || 3); r.regulation = r.loading / 100 * (pct.re * pf + pct.im * sin); r.outDrop += r.regulation;
      } else { r.outZ = C(); }
    }
  }
  // Motors feed a fault for the first cycles: about four times their full load amps, on their own voltage only.
  if (d.motorFault) {
    const zone = n => { while (n.parent && n.parent.item.type !== 'transformer') n = n.parent; return n.item.id; }, sum = {};
    for (const n of t.order) if (n.item.type === 'motor' && R(n.item.id).motors.length && R(n.item.id).p === 3) sum[zone(n)] = (sum[zone(n)] || 0) + 4 * R(n.item.id).motors[0].a / 1000;
    for (const n of t.order) { const r = R(n.item.id), m = sum[zone(n)]; if (m && r.faultKA) { r.faultKA += m; r.motorKA = m; } if (r.outFaultKA) { r.outFaultKA += n.kids.reduce((k, x) => k + (sum[zone(x)] || 0), 0); } }
  }
  for (const n of t.order) {
    const i = n.item, r = R(i.id), k = pos(i.kaic), have = r.faultKA;
    if (k && have && have > k + .005) issue('bad', i.id, tag(i) + ' can interrupt ' + f(k) + ' kA, but the estimated fault there is ' + f(have) + ' kA.');
    if (TYPES[i.type].end && r.drop > 5) issue('warn', i.id, tag(i) + ' sees about ' + f(r.drop) + '% total voltage drop at this load.');
    if (i.type === 'motor' && r.motors.length && abs(r.z) > 0) r.startDip = 100 * (1 - 1 / (1 + 6 * r.motors[0].a * abs(r.z) * (r.p === 3 ? SQRT3 : 1) / r.v));
    r.voltsNow = r.v * (1 - (r.drop || 0) / 100);
  }
  for (const i of d.items) if (!R(i.id)) { out.items[i.id] = { live: false }; if (!openAbove(t, i)) issue('warn', i.id, tag(i) + ' is not connected to a supply.'); }
  for (const w of d.wires) if (!out.wires[w.id]) out.wires[w.id] = { live: false };
  if (!d.items.some(i => TYPES[i.type].source) && d.items.length) issue('bad', null, 'Add a utility supply or generator to work out values.');
  out.rank = ['bad', 'warn', 'info']; issues.sort((a, b) => out.rank.indexOf(a.level) - out.rank.indexOf(b.level));
  return out;
}
/** Dead because a device is open is a choice; dead because nothing is joined is a mistake. */
function openAbove(t, item) {
  const seen = new Set([item.id]), todo = [item.id];
  while (todo.length) for (const [, o] of t.near.get(todo.pop())) { if (t.node.has(o) && t.by.get(o).open === true) return true; if (!seen.has(o)) { seen.add(o); todo.push(o); } }
  return false;
}
const f = v => v === null || v === undefined || !Number.isFinite(v) ? '—' : (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-CA') : String(Math.round(v * (Math.abs(v) < 10 ? 100 : 10)) / (Math.abs(v) < 10 ? 100 : 10)));
const wireName = (d, w) => w.tag ? 'Wire ' + w.tag : 'Wire ' + ['from', 'to'].map(k => { const i = d.items.find(x => x.id === w[k]); return i ? tag(i) : '?'; }).join(' → ');

/** Tidy tree: supply at the top, each branch in its own column. */
function arrange(d) {
  const t = trace({ ...d, items: d.items.map(i => ({ ...i, open: false })) }), width = new Map(), GX = 150, GY = 104;
  const measure = n => { const w = n.kids.length ? n.kids.reduce((s, k) => s + measure(k), 0) : 1; width.set(n, w); return w; };
  let left = 0; const place = (n, x) => { const w = width.get(n), i = d.items.find(q => q.id === n.item.id); i.x = Math.round((x + w / 2) * GX); i.y = 60 + n.depth * GY; let at = x; for (const k of n.kids) { place(k, at); at += width.get(k); } };
  for (const n of t.order.filter(n => !n.parent)) { measure(n); place(n, left); left += width.get(n); }
  let k = 0; for (const i of d.items) if (!t.node.has(i.id)) { i.x = (left + .5 + Math.floor(k / 6)) * GX; i.y = 60 + (k++ % 6) * GY; }
  return d;
}
let count = 0;
const uid = p => p + Date.now().toString(36) + (count++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
const blank = name => ({ schema: 'ewb.one-line.v1', id: uid('d'), name: name || 'New drawing', unit: 'ft', motorFault: false, items: [], wires: [] });
function nextTag(d, type) { const p = TYPES[type].prefix; let n = 1; while (d.items.some(i => (i.tag || '').toUpperCase() === (p + n))) n++; return p + n; }
const item = (d, type, x, y, props) => { const i = { id: uid('i'), type, tag: nextTag(d, type), x, y, ...TYPES[type].props, ...props }; d.items.push(i); return i; };
const nextWire = d => { for (let n = 0; n < 702; n++) { const s = (n >= 26 ? String.fromCharCode(96 + Math.floor(n / 26)) : '') + String.fromCharCode(97 + n % 26); if (!d.wires.some(w => w.tag === s)) return s; } return ''; };
function wire(d, from, to, props) {
  if (from === to || d.wires.some(w => (w.from === from && w.to === to) || (w.from === to && w.to === from))) return null;
  const w = { tag: nextWire(d), lenM: null, size: '', sets: null, material: 'copper', ampacity: null, ...props, id: uid('w'), from, to }; d.wires.push(w); return w;
}

/** Builds a drawing from [tag, fed from, type, values, wire] rows. */
function build(name, rows) {
  const d = blank(name), ids = {};
  for (const [label, from, type, props, w] of rows) { const i = item(d, type, 0, 0, { ...props, tag: label }); ids[label] = i.id; if (from) wire(d, ids[from], i.id, { tag: '', ...w }); }
  return arrange(d);
}
const templates = {
  blank: { name: 'Blank drawing', make: () => blank() },
  industrial: { name: 'Industrial plant: 16 kV to 600 V, three transformers, four motors', make: () => build('Industrial plant', [
    ['Utility 16 kV', null, 'utility', { volts: 16000 }], ['F1', 'Utility 16 kV', 'fuse', {}], ['TX1', 'F1', 'transformer', { volts: 600, z: 2.5 }, { tag: 'a' }],
    ['Main', 'TX1', 'breaker', {}, { tag: 'b', lenM: 150 * FT }], ['Main switch 600 V', 'Main', 'bus', {}], ['Other loads', 'Main switch 600 V', 'load', { amps: 300 }],
    ['CB-C', 'Main switch 600 V', 'breaker', {}], ['Splitter', 'CB-C', 'bus', {}, { tag: 'c' }],
    ['CB-D', 'Splitter', 'breaker', {}], ['TX2', 'CB-D', 'transformer', { volts: 600, z: 2.5 }, { tag: 'd' }], ['CB-H', 'TX2', 'breaker', {}, { tag: 'e' }], ['Motor bus', 'CB-H', 'bus', {}, { tag: 'h', lenM: 120 * FT }],
    ['CB-M1', 'Motor bus', 'breaker', {}], ['M1', 'CB-M1', 'motor', { fla: 52, ocf: 3 }, { tag: 'i' }],
    ['CB-M2', 'Motor bus', 'breaker', {}], ['M2', 'CB-M2', 'motor', { fla: 27, ocf: 1.5, continuous: false }, { tag: 'j' }],
    ['CB-M3', 'Motor bus', 'breaker', {}], ['M3', 'CB-M3', 'motor', { fla: 62, duty: 1.4, ocf: 1.75, continuous: false }, { tag: 'k' }],
    ['CB-F', 'Splitter', 'breaker', {}], ['TX3', 'CB-F', 'transformer', { volts: 240, phase: 1, z: 2.5 }, { tag: 'f' }], ['240 V bus', 'TX3', 'bus', {}, { tag: 'g' }],
    ['CB-M4', '240 V bus', 'breaker', {}], ['M4', 'CB-M4', 'motor', { fla: 28 }, { tag: 'l' }], ['200 A panel', '240 V bus', 'panel', { rating: 200, amps: 200 }]]) },
  shop: { name: 'Shop: 600 V service with a 120/208 V panel', make: () => build('Small shop', [
    ['Utility 600 V', null, 'utility', { volts: 600, faultKA: 18 }], ['Main', 'Utility 600 V', 'fuse', { rating: 200 }], ['Splitter', 'Main', 'bus', { rating: 200 }],
    ['CB1', 'Splitter', 'breaker', {}], ['TX1', 'CB1', 'transformer', { volts: 208, kva: 45, z: 4 }, { lenM: 3 }], ['Panel A', 'TX1', 'panel', { rating: 125, amps: 70 }, { lenM: 6 }],
    ['CB2', 'Splitter', 'breaker', {}], ['Compressor', 'CB2', 'motor', { fla: 27 }, { lenM: 25 }], ['CB3', 'Splitter', 'breaker', {}], ['Unit heater', 'CB3', 'load', { kw: 20, pf: 1 }, { lenM: 30 }]]) },
  standby: { name: 'Standby generator and transfer', make: () => {
    const d = build('Standby power', [['Utility', null, 'utility', { volts: 208, faultKA: 22 }], ['Normal', 'Utility', 'breaker', { rating: 200 }], ['Emergency panel', 'Normal', 'bus', { rating: 225 }], ['Life safety', 'Emergency panel', 'load', { amps: 60 }], ['Jockey pump', 'Emergency panel', 'motor', { fla: 10.6 }]]);
    const bus = d.items.find(i => i.type === 'bus'), g = item(d, 'generator', bus.x + 190, 60, { tag: 'Generator', volts: 208, kva: 100 }), b = item(d, 'breaker', bus.x + 190, 178, { tag: 'Emergency', rating: 200, open: true });
    wire(d, g.id, b.id, { tag: '' }); wire(d, b.id, bus.id, { tag: '' }); return d; } }
};
/** Accepts a saved drawing only when every part is usable; unknown fields are dropped. */
function clean(raw) {
  if (!raw || typeof raw !== 'object') throw Error('This is not a one-line drawing.');
  if (Array.isArray(raw.nodes)) return fromDesigner(raw.nodes, raw);
  if (raw.schema !== 'ewb.one-line.v1' || !Array.isArray(raw.items) || !Array.isArray(raw.wires)) throw Error('This is not a one-line drawing.');
  if (raw.items.length > 500 || raw.wires.length > 1000) throw Error('The drawing is too large (500 items at most).');
  const d = { ...blank(String(raw.name || 'Imported drawing').slice(0, 120)), unit: raw.unit === 'm' ? 'm' : 'ft', motorFault: raw.motorFault === true }, ids = new Set();
  const value = (v, like) => typeof like === 'boolean' ? v === true : typeof v === 'string' ? v.slice(0, 80) : typeof v === 'number' && Number.isFinite(v) ? v : null;
  for (const i of raw.items) { if (!i || !Object.hasOwn(TYPES, i.type) || typeof i.id !== 'string' || ids.has(i.id)) throw Error('The drawing has equipment this app cannot read.'); ids.add(i.id);
    const o = { id: i.id, type: i.type, tag: String(i.tag || '').slice(0, 60), x: num(i.x) || 0, y: num(i.y) || 0, notes: String(i.notes || '').slice(0, 500) }; for (const [k, like] of Object.entries(TYPES[i.type].props)) o[k] = k in i ? value(i[k], like) : like; d.items.push(o); }
  for (const w of raw.wires) { if (!w || !ids.has(w.from) || !ids.has(w.to)) throw Error('The drawing has a wire with a missing end.'); wire(d, w.from, w.to, { tag: String(w.tag || '').slice(0, 30), lenM: pos(w.lenM), size: area(w.size) ? String(w.size) : '', sets: pos(w.sets), material: w.material === 'aluminum' ? 'aluminum' : 'copper', ampacity: pos(w.ampacity) }); }
  return d;
}
/** Projects exported from the enterprise System Designer. */
function fromDesigner(nodes) {
  const d = blank('Imported design'), ids = new Map(), wires = new Map(), map = { source: 'utility', transformer: 'transformer', bus: 'bus', motor: 'motor', load: 'load', protection: 'breaker' };
  if (nodes.length > 500) throw Error('The drawing is too large (500 items at most).');
  for (const n of nodes) { if (n.type === 'feeder') { wires.set(n.id, n); continue; } if (!map[n.type]) throw Error('The design has equipment this app cannot read.');
    const p = { tag: String(n.label || '').slice(0, 60) }; if (n.voltage) p.volts = pos(n.voltage); if (n.phase) p.phase = Number(n.phase) === 1 ? 1 : 3; if (n.kva) p.kva = pos(n.kva); if (n.z) p.z = pos(n.z); if (n.fault) p.faultKA = pos(n.fault) / 1000; if (n.amps) p[n.type === 'motor' ? 'fla' : 'amps'] = pos(n.amps); if (n.duty) p.duty = pos(n.duty); if (n.oc) p.ocf = pos(n.oc); if (n.type === 'motor') p.continuous = n.continuous === true;
    ids.set(n.id, item(d, map[n.type], 0, 0, p).id); }
  // A feeder that supplies several things becomes a wire to a bus.
  for (const [id, n] of wires) if (nodes.filter(x => x.parent === id).length !== 1) ids.set(id, item(d, 'bus', 0, 0, { tag: String(n.label || '').slice(0, 60) }).id);
  for (const n of nodes) { if (n.type === 'feeder' && !ids.has(n.id)) continue; let up = n.parent, len = n.type === 'feeder' ? pos(n.length) : null, sets = n.type === 'feeder' ? pos(n.runs) : null; while (up && !ids.has(up) && wires.has(up)) { const w = wires.get(up); len = (len || 0) + (pos(w.length) || 0) || null; sets = sets || pos(w.runs); up = w.parent; }
    if (up && ids.has(up)) wire(d, ids.get(up), ids.get(n.id), { tag: '', lenM: len ? len * FT : null, sets: sets > 1 ? sets : null }); }
  return arrange(d);
}
const api = { TYPES, FT, calculate, trace, arrange, blank, item, wire, build, clean, templates, tag, wireName, fmt: f, uid, nextTag, nextWire, sizes: m => calc.tables[m === 'aluminum' ? 'aluminum' : 'copper'].map(r => r[0]), num, pos };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBOneLine = api;
})(typeof globalThis === 'object' ? globalThis : this);
