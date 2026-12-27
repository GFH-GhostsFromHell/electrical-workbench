/*
 * Panel designer: what is wired to each breaker, and what flows in every length of it. No page code here.
 *
 * A panel keeps a list of points (receptacles, lights, boxes, motors). Each point names the point it is wired from
 * (none means the panel) and the circuits that serve it, so receptacles in a row are drawn in a row but are electrically in parallel.
 *  - Every current is a phasor at its own phase angle and power factor. The current in a length of wire is the sum of what is past it.
 *  - A neutral shared by circuits carries the vector sum of their currents. Third-harmonic current is summed on its own at three times the
 *    angle: it adds on a three-phase neutral and cancels on a 120/240 V one.
 *  - Voltage drop follows each hot and its neutral length by length. A length that was not entered is never taken as zero.
 */
(function (root) {
'use strict';
const pos = v => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };
const C = (re = 0, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im), mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re), abs = a => Math.hypot(a.re, a.im), polar = (m, deg) => C(m * Math.cos(deg * Math.PI / 180), m * Math.sin(deg * Math.PI / 180)), arg = a => Math.atan2(a.im, a.re) * 180 / Math.PI, inv = a => { const m = a.re * a.re + a.im * a.im; return C(a.re / m, -a.im / m); };
const lag = pf => Math.acos(Math.min(1, Math.max(.05, pf))) * 180 / Math.PI;

// name, group, load of one, unit, power factor, continuous, outlet (counts toward Rule 8-304), receptacle rating, circuit kind
const T = (name, group, each, unit, pf, cont, more) => ({ name, group, each, unit, pf, cont, ...more });
const POINTS = {
  recept: T('Duplex receptacle', 'Receptacles', 1, 'A', .95, false, { outlet: true, amps: 15, kind: 'recept' }),
  split: T('Split receptacle', 'Receptacles', 5, 'A', .95, false, { outlet: true, amps: 15, kind: 'recept', hint: 'Load on each half' }),
  tslot: T('T-slot receptacle', 'Receptacles', 1, 'A', .95, false, { outlet: true, amps: 20, kind: 'recept' }),
  gfci: T('GFCI receptacle', 'Receptacles', 1, 'A', .95, false, { outlet: true, amps: 15, kind: 'recept' }),
  dedicated: T('Dedicated receptacle', 'Receptacles', 10, 'A', .95, false, { outlet: true, kind: 'other' }),
  light: T('Light', 'Lighting', 1, 'A', .95, true, { outlet: true, kind: 'light' }),
  switch1: T('Single-pole switch', 'Lighting', 0, 'A', 1, false, { pass: true }),
  switch3: T('Three-way switch', 'Lighting', 0, 'A', 1, false, { pass: true }),
  switch4: T('Four-way switch', 'Lighting', 0, 'A', 1, false, { pass: true }),
  jbox: T('Junction box', 'Boxes', 0, 'A', 1, false, { pass: true, box: true }),
  pull: T('Pull box', 'Boxes', 0, 'A', 1, false, { pass: true, box: true }),
  disconnect: T('Disconnect switch', 'Motors', 0, 'A', 1, false, { pass: true }),
  starter: T('Motor starter', 'Motors', 0, 'A', 1, false, { pass: true }),
  soft: T('Soft starter', 'Motors', 0, 'A', 1, false, { pass: true }),
  vfd: T('Drive (VFD)', 'Motors', 0, 'A', 1, false, { pass: true }),
  motor: T('Motor', 'Motors', 10, 'A', .85, true, { kind: 'motor' }),
  hvac: T('Heating or cooling unit', 'Equipment', 16, 'A', .9, false, { kind: 'ac' }),
  heater: T('Electric heater', 'Equipment', 1500, 'W', 1, true, { kind: 'heat' }),
  appliance: T('Appliance', 'Equipment', 1000, 'W', .95, false, { kind: 'other' }),
  ev: T('EV charger', 'Equipment', 32, 'A', 1, true, { kind: 'ev' }),
  transformer: T('Small transformer', 'Equipment', 1000, 'VA', .9, false, { kind: 'other' }),
  other: T('Other load', 'Equipment', 1000, 'W', .95, false, { kind: 'other' }),
  // Smoke alarms are on house wiring. Fire alarm field devices are on the control unit's own circuits, never on a branch circuit.
  smoke: T('Smoke alarm', 'Smoke alarms', .1, 'A', 1, true, { outlet: true, kind: 'light', alarm: true }),
  smokeco: T('Smoke and CO alarm', 'Smoke alarms', .1, 'A', 1, true, { outlet: true, kind: 'light', alarm: true }),
  faunit: T('Fire alarm control unit', 'Fire alarm system', 2, 'A', .95, true, { kind: 'other', alarm: true, control: true }),
  fadet: T('Fire detector', 'Fire alarm system', 0, 'A', 1, false, { pass: true, field: true }),
  fapull: T('Manual station', 'Fire alarm system', 0, 'A', 1, false, { pass: true, field: true }),
  fahorn: T('Horn or strobe', 'Fire alarm system', 0, 'A', 1, false, { pass: true, field: true })
};
const UNITS = ['A', 'W', 'VA', 'kW'], MOST = 400;

