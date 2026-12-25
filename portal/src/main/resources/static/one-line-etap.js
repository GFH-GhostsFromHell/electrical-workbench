/*
 * One-line drawings to and from ETAP, as the XML file that ETAP itself writes with DataX > Export XML - One-Line
 * and reads with DataX > Import XML. The drawing keeps its layout, connections, supplies, lines, breakers and ratings.
 *
 * Only the values this app knows are written; ETAP fills in the rest with its own defaults.
 * Single-phase branches are written as balanced three-phase equivalents with the same kVA, kW and percent voltage drop,
 * because ETAP 19 will not join a single-phase transformer to a three-phase bus without its own phase adapter.
 * ETAP needs a bus between any two impedances and never joins two buses directly, so those are added here.
 * It never reads or writes ETAP's own project files (.oti, .mdf).
 */
(function (root) {
'use strict';
const engine = typeof module === 'object' && module.exports ? require('./one-line-engine.js') : root.EWBOneLine;
const { TYPES, FT, pos, num } = engine, SQ3 = Math.sqrt(3), GRID = 16, HP = .7457;
const esc = s => String(s).replace(/[^\x20-\x7e\u00a0-\uffff]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(Number(d)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n] ?? m);
/** The same item always gets the same ETAP identity. ETAP still adds a second copy when a file is imported twice. */
function guid(text) { const h = [0x811c9dc5, 0x1b873593, 0x9e3779b9, 0x85ebca6b].map((seed, n) => { let x = seed; for (const ch of text + '#' + n) x = Math.imul(x ^ ch.charCodeAt(0), 0x01000193) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; return ((x ^ x >>> 13) >>> 0).toString(16).padStart(8, '0'); }).join('').toUpperCase(); return `{${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-A${h.slice(17, 20)}-${h.slice(20)}}`; }
/** A number written as text, or null when it is not clearly one. A comma only groups thousands unless it is the file's decimal sign. */
function amount(text, comma) {
  let t = String(text ?? '').trim().replace(/[\u00a0\u202f]/g, ' ').replace(/^\u2212/, '-'); const grouped = /^[+-]?[1-9]\d{0,2}(?:([ ,])\d{3})(?:\1\d{3})*(?:\.\d+)?$/.exec(t);
  if (grouped && !(comma && grouped[1] === ',')) t = t.replace(/[ ,]/g, ''); else if ((comma ? /^[+-]?\d*,\d+$/ : /^[+-]?0?,\d+$/).test(t)) t = t.replace(',', '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t)) return null; const v = Number(t); return Number.isFinite(v) ? v : null;
}
const FEET = ['ft', 'mile', 'm', 'km']; // ETAP's length units, in its own order
// Symbol file, half width and half height on ETAP's sheet.
const LOOK = { BUS: ['abus3', 0, 50], UTIL: ['autil3', 300, 300], SYNGEN: ['asyngen3', 300, 300], XFORM2W: ['axform23', 700, 500], XLINE: ['aline3', 100, 500], CABLE: ['acable3', 100, 500], LVCB: ['aclvcb3', 200, 300], HVCB: ['achvcb3', 200, 300], RECLOSER: ['arecloser3', 200, 300], FUSE: ['acfuse3', 300, 300], SINGLESWITCH: ['a1Cswch3', 300, 300], CONTACTOR: ['accntc3', 300, 300], INDMOTOR: ['aindmtr3', 300, 300], LUMPEDLOAD: ['Alump3', 300, 300], STLOAD: ['astat3', 300, 300], CAPACITOR: ['Acap3', 200, 300] };

/** The drawing as ETAP elements joined pin to pin. */
function toNetwork(d) {
  const calc = engine.calculate(d), by = new Map(d.items.map(i => [i.id, i])), used = new Set(), notes = [], els = [], links = [], wiresAt = new Map(d.items.map(i => [i.id, []]));
  for (const w of d.wires) { wiresAt.get(w.from).push(w); wiresAt.get(w.to).push(w); }
  const name = s => { s = String(s || 'Item').replace(/[^\w .\-/]/g, '').trim().slice(0, 25) || 'Item'; let k = s, n = 2; while (used.has(k.toUpperCase())) k = s.slice(0, 21) + '-' + n++; used.add(k.toUpperCase()); return k; };
  // Bars and equipment keep their names first; anything added later works around them.
  const ids = new Map([...d.items].sort((a, b) => !!TYPES[b.type].bar - !!TYPES[a.type].bar).map(i => [i.id, name(i.tag || i.id)]));
  const make = (kind, id, key, x, y, a, extra) => { const e = { kind, id, key, x: Math.round(x * GRID + 2000), y: Math.round(y * GRID + 2000), a, n: els.length, ...extra }; els.push(e); return e; };
  const X = i => calc.items[i.id] || {}, kv = v => +(v / 1000).toFixed(6), r = (v, n = 6) => +(+v).toFixed(n);
  const addBus = (tag, v, x, y, i, p) => make('BUS', name(tag), 'bus:' + tag, x, y, { NominalkV: kv(v || 600), BasekV: kv(v || 600), Phase: 0, ContinuousAmp: i && pos(i.rating) || 0, SymmRMS: i && pos(i.kaic) || 0, VMag: 100, VAng: 0, VMaxLimit: pos(d.study?.vmax) || 105, VMinLimit: pos(d.study?.vmin) || 95 }, { v, bus: true, p });
  const el = new Map();
  for (const i of d.items) {
    const id = ids.get(i.id), x = X(i), v = x.v || pos(i.volts) || 600, p = x.p || 3, w = p === 1 ? 1 : SQ3, closed = i.open === true ? { Status: 1, PdeStatus: 'Open' } : { Status: 0, PdeStatus: 'Closed' }, rate = pos(i.rating) || x.useRating || 0, ka = pos(i.kaic) || 0; let e;
    const two = (kind, a) => make(kind, id, i.id, i.x, i.y, a, { v, p, two: true, device: !!TYPES[i.type].device, open: i.open === true });
    if (TYPES[i.type].bar) { used.delete(id.toUpperCase()); e = addBus(id, v, i.x, i.y, i, p); e.key = i.id;
      const list = i.type === 'panel' && i.circuits?.length ? engine.panelLoad(i, v, p) : null;
      if (list ? list.va : i.type === 'panel' && pos(i.amps)) { const pf = list ? list.pf : pos(i.pf) || .95, s = list ? list.va / 1000 : w * v * pos(i.amps) / 1000, l = make('LUMPEDLOAD', name(id + ' load'), i.id + ':load', i.x + 70, i.y + 75, lump(s, pf, 50, v), { v, p }); links.push([e, l, 0]); } }
    else if (i.type === 'utility') {
      const f = pos(i.faultKA), g = pos(i.faultLG) || f, m = f ? w * v * f : 1e8, m1 = g ? w * v * g : 1e8, xr = pos(i.xr) || 10, z1 = 1e7 / m, z0 = Math.max(z1 / 100, 3e7 / m1 - 2 * z1), rx = z => { const q = z / Math.hypot(1, xr); return [r(q), r(q * xr)]; }, [r1, x1] = rx(z1), [r0, x0] = rx(z0);
      if (!f) notes.push(id + ' has no fault level, so ETAP gets a very strong supply (100 000 MVA). Enter the utility’s value there.');
      e = make('UTIL', id, i.id, i.x, i.y, { KV: kv(v), Phase: 0, ThreePhase: r(m, 3), OnePhase: r(m1, 3), ThreePhaseXoverR: xr, OnePhaseXoverR: xr, kAsc3p: r(m / SQ3 / v), kAsc1p: r(m1 / SQ3 / v), PosR: r1, PosX: x1, NegR: r1, NegX: x1, ZeroR: r0, ZeroX: x0, GroundingConnection: 0, VoltageMagnitude: pos(i.vset) || 100, VoltageAngle: 0, PdeStatus: 'Swing' }, { v, p, source: true });
    } else if (i.type === 'generator') {
      const s = pos(i.kva) || 100, xd = pos(i.xd) || 15, mode = { voltage: 'Voltage Control', mvar: 'Mvar Control' }[i.mode] || 'Swing', mw = num(i.mw);
      e = make('SYNGEN', id, i.id, i.x, i.y, { KV: kv(v), MVA: s, MW: r(s * .85), PowerFactor: 85, Poles: 4, RPM: 1800, PdeStatus: mode, VoltageMagnitude: pos(i.vset) || 100, VoltageAngle: 0, RealPower: mw === null ? r(s * .85) : mw * 1000, ReactivePower: (num(i.mvar) || 0) * 1000, MaxQ: r(s * .6), MinQ: r(-s * .3), XdDoublePrime: xd, XqDoublePrime: xd, XdPrime: r(xd * 1.5), XqPrime: r(xd * 2), Xd: r(xd * 8), Xq: r(xd * 8), X2: pos(i.x2) || xd, X0: pos(i.x0) || r(xd / 2), X1: r(xd * .7), XOverR: 99999, XOverR2: 99999, XOverR0: 99999, PrimConnectionButton: 0, PrimGroundingType: i.ground === 'YG' ? 1 : 0 }, { v, p, source: true });
    } else if (i.type === 'transformer') {
      const [a, b] = String(i.conn || 'D-YG').split('-'), s = pos(i.kva) || x.rating || 100, vp = pos(i.vp) || x.vp || v, vs = pos(i.volts) || 208, z = pos(i.z) || 4, xr = pos(i.xr) || 3, shift = (a === 'D') !== (b === 'D') ? 30 : 0; if (!pos(i.kva)) notes.push(id + ' has no kVA on the drawing. ' + engine.fmt(s) + ' kVA, this app’s starting size, was written.');
      e = two('XFORM2W', { PrimkV: kv(vp), SeckV: kv(vs), AnsiMVA: s, AnsiMaxMVA: s, Class1MVA: s, Class2MVA: s, Class3MVA: s, DeratedClass1MVA: s, ZBaseMVA: s, AnsiPosZ: z, AnsiZeroZ: z, AnsiPosXR: xr, AnsiZeroXoverR: xr, PercentZPos: z, PercentZNeg: z, PrimPercentTap: num(i.tap) || 0, SecPercentTap: num(i.tapS) || 0, PrimFLA: r(s * 1000 / SQ3 / vp), SecFLA: r(s * 1000 / SQ3 / vs), PrimConnectionButton: a === 'D' ? 1 : 0, SecConnectionButton: b === 'D' ? 1 : 0, PrimGroundingType: a === 'YG' ? 1 : 0, SecGroundingType: b === 'YG' ? 1 : 0, PhaseShiftHL: shift, PhaseShiftPS: -shift, XFMRStandard: 0, MVAButton: s < 1000 ? 1 : 0, Phase: 0 }); e.vs = vs; e.ps = Number(i.phase) === 1 ? 1 : 3; e.z = true;
    } else if (i.type === 'line') {
      const whole = i.per === 'total', unit = whole ? 1 : FEET.indexOf(i.per), loop = p === 1 ? 2 : 1, r1 = (num(i.r) || 0) * loop, x1 = (num(i.xl) || 0) * loop, r0 = num(i.r0) ?? r1 * 3, x0 = num(i.x0) ?? x1 * 3, b = num(i.b) || 0;
      e = two('XLINE', { Length: whole ? 1 : pos(i.len) || 1, LengthUnit: unit, PerLength: 1, PerLengthUnit: unit, RPos: r1, RPos2: r1, RNeg: r1, RNeg2: r1, RZero: r0, RZero2: r0, XPos: x1, XNeg: x1, XZero: x0, YPos: b, YNeg: b, YZero: 0, BaseTemp1: 75, BaseTemp2: 75, MinTemp: 75, MaxTemp: 75, Phase: 0, BasekV: kv(v), CalcButton: 1 }); e.z = true;
    } else if (i.type === 'ats') {
      // A bus with one switch for each incoming supply. The switch in use is closed.
      e = addBus(id + ' bus', v, i.x, i.y + 55, i, p); e.key = i.id; e.ats = new Map(); wiresAt.get(i.id).filter(q => q.to === i.id).forEach((q, n) => { const off = engine.blocked(d, i, q), s = make('SINGLESWITCH', n ? name(id + (n > 1 ? ' ' + (n + 1) : ' emergency')) : id, i.id + ':' + n, i.x + (n ? 45 : -45) * Math.max(1, n), i.y, { ContinCurrent: rate, Voltage: kv(v), Status: off ? 1 : 0, PdeStatus: off ? 'Open' : 'Closed' }, { v, p, two: true, device: true, open: off }); links.push([s, e, 1]); e.ats.set(q.id, s); });
    } else if (i.type === 'breaker') e = v > 1000 ? two('HVCB', { MaxkV: kv(v), Contin: rate, Interrupting: ka, MaxInterrupting: ka, ElectricalStandard: 0, ...closed }) : two('LVCB', { ansiVoltage: kv(v), ansiCurrent: rate, ansiInterrupting: ka, SizeID: rate || '', ElectricalStandard: 0, TypeOfBreaker: 0, ...closed });
    else if (i.type === 'recloser') e = two('HVCB', { MaxkV: kv(v), Contin: rate, Interrupting: ka, MaxInterrupting: ka, ElectricalStandard: 0, ...closed }), notes.push(id + ' is a recloser. It is written as a high-voltage breaker.');
    else if (i.type === 'fuse') e = two('FUSE', { MaxkV: kv(v), Continuous: rate, Interrupting: ka, ...closed });
    else if (i.type === 'switch') e = two('SINGLESWITCH', { ContinCurrent: rate, Voltage: kv(v), ...closed });
    else if (i.type === 'starter') e = two('CONTACTOR', { ContinCurrent: rate, Voltage: kv(v), ...closed });
    else if (i.type === 'vfd') e = two('CONTACTOR', { ContinCurrent: rate, Voltage: kv(v), EquipmentName: 'Drive (VFD)', ...closed }), notes.push(id + ' is a drive. It is written as a closed contactor, so add ETAP’s own drive if you study it.');
    else if (i.type === 'motor') {
      // ETAP works out motor load from horsepower, efficiency and power factor. When amps are entered too, the efficiency they imply keeps both the same.
      const pf = pos(i.pf) || .85, own = pos(i.eff) || .9, kwIn = pos(i.fla) ? w * v * pos(i.fla) * pf / 1000 : 0, implied = pos(i.hp) && kwIn ? pos(i.hp) * HP / kwIn : 0, fits = implied > .3 && implied < 1, eff = fits ? implied : own, hp = kwIn && !fits ? kwIn * own / HP : pos(i.hp) || 0; if (implied && !fits) notes.push(id + ': the horsepower and amps entered do not agree. The amps were kept, as ' + engine.fmt(hp) + ' hp.');
      const a = pos(i.fla) || (hp ? hp * HP * 1000 / w / v / pf / eff : 0), lrc = pos(i.lrc) || 4, P = r(pf * 100, 4), F = r(eff * 100, 4); if (!a) notes.push(id + ' has no horsepower or amps, so it draws nothing in ETAP until you enter them.');
      e = make('INDMOTOR', id, i.id, i.x, i.y, { KV: kv(v), HP: r(hp, 4), MVA: r(w * v * a / 1000), IFL: r(a * w / SQ3), PF100: P, PF75: P, PF50: P, PFOver: P, EFF100: F, EFF75: F, EFF50: F, EFFOver: F, MVAButton: 1, Quantity: 1, Poles: 4, SF: 1, LRC: lrc * 100, PFlr: 20, PercentLoad0: 100, OverloadPercent: 100, ContDF: 100, X_R: 10, XPP: r(100 / lrc), XP: r(150 / lrc), X: r(100 / lrc), X2: r(100 / lrc), X0: r(100 / lrc), Phase: 0, PdeStatus: 'Continuous' }, { v, p });
    } else if (i.type === 'load') {
      const pf = pos(i.pf) || .9, s = pos(i.amps) ? w * v * pos(i.amps) / 1000 : pos(i.kva) || (pos(i.kw) ? pos(i.kw) / pf : 0), cp = pos(i.amps) ? 50 : Math.max(0, Math.min(100, num(i.cp) ?? 100)); if (!s) notes.push(id + ' has no load entered.');
      e = cp ? make('LUMPEDLOAD', id, i.id, i.x, i.y, lump(s, pf, cp, v), { v, p }) : make('STLOAD', id, i.id, i.x, i.y, { KV: kv(v), KVA: r(s), KW: r(s * pf), KVAButton: 1, PF: r(pf * 100, 4), Amps: r(s * 1000 / SQ3 / v), Quantity: 1, PercentLoad0: 100, ContDF: 100, Phase: 0, PdeStatus: 'Continuous' }, { v, p });
    } else if (i.type === 'capacitor') e = make('CAPACITOR', id, i.id, i.x, i.y, { KV: kv(v), KvarPerBank: pos(i.kvar) || 0, NumBanks: 1, UnitsButton: 1, PercentLoad0: 100, ContDF: 100, GroundingConnection: 1, Phase: 0, PdeStatus: 'Continuous' }, { v, p });
    el.set(i.id, e);
  }
  // A load entered in amps draws steady current. ETAP has no such load; half constant kVA and half impedance is the same near normal voltage.
  // Loads add no motor current to a fault here, so their machine reactances are written as very high.
  function lump(s, pf, cp, v) { return { KV: kv(v), MVA: r(s), PF: r(pf * 100, 4), IFL: r(s * 1000 / SQ3 / v), MVAButton: 1, ModelType: 'Conventional', MotorLoadPercent: cp, MTLoadPercent: cp, StaticLoadPercent: 100 - cp, LoadPercent0: 100, ContDF: 100, LRC: 600, XPP: 9999, XP: 9999, X: 9999, XOverR: 2.38, Phase: 0, PdeStatus: 'Continuous' }; }

  // Which pin a wire lands on: 0 is the supply side, 1 the load side.
  const pinOf = (i, w) => { const e = el.get(i.id); if (e.ats) return w.to === i.id ? [e.ats.get(w.id), 0] : [e, 0]; if (!e.two) return [e, 0]; const mine = wiresAt.get(i.id), ins = mine.filter(q => q.to === i.id); return [e, ins.length && ins.length < mine.length ? (w.to === i.id ? 0 : 1) : mine.length > 1 ? (mine[0] === w ? 0 : 1) : w.to === i.id ? 0 : 1]; };
  let joins = links.map(([a, b, n]) => [[a, a.two ? n : 0], [b, 0]]);
  for (const w of d.wires) {
    const f = by.get(w.from), t = by.get(w.to), a = pinOf(f, w), b = pinOf(t, w), x = calc.wires[w.id] || {}, size = w.size || x.size, sets = pos(w.sets) || x.sets || 1, z = size && pos(w.lenM) && engine.wireOhms({ ...w, lenM: 1000 * FT }, size, 1);
    if (!z) { if (pos(w.lenM)) notes.push(engine.wireName(d, w) + ' has a length but no size, so it is written as a plain connection.'); joins.push([a, b]); continue; }
    if (!w.size) notes.push(engine.wireName(d, w) + ' has no size on the drawing. ' + size + ', this app’s starting size, was written.');
    const v = x.v || a[0].vs || a[0].v || 600, loop = x.p === 1 || (calc.items[w.to] || {}).p === 1 && (calc.items[w.from] || {}).p === 1 ? 2 : 1, c = make('CABLE', name(w.tag ? 'Cable ' + w.tag : 'Cable' + (d.wires.indexOf(w) + 1)), w.id, (f.x + t.x) / 2 + (Math.abs(f.x - t.x) > 60 ? (t.x - f.x) / 2 : 0), (f.y + t.y) / 2, { LengthValue: r(d.unit === 'm' ? w.lenM : w.lenM / FT, 4), CableLengthUnit: d.unit === 'm' ? 2 : 0, CabSize: size.replace(/ (AWG|kcmil)$/, ''), PhaseValue: sets, OhmsPerLengthValue: 1000, OhmsPerLengthUnit: 0, ImpedanceUnits: 0, RPosValue: r(z.re * loop), XPosValue: r(z.im * loop), YPosValue: 0, RZeroValue: r(z.re * 3 * loop), XZeroValue: r(z.im * 3 * loop), YZeroValue: 0, BaseTemp: 75, MinTempValue: 75, MaxTempValue: 75, NumberOfWires: 3, BasekV: kv(v), Phase: 0, AmpacityUserDef: pos(w.ampacity) || x.ampacity || 0 }, { v, p: x.p || 3, two: true, z: true });
    joins.push([a, [c, 0]], [[c, 1], b]);
  }
  // One connection per pin: anything more needs a bus.
  const key = ([e, n]) => e.bus ? 'B' + e.n : e.n + ':' + n, same = (a, b) => a[0] === b[0] && (a[0].bus || a[1] === b[1]);
  const at = ([e, n]) => ({ v: n === 1 && e.vs || e.v, p: n === 1 && e.ps || e.p, side: e.two ? (n ? 1 : -1) : e.source ? 1 : -1 });
  let spare = 1; const extra = t => { while (used.has('NODE ' + spare)) spare++; const s = at(t), h = (LOOK[t[0].kind][2] + 250) / GRID; const b = addBus('Node ' + spare, s.v, (t[0].x - 2000) / GRID, (t[0].y - 2000) / GRID + s.side * h, null, s.p); b.auto = true; return b; };
  for (let again = true; again;) { again = false; const seen = new Map(); for (const j of joins) for (const t of j) if (!t[0].bus) seen.set(key(t), [...(seen.get(key(t)) || []), j]);
    for (const [k, list] of seen) if (list.length > 1) { const t = list[0].find(q => key(q) === k), far = j => j.find(q => key(q) !== k), first = list.find(j => far(j)?.[0].bus), b = first ? far(first)[0] : extra(t); joins = joins.map(j => !list.includes(j) || j === first ? j : j.map(q => key(q) === k ? [b, 0] : q)); if (!first) joins.push([t, [b, 0]]); again = true; break; } }
  joins = joins.filter(([a, b]) => !same(a, b));
  joins = joins.flatMap(([a, b]) => { if (!a[0].bus || !b[0].bus) return [[a, b]]; const s = make('SINGLESWITCH', name('Tie'), 'tie:' + a[0].id + ':' + b[0].id, ((a[0].x + b[0].x) / 2 - 2000) / GRID, ((a[0].y + b[0].y) / 2 - 2000) / GRID, { Voltage: kv(a[0].v || 600), ContinCurrent: 0, Status: 0, PdeStatus: 'Closed' }, { v: a[0].v, two: true, device: true }); return [[a, [s, 0]], [[s, 1], b]]; });
  // Every part of the system between impedances must hold a bus.
  const up = new Map(), find = q => { if (!up.has(q)) up.set(q, q); while (up.get(q) !== q) q = up.get(q); return q; }, tie = (a, b) => up.set(find(a), find(b)); for (const [a, b] of joins) tie(key(a), key(b)); for (const e of els) if (e.device) tie(e.n + ':0', e.n + ':1');
  const has = new Set(els.filter(e => e.bus).map(e => find(key([e, 0])))); for (const g of new Set(joins.map(([a]) => find(key(a))))) { if (has.has(g)) continue; const mine = joins.filter(([a]) => find(key(a)) === g), j = mine.find(q => q.some(t => t[0].z)) || mine[0], t = j.find(q => q[0].z) || j[0], o = j.find(q => q !== t), b = extra(t); joins.splice(joins.indexOf(j), 1, [t, [b, 0]], [o, [b, 0]]); }
  // Bus length and pins follow what is attached, left to right.
  for (const b of els.filter(e => e.bus)) { const on = joins.filter(j => j.some(t => t[0] === b)).map(j => ({ j, x: j.find(t => t[0] !== b)[0].x })).sort((a, c) => a.x - c.x); on.forEach((o, n) => { o.j.find(t => t[0] === b)[1] = n; }); b.l = Math.min(b.x - 500, ...on.map(o => o.x - 300)); b.r = Math.max(b.x + 500, ...on.map(o => o.x + 300)); }
  const one = d.items.filter(i => (X(i).p === 1 && !TYPES[i.type].device) || (i.type === 'transformer' && Number(i.phase) === 1)).map(i => ids.get(i.id));
  if (one.length) notes.push('Single-phase: ' + one.slice(0, 6).join(', ') + (one.length > 6 ? ' and ' + (one.length - 6) + ' more' : '') + '. These are written as balanced three-phase equivalents with the same kVA, kW and percent voltage drop. Their amps and fault levels in ETAP are not single-phase values.');
  return { els, joins, notes: [...new Set(notes)] };
}

function toXml(d, when = new Date()) {
  const names = d.items.map(i => (i.tag || i.id).toUpperCase()), twice = names.find((n, k) => names.indexOf(n) !== k); if (twice) throw Error('Two items are both named ' + twice + '. ETAP needs a different ID for each one.');
  if (!d.items.length) throw Error('The drawing is empty.');
  const { els, joins, notes } = toNetwork(d), put = o => Object.entries(o).map(([k, v]) => ` ${k}="${esc(v)}"`).join(''), out = [], pad = n => String(n).padStart(2, '0'), iid = e => 1000 + e.n * 16, low = Math.min(...els.map(e => e.l ?? e.x - 700)), dx = low < 500 ? 500 - low : 0;
  for (const e of els) { const [file, w, h] = LOOK[e.kind], l = (e.l ?? e.x - w) + dx, R = (e.r ?? e.x + w) + dx, x = Math.round((l + R) / 2), box = { LocX_D2D: e.bus ? x : e.x + dx, LocY_D2D: e.y, LocL_D2D: l, LocT_D2D: e.y - h, LocR_D2D: R, LocB_D2D: e.y + h };
    out.push(`<${e.kind}${put({ ...(e.bus ? { Len_D2D: R - l, Len: Math.trunc((R - l) / 100) } : {}), ...box, ...Object.fromEntries(Object.entries(box).map(([k, v]) => [k.slice(0, 4), Math.trunc(v / 100)])), ExtRef: 0, FixedLoc: 0, OtiGUID: guid(d.id + '/' + e.key), Hidden: 0, MetafileName: file + '.emf', Orientation: 0, SymbolSize: 2, SymbolType: 'ANSI', ServiceState: 1, ID: e.id, IID: iid(e), InService: 'true', InServiceState: 'As-Built', ...e.a })}/>`); }
  const wire = joins.map(([a, b]) => { const [f, t] = a[0].bus ? [b, a] : [a, b]; return `<CONNECT${put({ FromElement: f[0].kind, FromID: f[0].id, FromIID: iid(f[0]), FromExtRef: 0, FromPin: f[1], ToElement: t[0].kind, ToID: t[0].id, ToIID: iid(t[0]), ToExtRef: 0, ToPin: t[1] })}/>`; });
  const date = pad(when.getMonth() + 1) + '/' + pad(when.getDate()) + '/' + when.getFullYear();
  return { notes, text: '<?xml version="1.0"?>\r\n' + `<PDE${put({ Flat: 1, ProjectName: (d.name || 'Drawing').slice(0, 60), PartialExported: 0, Merge: 0, ProjectGUID: guid(d.id), DisplayEquipment: 1 })}><PROJECTINFO${put({ ProjectTitle: (d.name || 'Drawing').slice(0, 60), Location: '', ContractNo: '', Date: date, Engineer: '', Revision: 'Base', Standard: 0, Frequency: '60.000000', UnitSystem: 1, Config: 'Normal' })}/><COMPONENTS>${out.join('')}</COMPONENTS><LAYOUT/><DUMPSTERS/><CONNECTIONS>${wire.join('')}</CONNECTIONS><AZR><AREA/><ZONE/><REGION/></AZR><PROJECT_STANDARDS STANDARD="ANSI" FREQUENCY="60.000000" UNITS="ENGLISH" DATE="MM-dd-yyyy" CURRENCY="USD"/></PDE>\r\n` };
}
// ---- ETAP's XML to a drawing ------------------------------------------------------------------------------------
const ELEMENT = { BUS: 'bus', UTIL: 'utility', SYNGEN: 'generator', XFORM2W: 'transformer', XLINE: 'line', LVCB: 'breaker', HVCB: 'breaker', RECLOSER: 'recloser', FUSE: 'fuse', SINGLESWITCH: 'switch', CONTACTOR: 'starter', VFDRIVE: 'vfd', INDMOTOR: 'motor', SYNMOTOR: 'motor', LUMPEDLOAD: 'load', STLOAD: 'load', CAPACITOR: 'capacitor', PANEL: 'panel' };
// Equipment in the power path that this app does not draw: joined straight through. Instruments and grounding are left out.
const THROUGH = new Set(['CXFORM', 'PXFORM', 'GroundSwitch', 'OVERLOADHEATER', 'BusDuct', 'SPFEEDER', 'GRID', 'CXNETWORK', 'REACTOR', 'IMPEDANCE']), SILENT = new Set(['CXFORM', 'GRDY', 'GRDD', 'GRDRX', 'GROUND', 'UNIVERSALRELAY', 'PXFORM', 'GroundSwitch', 'TCC', 'ELEMENTARYDIAGRAM', 'OVERLOADHEATER', 'BusDuct', 'SPFEEDER', 'GRID']);
const isXml = text => /<PDE\s/.test(text.slice(0, 2000));
function fromXml(text, title) {
  if (text.length > 40e6) throw Error('The file is too large.');
  const attrs = q => { const o = {}; for (const m of q.matchAll(/([\w:.-]+)="([^"]*)"/g)) o[m[1]] = unesc(m[2]); return o; }, part = name => { const a = text.indexOf('<' + name + '>'), b = text.indexOf('</' + name + '>'); return a < 0 || b < a ? '' : text.slice(a, b); };
  const equipment = part('COMPONENTS'); if (!equipment) throw Error('This XML file has no ETAP one-line equipment in it.');
  const project = /<PDE\s([^>]*)>/.exec(text), info = project ? attrs(project[1]) : {}, d = engine.blank((info.ProjectName || title || 'Imported from ETAP').slice(0, 120)), notes = [], idle = [], threes = [], left = new Map(), els = new Map();
  // ETAP writes a point. A comma here would leave the value out and a usual one would take its place, so the file is refused instead.
  const commas = new Set(); let on = {}; const num = v => { if (typeof v === 'string' && /\d,\d/.test(v)) commas.add((on.ID || 'Item') + ' ' + (Object.keys(on).find(k => on[k] === v) || 'value') + ' "' + v.slice(0, 30) + '"'); return engine.num(v); }, pos = v => { const q = num(v); return q !== null && q > 0 ? q : null; };
  d.unit = 'ft'; let metric = 0, imperial = 0; const n = v => pos(v), g = v => num(v) === null ? null : +Number(v).toPrecision(6), volts = v => n(v) ? Math.round(Number(v) * 1e6) / 1e3 : null, vv = v => { const q = volts(v); return q === null ? null : +q.toPrecision(5); }, open = a => /open/i.test(a.PdeStatus || '');
  const put = (o, k, v) => { if (v !== null && v !== undefined) o[k] = v; return o; }, ohmsTo = (len, unit) => len * [FT, 1609.344, 1, 1000][unit] || 0, share = v => n(v) ? +Math.min(1, v / 100).toFixed(6) : null;
  for (const m of equipment.matchAll(/<([A-Za-z]\w*)\s([^>]*?)\/?>/g)) {
    const kind = m[1], a = attrs(m[2]); if (a.IID === undefined || kind === 'CIRCUIT') continue; const key = kind + '/' + a.IID, type = ELEMENT[kind], at = { x: (Number(a.LocX_D2D) || 0) / GRID, y: (Number(a.LocY_D2D) || 0) / GRID }, e = { kind, id: a.ID, a, at, type }; els.set(key, e); on = a;
    if (a.InService === 'false') { e.out = true; idle.push(a.ID); continue; }
    if (kind === 'XFORM3W') { threes.push(e); continue; }
    if (!type) { if (kind !== 'CABLE' && !SILENT.has(kind)) left.set(kind, (left.get(kind) || 0) + 1); continue; }
    const p = { tag: String(a.ID || '').slice(0, 60) };
    if (type === 'bus') put(p, 'rating', n(a.ContinuousAmp));
    if (type === 'panel') { put(p, 'rating', n(a.PanelRatedAmps)); left.set('panel circuits', (left.get('panel circuits') || 0) + 1); }
    if (type === 'utility') { p.volts = vv(a.KV) || 600; const mva = n(a.ThreePhase), one = n(a.OnePhase); if (mva && mva < 9e7) put(p, 'faultKA', g(mva / SQ3 / p.volts)); if (one && one < 9e7 && Math.abs(one - (mva || 0)) > 1) put(p, 'faultLG', g(one / SQ3 / p.volts)); put(p, 'xr', g(a.ThreePhaseXoverR)); put(p, 'vset', g(a.VoltageMagnitude)); }
    if (type === 'generator') { p.volts = vv(a.KV) || 600; put(p, 'kva', g(a.MVA)); put(p, 'xd', g(a.XdDoublePrime)); put(p, 'x2', g(a.X2)); put(p, 'x0', g(a.X0)); put(p, 'vset', g(a.VoltageMagnitude)); p.mode = /mvar/i.test(a.PdeStatus) ? 'mvar' : /voltage/i.test(a.PdeStatus) ? 'voltage' : 'swing'; if (p.mode !== 'swing') { put(p, 'mw', num(a.RealPower) === null ? null : Number(a.RealPower) / 1000); if (p.mode === 'mvar') put(p, 'mvar', num(a.ReactivePower) === null ? null : Number(a.ReactivePower) / 1000); } p.ground = a.PrimConnectionButton === '1' || a.PrimGroundingType === '0' ? 'Y' : 'YG'; }
    if (type === 'transformer') { const side = (c, q) => c === '1' ? 'D' : q === '0' ? 'Y' : 'YG', conn = side(a.PrimConnectionButton, a.PrimGroundingType) + '-' + side(a.SecConnectionButton, a.SecGroundingType); p.vp = vv(a.PrimkV); p.volts = vv(a.SeckV) || 208; put(p, 'kva', g(n(a.AnsiMVA) || n(a.Class1MVA))); put(p, 'z', g(n(a.AnsiPosZ) || n(a.PercentZPos))); put(p, 'xr', g(a.AnsiPosXR)); p.tap = g(a.PrimPercentTap) || 0; p.tapS = g(a.SecPercentTap) || 0; if (['D-YG', 'D-D', 'YG-YG', 'YG-D', 'Y-YG', 'D-Y'].includes(conn)) p.conn = conn; else notes.push(a.ID + ' has a ' + conn + ' connection, which this app does not list. Check its connection.'); if (/^[23]$/.test(a.PrimGroundingType) && a.PrimConnectionButton !== '1' || /^[23]$/.test(a.SecGroundingType) && a.SecConnectionButton !== '1') notes.push(a.ID + ' is grounded through an impedance in ETAP. It is solidly grounded here, so ground faults will read higher.'); if (a.Phase !== '0' && a.Phase) p.phase = 1; }
    if (type === 'line') { const u = Number(a.LengthUnit) || 0, per = Number(a.PerLengthUnit) || 0, len = ohmsTo(n(a.Length) || 1, u), one = ohmsTo(n(a.PerLength) || 1, per), k = len / one, r6 = v => g((num(v) || 0) * k); Object.assign(p, u === per && (u === 1 || u === 3) && Number(a.PerLength) === 1 ? { per: FEET[u], len: g(a.Length), r: g(a.RPos), xl: g(a.XPos), r0: g(a.RZero), x0: g(a.XZero), b: g(a.YPos) || null } : { per: 'total', len: 1, r: r6(a.RPos), xl: r6(a.XPos), r0: r6(a.RZero), x0: r6(a.XZero), b: r6(a.YPos) || null }); }
    if (kind === 'LVCB') { put(p, 'rating', n(a.ansiCurrent)); put(p, 'kaic', n(a.ansiInterrupting)); } if (kind === 'HVCB') { put(p, 'rating', n(a.Contin)); put(p, 'kaic', n(a.Interrupting)); } if (kind === 'FUSE') { put(p, 'rating', n(a.Continuous)); put(p, 'kaic', n(a.Interrupting)); } if (kind === 'SINGLESWITCH' || kind === 'CONTACTOR') put(p, 'rating', n(a.ContinCurrent));
    if (TYPES[type].device && 'open' in TYPES[type].props) p.open = open(a);
    if (type === 'motor') { put(p, 'hp', g(a.HP)); put(p, 'fla', g(a.IFL)); put(p, 'pf', share(a.PF100)); put(p, 'eff', share(a.EFF100)); put(p, 'lrc', n(a.LRC) ? g(a.LRC / 100) : null); const rated = vv(a.KV); if (rated) e.rated = rated; const load = num(a.PercentLoad0); if (kind === 'SYNMOTOR') notes.push(a.ID + ' is a synchronous motor. It is drawn as an ordinary motor.'); if (load !== null && load !== 100 && load > 0) { p.fla = p.fla && g(p.fla * load / 100); p.hp = p.hp && g(p.hp * load / 100); } }
    if (kind === 'LUMPEDLOAD') { put(p, 'kva', g(a.MVA)); put(p, 'pf', share(a.PF)); p.cp = num(a.MTLoadPercent) ?? num(a.MotorLoadPercent) ?? 100; } if (kind === 'STLOAD') { put(p, 'kva', g((n(a.KVA) || 0) * (n(a.Quantity) || 1))); put(p, 'pf', share(a.PF)); p.cp = 0; }
    if (type === 'load' && a.Phase === '1') p.phase = 1;
    if (type === 'capacitor') put(p, 'kvar', g((n(a.KvarPerBank) || 0) * (n(a.NumBanks) || 1)));
    e.item = engine.item(d, type, at.x, at.y, p); if (d.items.length > 500) throw Error('The project is too large for this app (500 items at most).');
  }
  // A three-winding transformer becomes two that share a primary bus.
  const extra = [];
  for (const e of threes) { const a = on = e.a, base = n(a.PrimkVA) || 1000, node = { item: engine.item(d, 'bus', e.at.x, e.at.y - 45, { tag: a.ID + ' primary' }), type: 'bus', kind: 'BUS', at: e.at, a }; e.split = [node];
    for (const [k, side, z, xr, dx] of [['S', 'Sec', a.PSPosZ, a.PSPosXoverR, -60], ['T', 'Ter', a.PTPosZ, a.PTPosXoverR, 60]]) { const own = n(a[side + 'kVA']) || base, c = q => a[q + 'ConnectionButton'] === '1' ? 'D' : a[q + 'GroundingType'] === '0' ? 'Y' : 'YG', conn = c('Prim') + '-' + c(side), p = { tag: a.ID + k, vp: vv(a.PrimkV), volts: vv(a[side + 'kV']) || 208, kva: own }; if (n(z)) p.z = g(z * own / base); put(p, 'xr', g(xr)); if (['D-YG', 'D-D', 'YG-YG', 'YG-D', 'Y-YG', 'D-Y'].includes(conn)) p.conn = conn; const t = { item: engine.item(d, 'transformer', e.at.x + dx, e.at.y, p), type: 'transformer', kind: 'XFORM2W', at: e.at, a }; e.split.push(t); extra.push([[node, 0], [t, 0]]); }
    notes.push(a.ID + ' has three windings. It is drawn as two transformers, ' + a.ID + 'S and ' + a.ID + 'T, on one primary bus. Check their kVA and %Z.'); }
  if (!d.items.length) throw Error('No equipment this app can draw was found in the ETAP file.');
  const links = [...part('CONNECTIONS').matchAll(/<CONNECT\s([^>]*?)\/?>/g)].map(m => attrs(m[1])).map(a => [[els.get(a.FromElement + '/' + a.FromIID), Number(a.FromPin) || 0], [els.get(a.ToElement + '/' + a.ToIID), Number(a.ToPin) || 0]]).filter(([a, b]) => a[0] && b[0] && !a[0].out && !b[0].out).map(q => q.map(([e, pin]) => e.split ? (pin < 3 ? [e.split[pin], pin ? 1 : 0] : [e, 9]) : [e, pin])).concat(extra);
  // Look through equipment this app does not draw, then join what is on each side.
  const near = new Map(); for (const [a, b] of links) for (const [q, o] of [[a, b], [b, a]]) { const k = q[0]; if (!near.has(k)) near.set(k, []); near.get(k).push([q[1], o]); }
  const beyond = (t, from, seen = new Set()) => { const [e, pin] = t; if (e.item || e.kind === 'CABLE') return t; if (!THROUGH.has(e.kind) || seen.has(e)) return null; seen.add(e); const on = (near.get(e) || []).find(([q, o]) => q === 1 - pin && o[0] !== from); return on ? beyond(on[1], e, seen) : null; };
  const pairs = [], done = new Set(), idOf = ([e, q]) => (e.item ? e.item.id : e.kind + e.a.IID) + (e.kind === 'BUS' ? '' : ':' + q);
  for (const [e, list] of near) if (e.item || e.kind === 'CABLE') for (const [pin, o] of list) { const t = beyond(o, e); if (!t || t[0] === e) continue; const a = [e, pin], key = [idOf(a), idOf(t)].sort().join('|'); if (done.has(key)) continue; done.add(key); pairs.push([a, t]); }
  // The supply side (pin 0) is where a wire arrives. Transformers and lines decide the direction; other equipment follows.
  const strict = ([e]) => e.type === 'transformer' || e.type === 'line', extraBus = (a, name) => engine.item(d, 'bus', a[0].at.x, a[0].at.y + 40, { tag: name });
  let spare = 1; const join = (a, b, props) => {
    const flip = strict(a) ? a[1] === 0 : strict(b) ? b[1] === 1 : a[0].type && TYPES[a[0].type].end || b[0].type && TYPES[b[0].type].source ? true : a[0].item && TYPES[a[0].type].device ? a[1] === 0 : b[0].item && TYPES[b[0].type].device ? b[1] === 1 : false, [f, t] = flip ? [b, a] : [a, b];
    if (strict(a) && strict(b) && a[1] === b[1]) { const q = extraBus(a, 'Joint ' + spare++), e = { item: q, type: 'bus', at: q, kind: 'BUS' }; join(a, [e, 0], { tag: '' }); join([e, 0], b, props); return true; }
    return engine.wire(d, f[0].item.id, t[0].item.id, props);
  };
  const ends = new Map(); for (const [a, b] of pairs) { for (const [q, o] of [[a, b], [b, a]]) if (q[0].kind === 'CABLE') { if (!ends.has(q[0])) ends.set(q[0], [null, null]); ends.get(q[0])[q[1] ? 1 : 0] = o; } if (a[0].item && b[0].item) join(a, b, { tag: '' }); }
  const COPPER = engine.sizes('copper'), size = v => { const t = String(v || '').trim(), hit = /^[1-4]\/0$/.test(t) ? t + ' AWG' : Number(t) >= 250 ? Number(t) + ' kcmil' : Number(t) ? Number(t) + ' AWG' : ''; return COPPER.includes(hit) ? hit : ''; }, kept = [], asLine = [];
  for (const e of els.values()) { if (e.kind !== 'CABLE' || e.out) continue; const a = on = e.a, [f, t] = ends.get(e) || [], u = Number(a.CableLengthUnit) || 0, m = ohmsTo(n(a.LengthValue) || 0, u); if (!f || !t || !f[0].item && f[0].kind !== 'CABLE' || !t[0].item && t[0].kind !== 'CABLE') { if (f?.[0].type || t?.[0].type) notes.push('Cable ' + a.ID + ' has an end this app does not draw, so it was left out.'); continue; }
    if (!f[0].item || !t[0].item) { notes.push('Cable ' + a.ID + ' joins another cable directly. Add it by hand.'); continue; }
    u >= 2 ? metric++ : imperial++; const sets = Math.max(1, Number(a.PhaseValue) || 1), s = size(a.CabSize), per = a.ImpedanceUnits === '1' ? null : ohmsTo(n(a.OhmsPerLengthValue) || 1000, Number(a.OhmsPerLengthUnit) || 0), k = per ? m / per / sets : 1 / sets, z = { r: (num(a.RPosValue) || 0) * k, x: (num(a.XPosValue) || 0) * k };
    // Keep it as a cable when this app gets nearly the same impedance from its size; otherwise keep ETAP's ohms as a line.
    const fit = s && m ? ['copper', 'aluminum'].map(material => { const w = engine.wireOhms({ lenM: m, material }, s, sets); return { material, off: Math.hypot(w.re - z.r, w.im - z.x) / (Math.hypot(z.r, z.x) || 1) }; }).sort((q, w) => q.off - w.off)[0] : null;
    const props = { tag: String(a.ID).replace(/^cable[ -]?/i, '').slice(0, 30), lenM: m || null, size: s, sets: sets > 1 ? sets : null, material: fit?.material || 'copper' };
    if (fit && (fit.off < .15 || !(z.r || z.x))) { if (join(f, t, props)) { if (fit.off > .02) kept.push(a.ID); continue; } }
    const mid = engine.item(d, 'line', e.at.x, e.at.y, { tag: a.ID, per: 'total', len: 1, r: g(z.r) || 0, xl: g(z.x) || 0, r0: g((num(a.RZeroValue) || 0) * k), x0: g((num(a.XZeroValue) || 0) * k) }), q = { item: mid, type: 'line', at: e.at, kind: 'XLINE' }; join(f, [q, 0], { tag: '' }); join([q, 1], t, { tag: '' }); asLine.push(a.ID);
  }
  if (commas.size) { const list = [...commas]; throw Error('This ETAP file has numbers written with a comma: ' + list.slice(0, 8).join('; ') + (list.length > 8 ? '; and ' + (list.length - 8) + ' more' : '') + '. It is not clear whether the comma is a decimal sign. Export it again with a point as the decimal sign.'); }
  const some = q => q.slice(0, 8).join(', ') + (q.length > 8 ? ' and ' + (q.length - 8) + ' more' : '');
  // Helper buses added by the export above are taken out again when they only pass one wire through.
  for (const i of d.items.filter(i => i.type === 'bus' && /^(NODE|Node) \d+$/.test(i.tag))) { const into = d.wires.filter(w => w.to === i.id), out = d.wires.filter(w => w.from === i.id); if (into.length !== 1 || out.length !== 1 || (into[0].lenM && out[0].lenM)) continue; const [f, t] = [into[0], out[0]], keep = f.lenM ? f : t; d.wires = d.wires.filter(w => w !== f && w !== t); if (engine.wire(d, f.from, t.to, { ...keep })) d.items = d.items.filter(q => q !== i); else d.wires.push(f, t); }
  d.unit = metric > imperial ? 'm' : 'ft';
  if (asLine.length) notes.push('Cables ' + some(asLine) + ' are drawn as lines, to keep the exact ohms from ETAP.');
  if (kept.length) notes.push('Cables ' + some(kept) + ' use this app’s impedance for that size, which is slightly different from ETAP’s.');
  if (idle.length) notes.push('Out of service in ETAP, so left out: ' + some(idle) + '.');
  const dc = [...left].filter(([k]) => /^DC/.test(k)); for (const [k, c] of dc) { left.delete(k); left.set('DC part', (left.get('DC part') || 0) + c); }
  if (left.size) notes.push('Not drawn: ' + [...left].map(([k, c]) => c + ' × ' + ({ XFORM3W: 'three-winding transformer', WTGEN: 'wind turbine', PVArray: 'solar array', CHARGER: 'charger', UPS: 'UPS', INVERTER: 'inverter', BATTERY: 'battery', MOV: 'motor-operated valve' }[k] || k)).join(', ') + '.');
  // A motor or load whose rated voltage differs from its bus takes slightly different power in ETAP.
  const w = d.items.filter(i => i.type === 'motor' && [...els.values()].some(e => e.item === i && e.rated)).length; if (w && els.size) { const r = engine.calculate(d); const off = [...els.values()].filter(e => e.item && e.rated && r.items[e.item.id]?.live && Math.abs(e.rated / r.items[e.item.id].v - 1) > .02); if (off.length) { for (const e of off) if (e.item.fla) e.item.fla = g(e.item.fla * e.rated / r.items[e.item.id].v); notes.push(some(off.map(e => e.id)) + ': rated voltage is not the bus voltage. The amps were converted to the bus voltage, so the kW is unchanged.'); } }
  // A single-phase transformer tapped from line to neutral shows the phase voltage (277 V on a 480 V bus).
  const taps = d.items.filter(i => i.type === 'transformer' && i.phase === 1 && i.vp).filter(i => { const on = engine.calculate(d).items[i.id]; const own = i.vp; i.vp = null; const supply = engine.calculate(d).items[i.id]?.vp; i.vp = own; return on && supply && Math.abs(own * SQ3 / supply - 1) < .05; }); for (const i of taps) i.vp = null;
  if (taps.length) notes.push(some(taps.map(i => i.tag)) + ': fed line to neutral in ETAP. This app feeds single-phase transformers line to line, so the primary voltage follows the bus.');
  // ETAP keeps sub-networks on sheets of their own, all starting from the same corner. Lay everything out again when they land on each other.
  const near2 = d.items.reduce((c, i, k) => c + (d.items.some((q, m) => m < k && Math.abs(q.x - i.x) < 44 && Math.abs(q.y - i.y) < 34) ? 1 : 0), 0);
  if (near2 > Math.max(2, d.items.length * .06)) { engine.arrange(d); notes.push('The layout was redrawn, because ETAP has parts of this project on separate sheets.'); }
  const x0 = Math.min(...d.items.map(i => i.x)), y0 = Math.min(...d.items.map(i => i.y)); for (const i of d.items) { i.x = Math.round(i.x - x0 + 100); i.y = Math.round(i.y - y0 + 60); }
  return { drawing: d, notes: [...new Set(notes)] };
}
const api = { amount, toNetwork, toXml, fromXml, isXml };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBEtap = api;
})(typeof globalThis === 'object' ? globalThis : this);
