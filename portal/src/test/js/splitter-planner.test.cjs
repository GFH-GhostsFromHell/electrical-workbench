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
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n; let clean = 0, refused = 0;
  for (let k = 0; k < 1500; k++) { const taps = Array.from({ length: 1 + rnd(6) }, () => { const base = { metres: [0, 2, 3, 5, 7.5, 12][rnd(6)], run: ['metal', 'plastic', 'guarded', 'open'][rnd(4)], disc: ['fused', 'breaker'][rnd(2)] }; return [motor(1 + rnd(150), { ...base, protect: ['fuse', 'breaker', 'fast'][rnd(3)] }), welder(5 + rnd(120), [100, 60, 30, 20][rnd(4)], base), { ...base, type: 'transformer', kva: [30, 45, 75, 112.5][rnd(4)] }, { ...base, amps: 1 + rnd(200), continuous: !!rnd(2) }][rnd(4)]; });
    const opts = { metal: ['copper', 'aluminum'][rnd(2)], factor: [100, 80][rnd(2)] };
    if (taps.some(t => t.type === 'welder' && t.amps * 2 < 15)) { assert.throws(() => plan(taps, opts), /No fuse or breaker in this app/); refused++; continue; }
    const r = plan(taps, opts); assert.ok(r.main >= r.supply - 1e-9 || r.bad, JSON.stringify(taps)); assert.ok(r.feeder.ampacity >= r.supply - 1e-9); assert.ok(r.rating >= r.main);
    for (const t of r.taps) { assert.ok(t.tap.wire.ampacity >= t.tap.amps - 1e-9); assert.ok(t.wire.ampacity >= t.need - 1e-9); assert.ok(t.switch >= t.device); if (t.type !== 'motor') assert.ok(t.tap.wire.ampacity >= t.device - 1e-9); if (t.tap.id !== 'full') assert.ok(t.input.metres <= 7.5 && t.input.run !== 'open'); if (t.input.metres > 3 && t.tap.id !== 'full') assert.ok(t.tap.wire.ampacity >= r.feeder.ampacity / 3 - 1e-9); }
    if (!r.bad) clean++; } assert.ok(clean > 1350, 'only ' + clean + ' of 1500 mixes solved cleanly'); assert.ok(refused > 0);
});