/** Angle of each leg to neutral. 120/240 V legs are opposite; legs taken from a wye are 120 degrees apart. */
const angles = L => L.np === 3 ? [0, -120, 120] : L.np === 2 ? (Math.abs(L.ln * 2 - L.v) < .02 * L.v ? [0, 180] : [0, -120]) : [0];
/**
 * Current in a shared neutral. `list` holds { amps, pf, angle, third }: rms amps, power factor, angle of its phase, third harmonic in % of the fundamental.
 * Harmonics are taken in step with their own voltage, which is right for loads of one kind and near the highest for a mix.
 */
function neutral(list) {
  let one = C(), three = C(), sum = 0;
  for (const q of list) { const h = Math.max(0, Number(q.third) || 0) / 100, base = q.amps / Math.sqrt(1 + h * h); one = add(one, polar(base, q.angle - lag(q.pf ?? 1))); three = add(three, polar(base * h, 3 * q.angle)); sum += q.amps; }
  return { amps: Math.hypot(abs(one), abs(three)), fundamental: abs(one), third: abs(three), sum };
}
/** Voltage across each load if the shared neutral opens. Loads are taken as fixed impedances. */
function openNeutral(list, ln) {
  const live = list.filter(q => q.amps > 0); if (live.length < 2) return null; let top = C(), y = C();
  const parts = live.map(q => { const V = polar(ln, q.angle), Y = mul(polar(q.amps, q.angle - lag(q.pf ?? 1)), inv(V)); top = add(top, mul(Y, V)); y = add(y, Y); return V; });
  if (abs(y) < 1e-9) return null; const at = mul(top, inv(y)); return live.map((q, n) => ({ ...q, volts: abs(sub(parts[n], at)) }));
}

const typeOf = p => POINTS[p.type] || POINTS.other, count = p => { const n = Number(p.qty); return Number.isFinite(n) && n >= 0 && p.qty !== null && p.qty !== '' && p.qty !== undefined ? n : 1; };
const served = (panel, id) => (panel.points || []).filter(p => p.on.includes(id)), hasPoints = (panel, id) => !!panel && served(panel, id).length > 0;
const powerFactor = p => Math.min(1, pos(p.pf) || typeOf(p).pf);
/** Amps of one point at the voltage it sees. Three-phase loads use `w` = √3. */
function ampsOf(p, volts, w = 1) { if (typeOf(p).pass) return 0; const n = (Number(p.each) || 0) * count(p), pf = powerFactor(p); return p.unit === 'A' ? n : n * (p.unit === 'kW' ? 1000 : 1) / (p.unit === 'VA' ? 1 : pf) / (w * volts); }

