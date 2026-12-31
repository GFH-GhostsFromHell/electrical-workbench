'use strict';
// The fuse or breaker panel inside each sizing tool: it must show the size the tool worked out, and never one the tool did not allow.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), V = require(path.join(S, 'device-viewer.js')), C = require(path.join(S, 'offline-calculators.js')), read = f => fs.readFileSync(path.join(S, f), 'utf8');
const from = (route, body, o) => V.devicesFrom(C.calculate(route, body), body, o), brief = r => r.devices.map(d => [d.title, d.amps, d.job]);

test('a motor keeps the size and the kind of device it was sized for', () => {
  // 34 A x 1.75 = 59.5 A, so 50 A is the largest listed size not above it.
  const fuse = from('motor', { flc: 34, ocpdFactor: 1.75, ocpdDeviceType: 'TIME_DELAY_FUSE' }).devices[0]; assert.deepEqual([fuse.amps, fuse.sized], [50, 'td']);
  assert.equal(V.begin(fuse).device, 'fuse'); assert.equal(V.answer(fuse, V.begin(fuse)).best.speed, 'td');
  const fast = from('motor', { flc: 34, ocpdFactor: 3, ocpdDeviceType: 'NON_TIME_DELAY_FUSE' }).devices[0], a = V.answer(fast, V.begin(fast)); assert.equal(fast.amps, 100); assert.equal(a.best.speed, 'fast'); assert.ok(a.notes.some(n => /Do not put a time-delay fuse/.test(n)));
  for (const [code, type] of [['INVERSE_TIME_BREAKER', 'inverse'], ['INSTANTANEOUS_TRIP', 'inst']]) { const d = from('motor', { flc: 34, ocpdFactor: 2.5, ocpdDeviceType: code }).devices[0], s = V.begin(d); assert.equal(s.device, 'breaker'); assert.equal(V.answer(d, s).breaker.type, type); }
});
test('DC motors get no AC picture, and say why', () => {
  const r = from('motor', { flc: 40, ocpdFactor: 1.5, ocpdDeviceType: 'TIME_DELAY_FUSE' }, { dc: true }); assert.equal(r.devices.length, 0); assert.match(r.note, /DC voltage mark/);
  assert.equal(from('multi-motor-detailed', { motors: [{ flc: 20, motorType: 'DC motor' }] }).devices.length, 0);
});
test('a transformer gives both sides, each at its own voltage', () => {
  // 75 kVA: 72.2 A x 1.25 = 90.2 at 600 V, 208.2 A x 1.25 = 260.2 at 208 V.
  const r = from('transformer', { kva: 75, primaryVoltage: 600, secondaryVoltage: 208, phases: 3 }); assert.deepEqual(brief(r), [['Primary', 90, 'transformer'], ['Secondary', 250, 'transformer']]); assert.deepEqual(r.devices.map(d => d.volts), [600, 208]);
  assert.equal(from('transformer-hv-worksheet', { mva: 2.5, primaryKv: 13.8, secondaryKv: 7.2 }).devices.length, 0); assert.match(from('transformer-hv-worksheet', { mva: 2.5, primaryKv: 13.8, secondaryKv: 7.2 }).note, /600 V/);
});
test('a size over its own limit, or with no listed rating, is not drawn', () => {
  assert.deepEqual(from('transformer', { kva: 1, primaryVoltage: 600, secondaryVoltage: 208, phases: 3 }).devices, []);
  assert.deepEqual(from('capacitor-worksheet', { kvar: 2, voltage: 600, phases: 3 }).devices, []); assert.deepEqual(brief(from('capacitor-worksheet', { kvar: 25, voltage: 600, phases: 3 })), [['Capacitor', 60, 'general']]);
  assert.deepEqual(V.devicesFrom(null).devices, []); assert.deepEqual(V.devicesFrom({ minimumTapAmpacityA: 60 }).devices, []);
});
test('welders, cooling, motor feeders and services are read too', () => {
  assert.deepEqual(brief(from('refrigeration-group', { compressors: [{ rla: 20 }], equipmentMocp: 50 })), [['Cooling equipment', 50, 'cooling'], ['Compressor 1', 60, 'cooling']]); assert.equal(from('multi-motor-detailed', { motors: [{ flc: 42 }, { flc: 27 }] }).devices[0].job, 'feeder');
  assert.equal(from('welder-worksheet', { kva: 10, voltage: 240, dutyFactor: .78, selectedConductorAmpacity: 50 }).devices[0].title, 'Welder');
  const d = V.devicesFrom({ suggestedStandardServiceA: 150, suggestedServiceForEightyPercentMainA: 200 }, { voltage: 208, phases: 3 }); assert.deepEqual(brief(d), [['Main rated 100%', 150, 'service'], ['Main rated 80%', 200, 'service']]);
  for (const job of ['cooling', 'feeder']) { const a = V.answer({ amps: 60, job }, V.begin({ amps: 60, job, volts: 600, phases: 3, only: 'fuse' })); assert.ok(a.list.every(x => x.speed === 'td'), job); }
});
test('each motor in a group keeps its own device and its row number', () => {
  // 42 x 1.75 = 73.5, so 70 A. 20 x 2.5 = 50 A.
  const r = from('multi-motor-detailed', { motors: [{ flc: 42, branchOcpdFactor: 1.75, deviceType: 'TIME_DELAY_FUSE' }, { flc: 20, branchOcpdFactor: 2.5, deviceType: 'INVERSE_TIME_BREAKER' }] }, { rows: [1, 3] }); assert.deepEqual(r.devices.slice(1).map(d => [d.title, d.amps, d.sized]), [['Motor 1', 70, 'td'], ['Motor 3', 50, 'inverse']]);
});
test('a typed-in device is drawn only when the worksheet passes it', () => {
  const val = o => k => o[k] ?? '', text = 'FEEDER OCPD ARITHMETIC = x\n= 287.00 A\nSelected feeder OCPD';
  assert.equal(V.devicesTyped('o_motor', val({ m_oc: '300' }), text).devices.length, 0); assert.equal(V.devicesTyped('o_motor', val({ m_oc: '250' }), text).devices[0].amps, 250);
  assert.equal(V.devicesTyped('o_refrig', val({ r_oc: '60', r_mocp: '50' }), '').devices.length, 0); assert.equal(V.devicesTyped('o_refrig', val({ r_oc: '50', r_mocp: '50' }), '').devices[0].amps, 50);
  const x = V.devicesTyped('o_xfmr', val({ x_oc: '300', x_v: '208', x_ph: '3' }), 'APPROX = 6,939.39 A (6.94 kA)').devices[0]; assert.equal(x.ka, 6.94); assert.equal(V.answer(x, V.begin(x)).breaker.mark, 10);
});
test('an unclear supply takes the stricter answer and says so', () => {
  for (const [v, p, id, says] of [[120, 1, '120', 0], [208, 3, '120/208', 0], [240, 1, '120/240', 0], [240, 3, '240', 1], [347, 1, '347/600', 0], [480, 3, '480', 0], [600, 3, '600', 1], [575, 3, '600', 1], [undefined, 3, '600', 1]]) { const s = V.supply(v, p); assert.equal(s.id, id, v + ' V'); assert.equal(!!s.note, !!says, v + ' V'); }
  const d = { amps: 100, volts: 600, phases: 3, only: 'breaker' }; assert.equal(V.answer(d, V.begin(d)).breaker.slash, null, 'No slash rating without a known neutral');
});
test('every supply and pole choice offered gives an answer', () => {
  const F = require(path.join(S, 'fuse-math.js')); for (const s of F.SYSTEMS) for (const phases of [1, 3]) { const d = { amps: 60, volts: s.line, phases, only: 'breaker', system: s.id }; assert.doesNotThrow(() => V.answer(d, V.begin(d)), s.id + ' ' + phases); }
  assert.throws(() => V.answer({ amps: 60 }, { ...V.begin({ amps: 60 }), ka: 'abc' }), /number/); assert.throws(() => V.answer({ amps: 60 }, { ...V.begin({ amps: 60 }), ka: '0' }), /more than zero/);
});
test('each sizing page loads the panel once, after its engine, and nothing links to the old page', () => {
  for (const p of ['calculators.html', 'guided-calculators.html', 'advanced-calculations.html', 'circuit-sizing.html', 'one-line.html', 'home-circuits.html', 'transformer-loads.html', 'motor-starter-selector.html']) { const h = read(p); for (const f of ['fuse-math.js', 'device-viewer.js']) assert.equal(h.split('src="/' + f).length, 2, p + ' ' + f); assert.ok(h.indexOf('/fuse-math.js') < h.indexOf('/device-viewer.js'), p); assert.ok(!h.includes('fuse-selector'), p); }
  for (const f of ['calculation-results.js', 'calculator-topics.js', 'tool-directory.json']) assert.ok(!read(f).includes('fuse-selector'), f);
});
test('a one-line circuit passes its breaker type, and a tandem, quad or adjustable one names no part', () => {
  const d = { title: 'Kitchen', only: 'breaker', job: 'general', amps: 20, volts: 240, phases: 1, poles: 1 }, show = more => { const x = { ...d, ...more }; return V.words(x, { ...V.begin(x), panel: 'QO' }).top; };
  assert.match(show({ protect: 'std' }), /QO120</); assert.match(show({ protect: 'gfci' }), /QO120GFI/); assert.match(show({ protect: 'dual' }), /QO120DF[^]*QO120PAFGF/); assert.doesNotMatch(show({ protect: 'tandem', odd: true }), /Part number/);
  assert.match(read('one-line.js'), /protect: c\.type, odd: \['tandem', 'quad', 'adj'\]\.includes\(c\.type\)/);
});