// ---- one load on its own page, and the same loads on the one-line ----
const E = require(path.join(dir, 'one-line-engine.js')), X = require(path.join(dir, 'one-line-exchange.js')), pages = ['calculators.html', 'guided-calculators.html', 'motor-starter-selector.html', 'transformer-loads.html', 'advanced-calculations.html'];
const alone = (t, o) => P.one({ volts: 600, phases: 3, metal: 'copper', main: 200, tap: tap(t), ...o });
test('one load gets the same tap and disconnect as in a group on the same feeder', () => {
  for (const t of [motor(27), motor(42, { metres: 5 }), welder(40, 60, { metres: 3 }), { type: 'transformer', kva: 45, metres: 5 }, { amps: 30, continuous: true }, { amps: 60, disc: 'breaker', metres: 9 }]) { const a = alone(t), b = plan([t, { amps: 120 }], { main: 200, feeder: a.feeder.size }).taps[0]; assert.deepEqual([a.device, a.switch, a.wire.size, a.tap.wire.size, a.tap.rule], [b.device, b.switch, b.wire.size, b.tap.wire.size, b.tap.rule], JSON.stringify(t)); }
  const t = P.one({ volts: 600, phases: 3, metal: 'copper', feedAmpacity: 255, tap: tap(motor(30, { metres: 5 })) }); near(t.tap.amps, 85); assert.equal(t.tap.rule, 'Rule 28-110(2)(b)');
});
test('one load says when its feeder is too small, and refuses bad entries', () => {
  assert.ok(alone({ amps: 90 }, { main: 60 }).notes.some(n => n[0] === 'bad' && /feeder is good for 60 A/.test(n[1]))); assert.ok(alone(motor(30), { main: 45 }).notes.some(n => n[0] === 'warn' && /trip first/.test(n[1]))); assert.equal(alone({ amps: 30 }).bad, false);
  for (const o of [{ main: 55 }, { main: undefined }, { main: NaN }, { volts: 5000 }, { metal: 'gold' }]) assert.throws(() => alone({ amps: 30 }, o), JSON.stringify(o)); assert.throws(() => alone({ amps: 30, metres: NaN }));
});
test('a motor follows the protection factor, failed-start relief and switch factor picked on its page', () => { const c = o => calc.calculate('motor', { flc: 34, ocpdFactor: 2.5, ocpdDeviceType: 'INVERSE_TIME_BREAKER', ...o }).branchOcpdStandardA, t = o => alone(motor(34, { protect: 'breaker', ocf: 2.5, code: 'INVERSE_TIME_BREAKER', ...o })).device; assert.equal(t(), c()); assert.equal(t({ fails: true }), c({ motorFailsToStart: true })); assert.equal(alone(motor(50, { discFactor: 1.25, ocf: 1.1 })).switch, 100); });
test('lights are shared over circuits and phases without splitting a light', () => {
  // 150 W at 0.9 on 347 V is 0.480 A. 12 A on a 15 A breaker holds 24.
  const r = P.lighting({ count: 60, watts: 150, pf: .9, volts: 347, breaker: 15, poles: 3 }); near(r.each, .4803, .001); assert.deepEqual([r.most, r.circuits, r.on], [24, 3, [20, 20, 20]]); near(r.amps, 9.606, .01);
  // One circuit is all on one phase, so the busiest phase carries every light.
  const one = P.lighting({ count: 10, watts: 100, pf: 1, volts: 120, breaker: 15, poles: 2 }); assert.equal(one.circuits, 1); near(one.amps, 8.333, .01); assert.deepEqual(one.lines.map(x => Math.round(x)), [8, 0]);
  let seed = 3; const rnd = n => (seed = seed * 16807 % 2147483647) % n; for (let k = 0; k < 800; k++) { const i = { count: 1 + rnd(300), watts: 5 + rnd(400), pf: .5 + rnd(50) / 100, volts: [120, 277, 347][rnd(3)], breaker: [15, 20, 30][rnd(3)], poles: [2, 3][rnd(2)] }, q = P.lighting(i); assert.equal(q.on.reduce((a, b) => a + b, 0), i.count); assert.ok(q.on.every(n => n > 0 && n * q.each <= i.breaker * .8 + 1e-6)); assert.ok(q.circuits === 1 || (q.circuits - 1) * q.most < i.count); near(q.lines.reduce((a, b) => a + b, 0), i.count * q.each, 1e-6); }
  for (const o of [{ count: 1.5 }, { count: 0 }, { watts: 0 }, { watts: 4000, volts: 120 }, { pf: 2 }]) assert.throws(() => P.lighting({ count: 5, watts: 100, pf: .9, volts: 347, breaker: 15, poles: 3, ...o }), JSON.stringify(o));
});
test('the one-line gives a splitter the same sizes as the splitter engine, over many mixes', () => {
  let seed = 11, seen = 0, refused = 0; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  for (let k = 0; k < 400; k++) {
    const taps = Array.from({ length: 1 + rnd(5) }, (_, n) => { const base = { name: 'T' + n, metres: [1, 3, 5, 7.5, 12][rnd(5)], run: ['metal', 'plastic', 'guarded', 'open'][rnd(4)], disc: ['fused', 'breaker'][rnd(2)] }; return tap([motor(2 + rnd(90), { ...base, protect: ['fuse', 'breaker'][rnd(2)] }), welder(5 + rnd(80), [100, 60, 30, 20][rnd(4)], base), { ...base, type: 'transformer', kva: [30, 45, 75][rnd(3)] }, { ...base, amps: 5 + rnd(100), continuous: rnd(2) === 1 }][rnd(4)]); });
    if (taps.some(t => t.type === 'welder' && t.amps * 2 < 15)) { assert.throws(() => plan(taps), /No fuse or breaker in this app/); refused++; continue; }
    const want = plan(taps); if (want.feeder.sets > 1) continue; // the drawing offers one large wire where the planner offers two sets
    const d = E.splitterDrawing({ volts: 600, phases: 3, taps }), r = E.calculate(d), id = t => d.items.find(i => i.tag === t), at = i => d.wires.find(w => w.to === i.id), s = id('Splitter');
    assert.equal(r.items[id('Main').id].useRating, want.main, 'main ' + JSON.stringify(taps)); assert.equal(r.items[s.id].suggested, want.rating); near(r.wires[at(s).id].need, want.feedNeed, .06); assert.equal((r.wires[at(s).id].sets > 1 ? r.wires[at(s).id].sets + ' × ' : '') + r.wires[at(s).id].size, want.feeder.size);
    for (const t of want.taps) { const end = id(t.name), after = at(end), dev = d.items.find(i => i.id === after.from), x = r.wires[at(dev).id]; assert.equal(dev.type, t.breaker ? 'breaker' : 'fuse'); assert.equal(r.items[dev.id].useRating, t.device, t.name + JSON.stringify(taps)); if (!t.breaker) assert.equal(r.items[dev.id].frame, t.switch); near(x.need, t.tap.amps, .06); assert.equal(x.tap.rule, t.tap.rule); assert.equal(x.size, t.tap.wire.size.replace(/^\d+ × /, ''), 'tap ' + JSON.stringify(t.input) + x.need + ' ' + t.tap.amps); assert.equal(r.wires[after.id].size, t.wire.size.replace(/^\d+ × /, ''), 'after ' + JSON.stringify(t.input) + r.wires[after.id].need + ' ' + t.need); seen++; }
  } assert.ok(seen > 700); assert.ok(refused > 0);
});
test('a splitter drawing asks for a tap length instead of guessing, and flags what is wrong', () => {
  const d = E.splitterDrawing({ volts: 600, taps: [tap({ name: 'A', amps: 20 }), tap(motor(60, { name: 'B' }))] }), w = d.wires.find(q => q.from === d.items.find(i => i.type === 'splitter').id), read = () => E.calculate(d);
  w.lenM = null; assert.equal(read().wires[w.id].tap.id, 'full'); assert.ok(read().issues.some(q => q.id === w.id && q.level === 'info' && /enter the tap length/.test(q.text))); w.lenM = 9; assert.ok(read().issues.some(q => q.id === w.id && q.level === 'warn' && /over 7.5 m/.test(q.text))); w.lenM = 2; delete w.run; assert.equal(read().wires[w.id].tap.id, 'full'); w.raceway = 'Rigid metal conduit'; assert.notEqual(read().wires[w.id].tap.id, 'full');
  d.items.find(i => i.tag === 'Main').rating = 600; d.items.find(i => i.type === 'splitter').rating = 100; const bad = read().issues.filter(q => q.level === 'bad').map(q => q.text).join('\n'); assert.match(bad, /over the \d+ A limit for the group/); assert.match(bad, /less than the 600 A of Main/);
});
test('splitters, welders and tap protection survive saving, and the spreadsheet', async () => {
  const d = E.splitterDrawing({ volts: 600, taps: [tap(welder(50, 30, { name: 'Weld', kind: 'resistance', run: 'guarded' })), tap({ name: 'Heat', kind: 'heat', amps: 30, continuous: true })] }), size = q => { const r = E.calculate(q); return q.wires.map(w => [r.wires[w.id].size, r.wires[w.id].need]); };
  const back = E.clean(JSON.parse(JSON.stringify(d))); assert.deepEqual(size(back), size(d)); near(back.items.find(i => i.tag === 'Weld').amps, 27.5); assert.equal(back.wires.filter(w => w.run === 'guarded').length, 1);
  const got = (await X.open(X.toWorkbook(d), 'x.xlsx')).drawing, of = t => got.items.find(i => i.tag === t); assert.equal(got.items.filter(i => i.type === 'splitter').length, 1); assert.deepEqual([of('Weld').kind, of('Weld').rated, String(of('Weld').cycle), of('Heat').continuous, of('Heat').kind], ['resistance', 50, '30', true, 'heat']); assert.deepEqual(got.wires.map(w => w.run || '').sort(), d.wires.map(w => w.run || '').sort());
});
test('older drawings keep their answers: a plain bus uses no tap rule', () => { const d = E.templates.shop.make(), r = E.calculate(d); assert.ok(Object.values(r.wires).every(w => !w.tap)); });
test('every load page carries the panel, its engine and nothing twice', () => { for (const p of pages) { const h = fs.readFileSync(path.join(dir, p), 'utf8'); for (const s of ['offline-calculators.js', 'splitter-planner.js', 'splitter-link.js']) assert.equal(h.split('src="/' + s).length, 2, p + ' ' + s); } assert.match(fs.readFileSync(path.join(dir, 'one-line.html'), 'utf8'), /splitter-planner\.js[^]*one-line-engine\.js/); });