/** What a point draws, as [conductor, current, third-harmonic current] entries. `legs` gives the phase of each pole, `net` the neutral each circuit uses. */
function draws(p, X) {
  const out = [], t = typeOf(p); if (t.pass) return out; const h = Math.max(0, Number(p.third) || 0) / 100, phi = lag(powerFactor(p));
  const toNeutral = (id, pole) => { const a = X.angle[X.legs(id)[pole]]; if (a === undefined || (X.only && X.only !== id + ':' + pole)) return; const I = ampsOf(p, X.L.ln), base = I / Math.sqrt(1 + h * h), one = polar(base, a - phi), three = polar(base * h, 3 * a); out.push(['h:' + id + ':' + pole, one, three], ['n:' + X.net(id), one, three]); };
  for (const id of p.on) {
    const poles = X.legs(id).length; if (!poles) continue;
    if (p.type === 'split' && poles > 1) { toNeutral(id, 0); toNeutral(id, 1); }
    else if (poles === 1) toNeutral(id, 0);
    else if (poles === 2) { const [a, b] = X.legs(id).map(k => X.angle[k]), V = sub(polar(1, a), polar(1, b)), I = polar(ampsOf(p, X.L.v), arg(V) - phi); out.push(['h:' + id + ':0', I, C()], ['h:' + id + ':1', mul(I, C(-1)), C()]); }
    else X.legs(id).forEach((k, n) => out.push(['h:' + id + ':' + n, polar(ampsOf(p, X.L.v, Math.sqrt(3)), X.angle[k] - phi), C()]));
  }
  return out;
}

/**
 * Follows the wiring from the panel out.
 * X: { L, legs(id), net(id), ohms(length, size), size(id), metal(id), points?, only? }. Returns each point with its currents, conductors and voltage.
 */
function solve(panel, X) {
  const list = (X.points || panel.points || []).filter(p => !p.draft), by = new Map(list.map(p => [p.id, p])), kids = new Map(), out = new Map(); X.angle = angles(X.L);
  for (const p of list) { const k = by.has(p.from) ? p.from : null; kids.set(k, [...(kids.get(k) || []), p]); }
  const V0 = key => { const [kind, id, pole] = key.split(':'); return kind === 'n' ? C() : polar(X.L.ln, X.angle[X.legs(id)[pole]]); };
  const up = p => { // currents past this point, its own included
    const o = { p, I: new Map(), on: new Set(p.on), load: C(), kids: kids.get(p.id) || [] }; out.set(p.id, o);
    const put = (key, one, three) => { const q = o.I.get(key) || [C(), C()]; o.I.set(key, [add(q[0], one), add(q[1], three)]); };
    for (const [key, one, three] of draws(p, X)) put(key, one, three);
    for (const k of o.kids) { const q = up(k); for (const [key, [one, three]] of q.I) put(key, one, three); for (const id of q.on) o.on.add(id); }
    return o;
  };
  const down = (p, from) => {
    const o = out.get(p.id), known = pos(p.lenM) !== null && from.known; o.known = known; o.V = new Map(from.V); o.path = known ? from.path + pos(p.lenM) : null;
    for (const [key, [one]] of o.I) { const id = key.startsWith('h:') ? key.split(':')[1] : [...o.on].find(q => 'n:' + X.net(q) === key), z = pos(p.lenM) && id && X.ohms({ lenM: p.lenM, material: X.metal(id) }, p.size || X.size(id), 1), was = o.V.get(key) || V0(key); o.V.set(key, !z ? was : key[0] === 'n' ? add(was, mul(z, one)) /* current comes back, so the neutral rises */ : sub(was, mul(z, one))); }
    o.drops = known ? dropsAt(p, o) : []; o.drop = o.drops.length ? Math.max(...o.drops.map(q => q.percent)) : null; o.volts = o.drops.length ? Math.min(...o.drops.map(q => q.volts)) : null;
    for (const k of o.kids) down(k, o);
  };
  const dropsAt = (p, o) => p.on.flatMap(id => {
    const legs = X.legs(id), at = n => o.V.get('h:' + id + ':' + n) || V0('h:' + id + ':' + n), N = o.V.get('n:' + X.net(id)) || C(), say = (v, base, pole) => [{ id, pole, volts: v, base, percent: (1 - v / base) * 100 }];
    if (!legs.length) return []; const seen = n => !X.only || X.only === id + ':' + n; if (legs.length === 1) return seen(0) ? say(abs(sub(at(0), N)), X.L.ln, 0) : []; if (p.type === 'split') return [0, 1].filter(seen).flatMap(n => say(abs(sub(at(n), N)), X.L.ln, n));
    return say(abs(sub(at(0), at(1))), X.L.v, 0);
  });
  for (const p of kids.get(null) || []) { up(p); down(p, { V: new Map(), path: 0, known: true }); }
  return out;
}
/** Amps in one conductor, with its harmonic part. */
const rms = q => q ? Math.hypot(abs(q[0]), abs(q[1])) : 0;

