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
const panels = typeof module === 'object' && module.exports ? require('./one-line-panels.js') : root.EWBPanels;
const splitter = typeof module === 'object' && module.exports ? require('./splitter-planner.js') : root.EWBSplitter; // welders, tap rules and groups on a splitter
const lighting = typeof module === 'object' && module.exports ? require('./lighting-control-math.js') : root.EWBLightingControl; // relay and dimming panels
const SQRT3 = Math.sqrt(3), FT = 0.3048;
const RATINGS = calc.tables.ratings;
const KVA3 = [3, 6, 9, 15, 30, 45, 75, 112.5, 150, 225, 300, 500, 750, 1000, 1500, 2000, 2500, 3000, 3750, 5000, 7500, 10000];
const KVA1 = [1, 1.5, 2, 3, 5, 7.5, 10, 15, 25, 37.5, 50, 75, 100, 167, 250, 333, 500];
const CMIL = { 14: 4110, 12: 6530, 10: 10380, 8: 16510, 6: 26240, 4: 41740, 3: 52620, 2: 66360, 1: 83690, '1/0': 105600, '2/0': 133100, '3/0': 167800, '4/0': 211600 };
const KOHM = { copper: 12.9, aluminum: 21.2 };
const area = size => { const [n, unit] = String(size).split(' '); return unit === 'kcmil' ? Number(n) * 1000 : CMIL[n]; };

// Phase overcurrent settings, in primary amps.
const RELAY = { curve: '', pickup: null, dial: null, inst: null, instB: null };
const TYPES = {
  utility: { name: 'Utility supply', prefix: 'UTIL', source: true, props: { volts: 600, phase: 3, faultKA: null, xr: 10, faultLG: null, vset: 100 } },
  generator: { name: 'Generator', prefix: 'GEN', source: true, props: { volts: 600, phase: 3, kva: 500, xd: 15, x2: null, x0: null, mode: 'swing', mw: null, mvar: null, vset: 100, ground: 'YG', kw: null, startKva: null, spare: 20, mark: '' } },
  transformer: { name: 'Transformer', prefix: 'TX', props: { volts: 208, phase: 3, kva: null, z: 4, xr: 3, ocf: 1.25, pair: '', spare: 0, vp: null, tap: 0, tapS: 0, conn: 'D-YG' } },
  bus: { name: 'Bus', prefix: 'BUS', bar: true, props: { rating: null } },
  switchgear: { name: 'Switchgear', prefix: 'SWGR', bar: true, box: true, props: { rating: null, kaic: null } },
  mcc: { name: 'Motor control centre (MCC)', prefix: 'MCC', bar: true, box: true, props: { rating: 600, kaic: null } },
  splitter: { name: 'Splitter', prefix: 'SPL', bar: true, props: { rating: null } },
  panel: { name: 'Panel', prefix: 'PNL', bar: true, props: { rating: 200, amps: null, pf: .95, method: 'circuits', area: null, spaces: null, maker: '', model: '', hz: 60, wires: '', mainType: '', mainA: null, kaic: null, sccr: null, neutralA: null, enclosure: '', feedThru: false, maxCircuits: null, tandem: '', accepts: '', busOrder: '', place: '', view: '', serial: '', feedPoles: '', shed: false } },
  breaker: { name: 'Breaker', prefix: 'CB', device: true, props: { rating: null, kaic: null, open: false, ...RELAY, shed: false } },
  recloser: { name: 'Recloser', prefix: 'RC', device: true, props: { rating: null, kaic: null, open: false, ...RELAY } },
  fuse: { name: 'Fused switch', prefix: 'FU', device: true, props: { rating: null, kaic: null, open: false, shed: false } },
  switch: { name: 'Switch (disconnect)', prefix: 'SW', device: true, props: { rating: null, open: false, kind: '' } },
  ats: { name: 'Transfer switch', prefix: 'ATS', device: true, props: { rating: null, position: 'normal', auto: 'auto', neut: '', wcr: null, serviceA: null, life: false } },
  starter: { name: 'Motor starter', prefix: 'MS', device: true, props: { rating: null, open: false, shed: false } },
  vfd: { name: 'Drive (VFD)', prefix: 'VFD', device: true, props: { rating: null } },
  line: { name: 'Overhead line', prefix: 'LINE', props: { r: null, xl: null, r0: null, x0: null, b: null, len: 1, per: 'km' } },
  motor: { name: 'Motor', prefix: 'M', end: true, props: { fla: null, hp: null, pf: .85, eff: .9, continuous: true, duty: 1.25, ocf: 2.5, lrc: 4, start: 6, sf: null, ambient: null, wireTemp: null, shed: false } },
  load: { name: 'Load', prefix: 'LD', end: true, props: { amps: null, kva: null, kw: null, pf: .9, phase: '', pair: '', cp: 100, kind: '', continuous: false, rated: null, cycle: '', shed: false } },
  capacitor: { name: 'Capacitor', prefix: 'CAP', end: true, props: { kvar: 50 } }
};
const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; };
const C = (re = 0, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im), mul = (a, k) => C(a.re * k, a.im * k), abs = a => Math.hypot(a.re, a.im);
const turn = (a, deg) => { const r = deg * Math.PI / 180; return C(a.re * Math.cos(r) - a.im * Math.sin(r), a.re * Math.sin(r) + a.im * Math.cos(r)); };
const split = (z, xr) => { const r = z / Math.hypot(1, xr); return C(r, r * xr); };
const PAIRS = ['AB', 'BC', 'CA'], SINGLE = ['A', 'B', 'C'], KEYS = [...PAIRS, ...SINGLE]; // between two phases, or one phase to neutral
const welder = i => i.type === 'load' && (i.kind === 'arc' || i.kind === 'resistance');
/** A meter base is a switch that is never opened, so every study and file already knows what to do with it. */
const meter = i => i.type === 'switch' && i.kind === 'meter';
/** A lighting control panel set up relay by relay. One read from a file that only holds its amps stays an ordinary load. */
const lcp = i => !!lighting && i.type === 'load' && i.kind === 'lcp' && !!i.lcp;
/** A welder's load is its rated current times the duty cycle factor. Kept in amps, so every study and file sees the same load. */
function syncLoad(i) {
  if (lcp(i)) { const p = lighting.clean(i.lcp); if (!p) { delete i.lcp; return i; } const { amps, pf, continuous } = lighting.load(p); return Object.assign(i, { lcp: p, amps, kva: null, kw: null, pf, continuous, cp: 100, phase: '', pair: '' }); }
  if (!welder(i) || !splitter) return i; const table = splitter.DUTY[i.kind]; if (!Object.hasOwn(table, String(i.cycle))) i.cycle = i.kind === 'arc' ? '60' : '30';
  if (!pos(i.rated)) i.rated = pos(i.amps); i.amps = pos(i.rated) ? Math.round(i.rated * table[i.cycle] * 1000) / 1000 : null; i.kva = i.kw = null; i.continuous = false; return i;
}
const zero = () => ({ s3: C(), AB: C(), BC: C(), CA: C(), A: C(), B: C(), C: C() });
const total = s => KEYS.reduce((t, k) => add(t, s[k]), s.s3);

/** Line currents of a three-phase point, from balanced power plus power taken between phase pairs. */
function lines(s, v) {
  const conj = a => C(a.re, -a.im), balanced = mul(conj(s.s3), 1 / (SQRT3 * v));
  // Current through each pair, measured from phase A to neutral at 0 degrees.
  const [ab, bc, ca] = [30, -90, 150].map((deg, i) => turn(mul(conj(s[PAIRS[i]]), 1 / v), deg));
  const neg = a => mul(a, -1), [an, bn, cn] = [0, -120, 120].map((deg, i) => turn(mul(conj(s[SINGLE[i]]), SQRT3 / v), deg));
  return [add(add(add(balanced, ab), neg(ca)), an), add(add(add(turn(balanced, -120), bc), neg(ab)), bn), add(add(add(turn(balanced, 120), ca), neg(bc)), cn)].map(abs);
}

/** Whole line in ohms, whatever way its values were entered. */
const lineOhms = i => { const k = i.per === 'total' ? 1 : pos(i.len) || 0; return { r: (num(i.r) || 0) * k, x: (num(i.xl) || 0) * k, r0: (num(i.r0) ?? (num(i.r) || 0) * 3) * k, x0: (num(i.x0) ?? (num(i.xl) || 0) * 3) * k, b: (num(i.b) || 0) * k }; };
/** Resistance and reactance of a wire run in ohms per phase, or null without a length and size. */
function wireOhms(w, size, sets) { const m = pos(w.lenM), cm = area(size), feet = m / FT; return m && cm ? C((KOHM[w.material === 'aluminum' ? 'aluminum' : 'copper']) * feet / (cm * sets), .00005 * feet / sets) : null; }
/** A transfer switch joins one of its two incoming wires to its load: the first one drawn is normal, the second emergency. */
/** Fed through a transfer switch that is on its second supply. */
function onStandby(d, id, seen = new Set()) { if (seen.has(id)) return false; seen.add(id); return d.wires.some(w => w.to === id && (d.items.find(i => i.id === w.from)?.type === 'ats' && d.items.find(i => i.id === w.from).position === 'emergency' || onStandby(d, w.from, seen))); }
/** Equipment marked as locked out on generator power drops off while it is fed that way. */
const held = (d, i) => i.shed === true && onStandby(d, i.id);
function blocked(d, i, w) { if (w.to === i.id && held(d, i)) return true; if (i.type !== 'ats' || w.to !== i.id) return false; const n = d.wires.filter(q => q.to === i.id).indexOf(w); return n !== (i.position === 'emergency' ? 1 : i.position === 'off' ? -1 : 0); }

/** Which wires and equipment are live, and from where. Wires may be drawn in either direction. */
function trace(d) {
  const by = new Map(d.items.map(i => [i.id, i])), near = new Map(d.items.map(i => [i.id, []])), issues = [];
  for (const w of d.wires) if (by.has(w.from) && by.has(w.to) && w.from !== w.to) { near.get(w.from).push([w, w.to]); near.get(w.to).push([w, w.from]); }
  const shut = w => blocked(d, by.get(w.to), w); let looped = false;
  const node = new Map(), used = new Set(), order = [];
  const queue = d.items.filter(i => TYPES[i.type].source).map(i => ({ item: i, parent: null, wire: null, depth: 0, rootId: i.id }));
  queue.forEach(n => node.set(n.item.id, n));
  while (queue.length) {
    const n = queue.shift(); order.push(n); n.kids = [];
    if (n.item.open === true || TYPES[n.item.type].end) continue;
    for (const [w, other] of near.get(n.item.id)) {
      if (used.has(w.id) || shut(w)) continue;
      const seen = node.get(other);
      if (seen) {
        // An open device touched from its other side is not a second supply.
        if (seen.item.open === true) continue;
        used.add(w.id); if (!looped) issues.push({ level: 'info', id: other, text: tag(by.get(other)) + ' has more than one closed path to a supply. Currents, voltages and faults come from the load flow study; automatic sizes are left out.' }); looped = true;
        continue;
      }
      used.add(w.id); const child = { item: by.get(other), parent: n, wire: w, depth: n.depth + 1, rootId: n.rootId }; node.set(other, child); n.kids.push(child); queue.push(child);
    }
  }
  return { by, near, node, order, issues, looped };
}
const tag = i => i.tag || TYPES[i.type].name;

function motorAmps(i, v, p) {
  const fla = pos(i.fla); if (fla) return { a: fla, estimated: false };
  const hp = pos(i.hp); if (!hp) return null;
  return { a: hp * 746 / ((p === 3 ? SQRT3 : 1) * v * (pos(i.pf) || .85) * (pos(i.eff) || .9)), estimated: true };
}
const nextUp = (list, v) => list.find(x => x + 1e-9 >= v) ?? null;

/** `guard` holds small wire to its Rule 14-104(2) breaker size: the amps given, or the device when a number is passed. Motor circuits are sized without it. */
function conductor(amps, material, sets, guard, factor) {
  const table = calc.tables[material === 'aluminum' ? 'aluminum' : 'copper'], k = Math.min(1, pos(factor) || 1), top = table[table.length - 1][1] * k;
  const n = pos(sets) || Math.max(1, Math.ceil(amps / top - 1e-9)), small = panels.SMALL[material === 'aluminum' ? 'aluminum' : 'copper'], row = table.find(r => r[1] * k + 1e-9 >= amps / n && !(guard && small[r[0]] < (typeof guard === 'number' ? guard : amps / n) - 1e-9));
  return row ? { size: row[0], sets: n, ampacity: row[1] * k * n } : null;
}

