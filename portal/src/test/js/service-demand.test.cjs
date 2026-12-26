'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const { calculate, suiteTiers, mixedSuites } = require(path.join(dir, 'offline-calculators.js'));
const near = (a, b, d = .01) => assert.ok(Math.abs(a - b) <= d, `${a} should be ${b}`), suites = list => suiteTiers(list).reduce((sum, t) => sum + t.demand, 0);

test('suites that differ are ranked, whatever order they are typed in', () => {
  // By hand: 12 + 0.65 × (10.5 + 8) = 24.025 kW
  near(suites([8, 10.5, 12]), 24.025, 1e-9); near(suites([12, 8, 10.5]), 24.025, 1e-9);
  // By hand: 10 + 0.65 × (8 + 6) + 0.40 × 4 = 20.7 kW
  near(suites([4, 10, 6, 8]), 20.7, 1e-9);
});
test('each tier ends at the right suite', () => {
  // Suites of 10 kW: 1, 3, 5 and 20 are the last suites of the 100, 65, 40 and 25% tiers.
  for (const [count, kw] of [[2, 16.5], [3, 23], [4, 27], [5, 31], [6, 33.5], [20, 68.5], [21, 69.5]]) near(suites(Array(count).fill(10)), kw, 1e-9);
});
test('building totals are added after suite diversity', () => {
  const d = mixedSuites({ suiteDemandsKw: [8, 10.5, 12], hvacDemandKw: 10, evseDemandKw: 4, commonLoadKw: 8, voltage: 208, phases: 3 });
  near(d.calculatedDemandW, 44025); near(d.serviceCurrentA, 44025 / (Math.sqrt(3) * 208)); assert.equal(d.suiteCount, 3); near(d.houseDemandW, 6000);
});
test('alike suites give the same answer in both apartment forms', () => {
  for (const count of [2, 6, 21]) {
    const a = calculate('service/apartment', { suites: count, suiteArea: 90, rangeKw: 12, suiteOtherKw: 1, calculatedHeatDemandKw: 5, suiteAcKw: 0, houseLoadKw: 18, evseDemandKw: 7, voltage: 208, phases: 3 });
    const b = mixedSuites({ suiteDemandsKw: Array(count).fill(12), hvacDemandKw: 5, commonLoadKw: 18, evseDemandKw: 7, voltage: 208, phases: 3 });
    for (const k of ['calculatedDemandW', 'serviceCurrentA', 'suiteDemandAfterDiversityW', 'suggestedStandardServiceA', 'sizingCurrentForEightyPercentMainA']) near(a[k], b[k]);
  }
});
test('unusable entries are refused', () => {
  for (const list of [[], [10], [10, 0], [10, -1], [10, NaN], null]) assert.throws(() => mixedSuites({ suiteDemandsKw: list, voltage: 208, phases: 3 }));
  assert.throws(() => mixedSuites({ suiteDemandsKw: [8, 8], hvacDemandKw: -1, voltage: 208, phases: 3 })); assert.throws(() => mixedSuites({ suiteDemandsKw: [8, 8], voltage: 0, phases: 3 }));
});
test('there is one service demand tool and no separate mixed-suite tool in any app', () => {
  const s = 'portal/src/main/resources/static/';
  for (const f of ['tool-directory.json', 'tool-catalog.js', 'ai-assist-tools.js', 'start.html', 'power-design.html', 'power-design.js', 'worksheet-visuals.js'].map(f => s + f).concat('windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Icons.cs', 'android-client/app/src/main/java/com/gfh/electricalworkbench/MobileToolFinder.kt', 'ios-client/ElectricalWorkbench/WorkbenchTools.swift')) assert.doesNotMatch(read(f), /mixed-suite|#apartments|cec-service-load/i, f);
  assert.match(read('android-client/app/build.gradle.kts'), /"offline-calculators\.js"/); assert.match(read('windows-client-preview/Workbench.WindowsPreview.csproj'), /offline-calculators\.js/);
});
test('no load starts with a hidden or zero demand factor', () => {
  const page = read('portal/src/main/resources/static/guided-calculators.html');
  assert.match(page, /id="s_df\$\{i\}" inputmode="decimal" value="1\.00"/); assert.doesNotMatch(page, /field adv"[^>]*><label for="s_df/);
  assert.match(read('portal/src/main/resources/static/advanced-calculations.html'), /id="svc_d\$\{i\}" value="100"/);
});