test('a load that runs at the same time counts on the feeder and the main, but is not a tap', () => {
  const S = require('../../main/resources/static/splitter-planner.js'), tap = { type: 'motor', amps: 28, duty: 1.25, protect: 'fuse', ocf: 80 / 28 * (1 + 1e-12), metres: 2, run: 'metal' };
  const base = { volts: 600, phases: 3, metal: 'copper', factor: 100, layout: 'splitter', main: null, feeder: '', taps: [tap, { ...tap, amps: 18, ocf: 50 / 18 * (1 + 1e-12) }] };
  const alone = S.calculate(base), more = S.calculate({ ...base, other: 20 });
  assert.equal(alone.supply, 53); assert.equal(alone.ceiling, 90); assert.deepEqual(alone.taps.map(t => t.device), [80, 50]);
  assert.equal(more.supply, 73); assert.equal(more.ceiling, 110); assert.equal(more.taps.length, 2);
});


test('small welders refuse an impossible listed device, including existing drawings', () => {
  const small = tap(welder(5, 60, { name: 'Small welder' }));
  assert.throws(() => plan([small]), /No fuse or breaker in this app/);
  assert.throws(() => plan([{ ...small, device: 15 }]), /No fuse or breaker in this app/);
  assert.throws(() => P.one({ volts: 600, phases: 3, metal: 'copper', main: 30, tap: small }), /No fuse or breaker in this app/);
  assert.ok(E.calculate(E.splitterDrawing({ volts: 600, phases: 3, taps: [small] })).issues.some(i => i.level === 'bad' && /No fuse or breaker in this app/.test(i.text)));
  const d = E.splitterDrawing({ volts: 600, phases: 3, taps: [{ ...small, amps: 10 }] });
  const w = d.items.find(i => i.tag === 'Small welder'), device = d.items.find(i => i.id === d.wires.find(x => x.to === w.id).from);
  w.rated = 5; w.amps = 5 * .78;
  for (const rating of ['', 15]) {
    device.rating = rating;
    const r = E.calculate(d);
    assert.equal(r.items[device.id].suggested, null);
    assert.ok(r.issues.some(i => i.level === 'bad' && /No fuse or breaker in this app/.test(i.text)));
  }
});