/** Ways a panel can be fed from a supply, as breaker poles. A panel on fewer poles than its supply needs a real 120 V leg, so only 120/240 V and 120/208 V allow it. */
function poleChoices(v, p) { const L = panels.layout(v, p); return L.np === 3 && Math.abs(v - 208) < 5 ? [3, 2, 1] : L.np === 2 && L.ln >= 110 && L.ln <= 140 ? [2, 1] : [L.np]; }
/** Voltage and phases left after a panel is fed with fewer poles. `k` turns the supply impedance into the loop those poles see. */
function fedBy(v, p, poles) {
  const L = panels.layout(v, p), n = Number(poles); if (!n || n >= L.np || !poleChoices(v, p).includes(n)) return { v, p, k: 1, poles: L.np, less: false };
  // Two legs of a wye: line to line through both. One leg of a wye: one phase. One leg of a 120/240 V winding can see about 1.5 times the line-to-line fault at the transformer, hence 1/3.
  return n === 2 ? { v, p: 1, k: 2, poles: 2, less: true } : { v: L.ln, p: 1, k: p === 3 ? 1 : 1 / 3, poles: 1, less: true };
}
/** Follows devices from a breaker to the equipment they feed. Null when it splits or ends. */
function feederEnd(t, b, from) { let at = b, was = from; for (let n = 0; n < LIMIT; n++) { const next = t.near.get(at.id).filter(([w, o]) => o !== was && !(at.type === 'ats' && w.to === at.id)); if (next.length !== 1) return null; was = at.id; at = t.by.get(next[0][1]); if (!TYPES[at.type].device) return at; } return null; }
/** Voltage and phases at any item, from its supply down, with panels on fewer poles counted. */
function supplyAt(t, id) {
  const chain = []; for (let n = t.node.get(id); n; n = n.parent) chain.unshift(n); if (!chain.length || !TYPES[chain[0].item.type].source) return { v: 208, p: 3, known: false }; let v = 208, p = 3;
  for (const n of chain) { const i = n.item; if (TYPES[i.type].source) { v = pos(i.volts) || 600; p = Number(i.phase) === 1 ? 1 : 3; } else if (n.parent?.item.type === 'transformer') { const x = n.parent.item; v = pos(x.volts) || v; p = Number(x.phase) === 1 || p === 1 ? 1 : 3; } if (i.type === 'panel') ({ v, p } = fedBy(v, p, i.feedPoles)); }
  return { v, p, known: true };
}
/**
 * Every breaker fed straight from a panel is one physical breaker in that panel, whatever it feeds: a panel, a transformer, a motor or a load.
 * It gets one schedule row that holds its spaces. The breaker on the drawing keeps its rating and what is below it keeps the load, so nothing is counted twice.
 */
function syncPanelFeeders(d) {
  const by = new Map(d.items.map(i => [i.id, i])), t = trace({ ...d, items: d.items.map(i => ({ ...i, open: false })) }), feeds = new Map(); t.by = by;
  for (const b of d.items.filter(i => i.type === 'breaker')) {
    const n = t.node.get(b.id); if (t.near.get(b.id)?.length !== 2) continue;
    // Supply tracing takes priority over drawing direction, including open devices.
    const incoming = d.wires.filter(w => w.to === b.id), source = n?.parent?.item.id || (incoming.length === 1 ? incoming[0].from : null), a = by.get(source); if (a?.type !== 'panel') continue;
    const z = feederEnd(t, b, a.id); if (z && z !== a && !TYPES[z.type].source) feeds.set(b.id, { a, z, b });
  }
  for (const a of d.items.filter(i => i.type === 'panel')) {
    const seen = new Set();
    for (const c of [...(a.circuits || [])]) if (c.feeder) {
      if (feeds.get(c.feeder)?.a !== a || seen.has(c.feeder)) panels.remove(a, c); else seen.add(c.feeder);
    }
  }
  for (const { a, z, b } of feeds.values()) {
    const { v, p } = supplyAt(t, a.id), np = panels.layout(v, p).np, poles = z.type === 'panel' ? fedBy(v, p, z.feedPoles).poles : np === 3 && ['transformer', 'load'].includes(z.type) && Number(z.phase) === 1 ? 2 : np;
    let c = a.circuits?.find(q => q.feeder === b.id);
    const props = { feeder: b.id, name: ('Feed ' + tag(z)).slice(0, 60), kind: 'other', poles, qty: 0, each: 0, unit: 'A', cont: false, demand: 100, breaker: pos(b.rating), kaic: pos(b.kaic) };
    if (!c) c = panels.add(a, 'other', v, p, wireOhms, props);
    else { const oldPoles = c.poles; Object.assign(c, props); if (oldPoles !== poles) panels.replace(a, c, v, p, wireOhms); }
    // Preserve the user's slot choice. An unplaced feeder is a visible warning, not a hidden load.
    if (!c.slot || (pos(a.spaces) && panels.slotsOf(c.slot, poles).some(s => s > a.spaces))) panels.replace(a, c, v, p, wireOhms);
  }
  return d;
}
/**
 * Adds a feeder breaker to a panel with a new panel, or a transformer and its panel, below it.
 * o: { to: 'panel' | 'transformer', poles, slot, rating, breaker, spaces, name, mainType, mainA, volts, phase, x, y }. Throws, and changes nothing, when the breaker has no room.
 */
function addFeeder(d, a, o = {}) {
  const was = JSON.stringify([d.items, d.wires]), x = num(o.x) ?? a.x, y = num(o.y) ?? a.y + 104, back = why => { const [items, wires] = JSON.parse(was); d.items.splice(0, d.items.length, ...items); d.wires.splice(0, d.wires.length, ...wires); throw Error(why); };
  if (d.items.length + (o.to === 'transformer' ? 4 : 2) > LIMIT) throw Error('A drawing holds ' + LIMIT + ' items at most.');
  const b = item(d, 'breaker', x, y, { rating: pos(o.breaker) }); wire(d, a.id, b.id, { tag: '' }); let last = b, tx = null;
  if (o.to === 'transformer') { tx = item(d, 'transformer', x, y + 104, { volts: pos(o.volts) || 208, phase: Number(o.phase) === 1 ? 1 : 3, conn: 'D-YG', z: 4, spare: 25 }); wire(d, b.id, tx.id, { tag: '' }); last = item(d, 'breaker', x, y + 208); wire(d, tx.id, last.id, { tag: '' }); }
  const z = item(d, 'panel', x, last.y + 104, { rating: pos(o.rating) || 100, spaces: pos(o.spaces) || 24, feedPoles: tx ? '' : String(o.poles || ''), mainType: o.mainType || '', mainA: o.mainType === 'breaker' ? pos(o.mainA) || pos(o.rating) || 100 : null }); if (o.name) z.tag = String(o.name).slice(0, 60); wire(d, last.id, z.id, { tag: '' });
  syncPanelFeeders(d); const c = a.circuits?.find(q => q.feeder === b.id), tr = trace(d), { v, p } = supplyAt(tr, a.id);
  if (!c?.slot || (pos(a.spaces) && panels.slotsOf(c.slot, c.poles).some(s => s > a.spaces))) back('There is no room. A ' + (c?.poles || 1) + '-pole breaker needs ' + (c?.poles > 1 ? c.poles + ' free spaces one above the other.' : 'a free space.'));
  if (o.slot && c.slot !== o.slot) { const why = panels.move(a, c, o.slot, v, p); if (why) back(why); }
  return { breaker: b, panel: z, transformer: tx, circuit: c };
}

