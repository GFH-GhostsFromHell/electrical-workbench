'use strict';
// The drawings are shared by the website and the iOS, Android, Windows and JavaFX apps.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const source = read('portal/src/main/resources/static/worksheet-visuals.js');
const node = () => ({ style: {}, dataset: {}, classList: { toggle() { } }, append() { }, setAttribute() { }, querySelectorAll: () => [], querySelector: () => null });
const window = {}, document = { ...node(), head: node(), documentElement: node(), readyState: 'loading', addEventListener() { }, createElement: node, getElementById: () => null };
vm.runInNewContext(source, { window, document, location: { pathname: '/native' }, MutationObserver: class { observe() { } }, setTimeout, CSS: { escape: s => s }, WeakMap, Map, console });
const { W, K, tall } = window.__ewbVisuals;
const ctx = (text, fields, data = {}) => ({ t: text, d: data, n: k => fields[k] === undefined || fields[k] === '' ? undefined : Number(fields[k]), v: k => String(fields[k] ?? ''), s: k => String(fields[k] ?? '') });
function shows(picture, ...values) {
  for (const body of [picture.svg.body, tall(picture.svg.steps).body]) { assert.ok(!/NaN|undefined|null/.test(body), 'broken drawing'); }
  const all = picture.svg.body + JSON.stringify(picture.tiles) + tall(picture.svg.steps).body;
  for (const v of values) assert.ok(all.includes(v), 'missing ' + v);
}
test('native result wording is drawn with the reported numbers', () => {
  shows(W.n_transformer(ctx('Primary FLA: 72.17 A\nSecondary FLA: 208.18 A\nUnrounded primary OCPD worksheet: 90.21 A\nUnrounded secondary OCPD worksheet: 260.22 A', { kva: '75', pri: '600', sec: '208', phases: '3' })), '72.17 A', '208.18 A', '90.21 A', '260.22 A');
  shows(W.n_motor(ctx('Minimum ampacity worksheet: 42.50 A\nSelected OCPD upper limit (UNROUNDED): 59.50 A\nEntered overload setting: 39.10 A', { fla: '34' })), '42.5 A', '59.5 A', '39.1 A');
  shows(W.n_voltageDrop(ctx('Voltage drop: 1.10 V\nSystem drop: 0.18 %', { amps: '40', length: '50', system: '600' })), '1.1 V', '0.18%');
  shows(W.n_fault(ctx('estimate', { kva: '75', voltage: '208', impedance: '3' }, { fault: 6939.3, fullLoad: 208.18 })), '6,939 A');
  shows(W.n_loads(ctx('', { phases: '3', primary: '600', secondary: '208' }, { size: 75, required: 50.15, primaryA: 72.17, secondaryA: 208.18 })), '75 kVA', '50.15 kVA');
  shows(W.circuitOut(ctx('reviewed', { voltageV: '600', phases: '3', loadA: '40', selectedOcpdA: '50', oneWayLengthM: '40', maxVoltageDropPercent: '3' }, { design: 50, ampacity: 85, dropV: 1.77, dropPercent: .29 })), '85 A', '1.77 V');
  shows(W.relayOut(ctx('ratio: 80.0000\nsecondaryCurrentA: 2.5000', { mode: 'ct', actualPrimaryA: '200' })), '2.5 A', '80 : 1');
});
test('a too-small conductor is never shown as passing', () => {
  const r = W.n_conductorAmpacity(ctx('Corrected ampacity: 25.52 A\nArithmetic check: FAIL / OVERRUN', { load: '30', base: '55', ambientFactor: '.58', groupingFactor: '.8', terminalTemp: '60', insulationTemp: '90' }));
  assert.equal(r.tiles.find(t => t[0] === 'Room to spare')[2], 'bad');
  assert.equal(W.a_derate(ctx('CORRECTED INSULATION AMPACITY = 100.00 × 0.82 × 0.80 = 65.60 A\nTERMINAL-TEMPERATURE CAP = 60.00 A\nALLOWABLE AMPACITY = min(65.60, 60.00) = 60.00 A\nFACTORED LOAD = 60.00 × 1.25 = 75.00 A\nConductor result = FAIL', {})).tiles[2][1], 'Too small');
});
test('bender calibration shows the measurements and the reported deduct, gain and angle', () => {
  const inch = { units: 'in' }, web = W.bendDeduct(ctx('MEASURED TAKE-UP / DEDUCT: 6.125 in', { arrowMark: '5.875', actualStub: '12', ...inch }));
  shows(web, '5.875 in', '12 in', '6.125 in'); // three decimals, the same as the page
  shows(W.bendDeduct(ctx('Measured deduct: 152.000 Millimetres\n90° gain: not measured', { arrowMark: '148', actualStub: '300', units: 'Millimetres' })), '148 mm', '300 mm', '152 mm');
  shows(W.bendGain(ctx('MEASURED 90° GAIN: 2.750 in', { stock: '30', legA: '20', legB: '12.75', ...inch })), '30 in', '20 in', '12.75 in', '2.75 in');
  shows(W.bendAngle(ctx('Measured bend is 1.50° under target. Make a trial adjustment', { targetAngle: '90', actualAngle: '88.5' })), '88.5°', '1.5° under');
  shows(W.bendAngle(ctx('Bend is at target angle.', { targetAngle: '90', actualAngle: '90' })), 'At target');
});
test('an unfinished or refused calibration never shows a deduct or gain', () => {
  // A stub shorter than its mark is refused by the page, so the picture must not work one out.
  for (const [kind, text, fields] of [['bendDeduct', '', { arrowMark: '12', actualStub: '6' }], ['bendDeduct', '', {}], ['bendGain', '', { stock: '40', legA: '10', legB: '10' }], ['bendGain', '', { legA: '0', legB: '-4' }]]) { const r = W[kind](ctx(text, { units: 'in', ...fields })); shows(r); assert.equal(r.tiles[0][1], '—', kind); }
  assert.equal(W.bendAngle(ctx('Angle check is optional.', { targetAngle: '90' })), null);
});
test('electrode geometry shows the entered sizes and reported areas', () => {
  const text = 'ROD SURFACE AREA = π × d × L = 0.15 m²\nGROUND PLATE ONE FACE = 0.36 m²\nGROUND PLATE BOTH FACES = 0.72 m²\nELECTRODE RING ENTERED LENGTH = 6.00 m', size = { g_d: '16', g_l: '3', g_pl: '0.6', g_pw: '0.6', g_ring: '6' };
  shows(W.a_ground_geom(ctx(text, size)), '16 mm × 3 m', '0.15 m²', '0.36 m²', '0.72 m²', '0.6 × 0.6 m', '6 m');
  shows(W.a_ground_geom(ctx('', { g_pl: '-1', g_pw: '0' })));
});
test('every kind that an app asks for exists', () => {
  const ask = (file, re) => [...read(file).matchAll(re)].map(m => m[1]);
  const ios = read('ios-client/ElectricalWorkbench/OfflinePowerCalculatorsView.swift').match(/enum OfflineCalculation[\s\S]*?var id/)[0], kinds = [...ios.matchAll(/case (\w+) =/g)].map(m => 'n_' + m[1]);
  assert.equal(kinds.length, 13);
  const android = 'android-client/app/src/main/java/com/gfh/electricalworkbench/', fx = 'desktop-client/src/main/java/com/example/desktop/';
  for (const f of ['TransformerSizingActivity.kt', 'IndustrialFieldActivity.kt', 'CircuitSizingActivity.kt', 'MoreWorkspaces.kt']) { const k = ask(android + f, /CalculatedPicture\("(\w+)"/g); assert.ok(k.length, f); kinds.push(...k); }
  for (const f of ['CircuitReviewPane.java', 'IndustrialFieldPane.java', 'TransformerLoadSizingPane.java', 'BenderCalibrationPane.java']) { const k = ask(fx + f, /picture\.show\("(\w+)"/gi); assert.ok(k.length, f); kinds.push(...k); }
  kinds.push(...ask(fx + 'GuidedWorksheetPane.java', /Map\.entry\("[\w-]+","(o_\w+)"\)/g));
  for (const k of kinds) assert.ok(W[k] || K[k], 'no drawing for ' + k);
});
test('each app bundles the same file and older phones can run it', () => {
  for (const [f, text] of [['ios-client/project.yml', 'static/worksheet-visuals.js'], ['android-client/app/build.gradle.kts', '"worksheet-visuals.js"'], ['desktop-client/pom.xml', '<include>worksheet-visuals.js</include>'], ['windows-client-preview/PreviewPolicy.cs', '"worksheet-visuals.js"'], ['portal/src/main/resources/static/field-tools-sw.js', "'/worksheet-visuals.js'"]]) assert.ok(read(f).includes(text), f);
  assert.ok(!/:has\(|<\/script/.test(source));
  for (const p of ['calculators', 'guided-calculators', 'advanced-calculations']) { const h = read(`portal/src/main/resources/static/${p}.html`); assert.ok(h.indexOf('/worksheet-visuals.js') > 0 && h.indexOf('/worksheet-visuals.js') < h.indexOf('/calculation-results.js'), p); }
});