/** Total load of one circuit from what is drawn on it, or null when no load is drawn: amps on its busiest pole, volt-amperes, watts, outlets and the part that is continuous. */
function load(panel, c, L, poles, legs) {
  const list = served(panel, c.id); if (!list.some(p => !typeOf(p).pass)) return null; /* boxes and switches alone do not replace a typed load */ const angle = angles(L), X = { L, legs: () => legs, net: id => id, angle }, sum = Array.from({ length: poles }, () => [C(), C()]), cont = Array.from({ length: poles }, () => 0); let S = C(), outlets = 0;
  for (const p of list) {
    const mine = { ...p, on: [c.id] }; if (typeOf(p).outlet) outlets += count(p);
    for (const [key, one, three] of draws(mine, X)) if (key[0] === 'h') { const n = Number(key.split(':')[2]); sum[n] = [add(sum[n][0], one), add(sum[n][1], three)]; if (p.cont === true) cont[n] += Math.hypot(abs(one), abs(three)); const V = polar(L.ln, angle[legs[n]]); S = add(S, mul(V, C(one.re, -one.im))); }
  }
  const poleAmps = sum.map(rms), amps = Math.max(...poleAmps), va = abs(S), h1 = Math.max(...sum.map(q => abs(q[0]))), h3 = Math.max(...sum.map(q => abs(q[1])));
  return { amps, poleAmps, va, watts: S.re, pf: va ? Math.min(1, S.re / va) : 1, outlets, cont: Math.min(amps, Math.max(...cont)), third: h1 ? h3 / h1 * 100 : 0, list };
}
/** Largest drop on a circuit with its own load alone, one leg at a time, which is the worst a shared neutral sees. Null while a length is missing. */
function worst(panel, c, L, legs, ohms, size, metal) {
  const points = served(panel, c.id), by = new Map((panel.points || []).map(p => [p.id, p])), need = new Map(); // boxes on the way that belong to other circuits
  for (let p of points) for (let n = 0; p && n < MOST; n++) { if (!need.has(p.id)) need.set(p.id, { ...p, on: p.on.includes(c.id) ? [c.id] : [], type: p.on.includes(c.id) ? p.type : 'jbox' }); p = by.get(p.from); }
  const poles = legs.length, runs = poles > 1 && points.some(p => p.type === 'split') ? [c.id + ':0', c.id + ':1'] : [null]; let top = null, far = 0, missing = false;
  for (const only of runs) for (const o of solve(panel, { L, legs: () => legs, net: id => id, ohms, size: () => size, metal: () => metal, points: [...need.values()], only }).values()) { if (!o.p.on.length) continue; if (!o.known) missing = true; else { far = Math.max(far, o.path); if (!typeOf(o.p).pass) for (const q of o.drops) top = Math.max(top ?? 0, q.percent); } }
  return { drop: missing ? null : top, partial: missing, far: missing ? null : far };
}