function calculate(d) {
  const t = trace(d), issues = t.issues, out = { items: {}, wires: {}, issues, looped: t.looped }, R = id => out.items[id];
  const issue = (level, id, text) => issues.push({ level, id, text });
  const pairLoad = { AB: 0, BC: 0, CA: 0 };
  const last = n => { while (TYPES[n.item.type].device && n.item.type !== 'vfd' && n.kids.length === 1) n = n.kids[0]; return n.item; };
  /** Phase that a feeder breaker lands on in the panel it sits in. */
  const landing = n => { let q = n, c = null; while (q.parent && !c) { if (q.parent.item.type === 'panel') { c = q.parent.item.circuits?.find(z => z.feeder === q.item.id); break; } if (!TYPES[q.parent.item.type].device) break; q = q.parent; } const u = q.parent && R(q.parent.item.id); return c?.slot && u ? panels.slotsOf(c.slot, c.poles).map(s => panels.phaseAt(s, panels.wired(q.parent.item, u.v, u.p))) : null; };
  // Down: voltage and phases.
  for (const n of t.order) {
    const i = n.item, up = n.parent && R(n.parent.item.id), r = R(i.id) || (out.items[i.id] = {});
    r.live = true;
    if (TYPES[i.type].source) { r.v = pos(i.volts); r.p = Number(i.phase) === 1 ? 1 : 3; r.pair = 'AB'; if (!r.v) { issue('bad', i.id, tag(i) + ' needs a voltage.'); r.v = 600; } continue; }
    r.v = up.outV ?? up.v; r.p = up.outP ?? up.p; r.pair = up.outPair ?? up.pair; r.legs = up.outV ? null : up.legs || null;
    const end = i.type === 'panel' ? i : TYPES[i.type].device ? last(n) : null, less = end?.type === 'panel' && end.feedPoles ? fedBy(r.v, r.p, end.feedPoles) : null;
    if (less?.less) {
      const at = landing(n) || (less.poles === 2 ? [0, 1] : [0]); Object.assign(r, { fed: less.poles, zk: less.k, from: { v: r.v, p: r.p } });
      if (r.p === 3) { r.legs = at.map(k => SINGLE[k]); r.pair = less.poles === 1 ? r.legs[0] : PAIRS.find(k => k.includes(r.legs[0]) && k.includes(r.legs[1])) || 'AB'; } r.v = less.v; r.p = less.p;
    } else if (up.fed) { r.fed = up.fed; r.from = up.from; } if (up.outV) r.fed = r.from = undefined;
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
    r.motors = []; r.other = 0; r.lean = 0; r.cont = 0; r.feedsTransformer = false;
    for (const k of n.kids) {
      const c = R(k.item.id), from = c.up || c.s; s.s3 = add(s.s3, from.s3); r.cont += c.cont; if (k.item.type !== 'transformer' && r.p === 1) r.lean += c.lean + (c.zk && c.v < r.v * .75 ? abs(total(c.s)) * (1 / c.v - 1 / r.v) : 0) /* one leg of two */; for (const p of KEYS) s[p] = add(s[p], from[p]);
      r.motors.push(...(k.item.type === 'transformer' ? [] : c.motors)); r.other += k.item.type === 'transformer' ? 1 : c.other;
    }
    const take = (a, pf, lead) => {
      const v = r.v, kva = (r.p === 3 ? SQRT3 : 1) * v * a, q = Math.sqrt(Math.max(0, 1 - pf * pf)) * (lead ? -1 : 1), p = C(kva * pf, kva * q);
      if (r.p === 3) s.s3 = add(s.s3, p); else s[r.pair] = add(s[r.pair], p); own = a;
    };
    const pf = Math.min(1, pos(i.pf) || .9);
    if (i.type === 'motor') {
      const m = motorAmps(i, r.v, r.p); if (m) { take(m.a, pf); r.estimatedFla = m.estimated; r.motors.push({ item: i, a: m.a }); } else issue('warn', i.id, tag(i) + ' needs its full load amps (or horsepower).');
    } else if (i.type === 'panel' && i.circuits?.length) {
      const w = r.panel = panels.work(i, r.v, r.p, wireOhms), q = Math.sqrt(Math.max(0, 1 - (w.pf || 1) ** 2)), part = va => C(va * (w.pf || 1), va * q);
      if (r.p === 3) { s.s3 = add(s.s3, part(w.s3)); PAIRS.forEach((k, n) => { s[k] = add(s[k], part(w.pairs[n])); }); SINGLE.forEach((k, n) => { s[k] = add(s[k], part(w.single[n])); }); }
      else { if (r.legs && w.np === 2) { r.legs.forEach((k, n) => { s[k] = add(s[k], part(w.single[n])); }); s[r.pair] = add(s[r.pair], part(w.pairs[0])); } else s[r.pair] = add(s[r.pair], part(w.va)); if (w.np === 2) r.lean += Math.max(0, w.top - w.va / r.v); } // the heavier leg sets the wire
      own = w.top; r.other += 1; if (w.continuous) r.cont += w.va;
      if (i.circuits.every(c => c.feeder) && pos(i.amps)) take(pos(i.amps), pf);
      for (const t of w.notes) issue('warn', i.id, tag(i) + ': ' + t); for (const row of w.rows) for (const t of row.notes) issue('warn', i.id, tag(i) + ', ' + row.c.name + ': ' + t); for (const q of w.checks) if (q.level !== 'info' && !/^The busiest phase carries .* A bus\.$/.test(q.text)) issue(q.level, i.id, tag(i) + (q.name ? ', ' + q.name : '') + ': ' + q.text);
      if (w.unbalance > 20 && w.rows.length > 2 && w.np > 1 && w.va > 2000) issue('info', i.id, tag(i) + ': the busiest phase is ' + Math.round(w.unbalance) + '% above average. Balance phases evens it out.');
      if (pos(i.rating) && w.continuous && w.top <= pos(i.rating) && w.top > .8 * pos(i.rating)) issue('warn', i.id, tag(i) + ' carries ' + f(w.top) + ' A, treated as continuous. That is over 80% of its ' + f(pos(i.rating)) + ' A rating. Check Rule 8-104 and the equipment marking.');
    } else if (i.type === 'load' || i.type === 'panel') {
      const a = pos(i.amps) || (pos(i.kva) || pos(i.kw) ? (pos(i.kva) || pos(i.kw) / pf) * 1000 / ((r.p === 3 ? SQRT3 : 1) * r.v) : null);
      if (a) { take(a, pf); r.other += 1; if (i.continuous === true) r.cont += (r.p === 3 ? SQRT3 : 1) * r.v * a; } else if (i.type === 'load') issue('warn', i.id, tag(i) + (lcp(i) ? ' has no lights entered yet. Open its relays and switches.' : ' needs its amps, kVA or kW.'));
      if (lcp(i)) {
        const w = r.lighting = lighting.calculate(i.lcp), s = w.supply; if (s.p !== r.p || Math.abs(s.v - r.v) > .1 * s.v) issue('bad', i.id, tag(i) + ' is set up for ' + s.name + ' but is fed ' + f(r.v) + ' V, ' + (r.p === 3 ? '3-phase' : 'single-phase') + '. Its amps are wrong until these match.');
        for (const c of w.checks) if (c.level !== 'info') issue(c.level, i.id, tag(i) + ': ' + c.text);
      }
    } else if (i.type === 'capacitor' && pos(i.kvar)) take(pos(i.kvar) * 1000 / ((r.p === 3 ? SQRT3 : 1) * r.v), 0, true);
    r.s = s; const sum = total(s); r.kva = abs(sum) / 1000; r.kw = sum.re / 1000; r.pf = r.kva ? r.kw / r.kva : null;
    const current = (v, p) => p === 3 ? lines(s, v) : [abs(sum) / v + r.lean];
    r.phases = current(r.v, r.p); r.amps = Math.max(...r.phases);
    if (i.type === 'transformer') {
      // Seen from a delta primary, a load on one secondary phase is a load between two primary phases.
      const up = zero(), delta = r.outP === 3 && String(i.conn || 'D-YG').startsWith('D-Y'); up.s3 = s.s3; for (const p of PAIRS) up[p] = s[p]; SINGLE.forEach((k, n) => { const to = delta ? PAIRS[n] : k; up[to] = add(up[to], s[k]); }); r.up = up; r.phases = r.p === 3 ? lines(up, r.v) : [abs(sum) / r.v]; r.amps = Math.max(...r.phases);
      r.outPhases = current(r.outV, r.outP); r.outAmps = Math.max(...r.outPhases);
      // A three-phase bank is limited by its most loaded phase.
      r.needKva = r.outP === 3 ? SQRT3 * r.outV * r.outAmps / 1000 : r.outV * r.outAmps / 1000; r.planKva = r.needKva; r.spareKva = r.needKva * (1 + Math.max(0, num(i.spare) || 0) / 100);
      // Nothing entered below yet: plan on 80 % of the first panel or bus it feeds.
      if (!r.needKva) { let k = n; while (k.kids.length === 1 && !TYPES[k.item.type].bar) k = k.kids[0]; const a = TYPES[k.item.type].bar && k.item !== i && pos(k.item.rating); if (a && !pos(i.kva)) { r.planKva = r.spareKva = (r.outP === 3 ? SQRT3 : 1) * r.outV * a * .8 / 1000; r.guessed = { bar: tag(k.item), amps: a }; issue('info', i.id, tag(i) + ' has no load below it yet, so it is sized from 80% of the ' + f(a) + ' A rating of ' + tag(k.item) + '.'); } }
      r.suggestedKva = r.spareKva ? nextUp(r.outP === 3 ? KVA3 : KVA1, r.spareKva) : null; r.sizes = (r.outP === 3 ? KVA3 : KVA1); r.sized = !pos(i.kva); r.rating = pos(i.kva) || r.suggestedKva;
      if (r.rating) {
        r.fullPrimary = r.rating * 1000 / ((r.outP === 3 ? SQRT3 : 1) * r.vp); r.fullSecondary = r.rating * 1000 / ((r.outP === 3 ? SQRT3 : 1) * r.outV); r.loading = r.needKva / r.rating * 100;
        if (r.loading > 100.05) issue('bad', i.id, tag(i) + ' is overloaded: ' + f(r.needKva) + ' kVA on ' + f(r.rating) + ' kVA. Next size: ' + (r.suggestedKva ?? 'none listed') + ' kVA.');
      }
      if (!pos(i.z)) issue('warn', i.id, tag(i) + ' has no impedance (%Z), so faults past it are left out.');
    }
    if (own === null && !n.kids.length && TYPES[i.type].bar !== true && !TYPES[i.type].end && !TYPES[i.type].source && i.open !== true && t.near.get(i.id).length < 2) issue('info', i.id, tag(i) + ' feeds nothing yet.');
  }
  // Sizes: a wire or device is set by the equipment on its load side, or by a transformer right above it.
  const device = n => TYPES[n.item.type].device;
  const below = n => { while (device(n) && n.item.type !== 'vfd' && n.kids.length === 1) n = n.kids[0]; return n; };
  /** Everything a wire ends up feeding, past every switch and breaker. One switch can feed two panels. */
  const ends = n => device(n) && n.item.type !== 'vfd' && n.kids.length ? n.kids.flatMap(ends) : [n];
  const above = n => { let p = n.parent; while (p && p.item.type === 'switch') p = p.parent; return p; };
  const high = v => v > 750;
  /** What protects a wire: the nearest breaker or fuse on its supply side, past switches, meter bases and transfer switches.
   * After a transfer switch either supply can feed the wire, so the larger of the two counts, whichever side is on now.
   * With none, `source` is the supply the wire comes straight from. */
  function guardOver(id, seen = new Set()) {
    const i = t.by.get(id); if (!i || seen.has(id)) return {}; seen.add(id);
    if (TYPES[i.type].source) return { source: i };
    if (['breaker', 'fuse'].includes(i.type)) { const rate = pos(i.rating) || (t.node.has(id) ? basis(t.node.get(id))?.ocpd : null); return rate ? { item: i, rate } : {}; }
    if (i.type !== 'switch' && i.type !== 'ats') return {};
    const live = t.node.get(id)?.parent?.item.id, ups = i.type === 'ats' ? d.wires.filter(w => w.to === id).map(w => w.from) : [live ?? d.wires.find(w => w.to === id)?.from];
    const all = ups.map(u => guardOver(u, seen)); if (i.type === 'ats' && pos(i.serviceA)) all.push({ item: i, rate: pos(i.serviceA) });
    return all.filter(g => g.rate).sort((a, b) => b.rate - a.rate)[0] || all.find(g => g.source) || {};
  }
  /** The first breaker or fuse a supply's own wire runs to, or the main breaker in its panel. Only a rating that was entered counts.
   * Where a switch or meter base feeds several, nothing limits the wire ahead to one of them, so they add up. */
  function firstGuard(n) {
    if (['switch', 'ats'].includes(n.item.type) && !pos(n.item.serviceA) && n.kids.length > 1) { const all = n.kids.map(k => firstGuard(k) || { rate: R(k.item.id).amps || 0, name: f(R(k.item.id).amps || 0) + ' A of load at ' + tag(k.item), bare: true }); return all.every(g => g.bare) ? null : { several: true, rate: all.reduce((a, g) => a + g.rate, 0), name: all.map(g => g.name).join(' + ') }; }
    if (['switch', 'ats'].includes(n.item.type) && !pos(n.item.serviceA) && n.kids.length === 1) return firstGuard(n.kids[0]);
    const i = n.item;
    const rate = i.type === 'ats' ? pos(i.serviceA) : ['breaker', 'fuse'].includes(i.type) ? pos(i.rating) : i.type === 'panel' && i.mainType === 'breaker' ? pos(i.mainA) : null; return rate ? { item: i, rate, name: f(rate) + ' A of ' + tag(i) } : null;
  }
  /** A main or feeder breaker does not exceed the rating of the panel or bus it protects. */
  function basis(n) {
    const b = rawBasis(n), end = below(n).item, max = TYPES[end.type].bar && pos(end.rating); if (!b?.ocpd || !max || b.ocpd <= max || b.need > max * 1.25 + .05) return b;
    const load = R(end.id).amps || 0; const cap = RATINGS.reduce((a, v) => v <= max ? v : a, null); return cap && cap >= load ? { ...b, ocpd: cap, ocpdWhy: 'held to the ' + f(max) + ' A rating of ' + tag(end) + '. ' + b.ocpdWhy[0].toUpperCase() + b.ocpdWhy.slice(1) } : b;
  }
  function rawBasis(n) {
    if (t.looped) return null;
    const end = below(n), r = R(end.item.id), i = end.item, up = above(n), motor = r.motors;
    if (i.type === 'transformer' && r.fullPrimary) {
      const k = r.outP, one = calc.calculate('transformer', { kva: r.rating, primaryVoltage: r.vp, secondaryVoltage: r.outV, phases: k, primaryOcpdFactor: pos(i.ocf) || 1.25 });
      return { need: r.fullPrimary * 1.25, why: '125% of ' + tag(i) + ' rated primary current (' + f(r.fullPrimary) + ' A)', ocpd: one.primaryOcpdStandardA, ocpdWhy: Math.round((pos(i.ocf) || 1.25) * 100) + '% of rated primary current, standard size at or below', ...(high(r.vp) && highPrimary(end, r)) };
    }
    if (up && up.item.type === 'transformer' && R(up.item.id).fullSecondary) {
      const u = R(up.item.id), one = calc.calculate('transformer', { kva: u.rating, primaryVoltage: u.vp, secondaryVoltage: u.outV, phases: u.outP });
      return { need: u.fullSecondary * 1.25, why: '125% of ' + tag(up.item) + ' rated secondary current (' + f(u.fullSecondary) + ' A)', ocpd: high(u.outV) ? null : one.secondaryOcpdStandardA, ocpdWhy: high(u.outV) ? 'Above 750 V, so size it from Rule 26-250' : '125% of rated secondary current, standard size at or below' + (group(end) ? '. The motor group alone allows up to ' + group(end).feederOcpdStandardMaximumA + ' A' : '') };
    }
    if (welder(i) && splitter && pos(i.rated) && !high(r.v)) {
      const w = end.wire, e = splitter.equipment({ type: 'welder', name: tag(i), amps: pos(i.rated), kind: i.kind, dutyCycle: i.cycle, branch: w?.size && !(pos(w.sets) > 1) ? w.size : '' }, 0, { volts: r.v, phases: r.p, metal: w?.material === 'aluminum' ? 'aluminum' : 'copper', factor: Math.min(1, pos(w?.factor) || 1), allowUnlistedProtection: true });
      return { need: e.need, why: f(pos(i.rated)) + ' A rated × duty cycle', ocpd: e.max, unlistedProtection: e.unlistedProtection === true, ocpdWhy: e.unlistedProtection ? e.why : e.why + ', standard size at or below' };
    }
    const mix = i.type === 'splitter' && tapGroup(end);
    if (mix) return { mix, need: mix.supply, why: 'splitter load: ' + mix.parts.map(p => p[0].toLowerCase() + ' ' + f(p[1]) + ' A').join(' + '), ocpd: mix.main, ocpdWhy: mix.ceiling ? 'up to ' + mix.ceiling + ' A is allowed: the largest motor or welder device plus the other loads' : 'next standard size at or above the load and the largest tap' };
    if (i.type === 'motor' && motor.length) {
      const duty = pos(i.duty) || 1.25, one = calc.calculate('motor', { flc: motor[0].a, conductorFactor: duty, ocpdFactor: pos(i.ocf) || 2.5 });
      return { need: motor[0].a * duty, why: f(motor[0].a) + ' A × ' + duty, ocpd: high(r.v) ? null : one.branchOcpdStandardA, ocpdWhy: high(r.v) ? 'Above 750 V, so its relay settings protect it' : Math.round((pos(i.ocf) || 2.5) * 100) + '% of motor amps, standard size at or below' };
    }
    const one = group(end);
    if (one) {
      return { need: one.splitterSupplyAmpacityA, why: 'motor group: 125% of the largest continuous motor plus the others', ocpd: one.feederOcpdStandardMaximumA, ocpdWhy: 'largest motor branch device plus the other motor amps, standard size at or below' };
    }
    const several = feederOf(end);
    const largest = Math.max(0, ...motor.map(m => m.a)), cont = r.kva ? r.amps * Math.min(1, r.cont / 1000 / r.kva) * .25 : 0, need = Math.max(r.amps + largest * .25 + cont, 0);
    if (!need) return null;
    // Whatever feeds a transformer's breaker is at least as large as that breaker.
    const under = []; const look = q => { for (const k of q.kids) if (device(k)) { if (below(k).item.type === 'transformer') under.push([k, basis(k)]); } else if (TYPES[k.item.type].bar) look(k); }; look(end); const big = under.filter(q => q[1]?.ocpd).sort((a, b) => b[1].ocpd - a[1].ocpd)[0];
    if (several && !high(r.v)) { const load = nextUp(RATINGS, need), least = Math.max(load || 0, big?.[1].ocpd || 0) || null; return { need: Math.max(need, several.need), why: several.why, ocpd: least, ocpdWhy: 'next standard size at or above the ' + f(need) + ' A load' + (big && big[1].ocpd > (load || 0) ? ', and not smaller than ' + tag(big[0].item) + ' below it' : '') }; }
    if (big && !high(r.v) && big[1].ocpd > nextUp(RATINGS, need)) return { big: true, need: Math.max(need, big[1].need), why: 'at least what ' + tag(big[0].item) + ' needs, because it feeds that breaker', ocpd: big[1].ocpd, ocpdWhy: 'the load alone is ' + f(need) + ' A, but it should not be smaller than ' + tag(big[0].item) + ' below it' };
    return { need, why: cont ? 'load current with the continuous load at 125%' + (largest ? ', plus 25% of the largest motor' : '') : largest ? 'load current plus 25% of the largest motor' : 'load current as entered. Mark a load as continuous to add 25%', ocpd: high(r.v) ? null : nextUp(RATINGS, need), ocpdWhy: 'next standard size at or above the load' };
  }
  /** Over 750 V, Rule 26-250 limits a fuse to 150% (next size up allowed) and a breaker to 300%. A breaker there follows a relay, so its setting is not picked. */
  function highPrimary(n, r) {
    let q = n.parent; while (q && q.item.type === 'switch') q = q.parent; const type = q?.item.type, p = calc.transformerProtection({ kva: r.rating, primaryVoltage: r.vp, secondaryVoltage: r.outV, phases: r.outP, device: type === 'fuse' ? 'fuse' : 'breaker' });
    return type === 'fuse' ? { ocpd: p.maximumA, ocpdWhy: '150% of rated primary current is ' + f(p.primaryLimitA) + ' A; the next standard size up is allowed over 750 V (Rule 26-250). Confirm the fuse with the utility and the maker’s curves' }
      : { ocpd: null, ocpdWhy: 'Above 750 V, a breaker may be set up to 300% of rated primary current, ' + f(p.primaryLimitA) + ' A (Rule 26-250). Its relay settings decide' };
  }
  /** A feeder with nothing but transformers on it: Rule 26-256(1)(b) adds their rated primary currents plus 25% of the largest. Different phases are added as plain amps, which is on the safe side. */
  function feederOf(n) {
    const list = []; let other = false; const look = q => { for (const k of q.kids) { const e = below(k); if (e.item.type === 'transformer') list.push(R(e.item.id).fullPrimary || 0); else if (TYPES[e.item.type].bar && e.item.type !== 'panel') look(e); else other = true; } }; if (!TYPES[n.item.type].bar) return null; look(n);
    if (other || list.length < 2 || list.some(a => !a)) return null; const sum = list.reduce((a, b) => a + b, 0), most = Math.max(...list);
    return { need: sum + most * .25, why: 'rated primary currents of the ' + list.length + ' transformers (' + f(sum) + ' A) plus 25% of the largest' };
  }
  /** Everything tapped from a splitter, sized together by the splitter engine. Null when it cannot be, and the plain load sum is used. */
  const mixes = new Map();
  function tapGroup(n) {
    if (mixes.has(n)) return mixes.get(n); mixes.set(n, null); const v = R(n.item.id).v; if (!splitter || high(v) || v < 100 || !n.kids.length) return null;
    try {
      const taps = n.kids.flatMap(k => {
        const e = below(k), i = e.item, r = R(i.id), name = tag(i), rate = device(k) && k.item.type !== 'switch' ? pos(k.item.rating) : null, t = { name, metres: 1, run: 'metal', disc: k.item.type === 'fuse' ? 'fused' : 'breaker', device: RATINGS.includes(rate) ? rate : null };
        if (i.type === 'motor' && r.motors.length) return [{ ...t, type: 'motor', amps: r.motors[0].a, duty: i.continuous === false ? pos(i.duty) || 1 : pos(i.duty) || 1.25, ocf: pos(i.ocf) || 2.5, protect: k.item.type === 'fuse' ? 'fuse' : 'breaker' }];
        if (welder(i) && pos(i.rated)) return [{ ...t, type: 'welder', amps: pos(i.rated), kind: i.kind, dutyCycle: i.cycle }];
        if (i.type === 'transformer' && r.rating && r.pp === R(n.item.id).p) return [{ ...t, type: 'transformer', kva: r.rating, secondary: r.outV, phases: r.outP }];
        const need = rawBasis(e)?.need; return need ? [{ ...t, type: 'load', amps: need }] : [];
      });
      if (!taps.length) return null; const g = splitter.calculate({ volts: v, phases: R(n.item.id).p, metal: 'copper', factor: 100, layout: 'splitter', main: null, splitter: null, feeder: '', taps });
      const out = { supply: g.supply, main: g.main, ceiling: g.ceiling, starters: g.most !== null, parts: g.parts, rating: g.rating }; mixes.set(n, out); return out;
    } catch (e) { return null; }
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
      let z = up.outZ ?? up.z, drop = up.outDrop ?? up.drop, known = up.outKnown ?? up.faultKnown; const w = n.wire, wr = out.wires[w.id] = { live: true, amps: r.amps, phases: r.phases, v: r.zk ? r.v : up.outV ?? up.v, p: r.zk ? r.p : up.outP ?? up.p, down: i.id }; if (r.zk) z = mul(z, r.zk);
      const one = r.p === 1 && wr.p === 3; // a single-phase load tapped from a three-phase point
      let b = basis(n); const ahead = n.parent.item, feeds = below(n).item, fed = ends(n);
      // A feeder wire also matches the breaker or fuse ahead of it. Motor and transformer circuits follow their own rules.
      if (b && fed.some(e => e.item.type === 'load' || TYPES[e.item.type].bar) && fed.every(e => !['motor', 'vfd'].includes(e.item.type) && !group(e) && !welder(e.item) && !(e.item.type === 'splitter' && tapGroup(e)?.starters)) && !b.mix?.starters && !high(wr.v)) {
        const g = guardOver(ahead.id);
        if (g.rate > b.need || (g.rate && b.big)) b = { ...b, need: g.rate, why: 'to match the ' + f(g.rate) + ' A of ' + tag(g.item) + ' ahead of it' };
        else if (g.source) {
          // Nothing protects this wire yet, so it suits the first breaker it runs to, and a generator's own nameplate current.
          const first = firstGuard(n), own = g.source.type === 'generator' && pos(g.source.kva) ? g.source.kva * 1000 / ((wr.p === 3 ? SQRT3 : 1) * wr.v) : 0;
          if (first?.rate > b.need) b = { ...b, need: first.rate, why: 'to suit the ' + first.name + ', the first ' + (first.several ? 'breakers or fuses' : 'breaker or fuse') + ' after ' + tag(g.source) };
          if (own > b.need + .05) b = { ...b, need: own, why: 'the nameplate current of ' + tag(g.source) + ', ' + f(own) + ' A' };
        }
      }
      // From a splitter to its disconnect, the tap rules decide how small the wire may be.
      if (b && ahead.type === 'splitter' && splitter && TYPES[i.type].device && !high(wr.v)) {
        const own = basis(n), rate = pos(i.rating) || own?.ocpd, feed = out.wires[n.parent.wire?.id]?.ampacity, m = num(w.lenM), run = w.run || (/^PVC|plastic|ENT|rigid pvc/i.test(w.raceway || '') ? 'plastic' : w.raceway ? 'metal' : '');
        let q = n.parent.parent; while (q && q.item.type === 'switch') q = q.parent; const main = q && device(q) ? R(q.item.id).useRating : null;
        if (rate && feed) {
          const motor = feeds.type === 'motor', least = motor ? r.motors[0]?.a * 1.15 : 0, t = splitter.path({ metres: m ?? 999, run: run || 'open' }, { type: motor ? 'motor' : 'load', name: tag(feeds), need: b.need, device: rate, switch: i.type === 'fuse' ? splitter.next(Math.max(rate, least), splitter.SWITCHES) || rate : rate }, { main: main || feed, feedAmpacity: feed });
          b = { ...b, need: t.amps, why: t.rule + ': ' + t.why }; wr.tap = t; wr.tapDevice = rate;
          if (t.longer) issue(m === null || !run ? 'info' : 'warn', w.id, wireName(d, w) + (m === null || !run ? ': enter the tap length and what protects it. A short, protected tap can be smaller.' : m > 7.5 ? ' is a tap over 7.5 m, so it stays full size. A closer disconnect allows smaller wire.' : ' is a tap with no protection from damage, so it stays full size.'));
        }
      }
      if (b) Object.assign(wr, { need: b.need, why: b.why });
      if (b?.unlistedProtection && welder(i)) issue('bad', i.id, b.ocpdWhy);
      const aluminum = w.material === 'aluminum', chosen = w.size ? { size: w.size, sets: pos(w.sets) || 1 } : b && !high(wr.v) && conductor(b.need, w.material, w.sets, feeds.type !== 'motor' && !b.mix?.starters && (wr.tap ? wr.tapDevice : !welder(feeds)), w.factor);
      if (chosen) {
        const row = calc.tables[aluminum ? 'aluminum' : 'copper'].find(x => x[0] === chosen.size);
        wr.size = chosen.size; wr.sets = chosen.sets; wr.sized = !w.size; wr.ampacity = pos(w.ampacity) || (row && !high(wr.v) ? row[1] * Math.min(1, pos(w.factor) || 1) * chosen.sets : null); wr.ownAmpacity = !!pos(w.ampacity);
        if (b && wr.ampacity && wr.ampacity + .05 < b.need) issue('bad', w.id, wireName(d, w) + ': ' + chosen.size + ' is good for ' + f(wr.ampacity) + ' A, but ' + f(b.need) + ' A is needed (' + b.why + ').');
        const base = wireOhms(w, chosen.size, chosen.sets);
        if (base) {
          const loop = r.p === 1 || wr.p === 1, zw = loop ? mul(base, 2) : base;
          const pf = r.pf === null ? 1 : Math.abs(r.pf), sin = Math.sqrt(Math.max(0, 1 - pf * pf)); wr.dropV = (loop ? 1 : SQRT3) * r.amps * (zw.re * pf + zw.im * sin); wr.drop = wr.dropV / wr.v * 100; drop += wr.drop;
          z = add(one ? mul(z, 2) : z, zw); if (wr.drop > 3) issue('warn', w.id, wireName(d, w) + ' drops ' + f(wr.drop) + '% on its own.'); r.tapped = one; if (one) wr.tapped = true;
        }
      } else if (b && high(wr.v)) wr.high = true; else if (b) issue('warn', w.id, wireName(d, w) + ' needs ' + f(b.need) + ' A, which is past the largest listed conductor. Enter parallel sets.');
      r.z = z; r.drop = drop; r.faultKnown = known;
      if (TYPES[i.type].device) {
        const b2 = basis(n); if (b2) { r.suggested = b2.ocpd; r.why = b2.ocpdWhy; }
        const rate = pos(i.rating); if (i.type === 'fuse' && !high(r.v) && splitter && (rate || b2?.ocpd)) r.frame = splitter.next(Math.max(rate || b2.ocpd, below(n).item.type === 'motor' ? r.motors[0]?.a * 1.15 : 0), splitter.SWITCHES);
        if (rate && b2?.mix?.ceiling && rate > b2.mix.ceiling && rate > (nextUp(RATINGS, wr.ampacity || 0) || 0)) issue('bad', i.id, tag(i) + ' is ' + f(rate) + ' A, over the ' + f(b2.mix.ceiling) + ' A limit for the group on ' + tag(below(n).item) + '.');
        r.useRating = rate || (['breaker', 'fuse', 'recloser', 'starter'].includes(i.type) ? r.suggested : null); r.sized = !rate;
        if (rate && r.amps > rate + .05) issue('bad', i.id, tag(i) + ' is rated ' + f(rate) + ' A but carries ' + f(r.amps) + ' A.');
        else if (rate && meter(i)) { const main = guardOver(i.id).rate ? null : firstGuard(n); if (main && !main.several && main.rate > rate + .05) issue('bad', i.id, tag(i) + ' is rated ' + f(rate) + ' A, less than the ' + f(main.rate) + ' A of ' + tag(main.item) + ' after it.'); }
        const end = below(n); if (rate && r.suggested && ['breaker', 'fuse', 'recloser'].includes(i.type) && rate > r.suggested && (end.item.type === 'motor' || end.item.type === 'transformer')) issue('warn', i.id, tag(i) + ' is ' + f(rate) + ' A. The starting size here is ' + f(r.suggested) + ' A (' + b2.ocpdWhy + ').');
      }
      if (TYPES[i.type].bar && pos(i.rating)) for (const k of n.kids) if (device(k) && below(k).item.type === 'transformer') { const q = basis(k); if (q?.ocpd > pos(i.rating) && !pos(k.item.rating)) issue('warn', k.item.id, tag(below(k).item) + ' needs a ' + f(q.ocpd) + ' A breaker, more than the ' + f(pos(i.rating)) + ' A rating of ' + tag(i) + '. Use a smaller transformer, or feed it from further up.'); }
      if (i.type === 'splitter' && splitter) {
        const mix = tapGroup(n), main = device(n.parent) ? R(n.parent.item.id).useRating : null, size = Math.max(main || 0, mix?.supply || r.amps); if (size) r.suggested = splitter.next(size, splitter.SPLITTERS); r.mix = mix;
        if (pos(i.rating) && main > pos(i.rating)) issue('bad', i.id, tag(i) + ' is rated ' + f(pos(i.rating)) + ' A, less than the ' + f(main) + ' A of ' + tag(n.parent.item) + ' ahead of it.');
      }
      if (TYPES[i.type].bar && pos(i.rating) && r.amps > pos(i.rating) + .05) issue('bad', i.id, tag(i) + ' is rated ' + f(pos(i.rating)) + ' A but carries ' + f(r.amps) + ' A.');
    }
    if (i.type === 'line') { const q = lineOhms(i), pf = r.pf === null ? 1 : Math.abs(r.pf), z = C(q.r, q.x); r.outZ = add(r.z, r.p === 1 ? mul(z, 2) : z); r.lineDrop = (r.p === 1 ? 1 : SQRT3) * r.amps * (z.re * pf + z.im * Math.sqrt(Math.max(0, 1 - pf * pf))) * (r.p === 1 ? 2 : 1) / r.v * 100; r.outDrop = r.drop + r.lineDrop; r.outKnown = r.faultKnown; r.outFaultKA = r.v / ((r.p === 3 ? SQRT3 : 1) * abs(r.outZ)) / 1000; if (!q.r && !q.x) issue('warn', i.id, tag(i) + ' needs its resistance and reactance.'); }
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
    if (r.lighting && have) { const most = r.lighting.panel.sccr; if (!most) issue('info', i.id, tag(i) + ': enter the short-circuit rating from its label to compare it with the estimated ' + f(have) + ' kA fault.'); else if (have > most + .005) issue('bad', i.id, tag(i) + ' is rated ' + f(most) + ' kA, but the estimated fault there is ' + f(have) + ' kA.'); }
    if (r.panel && have) for (const q of r.panel.rows) if (pos(q.c.kaic) && have > q.c.kaic + .005) issue('bad', i.id, tag(i) + ', ' + q.c.name + ': its breaker can interrupt ' + f(q.c.kaic) + ' kA, but the estimated fault at the panel is ' + f(have) + ' kA.');
    if (r.panel && r.drop !== null) for (const q of r.panel.rows) if (q.drop > 0 && q.drop <= 3.0001 && r.drop + q.drop > 5) issue('warn', i.id, tag(i) + ', ' + q.c.name + ': about ' + f(r.drop + q.drop) + '% drop from the supply to the end of the circuit, over 5%.');
    if (TYPES[i.type].end && r.drop > 5) issue('warn', i.id, tag(i) + ' sees about ' + f(r.drop) + '% total voltage drop at this load.');
    if (i.type === 'motor' && r.motors.length && abs(r.z) > 0) r.startDip = 100 * (1 - 1 / (1 + (pos(i.start) || 6) * r.motors[0].a * abs(r.z) * (r.p === 3 ? SQRT3 : 1) / r.v));
    r.voltsNow = r.v * (1 - (r.drop || 0) / 100);
  }
  for (const n of t.order) if (n.item.type === 'motor' && R(n.item.id).motors.length) motorChecks(n); else if (n.item.type === 'transformer') secondaryCheck(n); else if (TYPES[n.item.type].bar && !t.looped) R(n.item.id).group = group(n);
  feederTotals(d, t, out); feederChecks(d, t, out, issue);
  for (const i of d.items) if (!R(i.id)) { out.items[i.id] = { live: false }; if (!openAbove(t, i) && !heldAbove(d, i.id)) issue('warn', i.id, tag(i) + ' is not connected to a supply.'); }
  for (const w of d.wires) if (!out.wires[w.id]) out.wires[w.id] = { live: false };
  if (!d.items.some(i => TYPES[i.type].source) && d.items.length) issue('bad', null, 'Add a utility supply or generator to work out values.');
  /** What the nameplate says beyond amps: overload setting, and the wire temperature at the motor. */
  function motorChecks(n) {
    const i = n.item, r = R(i.id), w = n.wire, sf = pos(i.sf), room = num(i.ambient), base = pos(i.wireTemp), a = r.motors[0].a; r.overloadA = a * calc.overloadFactor(sf >= 1 && sf <= 2 ? sf : null); r.overloadKnown = !!sf;
    if (sf && (sf < 1 || sf > 2)) issue('warn', i.id, tag(i) + ' has a service factor of ' + f(sf) + '. Check the nameplate; the lower overload setting is used.');
    if (base >= 60 && base <= 250) r.wireTempC = calc.motorWireTemperature(base, room > -60 && room <= 100 ? room : null); else if (base) issue('warn', i.id, tag(i) + ': enter the Table 37 insulation temperature in °C, 60 to 250.');
    if (room > 30 && w && !(pos(w.factor) && w.factor < 1) && !pos(w.ampacity)) issue('warn', i.id, tag(i) + ' is in a ' + f(room) + ' °C space but ' + wireName(d, w) + ' has no heat correction factor. Enter it from your Code table: a wire that just passes at 30 °C may be too small.');
    if (room > 30 && !base) issue('info', i.id, tag(i) + ' is in a ' + f(room) + ' °C space. Enter the Table 37 insulation temperature to see what the wire at the motor needs.');
    if (r.wireTempC > 90) issue('warn', i.id, tag(i) + ' needs wire rated at least ' + f(r.wireTempC) + ' °C where it enters the motor. Ordinary 90 °C wire is not enough there. See Rule 28-104 for the length and where it may change.');
    if (i.continuous === false && Math.abs((pos(i.duty) || 1.25) - 1.25) < 1e-9) issue('info', i.id, tag(i) + ' is not continuous duty but still has the 1.25 conductor factor. Enter its Table 27 factor.');
  }
  /** Does the primary device alone look after the secondary wire? Rule 26-254(1) takes it as doing so only up to 125%. */
  function secondaryCheck(n) {
    const i = n.item, r = R(i.id), up = (() => { let q = n.parent; while (q && q.item.type === 'switch') q = q.parent; return q && ['breaker', 'fuse'].includes(q.item.type) ? q : null; })(), rate = up && R(up.item.id).useRating; if (!rate || !r.fullPrimary || high(r.outV)) return;
    const seen = rate * r.vp / r.outV; r.primarySeen = seen; if (rate <= r.fullPrimary * 1.25 + .05) return;
    for (const k of n.kids) { const w = out.wires[k.wire.id], own = w?.ampacity; if (own && seen > own + .5) issue(high(r.vp) ? 'info' : 'warn', i.id, tag(i) + ': the ' + f(rate) + ' A ' + (up.item.type === 'fuse' ? 'fuse' : 'breaker') + ' ahead of it is the same as ' + f(seen) + ' A on the secondary, more than the ' + f(own) + ' A of ' + wireName(d, k.wire) + '. It does not protect that wire from overload. ' + (device(k) ? 'Check where ' + tag(k.item) + ' sits' : 'Add a secondary breaker or fuse') + ' under Rules 14-100 and 26-256(4).'); }
  }
  out.rank = ['bad', 'warn', 'info']; issues.sort((a, b) => out.rank.indexOf(a.level) - out.rank.indexOf(b.level));
  return out;
}
/** What each feeder in a panel carries, by leg, and the panel's total with everything below it. Leg totals are added as amps, so they are never low. */
function feederTotals(d, t, out) {
  for (const n of [...t.order].reverse()) {
    const i = n.item, r = out.items[i.id]; if (i.type !== 'panel') continue; const w = r.panel || panels.work({ ...i, circuits: [] }, r.v, r.p, wireOhms), legs = [...w.line], feeds = {}; let neutral = Math.max(w.neutral.amps, w.neutral.most), known = !!r.panel || !pos(i.amps);
    if (!r.panel && pos(i.amps)) legs.forEach((_, k) => { legs[k] = pos(i.amps); });
    for (const k of n.kids) {
      const x = out.items[k.item.id], c = i.circuits?.find(q => q.feeder === k.item.id); let e = k; while (TYPES[e.item.type].device && e.kids.length === 1) e = e.kids[0]; const low = out.items[e.item.id], sub = e.item.type === 'panel' ? low.total : null;
      const on = c?.slot ? panels.slotsOf(c.slot, c.poles).map(s => panels.phaseAt(s, w)) : legs.map((_, q) => q), each = on.map((_, q) => sub?.legs[q] ?? (x.p === 3 ? x.phases[q] : x.amps) ?? 0); on.forEach((leg, q) => { legs[leg] += each[q]; }); if (sub) neutral += sub.neutral; if (sub ? !sub.neutralKnown : !['transformer', 'motor'].includes(e.item.type) && x.amps > .05) known = false;
      let home = e; while (home.item.type !== 'panel' && home.kids.length === 1) home = home.kids[0]; // the panel to open: this one, or the one past a transformer
      if (c) feeds[c.feeder] = { panel: home.item.type === 'panel' ? home.item.id : null, end: e.item.id, name: tag(e.item), type: e.item.type, legs: each, wire: k.kids[0]?.wire.id || null, neutral: sub ? sub.neutral : 0 };
    }
    r.feeds = feeds; r.total = { legs, top: Math.max(0, ...legs), neutral, neutralKnown: known, linked: Object.keys(feeds).length > 0 }; if (r.panel) linkFeeders({ items: out.items, wires: out.wires }, i, r.panel);
  }
}
/** Puts the live numbers of each feeder breaker on its schedule row: what it feeds, its load, the rating in use and its wire. */
function linkFeeders(r, i, w) {
  const x = r.items[i.id]; for (const q of w.rows) if (q.c.feeder) { const g = x?.feeds?.[q.c.feeder], b = r.items[q.c.feeder] || {}, y = g?.wire && r.wires[g.wire] || {}; if (!g) continue; q.feed = { ...g, amps: Math.max(0, ...g.legs), va: (b.kva || 0) * 1000, estimated: !pos(q.c.breaker), wire: g.wire, size: y.size || null, sets: y.sets || 1, sized: y.sized === true, drop: y.drop ?? null }; q.breaker = pos(q.c.breaker) || b.useRating || null; }
  w.total = x?.total || null; return w;
}
/** What protects a panel, seen from its supply side. */
function guardOf(n) { for (let q = n.parent, down = n; q; down = q, q = q.parent) { if (['breaker', 'fuse', 'recloser'].includes(q.item.type)) return { n: q, tx: null }; if (q.item.type === 'transformer') { let up = q.parent; while (up && !['breaker', 'fuse', 'recloser', 'transformer'].includes(up.item.type) && !TYPES[up.item.type].source) up = up.parent; return { n: up && TYPES[up.item.type].device ? up : null, tx: q }; } if (TYPES[q.item.type].source) return { n: null, tx: null }; } return { n: null, tx: null }; }
function feederChecks(d, t, out, issue) {
  for (const n of t.order) {
    const i = n.item, r = out.items[i.id]; if (i.type !== 'panel') continue; const bus = pos(i.rating), main = i.mainType === 'breaker' ? pos(i.mainA) : null, g = guardOf(n), rate = g.n && (pos(g.n.item.rating) || (g.tx ? out.items[g.n.item.id].useRating : null)), name = tag(i);
    if (n.parent?.item.type === 'panel' && !i.feedThru && !n.parent.item.feedThru) issue('warn', i.id, name + ' is joined to ' + tag(n.parent.item) + ' with no breaker between them. Add a feeder breaker, or mark ' + tag(n.parent.item) + ' as having feed-through lugs.');
    if (i.mainType === 'lugs' && !g.n) issue('bad', i.id, name + ' has main lugs only and nothing ahead of it to protect it. Add a breaker or fuse ahead, or a main breaker.');
    if (bus && rate && !main) {
      const seen = g.tx ? rate * out.items[g.tx.item.id].vp / out.items[g.tx.item.id].outV : rate;
      if (seen > bus + .5) issue(i.mainType === 'lugs' ? 'bad' : 'warn', i.id, name + ' has a ' + f(bus) + ' A bus but ' + tag(g.n.item) + ' ahead of it is ' + f(rate) + ' A' + (g.tx ? ', which is ' + f(seen) + ' A on this side of ' + tag(g.tx.item) : '') + '. ' + (i.mainType === 'lugs' ? 'Main lugs only: use a smaller breaker, a larger panel or a main breaker.' : 'That only works with a main breaker of ' + f(bus) + ' A or less in the panel.'));
    }
    // The panel's own checks see only its own circuits. Its main, bus and neutral also carry whatever is fed from it.
    const own = r.panel ? r.panel.topLine : 0; r.through = !!r.panel && n.kids.length > 0 && r.amps > own + .05; const all = r.through ? ' with the equipment it feeds' : '', told = main && own > main + .05;
    if (main && !told && (!r.panel || r.through) && r.amps > main + .05) issue('bad', i.id, name + ' carries ' + f(r.amps) + ' A' + all + ', over its ' + f(main) + ' A main breaker.');
    const cont = r.kva ? r.amps * Math.min(1, r.cont / 1000 / r.kva) : 0, need = cont / .8 + r.amps - cont, least = Math.min(main || Infinity, bus || Infinity), said = r.panel?.continuous && bus && r.panel.top > .8 * bus && r.panel.top <= bus;
    if (r.through && !said && cont && need > least + .05 && r.amps <= least + .05) issue('warn', i.id, name + ' carries ' + f(r.amps) + ' A' + all + '. With ' + (cont > r.amps - .05 ? 'all' : f(cont) + ' A') + ' of it treated as continuous, that is over 80% of its ' + f(least) + ' A ' + (least === main ? 'main breaker' : 'rating') + '. Check Rule 8-104 and the equipment marking.');
    const neutral = pos(i.neutralA); if (neutral && r.through && Math.max(r.panel.neutral.amps, r.panel.neutral.most) <= neutral + .05) { if (r.total.neutral > neutral + .05) issue('warn', i.id, name + ' may carry up to ' + f(r.total.neutral) + ' A on its neutral with the panels it feeds, over its ' + f(neutral) + ' A rating.'); else if (!r.total.neutralKnown) issue('warn', i.id, name + ': the neutral check leaves out equipment below it whose neutral current is not known. Add it yourself.'); }
    if (i.feedPoles && !r.fed && Number(i.feedPoles) !== panels.layout(r.v, r.p).np) issue('warn', i.id, name + ' is set to a ' + i.feedPoles + '-pole feeder, but its ' + f(r.v) + ' V supply has no 120 V leg for that. It is worked out with every pole.');
    for (const c of i.circuits || []) if (c.feeder && !c.slot) issue('bad', i.id, name + ' has no room for the ' + c.poles + '-pole breaker of ' + c.name.replace(/^Feed /, '') + '. Free ' + (c.poles > 1 ? c.poles + ' spaces one above the other.' : 'a space.'));
  }
}
/** Dead because a device is open is a choice; dead because nothing is joined is a mistake. */
function heldAbove(d, id, seen = new Set()) { if (seen.has(id)) return false; seen.add(id); const i = d.items.find(q => q.id === id); return held(d, i) || d.wires.some(w => w.to === id && heldAbove(d, w.from, seen)); }
function openAbove(t, item) {
  const seen = new Set([item.id]), todo = [item.id];
  while (todo.length) for (const [, o] of t.near.get(todo.pop())) { if (t.node.has(o) && t.by.get(o).open === true) return true; if (!seen.has(o)) { seen.add(o); todo.push(o); } }
  return false;
}
const f = v => v === null || v === undefined || !Number.isFinite(v) ? '—' : (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-CA') : String(Math.round(v * (Math.abs(v) < 10 ? 100 : 10)) / (Math.abs(v) < 10 ? 100 : 10)));
const wireName = (d, w) => w.tag ? 'Wire ' + w.tag : 'Wire ' + ['from', 'to'].map(k => { const i = d.items.find(x => x.id === w[k]); return i ? tag(i) : '?'; }).join(' → ');

/** Tidy tree: supply at the top, each branch in its own column. */
/** A device joining two bars that sit side by side, such as a tie breaker. Returns [left bar, right bar] or null. */
function tie(d, i) { if (!TYPES[i.type].device) return null; const o = d.wires.flatMap(w => w.from === i.id ? [w.to] : w.to === i.id ? [w.from] : []).map(id => d.items.find(q => q.id === id)); if (o.length !== 2 || !o.every(b => TYPES[b.type].bar && Math.abs(b.y - i.y) < 24)) return null; o.sort((a, b) => a.x - b.x); return o[0].x < i.x && o[1].x > i.x ? o : null; }
function arrange(d) {
  const t = trace({ ...d, items: d.items.map(i => ({ ...i, open: false })) }), width = new Map(), GX = 150, GY = 104;
  // A tie waits in its own column, straight between its two bars.
  const by = new Map(d.items.map(i => [i.id, i])), ties = t.order.filter(n => !n.kids.length && n.parent && TYPES[n.item.type].device && TYPES[n.parent.item.type].bar).flatMap(n => { const w = d.wires.find(q => q !== n.wire && (q.from === n.item.id || q.to === n.item.id)), o = w && by.get(w.from === n.item.id ? w.to : w.from), m = o && t.node.get(o.id); return m && TYPES[o.type].bar && m.depth === n.parent.depth ? [[n, m]] : []; }), moved = new Set(ties.map(q => q[0]));
  for (const [n, m] of ties) { const up = q => { const c = [q]; while (q.parent) c.push(q = q.parent); return c; }, a = up(n.parent), b = up(m), k = a.findIndex(q => b.includes(q)); n.parent.kids = n.parent.kids.filter(q => q !== n); if (k > 0) { const top = a[k], left = top.kids.indexOf(a[k - 1]), right = top.kids.indexOf(b[b.indexOf(top) - 1]); n.parent = top; top.kids.splice(Math.min(left, right) + 1, 0, n); } }
  const measure = n => { const w = Math.max(n.kids.length ? n.kids.reduce((s, k) => s + measure(k), 0) : 1, n.item.type === 'panel' && n.item.view === 'circuits' && n.item.circuits?.length ? n.kids.length ? 3 : 2 : 1); /* room for a panel drawn with its circuits */ width.set(n, w); return w; };
  let left = 0; const place = (n, x) => { const w = width.get(n), i = d.items.find(q => q.id === n.item.id); i.x = Math.round((x + w / 2) * GX); i.y = 60 + n.depth * GY; let at = x; for (const k of n.kids) { place(k, at); at += width.get(k); } };
  for (const n of t.order.filter(n => !n.parent)) { measure(n); place(n, left); left += width.get(n); }
  let k = 0; for (const i of d.items) if (!t.node.has(i.id)) { i.x = (left + .5 + Math.floor(k / 6)) * GX; i.y = 60 + (k++ % 6) * GY; }
  for (const [n, m] of ties) by.get(n.item.id).y = by.get(m.item.id).y;
  return d;
}
let count = 0;
const uid = p => p + Date.now().toString(36) + (count++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
const blank = name => ({ schema: 'ewb.one-line.v1', id: uid('d'), name: name || 'New drawing', unit: 'ft', motorFault: true, study: { ...STUDY }, revisions: [], items: [], wires: [] });
function nextTag(d, type) { const p = TYPES[type].prefix; let n = 1; while (d.items.some(i => (i.tag || '').toUpperCase() === (p + n))) n++; return p + n; }
const item = (d, type, x, y, props) => { const i = { id: uid('i'), type, tag: nextTag(d, type), x, y, ...TYPES[type].props, ...props }; d.items.push(i); return i; };
const nextWire = d => { for (let n = 0; n < 702; n++) { const s = (n >= 26 ? String.fromCharCode(96 + Math.floor(n / 26)) : '') + String.fromCharCode(97 + n % 26); if (!d.wires.some(w => w.tag === s)) return s; } return ''; };
function wire(d, from, to, props) {
  if (from === to || d.wires.some(w => (w.from === from && w.to === to) || (w.from === to && w.to === from))) return null;
  const w = { tag: nextWire(d), lenM: null, size: '', sets: null, material: 'copper', ampacity: null, ...props, id: uid('w'), from, to }; d.wires.push(w); return w;
}

// ---- copying part of a drawing ----
const LIMIT = 500;
/** Name for a copy: M1 gives M2, LP-101 gives LP-102, "Booster" gives "Booster 2". Never one that is already used. */
function copyTag(d, i) {
  if (!i.tag) return nextTag(d, i.type); const used = new Set(d.items.map(q => String(q.tag).toLowerCase())), m = /^(.*?)(\d{1,3})$/.exec(i.tag); if (!m) return newName(d, i.tag);
  let n = Number(m[2]) + 1; const at = () => m[1].slice(0, 54) + String(n).padStart(m[2].length, '0'); while (used.has(at().toLowerCase())) n++; return at();
}
/** One item with its breaker or starter above and everything it feeds. A tie to another bar is left out. */
function circuit(d, id) {
  const t = trace({ ...d, items: d.items.map(i => ({ ...i, open: false })) }), by = t.by, up = q => t.node.has(q) ? t.node.get(q).parent?.item.id : d.wires.find(w => w.to === q)?.from, kids = q => t.node.has(q) ? t.node.get(q).kids.map(k => k.item.id) : d.wires.filter(w => w.from === q).map(w => w.to);
  let top = id; for (let p = up(top), n = 0; p && by.has(p) && TYPES[by.get(p).type].device && !tie(d, by.get(p)) && n < LIMIT; p = up(top), n++) top = p;
  const out = new Set([top]), rest = [top]; while (rest.length) for (const k of kids(rest.shift())) if (by.has(k) && !out.has(k) && !tie(d, by.get(k))) { out.add(k); rest.push(k); }
  out.add(id); return [...out];
}
/** A copy of some items, the wires between them, and the wires that feed them from outside. */
function pick(d, ids) {
  const set = new Set(ids), t = trace(d), parent = q => t.node.get(q)?.parent?.item.id, same = o => JSON.parse(JSON.stringify(o)), feeds = [];
  for (const w of d.wires) if (set.has(w.from) !== set.has(w.to)) { const item = set.has(w.from) ? w.from : w.to, from = item === w.from ? w.to : w.from; if (parent(item) === from || (w.to === item && parent(from) !== item)) feeds.push({ item, from, wire: same(w) }); }
  const items = d.items.filter(i => set.has(i.id)).map(same), wires = d.wires.filter(w => set.has(w.from) && set.has(w.to)).map(same);
  const roots = items.filter(i => !TYPES[i.type].source && (t.node.has(i.id) ? !set.has(parent(i.id)) : !wires.some(w => w.to === i.id))).map(i => i.id);
  return { items, wires, feeds, roots };
}
const copyWire = ({ id, from, to, tag, ...rest }) => tag ? rest : { ...rest, tag: '' };
/** Puts a copy into a drawing, moved by dx and dy. Every value is kept; names and wire letters are new. Returns old id to new item. */
function put(d, clip, dx, dy) {
  if (d.items.length + clip.items.length > LIMIT) throw Error('A drawing holds ' + LIMIT + ' items at most.'); const made = new Map();
  for (const i of clip.items) { const n = { ...JSON.parse(JSON.stringify(i)), id: uid('i'), tag: copyTag(d, i), x: i.x + dx, y: i.y + dy }; d.items.push(n); made.set(i.id, n); }
  for (const w of clip.wires) wire(d, made.get(w.from).id, made.get(w.to).id, copyWire(w));
  for (const n of made.values()) if (n.circuits) for (const c of n.circuits) if (c.feeder && made.has(c.feeder)) c.feeder = made.get(c.feeder).id;
  return made;
}

const RUNS = { metal: 'Metal conduit or armoured cable', plastic: 'Plastic conduit', guarded: 'Protected some other way', open: 'Not protected' };
/** Name for new equipment: "Motor", then "Motor 2". */
function newName(d, base) { const used = new Set(d.items.map(i => String(i.tag).toLowerCase())); let name = String(base).slice(0, 54), n = 2; while (used.has(name.toLowerCase())) name = String(base).slice(0, 50) + ' ' + n++; return name; }
/** Puts loads sized on another page onto a bar: each gets its disconnect, its tap wire and its own wire. `at` picks the place. */
function addTaps(d, bar, taps, at, metal) {
  const out = [], sized = s => /^\d+ × /.test(s || '') ? { sets: parseInt(s, 10), size: s.replace(/^\d+ × /, '') } : { size: s || '' }, material = metal === 'aluminum' ? 'aluminum' : 'copper';
  for (const t of taps) {
    const motor = t.type === 'motor', weld = t.type === 'welder', p = at ? at(bar) : { x: bar.x, y: bar.y + 104 }, breaker = motor ? t.protect === 'breaker' : t.disc === 'breaker', name = newName(d, t.name || (motor ? 'Motor' : weld ? 'Welder' : t.type === 'transformer' ? 'Transformer' : 'Load'));
    const q = item(d, breaker ? 'breaker' : 'fuse', p.x, p.y, { rating: pos(t.device) }); wire(d, bar.id, q.id, { tag: '', lenM: num(t.metres), material, ...sized(t.tap), ...(Object.hasOwn(RUNS, t.run) ? { run: t.run } : {}) });
    const props = motor ? { fla: num(t.amps), duty: pos(t.duty) || 1.25, continuous: (pos(t.duty) || 1.25) === 1.25, ocf: pos(t.ocf) || (splitter?.MOTOR[t.protect] || [0, 2.5])[1] } : weld ? { kind: t.kind === 'resistance' ? 'resistance' : 'arc', rated: num(t.amps), cycle: String(t.dutyCycle), pf: .85 }
      : t.type === 'transformer' ? { kva: num(t.kva), volts: num(t.secondary) || 208, phase: Number(t.phases) === 1 ? 1 : 3 } : { amps: num(t.amps), continuous: t.continuous === true, kind: ['light', 'heat'].includes(t.kind) ? t.kind : '', pf: pos(t.pf) || (t.kind === 'heat' ? 1 : .9), cp: t.kind === 'heat' ? 0 : 100, phase: Number(t.phases) === 1 ? 1 : '' };
    const e = syncLoad(item(d, motor ? 'motor' : t.type === 'transformer' ? 'transformer' : 'load', p.x, p.y + 104, { ...props, tag: name })); wire(d, q.id, e.id, { tag: '', material, ...sized(t.branch) }); out.push(e);
  }
  return out;
}
/** A supply, a main and a splitter with these loads tapped from it. */
function splitterDrawing(box) {
  const d = blank('Splitter'), material = box.metal === 'aluminum' ? 'aluminum' : 'copper', chosen = /^(?:(\d+) × )?(.+)$/.exec(box.feeder || ''), volts = pos(box.volts) || 600; d.unit = 'm';
  const u = item(d, 'utility', 0, 0, { tag: 'Supply', volts, phase: Number(box.phases) === 1 ? 1 : 3 }), m = item(d, 'fuse', 0, 104, { tag: 'Main', rating: pos(box.main) }), s = item(d, 'splitter', 0, 208, { tag: 'Splitter', rating: pos(box.splitter) });
  wire(d, u.id, m.id, { tag: '' }); wire(d, m.id, s.id, { tag: '', material, ...(chosen ? { size: chosen[2], sets: pos(chosen[1]) } : {}) }); addTaps(d, s, box.taps, null, material); return arrange(d);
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
    ['CB-M1', 'Motor bus', 'fuse', {}], ['M1', 'CB-M1', 'motor', { fla: 52, ocf: 3, sf: 1.14, ambient: 30 }, { tag: 'i' }],
    ['CB-M2', 'Motor bus', 'fuse', {}], ['M2', 'CB-M2', 'motor', { fla: 27, duty: 1.2, ocf: 1.5, continuous: false, sf: 1.15, ambient: 40 }, { tag: 'j' }],
    ['CB-M3', 'Motor bus', 'fuse', {}], ['M3', 'CB-M3', 'motor', { fla: 62, duty: 1.4, ocf: 1.75, continuous: false, sf: 1, ambient: 30 }, { tag: 'k' }],
    ['CB-F', 'Splitter', 'breaker', {}], ['TX3', 'CB-F', 'transformer', { volts: 240, phase: 1, z: 2.5 }, { tag: 'f' }], ['240 V bus', 'TX3', 'bus', {}, { tag: 'g' }],
    ['CB-M4', '240 V bus', 'breaker', {}], ['M4', 'CB-M4', 'motor', { fla: 28, sf: 1.2, ambient: 35 }, { tag: 'l' }], ['200 A panel', '240 V bus', 'panel', { rating: 200, amps: 200 }]]) },
  shop: { name: 'Shop: 600 V service with a 120/208 V panel', make: () => build('Small shop', [
    ['Utility 600 V', null, 'utility', { volts: 600, faultKA: 18 }], ['Main', 'Utility 600 V', 'fuse', { rating: 200 }], ['Splitter', 'Main', 'bus', { rating: 200 }],
    ['CB1', 'Splitter', 'breaker', {}], ['TX1', 'CB1', 'transformer', { volts: 208, kva: 45, z: 4 }, { lenM: 3 }], ['Panel A', 'TX1', 'panel', { rating: 125, amps: 70 }, { lenM: 6 }],
    ['CB2', 'Splitter', 'breaker', {}], ['Compressor', 'CB2', 'motor', { fla: 27 }, { lenM: 25 }], ['CB3', 'Splitter', 'breaker', {}], ['Unit heater', 'CB3', 'load', { kw: 20, pf: 1 }, { lenM: 30 }]]) },
  ats: { name: 'Standby generator with an automatic transfer switch', make: () => {
    const d = build('Standby power with transfer switch', [['Utility', null, 'utility', { volts: 208, faultKA: 10 }], ['Main', 'Utility', 'breaker', { rating: 400, kaic: 22 }], ['Main panel', 'Main', 'bus', { rating: 400 }], ['Other loads', 'Main panel', 'load', { amps: 120 }], ['CB-ATS', 'Main panel', 'breaker', { rating: 200, kaic: 22 }], ['ATS-1', 'CB-ATS', 'ats', { rating: 200, neut: 'switched', wcr: 22 }], ['Standby panel', 'ATS-1', 'bus', { rating: 225 }], ['Lights and plugs', 'Standby panel', 'load', { amps: 60 }], ['Sump pump', 'Standby panel', 'motor', { fla: 16.7 }], ['EV charger', 'Standby panel', 'load', { amps: 40, pf: 1, shed: true }]]);
    const a = d.items.find(i => i.type === 'ats'), x = Math.max(...d.items.map(i => i.x)) + 170, g = item(d, 'generator', x, a.y - 208, { tag: 'Generator', volts: 208, kva: 62.5, kw: 50, startKva: 90, mark: 'bonded', xd: 12 }), b = item(d, 'breaker', x, a.y - 104, { tag: 'Gen breaker', rating: 175, kaic: 22 });
    wire(d, g.id, b.id, { tag: '' }); wire(d, b.id, a.id, { tag: '' }); return d; } },
  standby: { name: 'Standby generator on two breakers (needs an interlock)', make: () => {
    const d = build('Standby power', [['Utility', null, 'utility', { volts: 208, faultKA: 22 }], ['Normal', 'Utility', 'breaker', { rating: 200 }], ['Emergency panel', 'Normal', 'bus', { rating: 225 }], ['Life safety', 'Emergency panel', 'load', { amps: 60 }], ['Jockey pump', 'Emergency panel', 'motor', { fla: 10.6 }]]);
    const bus = d.items.find(i => i.type === 'bus'), g = item(d, 'generator', bus.x + 190, 60, { tag: 'Generator', volts: 208, kva: 100 }), b = item(d, 'breaker', bus.x + 190, 178, { tag: 'Emergency', rating: 200, open: true });
    wire(d, g.id, b.id, { tag: '' }); wire(d, b.id, bus.id, { tag: '' }); return d; } },
  mcc: { name: 'Switchgear and MCC: 4.16 kV to 600 V motors', make: () => build('Switchgear and MCC', [
    ['Utility 27.6 kV', null, 'utility', { volts: 27600, faultKA: 10 }], ['Main switch', 'Utility 27.6 kV', 'switch', { rating: 600 }], ['T1', 'Main switch', 'transformer', { volts: 4160, kva: 3000, z: 6, xr: 8 }], ['CB-T1', 'T1', 'breaker', { rating: 1200, kaic: 25 }], ['SWGR-1', 'CB-T1', 'switchgear', { rating: 1200, kaic: 25 }],
    ['52-1', 'SWGR-1', 'breaker', { rating: 1200, kaic: 25 }], ['T2', '52-1', 'transformer', { volts: 600, kva: 1000, z: 5.75, xr: 6 }, { lenM: 60, size: '1/0 AWG' }], ['CB-T2', 'T2', 'breaker', { rating: 1200, kaic: 42 }], ['MCC-1', 'CB-T2', 'mcc', { rating: 1200, kaic: 42 }],
    ['MS-1', 'MCC-1', 'starter', {}], ['Pump 1', 'MS-1', 'motor', { fla: 125, hp: 125 }, { lenM: 40 }], ['MS-2', 'MCC-1', 'starter', {}], ['Fan 1', 'MS-2', 'motor', { fla: 77, hp: 75 }, { lenM: 55 }], ['CB-VFD', 'MCC-1', 'breaker', {}], ['VFD-1', 'CB-VFD', 'vfd', {}], ['Pump 2', 'VFD-1', 'motor', { fla: 99, hp: 100 }, { lenM: 35 }],
    ['52-2', 'SWGR-1', 'breaker', { rating: 1200, kaic: 25 }], ['Compressor', '52-2', 'motor', { fla: 90, pf: .9, eff: .94 }, { lenM: 80, size: '1/0 AWG' }]]) },
  plant: { name: 'Load flow study: 13.8 kV plant with tie breakers and capacitor sizing', make: plant },
  transmission: { name: 'Power system study: two stations, 345 kV lines and a 46 kV load', make: transmission },
  panel: { name: 'Transformer and 120/208 V panel with branch circuits', make: () => { const d = build('Lighting and receptacle panel', [
    ['Utility 600 V', null, 'utility', { volts: 600, faultKA: 18 }], ['Main', 'Utility 600 V', 'breaker', {}], ['Panel A 600 V', 'Main', 'bus', { rating: 400 }], ['CB-T1', 'Panel A 600 V', 'breaker', {}], ['T1', 'CB-T1', 'transformer', { volts: 208, z: 4, spare: 25 }, { lenM: 10 }], ['CB-LP', 'T1', 'breaker', {}], ['Panel LP', 'CB-LP', 'panel', { rating: 225 }, { lenM: 5 }]]);
    return circuits(d, 'Panel LP', 208, 3, [['light', 6], ['recept', 8], ['water', 1], ['heat', 2, { each: 5 }], ['ac', 1], ['ev', 1], ['other', 2, { name: 'Copier' }], ['spare', 2]]); } },
  housegen: { name: 'House with a standby generator: meter base, transfer switch and every wire', make: () => {
    const run = (lenM, more) => ({ lenM, raceway: 'EMT', neutral: true, ...more });
    const d = build('House with standby generator', [['Utility', null, 'utility', { volts: 240, phase: 1, faultKA: 10 }], ['Meter base', 'Utility', 'switch', { rating: 200, kind: 'meter' }], ['Main', 'Meter base', 'breaker', { rating: 200 }, run(2)], ['Transfer switch', 'Main', 'ats', { rating: 200, neut: 'solid' }, run(1)], ['House panel', 'Transfer switch', 'panel', { rating: 200, method: 'dwelling', area: 140 }, run(3)]]);
    const a = d.items.find(i => i.type === 'ats'), g = item(d, 'generator', a.x + 215, a.y - 208, { tag: 'Generator', volts: 240, phase: 1, kva: 32, kw: 32 }), b = item(d, 'breaker', a.x + 215, a.y - 104, { tag: 'Gen breaker', rating: 150 });
    wire(d, g.id, b.id, { tag: '' }); wire(d, b.id, a.id, { tag: '', ...run(15) }); return circuits(d, 'House panel', 240, 1, [['light', 5], ['recept', 8], ['dryer', 1], ['ac', 1]]); } },
  house: { name: 'House: 120/240 V panel, dwelling demand', make: () => { const d = build('House service', [['Utility 240 V', null, 'utility', { volts: 240, phase: 1, faultKA: 10 }], ['Main', 'Utility 240 V', 'breaker', {}], ['House panel', 'Main', 'panel', { rating: 200, method: 'dwelling', area: 140 }, { lenM: 8 }]]);
    return circuits(d, 'House panel', 240, 1, [['light', 5], ['recept', 8], ['range', 1], ['dryer', 1], ['water', 1], ['heat', 2], ['ac', 1], ['ev', 1]]); } },
  feeder: { name: 'Protection study: 4.8 kV feeder with relay and recloser', make: () => { const d = build('Feeder protection study', [
    ['Supply 44 kV', null, 'utility', { volts: 44000 }], ['T1', 'Supply 44 kV', 'transformer', { volts: 4800, kva: 10000, z: 6, xr: 99999 }], ['Station bus', 'T1', 'switchgear', {}],
    ['F1', 'Station bus', 'breaker', { curve: 'U3', pickup: 600, dial: 6, inst: 3938, instB: 2914 }], ['Line A', 'F1', 'line', { r: .277, xl: .352, len: 4 }], ['F1R1', 'Line A', 'recloser', { curve: 'U4', pickup: 600, dial: 4, inst: 4350, instB: 2200 }], ['Line B', 'F1R1', 'line', { r: .277, xl: .352, len: 4 }],
    ['Customer', 'Line B', 'bus', {}], ['FU2', 'Customer', 'fuse', {}], ['T2', 'FU2', 'transformer', { volts: 600, kva: 750, z: 5, xr: 5 }], ['Plant load', 'T2', 'load', { kva: 500 }]]); d.unit = 'm'; d.study.vmin = 88; return d; } }
};
/** Fills a panel with circuits: [kind, how many, values]. */
function circuits(d, label, v, p, rows) { const i = d.items.find(q => q.tag === label); for (const [kind, n, extra] of rows) for (let k = 0; k < n; k++) panels.add(i, kind, v, p, wireOhms, extra); d.unit = 'm'; return d; }
/** A 13.8 kV to 4.16 kV plant with three 600 V unit substations. Motor amps and power factors are typical values. */
function plant() {
  const rows = [['Utility 13.8 kV', null, 'utility', { volts: 13800, faultKA: 52.3, xr: 120 }], ['Bus11', 'Utility 13.8 kV', 'bus', {}], ['CB1', 'Bus11', 'breaker', { rating: 1200, kaic: 60 }], ['T1', 'CB1', 'transformer', { volts: 4160, kva: 2000, z: 5.5, xr: 7, tap: 5 }], ['CB2', 'T1', 'breaker', { rating: 2000, kaic: 18 }], ['Bus2', 'CB2', 'switchgear', {}]];
  const unit = (n, cb, cable, tx, main, bus, motors, lump) => { rows.push([cb, 'Bus2', 'breaker', { rating: 1200, kaic: 18 }], [tx, cb, 'transformer', { volts: 600, kva: 500, z: 5.75, xr: 4.7, conn: 'D-D' }, { tag: cable, lenM: 100, size: '6 AWG' }], [main, tx, 'breaker', {}], [bus, main, 'mcc', {}]); motors.forEach(([m, hp, fla]) => rows.push(['CB-' + m, bus, 'breaker', {}], [m, 'CB-' + m, 'motor', { hp, fla, pf: .913, lrc: 4 }])); rows.push(['CB-' + lump, bus, 'breaker', {}], [lump, 'CB-' + lump, 'load', { kva: 50, pf: .85, cp: 50 }]); };
  unit(1, 'CB3', 'C1', 'T2', 'CB6', 'Bus4', [['Mtr1', 50, 49.8], ['Mtr2', 75, 73.6], ['Mtr4', 75, 73.6]], 'Lump1'); unit(2, 'CB4', 'C3', 'T4', 'CB7', 'Bus8', [['Mtr5', 50, 49.8], ['Mtr6', 100, 95], ['Mtr7', 100, 83.3]], 'Lump3'); unit(3, 'CB5', 'C4', 'T5', 'CB8', 'Bus7', [['Mtr8', 50, 43.6], ['Mtr9', 75, 63.7], ['Mtr10', 75, 73.6]], 'Lump4');
  rows.push(['CB-T6', 'Bus7', 'breaker', {}], ['T6', 'CB-T6', 'transformer', { volts: 208, kva: 100, z: 2.6, xr: 1.9 }], ['Bus9', 'T6', 'panel', { rating: 400 }], ['Load1', 'Bus9', 'load', { kva: 75, pf: 1, cp: 0 }]);
  rows.push(['Tie 25', 'Bus4', 'breaker', { open: true }], ['Tie 26', 'Bus8', 'breaker', { open: true }]);
  const d = build('Plant load flow study', rows), id = q => d.items.find(i => i.tag === q).id; wire(d, id('Tie 25'), id('Bus8'), { tag: '' }); wire(d, id('Tie 26'), id('Bus7'), { tag: '' }); d.unit = 'm'; d.study.vmin = 98; d.study.vmax = 102; return arrange(d);
}
function transmission() {
  const d = blank('Two-station power system'), ids = {}, add = (label, type, x, y, props, ...from) => { ids[label] = item(d, type, x, y, { ...props, tag: label }).id; for (const q of from) wire(d, ids[q], ids[label], { tag: '' }); }, line = (r, xl) => ({ r, xl, r0: r * 10 / 3, x0: xl * 3, per: 'total' }); // zero-sequence values of 32.4 + j162 and 48.6 + j243 ohms
  const side = (g, gx, v, kva, cbg, b1, tx, b2, c1, c2, l1, l2, out, inn, ohms) => { add(g, 'generator', gx, 60, { volts: v, kva, xd: 22, x2: 23, x0: 8 }); add(cbg, 'breaker', gx, 150, {}, g); add(b1, 'bus', gx, 230, {}, cbg); add(tx, 'transformer', gx, 320, { volts: 345000, kva, z: 13, xr: 99999 }, b1); add(b2, 'bus', gx, 410, {}, tx); add(c1, 'breaker', inn, 500, {}, b2); add(c2, 'breaker', out, 500, {}, b2); add(l1, 'line', inn, 600, line(...ohms), c1); add(l2, 'line', out, 600, line(...ohms), c2); };
  side('Gen1', 150, 20000, 200000, 'CB-G1', 'Bus1', 'T1', 'Bus2', 'CB1', 'CB3', 'Line1', 'Line3', 60, 240, [9.72, 54]); side('Gen3', 945, 21000, 150000, 'CB-G3', 'Bus6', 'T2', 'Bus5', 'CB2', 'CB4', 'Line2', 'Line4', 1110, 780, [14.58, 81]);
  add('Bus4', 'bus', 540, 710, {}, 'Line1', 'Line2'); add('T4', 'transformer', 540, 800, { volts: 46000, kva: 200000, z: 12, xr: 99999 }, 'Bus4'); add('CB-T4', 'breaker', 540, 890, {}, 'T4'); add('Bus8', 'bus', 540, 970, {}, 'CB-T4'); add('Bus3', 'bus', 540, 1240, {}, 'Line3', 'Line4'); add('T3', 'transformer', 540, 1150, { volts: 46000, kva: 200000, z: 12, xr: 99999 }, 'Bus3'); add('CB-T3', 'breaker', 540, 1060, {}, 'T3'); wire(d, ids['CB-T3'], ids.Bus8, { tag: '' }); add('Load1', 'load', 700, 1070, { kva: 175000, pf: .9, cp: 0 }, 'Bus8'); return d;
}
const STUDY = { vmin: 95, vmax: 105, loading: 100, low: 98, high: 101, shareLow: 20, shareHigh: 25, energy: .07, years: 10, margin: .3, hours: 8760, startMin: 80, startBus: 90, waste: 10 };
function cleanStudy(s) { const out = { ...STUDY }; if (s && typeof s === 'object') for (const k of Object.keys(STUDY)) if (pos(s[k]) || (s[k] === 0 && (k === 'waste' || k.startsWith('share')))) out[k] = Math.max(0, num(s[k])); if (Array.isArray(s?.banks)) out.banks = s.banks.slice(0, 20).filter(b => Array.isArray(b) && b.length === 6 && b.every(x => num(x) !== null && num(x) >= 0)).map(b => b.map(Number)); return out; }
/** Accepts a saved drawing only when every part is usable; unknown fields are dropped. */
function clean(raw) {
  if (!raw || typeof raw !== 'object') throw Error('This is not a one-line drawing.');
  if (Array.isArray(raw.nodes)) return fromDesigner(raw.nodes, raw);
  if (raw.schema !== 'ewb.one-line.v1' || !Array.isArray(raw.items) || !Array.isArray(raw.wires)) throw Error('This is not a one-line drawing.');
  if (raw.items.length > 500 || raw.wires.length > 1000) throw Error('The drawing is too large (500 items at most).');
  const d = { ...blank(String(raw.name || 'Imported drawing').slice(0, 120)), unit: raw.unit === 'm' ? 'm' : 'ft', motorFault: raw.motorFault === true }, ids = new Set();
  const value = (v, like) => typeof like === 'boolean' ? v === true : typeof v === 'string' ? v.slice(0, 80) : typeof v === 'number' && Number.isFinite(v) ? v : null;
  for (const i of raw.items) { if (!i || !Object.hasOwn(TYPES, i.type) || typeof i.id !== 'string' || ids.has(i.id)) throw Error('The drawing has equipment this app cannot read.'); ids.add(i.id);
    const o = { id: i.id, type: i.type, tag: String(i.tag || '').slice(0, 60), x: num(i.x) || 0, y: num(i.y) || 0, notes: String(i.notes || '').slice(0, 500) }; for (const [k, like] of Object.entries(TYPES[i.type].props)) o[k] = k in i ? value(i[k], like) : like; if (i.type === 'panel' && Array.isArray(i.circuits) && i.circuits.length) o.circuits = panels.clean(i.circuits); if (i.type === 'panel' && Array.isArray(i.points)) { const points = panels.branch.clean(i.points, o.circuits); if (points.length) o.points = points; } if (i.type === 'load' && i.kind === 'lcp' && i.lcp) { const p = lighting?.clean(i.lcp); if (p) o.lcp = p; } d.items.push(syncLoad(o)); }
  for (const w of raw.wires) { if (!w || !ids.has(w.from) || !ids.has(w.to)) throw Error('The drawing has a wire with a missing end.'); const made = wire(d, w.from, w.to, { tag: String(w.tag || '').slice(0, 30), lenM: pos(w.lenM), size: area(w.size) ? String(w.size) : '', sets: pos(w.sets), material: w.material === 'aluminum' ? 'aluminum' : 'copper', ampacity: pos(w.ampacity), ...(pos(w.factor) && w.factor < 1 ? { factor: Number(w.factor) } : {}), ...(typeof w.raceway === 'string' && w.raceway ? { raceway: w.raceway.slice(0, 60) } : {}), ...(w.neutral === true ? { neutral: true } : {}), ...(Object.hasOwn(RUNS, w.run) ? { run: w.run } : {}), ...(area(w.bond) ? { bond: String(w.bond) } : {}), ...(pos(w.wireArea) ? { wireArea: Number(w.wireArea) } : {}), ...Object.fromEntries(['tMin', 'tMax'].flatMap(k => num(w[k]) !== null ? [[k, num(w[k])]] : [])), ...(pos(w.jointMm) ? { jointMm: Number(w.jointMm) } : {}) }); if (made && typeof w.id === 'string' && w.id && w.id.length < 61 && !ids.has(w.id)) { made.id = w.id; ids.add(w.id); } } // a wire keeps its id, so exports can be matched up later
  d.study = cleanStudy(raw.study); d.revisions = (Array.isArray(raw.revisions) ? raw.revisions : []).slice(-10).flatMap(v => { try { const c = clean({ schema: raw.schema, name: v.name, items: v.items, wires: v.wires }); return [{ name: c.name, at: num(v.at) || 0, items: c.items, wires: c.wires }]; } catch { return []; } });
  return syncPanelFeeders(d);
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
/** What a panel's circuits take together, for the studies and the files. */
const panelLoad = (i, v, p) => { const w = panels.work(i, v, p, wireOhms); if (i.circuits?.length && i.circuits.every(c => c.feeder) && pos(i.amps)) return { va: (p === 3 ? SQRT3 : 1) * v * pos(i.amps), pf: pos(i.pf) || .95 }; return { va: w.va, pf: w.pf || 1 }; };
const under = a => RATINGS.reduce((best, v) => v <= a + 1e-9 ? v : best, null);
const api = { syncPanelFeeders, addFeeder, linkFeeders, poleChoices, fedBy, supplyAt, TYPES, LIMIT, circuit, pick, put, copyWire, RUNS, splitter, welder, meter, lighting, lcp, syncLoad, addTaps, splitterDrawing, area, KOHM, under, panels, panelLoad, FT, RELAY, tie, lineOhms, wireOhms, blocked, held, calculate, trace, arrange, blank, item, wire, build, clean, templates, tag, wireName, fmt: f, uid, nextTag, nextWire, sizes: m => calc.tables[m === 'aluminum' ? 'aluminum' : 'copper'].map(r => r[0]), num, pos };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBOneLine = api;
})(typeof globalThis === 'object' ? globalThis : this);
