'use strict';
/*
 * One industrial system through every calculator that sizes it: utility, three transformers, four motors, a panel and other loads.
 * Expected values are worked out here from the inputs with plain formulas, never read from the app and never typed in as answers.
 * Factors that belong to a Code table (125%, 150%, 175%, 250%, 300%, duty) are the inputs of the case. docs/INDUSTRIAL_SIZING_AUDIT.md lists what was checked and what was not.
 */
const assert = require('node:assert/strict'), path = require('node:path'), test = require('node:test');
const dir = path.join(__dirname, '../../main/resources/static'), load = f => require(path.join(dir, f));
const E = load('one-line-engine.js'), X = load('one-line-exchange.js'), S = load('one-line-studies.js'), K = load('one-line-takeoff.js'), calc = load('offline-calculators.js'), A = load('ai-assist-engine.js');
const near = (a, b, tol = .02) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b), R3 = Math.sqrt(3);
// The standard sizes this case can land on. A size is picked by the test's own search.
const SIZES = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000], down = a => SIZES.filter(s => s <= a).pop(), up = a => SIZES.find(s => s >= a);
const MOTORS = [
  { tag: 'M1', fla: 52, duty: 1.25, continuous: true, ocf: 3, sf: 1.14, ambient: 30, wireTemp: 75, device: 'fuse' }, { tag: 'M2', fla: 27, duty: 1.2, continuous: false, ocf: 1.5, sf: 1.15, ambient: 40, wireTemp: 75, device: 'fuse' },
  { tag: 'M3', fla: 62, duty: 1.4, continuous: false, ocf: 1.75, sf: 1, ambient: 30, wireTemp: 110, device: 'fuse' }, { tag: 'M4', fla: 28, duty: 1.25, continuous: true, ocf: 2.5, sf: 1.2, ambient: 35, wireTemp: 75, device: 'breaker' }];
const TX = { TX1: { kva: 750, vp: 16000, vs: 600, p: 3 }, TX2: { kva: 150, vp: 600, vs: 600, p: 3 }, TX3: { kva: 75, vp: 600, vs: 240, p: 1 } }, OTHER = 300, PANEL = 200, Z = 2.5, RUN_B = 45.72, RUN_H = 36.576;

/** `auto` leaves the transformer sizes to the app. */
function system(auto, change = {}) {
  const d = E.blank('Industrial'), at = {}, add = (tag, type, from, props, w) => { at[tag] = E.item(d, type, 0, 0, { ...props, ...change[tag], tag }); if (from) E.wire(d, at[from].id, at[tag].id, { tag: '', ...w }); };
  const tx = t => ({ volts: TX[t].vs, phase: TX[t].p, z: Z, ...(auto ? {} : { kva: TX[t].kva }) }); d.motorFault = false; d.unit = 'm';
  add('Utility', 'utility', null, { volts: 16000 }); add('F1', 'fuse', 'Utility'); add('TX1', 'transformer', 'F1', tx('TX1'), { tag: 'a' });
  add('Main', 'breaker', 'TX1', {}, { tag: 'b', lenM: RUN_B, size: '750 kcmil', sets: 2, raceway: 'Rigid PVC conduit', wireArea: 789, bond: '2 AWG', tMin: -28, tMax: 35 }); add('Switch', 'bus', 'Main'); add('Other', 'load', 'Switch', { amps: OTHER, pf: 1 });
  add('CB-C', 'breaker', 'Switch'); add('Bus C', 'bus', 'CB-C', {}, { tag: 'c' }); add('F2', 'fuse', 'Bus C'); add('TX2', 'transformer', 'F2', tx('TX2'), { tag: 'd' }); add('FH', 'fuse', 'TX2', {}, { tag: 'e' });
  add('Motors', 'bus', 'FH', {}, { tag: 'h', lenM: RUN_H, size: '3/0 AWG', sets: 1, raceway: 'Rigid metal conduit', wireArea: 228, bond: '4 AWG', tMin: 20, tMax: 35 });
  add('CB3', 'breaker', 'Bus C'); add('TX3', 'transformer', 'CB3', tx('TX3'), { tag: 'f' }); add('Bus G', 'bus', 'TX3', {}, { tag: 'g' }); add('CB-P', 'breaker', 'Bus G'); add('Panel', 'panel', 'CB-P', { rating: 200, amps: PANEL, pf: 1 });
  for (const m of MOTORS) { const { tag, device, ...props } = m; add('P' + tag, device, tag === 'M4' ? 'Bus G' : 'Motors'); add(tag, 'motor', 'P' + tag, props, { tag: tag.toLowerCase() }); }
  const r = E.calculate(d); return { d, r, x: t => r.items[at[t].id], w: t => r.wires[d.wires.find(q => q.tag === t).id], at, report: () => K.design(E, d, r) };
}
const line = (q, name, what) => q.parts.find(p => p.name === name).lines.find(l => what.test(l.what)), said = (q, name, what) => Number(line(q, name, what).value.replace(/,/g, '').match(/[\d.]+/)[0]);

