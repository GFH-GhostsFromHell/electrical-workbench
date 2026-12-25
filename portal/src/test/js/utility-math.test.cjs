'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const M = require('../../main/resources/static/utility-math.js');
const LB = 4.4482216152605, FT = .3048, LBFT = .45359237 / FT, near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const size = v => Math.hypot(...v), pounds = (w, a, b, n = 1) => M.supportedWeight({ massKgM: w * LBFT, spanA: a * FT, spanB: b * FT, conductors: n }).totalN / LB;

test('training examples: weight on the pole', () => {
  near(pounds(.320, 250, 200), 72); near(pounds(.519, 200, 200), 103.8); near(pounds(.230, 150, 200), 40.25); near(pounds(.230, 150, 200, 3), 120.75);
  near(M.supportedWeight({ massKgM: 1, spanA: 40, spanB: 0 }).massEachKg, 20); // dead end carries half of one span
});
test('training examples: transformer full-load current', () => { near(M.loadAmps(75, 600, 3), 72.17, 1e-4); near(M.loadAmps(45, 600, 3), 43.30, 1e-4); near(M.loadAmps(75, 208, 3), 208.18, 1e-4); near(M.loadAmps(25, 240, 1), 104.1667, 1e-5); });
test('hoist and crossarm', () => {
  const h = M.hoist(900, 100, 2000); near(h.percent, 50); assert.ok(h.within); assert.ok(!M.hoist(1990, 20, 2000).within);
  const c = M.crossarm(100, [-1, .5, 1]); near(c.leftNm, 100); near(c.rightNm, 150); near(c.unbalancedNm, 50); near(c.verticalN, 300);
});
test('parabola matches H = wL²/8d and the catenary satisfies its own curve', () => {
  near(M.parabola(5, 100, 2).horizontalN, 3125);
  for (const [w, L, D] of [[5, 100, 2], [1.5, 60, 1.2], [20, 300, 40], [3, 50, 45], [2, 100, .001]]) {
    const r = M.catenary(w, L, D), c = r.horizontalN / w;
    near(c * (Math.cosh(L / (2 * c)) - 1), D, D < .01 ? 1e-3 : 1e-7); near(r.supportN, Math.hypot(r.horizontalN, r.verticalN), 1e-6); near(r.verticalN, w * r.lengthM / 2, 1e-6);
    let sum = 0; const N = 20000; for (let i = 0; i < N; i++) { const x = -L / 2 + (i + .5) * L / N; sum += Math.hypot(1, Math.sinh(x / c)) * L / N; } near(r.lengthM, sum, 1e-6);
  }
  assert.throws(() => M.catenary(5, 10, 11), /longer than the span/);
});
test('ruling span', () => { near(M.rulingSpan([80, 80, 80]), 80); near(M.rulingSpan([100, 200]), Math.sqrt(9e6 / 300)); assert.throws(() => M.rulingSpan([100, 0])); });
test('ice and wind loading against hand values', () => {
  const r = M.loadedWeight({ massKgM: 1, diameterM: .02, iceM: .01, windPa: 400 });
  near(r.iceN, 900 * 9.80665 * Math.PI * (.02 ** 2 - .01 ** 2)); near(r.windN, 16); near(r.resultantN, Math.hypot(r.bareN + r.iceN, 16)); assert.throws(() => M.loadedWeight({ massKgM: 1, iceM: .01 }), /diameter/);
});
test('temperature change keeps the unstretched conductor the same length', () => {
  const base = { h1N: 8000, w1Nm: 5, w2Nm: 5, spanM: 120, areaM2: 1e-4, modulusPa: 7e10, alphaPerC: 1.9e-5, t1C: 10, t2C: 10 };
  near(M.changeOfState(base).horizontalN, 8000);
  const curve = (w, h) => w * w * 120 ** 2 / (24 * h * h), slack = (w, h, t) => curve(w, h) - h / 7e6 - 1.9e-5 * t;
  for (const [w2, t2] of [[5, 50], [5, -30], [14, -5], [5, 100]]) { const h = M.changeOfState({ ...base, w2Nm: w2, t2C: t2 }).horizontalN; near(slack(w2, h, t2), slack(5, 8000, 10), 1e-9); }
  assert.ok(M.changeOfState({ ...base, t2C: 50 }).horizontalN < 8000); assert.ok(M.changeOfState({ ...base, t2C: -30 }).horizontalN > 8000);
});
test('angle, dead end and guy', () => {
  near(M.poleForces({ tensionN: 1000, conductors: 3, angleDeg: 60 }).totalN, 3000); near(M.poleForces({ tensionN: 1000, angleDeg: 180 }).totalN, 2000); near(M.poleForces({ tensionN: 1000, angleDeg: 0 }).totalN, 0); near(M.poleForces({ tensionN: 1000, conductors: 3, deadEnd: true }).totalN, 3000);
  const g = M.guy({ pullN: 3000, pullHeightM: 10, guyHeightM: 10, leadM: 10, strengthN: 10000, factor: 2 }); near(g.tensionN, 3000 * Math.SQRT2); near(g.downN, 3000); near(g.angleDeg, 45); near(g.percent, 84.8528, 1e-5); assert.ok(g.within);
  near(M.guy({ pullN: 1000, pullHeightM: 12, guyHeightM: 8, leadM: 6 }).tensionN, 2500);
  assert.throws(() => M.guy({ pullN: 1, pullHeightM: 1, guyHeightM: 1, leadM: 0 })); assert.throws(() => M.guy({ pullN: 1, pullHeightM: 1, guyHeightM: 1, leadM: 1, strengthN: 5, factor: '' }), /design factor/);
});
test('taps: a lower primary tap raises the secondary', () => {
  const list = [5, 2.5, 0, -2.5, -5], r = M.taps({ ratedPrimary: 600, ratedSecondary: 208, measuredSecondary: 198, presentTap: 0, tapPercents: list, desired: 208 });
  assert.equal(r.best.percent, -5); near(r.best.secondary, 198 / .95); assert.equal(r.steps, 2);
  const s = M.taps({ ratedPrimary: 4160, ratedSecondary: 600, actualPrimary: 4368, tapPercents: list, desired: 600 }); assert.equal(s.best.percent, 5); near(s.best.secondary, 600); near(s.best.supplyPercent, 100);
  const both = M.taps({ ratedPrimary: 600, ratedSecondary: 208, actualPrimary: 600, measuredSecondary: 202, presentTap: 0, tapPercents: list, desired: 208 }); near(both.dropPercent, 6 / 208 * 100);
  assert.throws(() => M.taps({ ratedPrimary: 600, ratedSecondary: 208, tapPercents: list, desired: 208 }), /measured secondary/); assert.throws(() => M.taps({ ratedPrimary: 600, ratedSecondary: 208, measuredSecondary: 1, presentTap: 1, tapPercents: list, desired: 208 }), /tap in use/);
});
test('single unit: series, parallel, centre tap and short circuits', () => {
  const run = jumpers => M.singlePhase({ coilVolts: 120, kva: 25, jumpers }), read = (r, a, b) => r.readings.find(x => x.a === a && x.b === b).volts;
  const s = run([['X2', 'X3']]); assert.equal(s.output, 240); near(read(s, 'X1', 'X2'), 120); near(read(s, 'X3', 'X4'), 120); near(read(s, 'X1', 'X4'), 240); near(s.amps, 104.1667, 1e-5);
  const p = run([['X3', 'X1'], ['X2', 'X4']]); assert.equal(p.kind, 'parallel'); assert.equal(p.output, 120); near(p.amps, 208.333, 1e-5);
  assert.equal(read(run([]), 'X1', 'X4'), null);
  for (const [j, v] of [[[['X1', 'X2']], 120], [[['X1', 'X4'], ['X2', 'X3']], 240], [[['X2', 'X3'], ['X1', 'X3']], 120]]) { const r = run(j); assert.equal(r.kind, 'short'); near(r.faults[0].volts, v); assert.equal(r.amps, null); }
  const t = M.polarityTest(120, 30); near(t.subtractive, 116); near(t.additive, 124);
});
test('three-phase banks', () => {
  const run = (connection, lineVolts, reversed) => M.bank({ connection, lineVolts, coilPrimary: 7200, coilSecondary: 120, kvaEach: 25, reversed }), Y = 7200 * Math.sqrt(3);
  for (const [c, v, out, shift, kva] of [['delta-delta', 7200, 120, 0, 75], ['delta-wye', 7200, 120 * Math.sqrt(3), -30, 75], ['wye-delta', Y, 120, -30, 75], ['wye-wye', Y, 120 * Math.sqrt(3), 0, 75], ['open-delta', 7200, 120, 0, 25 * Math.sqrt(3)]]) {
    const r = run(c, v); near(r.secondaryLine, out); near(r.shiftDeg, shift); near(r.capacityKva, kva); near(r.coilPercent, 100); assert.ok(r.balanced && !r.fault); near(size(r.line.ab) + 0, size(r.line.ca)); near(r.secondaryAmps * Math.sqrt(3) * out / 1000, kva);
  }
  near(run('delta-delta', 7200, true).closing, 240); assert.ok(run('delta-delta', 7200, true).fault); assert.ok(run('wye-delta', Y, true).fault); assert.ok(!run('wye-wye', Y, true).balanced); assert.equal(run('delta-wye', 7200, true).secondaryAmps, null); near(size(run('open-delta', 7200, true).line.ca), 120 * Math.sqrt(3));
});
test('parallel units', () => {
  const ok = { samePolarity: true, samePhaseShift: true, sameSequence: true }, u = (kva, z, primary = 7200, secondary = 240) => ({ kva, z, primary, secondary });
  const same = M.parallel([u(25, 2.5), u(25, 2.5)], ok); near(same.usableKva, 50); assert.equal(same.stops.length, 0); near(same.circulatingPercent, 0);
  const odd = M.parallel([u(100, 4), u(100, 5)], { ...ok, loadKva: 200 }); near(odd.share[0], 5 / 9); near(odd.usableKva, 180); near(odd.loads[0].percent, 111.111, 1e-5);
  near(M.parallel([u(100, 5), u(100, 5, 7020)], ok).circulatingPercent, 2.5316 / 10 * 100, 1e-3); // 2.53% voltage gap across 10%
  assert.equal(M.parallel([u(25, 2.5), u(25, 2.5)], { ...ok, samePhaseShift: false }).stops.length, 1); assert.equal(M.parallel([u(25, 2.5), u(25, 2.5, 14400, 480)], ok).stops.length, 1);
});
test('service voltage', () => {
  const input = { kw: 2000, pf: .9, lengthKm: 3, r: .2, x: .35, ampacity: 400, dropLimit: 5, existingLL: 4160, existingAmps: 150 }, r = M.serviceVoltage(input);
  near(r.kva, 2222.222, 1e-5); const row = r.rows.find(x => x.ll === 4160); near(row.amps, 308.41, 1e-4); near(row.totalAmps, 458.41, 1e-4); assert.ok(!row.thermalOk);
  near(row.dropPercent, Math.sqrt(3) * 308.41 * (.2 * .9 + .35 * Math.sqrt(1 - .81)) * 3 / 4160 * 100, 1e-4); assert.equal(r.lowest.ll, 7200); assert.deepEqual(r.flags, ['higher-voltage']); assert.equal(r.rows.find(x => x.ll === 7200).shared, false);
  assert.deepEqual(M.serviceVoltage({ ...input, lengthKm: .5 }).flags, ['dedicated-feeder']);
  const s = M.serviceVoltage({ ...input, existingLL: '', stationMva: 10, stationLoadMva: 9 }); assert.ok(!s.station.ok); assert.ok(s.flags.includes('substation'));
  assert.ok(M.serviceVoltage({ ...input, kw: 1e7 }).flags.includes('none-fit')); near(M.serviceVoltage({ ...input, motorKva: 5000, faultMva: 95 }).motorDipPercent, 5);
  assert.throws(() => M.serviceVoltage({ ...input, pf: 0 })); assert.throws(() => M.serviceVoltage({ ...input, pf: 1.1 })); const lv = M.SERVICE_LEVELS; assert.equal(lv[0].phases, 1); assert.equal(lv[2].ln, 347); near(lv.find(x => x.ll === 12470).ln, 7199.56, 1e-5);
});
test('blank, zero, negative and non-numeric inputs never give a result', () => {
  for (const bad of ['', null, undefined, 0, -1, NaN, Infinity, 'abc']) {
    assert.throws(() => M.supportedWeight({ massKgM: bad, spanA: 1, spanB: 1 })); assert.throws(() => M.parabola(1, bad, 1)); assert.throws(() => M.catenary(1, 1, bad)); assert.throws(() => M.poleForces({ tensionN: bad })); assert.throws(() => M.singlePhase({ coilVolts: bad, kva: 1 })); assert.throws(() => M.loadAmps(bad, 1, 3));
    assert.throws(() => M.bank({ connection: 'delta-wye', lineVolts: bad, coilPrimary: 1, coilSecondary: 1, kvaEach: 1 })); assert.throws(() => M.parallel([{ kva: 1, z: bad, primary: 1, secondary: 1 }, { kva: 1, z: 1, primary: 1, secondary: 1 }], {}));
  }
  assert.throws(() => M.supportedWeight({ massKgM: 1, spanA: 1, spanB: 1, conductors: 1.5 })); assert.throws(() => M.supportedWeight({ massKgM: 1, spanA: 0, spanB: 0 }));
});
test('conductor data keeps both training values and says which rows are not verified', () => {
  assert.equal(M.CONDUCTORS.length, 6);
  for (const c of M.CONDUCTORS) { const gap = Math.abs(c.lbFt * LBFT / c.kgM - 1); assert.ok(c.note); assert.equal(c.status === 'conflict', gap > .01, c.name); if (c.strengthLb) assert.equal(c.status, 'weight-matched'); }
});
test('every tool is listed, bundled for Android and Windows, and cached offline on the web', () => {
  const root = path.resolve(__dirname, '../../../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), S = 'portal/src/main/resources/static/';
  const tools = JSON.parse(read(S + 'tool-directory.json')).filter(t => t.category === 'utility'); assert.equal(tools.length, 8);
  const files = [...tools.map(t => t.path.slice(1)).filter(p => !['overhead-layout.html', 'grounding-bonding.html?task=grid'].includes(p)), 'utility-math.js', 'utility-tools.js', 'utility-tools.css'], gradle = read('android-client/app/build.gradle.kts'), activity = read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), win = read('windows-client-preview/PreviewPolicy.cs'), sw = read(S + 'field-tools-sw.js');
  for (const f of files) { assert.ok(gradle.includes(`"${f}"`) && win.includes(`"${f}"`) && sw.includes(`'/${f}'`), f); if (f.endsWith('.html')) { assert.ok(activity.includes(`"/${f}"`), f); assert.ok(read(S + 'utility-tools.js').includes(`'${read(S + f).match(/data-tool="([^"]+)"/)[1]}': {`), f); } }
  for (const [f, s] of [['android-client/app/src/main/java/com/gfh/electricalworkbench/MobileToolFinder.kt', '"utility" to "Powerline & Utility"'], ['ios-client/ElectricalWorkbench/WorkbenchTools.swift', '"utility":"Powerline & Utility"'], [S + 'start.html', 'data-category="utility"']]) assert.ok(read(f).includes(s), f);
});
