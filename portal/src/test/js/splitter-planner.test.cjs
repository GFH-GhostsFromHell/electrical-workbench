'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), dir = path.resolve(__dirname, '../../main/resources/static'), P = require(path.join(dir, 'splitter-planner.js')), calc = require(path.join(dir, 'offline-calculators.js'));
const near = (a, b, d = .02) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`), tap = o => ({ name: '', type: 'load', amps: 30, duty: 1.25, protect: 'fuse', kind: 'arc', dutyCycle: '60', kva: 45, secondary: 208, phases: '3', continuous: false, disc: 'fused', device: null, metres: 2, run: 'metal', tap: '', branch: '', ...o });
const plan = (taps, o) => P.calculate({ volts: 600, phases: 3, metal: 'copper', factor: 100, layout: 'splitter', main: null, splitter: null, feeder: '', taps: taps.map(tap), ...o }), motor = (amps, o) => ({ type: 'motor', amps, ...o }), welder = (amps, dutyCycle, o) => ({ type: 'welder', amps, dutyCycle: String(dutyCycle), ...o }), has = (r, level, text) => r.checks.some(c => c.level === level && text.test(c.text)), noted = (t, level, text) => t.notes.some(n => n[0] === level && text.test(n[1]));

test('motors alone match the motor group worksheet', () => {
  const r = plan([motor(77), motor(41), motor(22), motor(11)]), one = calc.calculate('multi-motor-detailed', { motors: [77, 41, 22, 11].map(flc => ({ flc, continuous: true, branchOcpdFactor: 1.75 })) });
  near(r.supply, one.splitterSupplyAmpacityA); near(r.most, 208.75); assert.equal(r.ceiling, 200); assert.equal(r.ceiling, one.feederOcpdStandardMaximumA); assert.ok(r.main <= r.ceiling && r.main >= r.supply);
});
test('motor taps match the course worksheet: 42 A, then 30 A on a 255 A feeder', () => {
  // Multiple Motor Worksheet 1d, 3d and 3e, with the feeder it gives.
  for (const [amps, metres, feeder, want] of [[42, 2, '2 AWG', 52.5], [42, 5, '2 AWG', 52.5], [30, 2, '250 kcmil', 37.5], [30, 5, '250 kcmil', 85]]) near(plan([motor(amps, { metres })], { feeder, main: 250 }).taps[0].tap.amps, want);
  assert.equal(plan([motor(30, { metres: 2 })], { feeder: '250 kcmil' }).taps[0].tap.rule, 'Rule 28-110(2)(a)');
});
test('the motor tap agrees with the existing tap calculator over a range', () => {
  for (const amps of [5, 20, 42, 90]) for (const metres of [1, 3, 3.1, 7.5]) for (const feeder of ['1/0 AWG', '500 kcmil']) { const t = plan([motor(amps, { metres })], { feeder, main: 400 }), one = calc.calculate('motor-splitter-tap', { motorFlc: amps, continuous: true, feederAmpacity: t.feeder.ampacity, tapLengthM: metres, enclosedInMetal: true, mechanicallyProtected: true }); near(t.taps[0].tap.amps, one.minimumTapAmpacityA); }
});
test('the one-third tap course example: 420 A feeder needs 140 A', () => { const t = plan([{ amps: 125, metres: 7.5, disc: 'breaker', tap: '1/0 AWG' }], { feeder: '600 kcmil', main: 400 }).taps[0]; near(t.tap.amps, 140); assert.equal(t.tap.rule, 'Rule 14-100(c)'); assert.ok(t.tap.wire.fits); });
test('the five-welder feeder adds up to 81.95 A', () => { near(plan([welder(25, 30), welder(63, 20), welder(33, 30), welder(25, 40), welder(42, 20)]).supply, 81.95); });
test('welder protection matches the course worksheets', () => {
  // 30 kVA at 600 V, 30% duty, 35 A wire: 27.5 A, 70 A. Resistance: 110 A here from the wire, 150 A from the current.
  const t = plan([welder(50, 30, { branch: '10 AWG' })]).taps[0]; near(t.load, 27.5); assert.equal(t.device, 70); assert.equal(plan([welder(50, 30, { kind: 'resistance', branch: '10 AWG' })]).taps[0].device, 110); near(plan([welder(50, 30, { kind: 'resistance' }), welder(20, 5, { kind: 'resistance' })]).supply, 27.5 + 4.4);
});
test('duty factors are the ones on the welder worksheet', () => { const page = fs.readFileSync(path.join(dir, 'calculators.html'), 'utf8'), read = k => Object.fromEntries([...page.match(k)[1].matchAll(/'([\d.]+)%':([\d.]+)/g)].map(m => [m[1], Number(m[2])])); assert.deepEqual(P.DUTY.resistance, read(/type==='Resistance welder'\)return \{([^}]*)\}/)); assert.deepEqual(P.DUTY.arc, read(/\n\s*return \{('100%':1\.00,'90%':\.95[^}]*)\}/)); });
test('a transformer gets 125% at or below, and a group adds a quarter of the largest', () => { const r = plan([{ type: 'transformer', kva: 45 }, { type: 'transformer', kva: 75 }]), [a] = r.taps; near(a.load, 43.3); assert.equal(a.device, 50); assert.equal(a.switch, 60); near(r.supply, 43.3 + 72.17 * 1.25, .03); near(plan([{ type: 'transformer', kva: 25, phases: '1' }]).taps[0].load, 41.67); assert.throws(() => plan([{ type: 'transformer', kva: 1 }]), /too small/); });
test('other taps hold the rating of the disconnect they end in', () => {
  const r = plan([{ amps: 40, metres: 3 }, { amps: 150 }]), t = r.taps[0]; assert.equal(t.device, 40); assert.equal(t.switch, 60); assert.equal(t.tap.amps, 60); assert.equal(t.tap.wire.size, '6 AWG'); assert.equal(plan([{ amps: 40, metres: 3, disc: 'breaker' }, { amps: 150 }]).taps[0].tap.amps, 40);
  // A fused switch rated above its fuses only matters to the 3 m path.
  const far = plan([{ amps: 40, metres: 5 }, { amps: 300 }]).taps[0]; assert.equal(far.tap.id, 'third'); near(far.tap.amps, plan([{ amps: 40, metres: 5 }, { amps: 300 }]).feeder.ampacity / 3);
});
test('long or unprotected taps stay full size', () => {
  const big = { amps: 200 }; for (const o of [{ metres: 7.6 }, { metres: 2, run: 'open' }]) { const r = plan([{ amps: 30, ...o }, big]); assert.equal(r.taps[0].tap.id, 'full'); assert.equal(r.taps[0].tap.amps, Math.min(r.main, r.feeder.ampacity)); assert.ok(r.taps[0].notes.length); }
  // Plastic conduit satisfies the general 3 m path, not the motor one, which needs metal.
  assert.equal(plan([{ amps: 30, run: 'plastic' }, big]).taps[0].tap.id, 'short'); assert.equal(plan([motor(30, { run: 'plastic' }), big]).taps[0].tap.id, 'third');
});
test('a mix adds each group, and the main allows for the largest starter', () => {
  const r = plan([motor(27), welder(40, 60), { type: 'transformer', kva: 45 }, { amps: 30, continuous: true }]); near(r.supply, 27 * 1.25 + 40 * .78 + 43.3 * 1.25 + 37.5, .03); assert.equal(r.bad, false); assert.ok(r.feeder.ampacity >= r.supply && r.main <= r.ceiling);
  // Highest branch limit plus what the others draw.
  const w = r.taps[1]; near(r.most, Math.max(27 * 1.75 + 31.2 + 43.3 + 37.5, w.limit + 27 + 43.3 + 37.5), .03);
});
test('equipment already there is checked', () => {
  const r = plan([{ amps: 40, device: 60, tap: '10 AWG', branch: '10 AWG' }, { amps: 90 }], { main: 100, splitter: 60, feeder: '6 AWG' }), t = r.taps[0]; assert.ok(r.bad); assert.ok(has(r, 'bad', /feeder is good for 65 A/)); assert.ok(has(r, 'bad', /less than the 130 A/)); assert.ok(has(r, 'bad', /60 A splitter is smaller/)); assert.ok(noted(t, 'bad', /tap is too small/)); assert.ok(noted(t, 'bad', /wire is too small/));
  assert.ok(noted(plan([motor(40, { device: 125 })]).taps[0], 'bad', /over the usual limit of 70 A/)); assert.ok(has(plan([{ amps: 40 }], { main: 200, feeder: '6 AWG' }), 'bad', /./)); assert.ok(has(plan([motor(40)], { main: 200 }), 'bad', /over the 70 A limit/));
});
test('a wire the main already protects needs no tap rule', () => { const t = plan([{ amps: 30, metres: 40, disc: 'breaker' }]).taps[0]; assert.equal(t.tap.amps, 30); assert.match(t.tap.why, /main already protects/); assert.equal(t.notes.length, 0); });
test('small wire keeps to its own limit except on motor circuits', () => { assert.equal(plan([{ amps: 20, disc: 'breaker' }]).taps[0].wire.size, '12 AWG'); assert.equal(plan([{ amps: 30, disc: 'breaker' }]).taps[0].wire.size, '10 AWG'); assert.equal(plan([motor(14)]).taps[0].wire.size, '14 AWG'); });
test('large feeders use equal sets', () => { const r = plan([{ amps: 700 }]); assert.match(r.feeder.size, /^\d × /); assert.ok(r.feeder.ampacity >= 700); assert.ok(plan([{ amps: 380 }], { factor: 80 }).feeder.sets > 1); });
test('taps along a feeder have no splitter rating', () => { const r = plan([{}], { layout: 'feeder' }); assert.equal(r.rating, null); assert.doesNotMatch(P.report(r), /splitter/i); });
test('bad entries give no answer', () => { for (const o of [{ amps: NaN }, { amps: 0 }, { metres: NaN }, { metres: -1 }, { device: 55 }, { type: 'motor', protect: 'x' }, { type: 'motor', duty: 0 }, { type: 'welder', dutyCycle: '65' }, { type: 'transformer', kva: NaN }]) assert.throws(() => plan([o]), JSON.stringify(o)); assert.throws(() => plan([])); for (const o of [{ volts: NaN }, { factor: 0 }, { main: 55 }]) assert.throws(() => plan([{}], o)); });
test('every answer that passes really does, over many mixes', () => {
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n; let clean = 0;
  for (let k = 0; k < 1500; k++) { const taps = Array.from({ length: 1 + rnd(6) }, () => { const base = { metres: [0, 2, 3, 5, 7.5, 12][rnd(6)], run: ['metal', 'plastic', 'guarded', 'open'][rnd(4)], disc: ['fused', 'breaker'][rnd(2)] }; return [motor(1 + rnd(150), { ...base, protect: ['fuse', 'breaker', 'fast'][rnd(3)] }), welder(5 + rnd(120), [100, 60, 30, 20][rnd(4)], base), { ...base, type: 'transformer', kva: [30, 45, 75, 112.5][rnd(4)] }, { ...base, amps: 1 + rnd(200), continuous: !!rnd(2) }][rnd(4)]; });
    const r = plan(taps, { metal: ['copper', 'aluminum'][rnd(2)], factor: [100, 80][rnd(2)] }); assert.ok(r.main >= r.supply - 1e-9 || r.bad, JSON.stringify(taps)); assert.ok(r.feeder.ampacity >= r.supply - 1e-9); assert.ok(r.rating >= r.main);
    for (const t of r.taps) { assert.ok(t.tap.wire.ampacity >= t.tap.amps - 1e-9); assert.ok(t.wire.ampacity >= t.need - 1e-9); assert.ok(t.switch >= t.device); if (t.type !== 'motor') assert.ok(t.tap.wire.ampacity >= t.device - 1e-9); if (t.tap.id !== 'full') assert.ok(t.input.metres <= 7.5 && t.input.run !== 'open'); if (t.input.metres > 3 && t.tap.id !== 'full') assert.ok(t.tap.wire.ampacity >= r.feeder.ampacity / 3 - 1e-9); }
    if (!r.bad) clean++; } assert.ok(clean > 1350, 'only ' + clean + ' of 1500 mixes solved cleanly');
});