test('motor circuits: conductor, overload and device each follow their own factor', () => {
  const s = system();
  for (const m of MOTORS) {
    near(s.w(m.tag.toLowerCase()).need, m.fla * m.duty); near(s.x(m.tag).overloadA, m.fla * (m.sf >= 1.15 ? 1.25 : 1.15)); assert.equal(s.x('P' + m.tag).suggested, down(m.fla * m.ocf), m.tag);
    assert.equal(s.x(m.tag).wireTempC, m.wireTemp + Math.max(0, m.ambient - 30));
    // The motor worksheet gives the same answers from the same inputs.
    const one = calc.calculate('motor', { flc: m.fla, conductorFactor: m.duty, overloadFactor: calc.overloadFactor(m.sf), ocpdFactor: m.ocf }); near(one.requiredConductorAmpacityA, m.fla * m.duty); near(one.overloadSettingA, m.fla * (m.sf >= 1.15 ? 1.25 : 1.15)); assert.equal(one.branchOcpdStandardA, down(m.fla * m.ocf));
  }
});
test('motor feeder: wire by Rule 28-108, device from the unrounded branch limit', () => {
  const s = system(), g = MOTORS.slice(0, 3), need = g.reduce((a, m) => a + m.fla * m.duty, 0), limits = g.map(m => m.fla * m.ocf), top = Math.max(...limits), others = g.filter((m, i) => limits[i] !== top).reduce((a, m) => a + m.fla, 0);
  const q = s.x('Motors').group; near(q.splitterSupplyAmpacityA, need); near(q.feederOcpdCalculatedMaximumA, top + others); assert.equal(q.feederOcpdStandardMaximumA, down(top + others)); assert.ok(need > g.reduce((a, m) => a + m.fla, 0), 'the ampacity is not the running current');
  // The feeder also carries the wire rule of the transformer right above it, and the larger one governs.
  near(s.w('h').need, need); near(s.w('e').need, TX.TX2.kva * 1000 / R3 / 600 * 1.25);
  // Two motors that start together, and the 300% ceiling of Rule 28-204(2).
  const both = calc.calculate('multi-motor-detailed', { motors: g.map((m, i) => ({ flc: m.fla, continuous: m.continuous, dutyFactor: m.duty, branchOcpdFactor: m.ocf, startsTogether: i !== 1 })) }), sum = g[0].fla + g[2].fla; near(both.simultaneousStartCalculatedMaximumA, Math.min(Math.max(top + others, sum * Math.min(g[0].ocf, g[2].ocf) + g[1].fla), 3 * need));
});
test('transformer loads, ratings and rated currents are four different things', () => {
  const s = system(true), run = MOTORS.slice(0, 3).reduce((a, m) => a + m.fla, 0), kva2 = R3 * 600 * run / 1000, kva3 = 240 * (PANEL + MOTORS[3].fla) / 1000, kva1 = R3 * 600 * OTHER / 1000 + kva2 + kva3, q = s.report();
  near(said(q, 'TX2', /added as plain/), kva2, .06); near(said(q, 'TX3', /added as plain/), kva3, .06); near(said(q, 'TX1', /added as plain/), kva1, .06);
  near(s.x('TX2').needKva, kva2); assert.ok(s.x('TX1').kva <= kva1 + .01, 'vector sum is never above the plain sum'); assert.ok(s.x('TX1').needKva > s.x('TX1').kva, 'the busiest phase of a bank is above its average');
  for (const [t, k] of Object.entries(TX)) { const root = k.p === 3 ? R3 : 1; assert.equal(s.x(t).rating, k.kva, t + ' is the next common size'); near(s.x(t).fullPrimary, k.kva * 1000 / root / k.vp); near(s.x(t).fullSecondary, k.kva * 1000 / root / k.vs); }
  assert.ok(s.x('TX1').needKva < s.x('TX1').rating && s.x('TX1').outAmps < s.x('TX1').fullSecondary);
});
test('transformer protection: over 750 V, dry type, liquid-filled and with a secondary device', () => {
  const s = system(), i1 = TX.TX1.kva * 1000 / R3 / 16000, i2 = TX.TX2.kva * 1000 / R3 / 600, i3 = TX.TX3.kva * 1000 / 600, P = (t, more) => calc.transformerProtection({ kva: TX[t].kva, primaryVoltage: TX[t].vp, secondaryVoltage: TX[t].vs, phases: TX[t].p, ...more });
  assert.equal(s.x('F1').suggested, up(i1 * 1.5)); assert.match(s.x('F1').why, /26-250/); assert.equal(P('TX1', { device: 'breaker' }).maximumA, down(i1 * 3));
  const relay = system(false, {}); relay.at.F1.type = 'breaker'; const b = E.calculate(relay.d).items[relay.at.F1.id]; assert.equal(b.suggested, null, 'a breaker over 750 V follows its relay'); assert.match(b.why, /300%/);
  for (const [t, amps, id] of [['TX2', i2, 'F2'], ['TX3', i3, 'CB3']]) { assert.equal(P(t).maximumA, up(amps * 1.25)); assert.equal(P(t).recommendedA, down(amps * 1.25)); assert.equal(s.x(id).suggested, down(amps * 1.25), 'the drawing starts at the size that needs no exception'); assert.equal(P(t, { type: 'liquid' }).maximumA, up(amps * 1.5)); assert.equal(P(t, { secondaryProtected: true }).maximumA, down(amps * 3)); }
  assert.throws(() => P('TX1', { secondaryProtected: true }), /Table 50/);
});
test('transformer wires, and a primary device that does not look after the secondary', () => {
  const s = system(), i = t => [s.x(t).fullPrimary * 1.25, s.x(t).fullSecondary * 1.25]; near(s.w('a').need, i('TX1')[0]); near(s.w('b').need, i('TX1')[1]); near(s.w('d').need, i('TX2')[0]); near(s.w('f').need, i('TX3')[0]); near(s.w('g').need, i('TX3')[1]);
  const p2 = TX.TX2.kva * 1000 / R3 / 600, p3 = TX.TX3.kva * 1000 / 600; near(s.w('c').need, p2 + p3 + .25 * Math.max(p2, p3)); assert.match(s.w('c').why, /25% of the largest/);
  const warn = q => q.r.issues.filter(z => z.level === 'warn' && /does not protect that wire/.test(z.text)).map(z => z.text); assert.deepEqual(warn(s), []);
  const big = system(false, { CB3: { rating: up(p3 * 1.25) } }), text = warn(big); assert.equal(text.length, 1); assert.match(text[0], /TX3/); near(big.x('TX3').primarySeen, up(p3 * 1.25) * 600 / 240); assert.ok(big.x('TX3').primarySeen > big.w('g').ampacity);
  assert.ok(s.r.issues.some(z => z.level === 'info' && /TX1: the 45 A fuse/.test(z.text)), 'a fuse over 750 V is far above the secondary wire');
});
test('a feeder with one transformer, or with other loads, keeps its load rule', () => {
  const make = extra => { const d = E.blank(), u = E.item(d, 'utility', 0, 0, { volts: 600 }), c = E.item(d, 'breaker', 0, 0), b = E.item(d, 'bus', 0, 0); E.wire(d, u.id, c.id); E.wire(d, c.id, b.id, { tag: 'x' }); for (const k of extra) { const q = E.item(d, 'breaker', 0, 0), i = E.item(d, k === 'load' ? 'load' : 'transformer', 0, 0, k === 'load' ? { amps: 40 } : { kva: k, volts: 208 }); E.wire(d, b.id, q.id); E.wire(d, q.id, i.id); if (k !== 'load') E.wire(d, i.id, E.item(d, 'load', 0, 0, { amps: 50 }).id); } return E.calculate(d).wires[d.wires.find(w => w.tag === 'x').id]; };
  assert.doesNotMatch(make([45]).why || '', /transformers/); assert.doesNotMatch(make([45, 75, 'load']).why || '', /transformers/); near(make([45, 75]).need, 120000 / R3 / 600 + .25 * 75000 / R3 / 600);
});
test('fault current: each transformer alone, then in series on the system', () => {
  const s = system(), q = s.report(), alone = t => s.x(t).fullSecondary / (Z / 100) / 1000;
  for (const t of Object.keys(TX)) near(said(q, t, /alone/), alone(t), .06);
  // Series model worked out here: transformer per-phase ohms at X/R 3, and the feeder from the K method and 0.00005 ohm per foot.
  const zt = (k, v) => { const z = Z / 100 * v * v / (k * 1000), r = z / Math.hypot(1, 3); return [r, 3 * r]; }, wire = (m, cmil, sets) => { const ft = m / .3048; return [12.9 * ft / (cmil * sets), .00005 * ft / sets]; }, sum = (...z) => z.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]), mag = z => Math.hypot(...z), by = (z, k) => z.map(v => v * k);
  const main = sum(zt(750, 600), wire(RUN_B, 750000, 2)); near(s.x('Switch').faultKA, 600 / R3 / mag(main) / 1000, .001);
  const two = sum(main, zt(150, 600)); near(s.x('TX2').outFaultKA, 600 / R3 / mag(two) / 1000, .001); near(s.x('Motors').faultKA, 600 / R3 / mag(sum(two, wire(RUN_H, 167800, 1))) / 1000, .001);
  const three = sum(by(main, 2 * (240 / 600) ** 2), zt(75, 240)); near(s.x('TX3').outFaultKA, 240 / mag(three) / 1000, .001);
  for (const t of ['TX2', 'TX3']) assert.ok(s.x(t).outFaultKA < alone(t), 'series impedance lowers it'); near(s.x('TX1').outFaultKA, alone('TX1'), .001);
  s.d.motorFault = true; const m = E.calculate(s.d); assert.ok(m.items[s.at.Motors.id].faultKA > s.x('Motors').faultKA, 'running motors add to it');
});
test('single-phase transformer unbalances the feeder, and loads carry up to the utility', () => {
  const s = system(), b = K.balance(E, s.d, s.r).find(q => q.name === 'Bus C'); assert.deepEqual(b.from, ['TX3']); const [a, , c] = [...b.phases].sort((x, y) => x - y), run = MOTORS.slice(0, 3).reduce((q, m) => q + m.fla, 0); near(a, run, .01); assert.ok(c > run && c < run + (PANEL + 28) * 240 / 600 + .01);
  const more = system(false, { M3: { fla: 90 } }); for (const t of ['TX2', 'CB-C', 'Main', 'TX1', 'Utility']) assert.ok(more.x(t).amps > s.x(t).amps, t + ' follows the motor'); near(more.w('c').need, s.w('c').need, 1e-6);
});
test('voltage drop uses the running current and both parts of the wire impedance', () => {
  const s = system(), w = s.w('h'), ft = RUN_H / .3048, cos = .85, sin = Math.sqrt(1 - cos * cos), run = MOTORS.slice(0, 3).reduce((a, m) => a + m.fla, 0); near(w.dropV, R3 * run * (12.9 * ft / 167800 * cos + .00005 * ft * sin), .005); assert.ok(w.drop < 3);
});
test('raceway fill with real wire areas, and growth with temperature', () => {
  const s = system(), wire = t => s.d.wires.find(q => q.tag === t), fill = t => K.fill(wire(t), s.w(t)), pvc = K.RACEWAY['Rigid PVC conduit'], steel = K.RACEWAY['Rigid metal conduit'];
  for (const [t, table, area] of [['b', pvc, 3 * 789 + K.WIRE['2 AWG']], ['h', steel, 3 * 228 + K.WIRE['4 AWG']]]) { near(fill(t).area, area); assert.equal(fill(t).trade, Object.entries(table).find(([, a]) => area <= a * .4)[0]); }
  const g = K.expansion(wire('b')); near(g.movementMm, RUN_B * (35 + 28) * .052, .01); assert.equal(g.jointNeeded, true); assert.equal(g.joints, null, '45 mm is when a joint is needed, not how far one moves');
  const e = more => calc.conduitExpansion({ material: 'pvc', lengthM: RUN_B, minC: -28, maxC: 35, ...more }); assert.deepEqual([45, 100, 200].map(travelMm => e({ travelMm }).joints), [4, 2, 1]);
  assert.equal(e({ lengthM: 45 / .052 / 63 }).jointNeeded, false); assert.equal(e({ lengthM: 45.1 / .052 / 63 }).jointNeeded, true); assert.equal(K.expansion(wire('h')).jointNeeded, null); near(K.expansion(wire('h')).movementMm, RUN_H * 15 * .0114, .01);
  for (const bad of [{ maxC: -40 }, { lengthM: 0 }, { lengthM: null }, { material: 'emt' }, { travelMm: 0 }, { minC: null }]) assert.throws(() => e(bad), RangeError);
});
test('blanks and unsafe assumptions are named, never filled in quietly', () => {
  assert.equal(calc.overloadFactor(null), 1.15); assert.equal(calc.overloadFactor(''), 1.15); assert.equal(calc.overloadFactor(1.149), 1.15); assert.equal(calc.overloadFactor(1.15), 1.25); assert.throws(() => calc.overloadFactor(3)); assert.equal(calc.motorWireTemperature(null, 40), null); assert.equal(calc.motorWireTemperature(90, -10), 90); assert.throws(() => calc.motorWireTemperature(20, 30));
  const s = system(false, { M1: { sf: null }, TX2: { z: null } }), q = s.report(), text = s.r.issues.map(i => i.text).join('\n'), miss = q.missing.map(m => m.text).join('\n');
  assert.equal(s.x('M1').overloadKnown, false); near(s.x('M1').overloadA, 52 * 1.15); for (const m of [/M1: service factor/, /TX2: impedance/, /Utility: fault level/, /Main: interrupting rating/]) assert.match(miss, m);
  assert.match(text, /M2 is in a 40 °C space but .* no heat correction/); assert.match(text, /M4 is in a 35 °C space but/); assert.doesNotMatch(text, /M1 is in a/); assert.match(text, /M3 needs wire rated at least 110 °C/); assert.ok(q.assumptions.some(a => /M1 has no service factor/.test(a)));
  s.d.wires.find(w => w.tag === 'm4').factor = .94; const again = E.calculate(s.d); assert.doesNotMatch(again.issues.map(i => i.text).join('\n'), /M4 is in a 35/); assert.ok(again.wires[s.d.wires.find(w => w.tag === 'm4').id].ampacity >= 35); assert.notEqual(again.wires[s.d.wires.find(w => w.tag === 'm4').id].size, '10 AWG', 'the wire that just passed at 30 °C is no longer enough');
  const same = system(false, { M2: { duty: 1.25 } }); assert.match(same.r.issues.map(i => i.text).join('\n'), /M2 is not continuous duty but still has the 1.25/);
});
test('the report keeps kinds apart, and the next step follows what is wrong or blank', () => {
  const s = system(), q = s.report(), kinds = new Set(q.parts.flatMap(p => p.lines.map(l => l.kind))); for (const k of ['load', 'rating', 'ampacity', 'limit', 'fault', 'drop']) assert.ok(kinds.has(k), k); assert.ok(q.parts.every(p => p.lines.every(l => l.what && l.value && !/NaN|undefined|null|—/.test(l.value + l.work + l.what))), JSON.stringify(q.parts.flatMap(p => p.lines.filter(l => /NaN|undefined|null|—/.test(l.value + l.work)))));
  const rank = q.next.map(n => n.text).join('\n'); assert.match(rank, /fault level/); const wrong = system(false, { TX3: { kva: 25 } }).report(); assert.match(wrong.next[0].text, /^Fix: TX3 is overloaded/); assert.match(system(false, { TX2: { z: null } }).report().next[0].text, /TX2: impedance/); assert.deepEqual(K.design(E, E.blank(), E.calculate(E.blank())).parts, []);
});
test('questions about a drawing are sorted by meaning and never carry a number', () => {
  for (const [t, want] of [['What should I do next?', 'next'], ['what is missing', 'missing'], ['What did you assume?', 'assumptions'], ['are the phases balanced?', 'balance'], ['fault current at the main', 'fault'], ['how much voltage drop', 'drop'], ['anything wrong?', 'problems'], ['size of TX1', 'transformers'], ['overload for M2', 'motors'], ['feeder wire size', 'wires'], ['hello', null], ['', null]]) assert.equal(A.drawingQuestion(t), want, t);
});
test('the new values survive saving, Excel and copying, and the studies still agree', async () => {
  const s = system(), facts = d => { const r = E.calculate(d); return d.wires.map(w => [w.tag, r.wires[w.id].need && E.fmt(r.wires[w.id].need), w.wireArea ?? null, w.tMin ?? null, w.tMax ?? null, w.jointMm ?? null].join()).sort().concat(d.items.filter(i => i.type === 'motor').map(i => [i.tag, i.sf, i.ambient, i.wireTemp, E.fmt(r.items[i.id].overloadA)].join()).sort()); };
  s.d.wires.find(w => w.tag === 'b').jointMm = 100; assert.deepEqual(facts(E.clean(JSON.parse(JSON.stringify(s.d)))), facts(s.d)); assert.deepEqual(facts((await X.open(X.toWorkbook(s.d), 'a.xlsx')).drawing), facts(s.d));
  const old = JSON.parse(JSON.stringify(s.d)); for (const i of old.items) { delete i.sf; delete i.ambient; delete i.wireTemp; } assert.equal(E.calculate(E.clean(old)).issues.some(i => i.level === 'bad'), false, 'a drawing saved before these fields still opens');
  const f = S.apply(s.d); assert.ok(f.flow.ok); near(f.items[s.at.TX2.id].outFaultKA, s.x('TX2').outFaultKA, .01);
});