// ---- editing the wiring ----
let made = 0;
const newId = () => 'p' + Date.now().toString(36) + (made++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
function addPoint(panel, type, props) {
  if (!Object.hasOwn(POINTS, type)) throw Error('Unknown equipment.'); panel.points = panel.points || []; if (panel.points.length >= MOST) throw Error('A panel holds ' + MOST + ' drawn devices at most.');
  const t = POINTS[type], p = { id: newId(), type, name: '', from: null, on: [], lenM: null, qty: 1, each: t.each, unit: t.unit, pf: t.pf, cont: t.cont, third: null, size: '', ...props }; if (!p.on.length && !p.draft) throw Error('Pick a circuit first.'); panel.points.push(p); return p;
}
/** Puts a new point into the wire that ends at `at`. The first part keeps the length until it is changed. */
function insertBefore(panel, type, at, props) { const p = addPoint(panel, type, { from: at.from, on: [...at.on], lenM: at.lenM, ...props }); at.from = p.id; at.lenM = null; return p; }
/** Takes a point out. What it fed is wired to the point before it, with both lengths added when both are known. */
function removePoint(panel, id) {
  const p = panel.points?.find(q => q.id === id); if (!p) return; for (const k of panel.points) if (k.from === id) { k.from = p.from; k.lenM = pos(k.lenM) && pos(p.lenM) ? pos(k.lenM) + pos(p.lenM) : null; }
  panel.points = panel.points.filter(q => q !== p); for (const k of panel.points) if (k.sw?.includes(id)) k.sw = k.sw.filter(q => q !== id); if (!panel.points.length) delete panel.points;
}
function under(panel, id) { const out = new Set([id]); for (let grew = true; grew;) { grew = false; for (const p of panel.points || []) if (out.has(p.from) && !out.has(p.id)) { out.add(p.id); grew = true; } } return out; }
/** Wires a point from somewhere else. Refused when that would make a loop. */
function rewire(panel, id, from) { const p = panel.points?.find(q => q.id === id); if (!p || (from && (under(panel, id).has(from) || !panel.points.some(q => q.id === from))) || wrong(panel, p, from)) return false; p.from = from || null; return true; }
/** Why a point cannot be wired from there, or null. Fire alarm field devices belong to the control unit, and nothing else does. */
function wrong(panel, p, from) {
  const src = from ? (panel.points || []).find(q => q.id === from) : null, me = typeOf(p), up = src && typeOf(src);
  if (me.field && !(up?.field || up?.control)) return 'A fire alarm device is wired from the fire alarm control unit, not from a branch circuit.';
  return !me.field && up?.field ? 'Only fire alarm devices go on fire alarm wiring.' : null;
}
const isSwitch = p => /^switch[134]$/.test(p?.type);
/** Switches that control a load, in order from the supply. `sw` says it outright; without it, a light follows the switches it is wired from. */
function controls(panel, p) {
  const by = new Map((panel.points || []).map(q => [q.id, q])); if (typeOf(p).pass) return []; if (Array.isArray(p.sw)) return p.sw.map(id => by.get(id)).filter(isSwitch); if (p.type !== 'light') return [];
  const out = []; for (let q = by.get(p.from), n = 0; q && n < MOST; q = by.get(q.from), n++) { if (isSwitch(q)) out.unshift(q); else if (out.length || !(typeOf(q).box || q.type === 'light')) break; } return out;
}
/** The circuits as they work, not as the cable runs: every load across its own hots and neutral, so loads side by side are in parallel. Only a switch is in line with what it controls. */
function electrical(panel, w) {
  return w.rows.filter(q => !q.c.feeder).map(q => { const list = served(panel, q.c.id).filter(p => !p.draft); return { row: q, list, rungs: list.filter(p => !typeOf(p).pass).map(p => { const s = controls(panel, p), three = s.filter(z => z.type === 'switch3'); return { p, neutral: q.poles === 1 || p.type === 'split', sw: [...s.filter(z => z.type === 'switch1'), ...three.slice(0, 1), ...s.filter(z => z.type === 'switch4'), ...three.slice(1)] }; }), field: list.filter(p => typeOf(p).field) }; }).filter(q => q.rungs.length);
}
/** Takes a device and everything past it off its circuit. They stay on the board, still joined to each other, and count for nothing until connected again. */
function disconnect(panel, id) { const all = under(panel, id); for (const p of panel.points || []) if (all.has(p.id)) { p.on = []; p.draft = true; if (p.id === id) { p.from = null; p.lenM = null; } } }
/** Connect a board device only to a valid branch breaker or a device on that branch. */
function connectBoard(panel, id, source) {
  const list = panel.points || [], dest = list.find(p => p.id === id), from = source.pt ? list.find(p => p.id === source.pt) : null;
  if (!dest || (source.pt && !from) || (from && under(panel, dest.id).has(from.id))) throw Error('Choose a valid branch source; loops and linked feeders are not allowed.');
  const why = wrong(panel, dest, from?.id || null); if (why) throw Error(why);
  // An unassigned chain can be drawn first and then assigned to a breaker as a group.
  if (from?.draft) {
    if (!dest.draft) throw Error('An unconnected device cannot feed an assigned circuit.');
    dest.from = from.id; dest.lenM = null; return dest;
  }
  const ids = from ? from.on : [source.ckt], circuits = panel.circuits || [];
  if (!ids?.length || ids.some(id => !circuits.some(c => c.id === id && !c.feeder))) throw Error('Choose a valid branch source; loops and linked feeders are not allowed.');
  if (!dest.draft && (dest.on.length !== ids.length || !dest.on.every(id => ids.includes(id)))) throw Error('Cannot join independent branch circuits. Choose a device on the same circuit.');
  const descendants = under(panel,dest.id), assign = dest.draft ? list.filter(p => descendants.has(p.id)) : [dest];
  if (assign.some(p => !p.draft && p !== dest)) throw Error('Cannot join independent branch circuits.');
  if (ids.length > 1 && assign.some(p => !typeOf(p).pass && p.type !== 'split')) throw Error('Choose one branch breaker for this load. Use the individual circuit view for shared-neutral wiring.');
  dest.from = from?.id || null; dest.lenM = null;
  for (const p of assign) { p.on = [...ids]; delete p.draft; }
  return dest;
}
/** Removes a circuit from the wiring. Boxes and devices that no other circuit uses go with it. */
function dropCircuit(panel, id) { for (const p of [...(panel.points || [])]) if (p.on.includes(id)) { if (p.on.length > 1) p.on = p.on.filter(q => q !== id); else removePoint(panel, p.id); } }
/** Copies the wiring of one circuit to another. */
function copyWiring(panel, from, to) {
  const map = new Map(), list = served(panel, from); for (const p of list) map.set(p.id, newId()); if ((panel.points || []).length + list.length > MOST) throw Error('A panel holds ' + MOST + ' drawn devices at most.');
  for (const p of list) panel.points.push({ ...p, id: map.get(p.id), from: map.get(p.from) || null, on: [to], ...(p.sw ? { sw: p.sw.map(q => map.get(q)).filter(Boolean) } : {}) });
}
/** Keeps only usable points from a saved file: known equipment, circuits that exist and no loops. */
function clean(list, circuits) {
  const ids = new Set((circuits || []).filter(c => !c.feeder).map(c => c.id)), seen = new Set(), out = [], n = v => pos(v), text = (v, k) => typeof v === 'string' ? v.slice(0, k) : '';
  for (const p of (Array.isArray(list) ? list : []).slice(0, MOST)) {
    if (!p || typeof p !== 'object' || !Object.hasOwn(POINTS, p.type) || typeof p.id !== 'string' || !p.id || p.id.includes(':') || seen.has(p.id)) continue;
    const on = [...new Set(Array.isArray(p.on) ? p.on : [])].filter(q => ids.has(q)).slice(0, 3); if (!on.length && p.draft !== true) continue; const t = POINTS[p.type]; seen.add(p.id);
    out.push({ id: p.id.slice(0, 60), type: p.type, name: text(p.name, 60), from: typeof p.from === 'string' ? p.from : null, on, lenM: n(p.lenM), qty: Number.isFinite(Number(p.qty)) && p.qty !== null && Number(p.qty) >= 0 ? Number(p.qty) : 1, each: n(p.each) || 0, unit: UNITS.includes(p.unit) ? p.unit : t.unit, pf: n(p.pf) ? Math.min(1, n(p.pf)) : t.pf, cont: p.cont === true, third: n(p.third) ? Math.min(300, n(p.third)) : null, size: text(p.size, 20), ...(p.draft === true && !on.length ? { draft: true } : {}), ...(Array.isArray(p.sw) ? { sw: [...new Set(p.sw.filter(q => typeof q === 'string'))].slice(0, 12) } : {}), ...(Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: Math.max(-10000, Math.min(10000,p.x)), y: Math.max(-10000, Math.min(10000,p.y)) } : {}) });
  }
  const by = new Map(out.map(p => [p.id, p])); for (const p of out) if (p.sw) p.sw = p.sw.filter(q => isSwitch(by.get(q))); for (const p of out) { if (!by.has(p.from) || Boolean(by.get(p.from)?.draft) !== Boolean(p.draft)) p.from = null; const trail = new Set([p.id]); for (let q = by.get(p.from); q; q = by.get(q.from)) { if (trail.has(q.id)) { p.from = null; break; } trail.add(q.id); } }
  return out;
}
const api = { POINTS, UNITS, MOST, angles, neutral, openNeutral, lag, solve, load, worst, rms, ampsOf, typeOf, count, served, hasPoints, wrong, controls, electrical, disconnect, isSwitch, connectBoard, addPoint, insertBefore, removePoint, rewire, under, dropCircuit, copyWiring, clean, polar, abs, add };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBBranch = api;
})(typeof globalThis === 'object' ? globalThis : this);
