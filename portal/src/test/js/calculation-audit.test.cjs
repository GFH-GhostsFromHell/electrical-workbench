'use strict';
// Regressions for the defects confirmed in the audit of 2026-12-27. Answers were worked out by hand; sources are in docs/CEC2024_CALCULATION_AUDIT_20261227.md.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test'), { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '../../../..'), S = path.join(root, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(S, f), 'utf8');
const calc = require(path.join(S, 'offline-calculators.js')), status = require(path.join(S, 'calculation-status.js')), register = require(path.join(root, 'scripts/calculation-register.cjs')), power = require(path.join(S, 'power-design.js'));

test('the neutral is sized from the largest single line, never from the balanced current', () => {
  const n = q => calc.neutral({ phases: 3, ...q });
  assert.equal(n({ lineA: 80, lineB: 55, lineC: 30, selectedAmpacityA: 60 }).passes, false); assert.equal(n({ lineA: 80, lineB: 55, lineC: 30, selectedAmpacityA: 80 }).passes, true);
  // A balanced 100 A load used to pass a 1 A neutral.
  const balanced = n({ lineA: 100, lineB: 100, lineC: 100, nonLinearA: 100, reduceOver200: true, selectedAmpacityA: 1 }); assert.equal(balanced.operatingNeutralA, 0); assert.equal(balanced.requiredNeutralAmpacityA, 100); assert.equal(balanced.passes, false);
  assert.equal(calc.neutral({ phases: 1, lineA: 80, lineB: 55, lineC: 999 }).requiredNeutralAmpacityA, 80, 'A split-phase system has no third line');
  // 70% over 200 A: exactly 200 has none, 300 linear gives 270, non-linear load none at all.
  for (const [q, want] of [[{ lineA: 200 }, 200], [{ lineA: 300 }, 270], [{ lineA: 300, nonLinearA: 300 }, 300], [{ lineA: 400, nonLinearA: 50 }, 355]]) assert.equal(n({ lineB: 0, lineC: 0, reduceOver200: true, ...q }).requiredNeutralAmpacityA, want, JSON.stringify(q));
  assert.equal(n({ lineA: 300, lineB: 0, lineC: 0 }).requiredNeutralAmpacityA, 300, 'The reduction is only taken when asked for');
  for (const q of [{ lineA: 0, lineB: 0, lineC: 0 }, { lineA: -1, lineB: 5, lineC: 5 }, { lineA: 10, lineB: 5, lineC: 5, nonLinearA: 11 }]) assert.throws(() => n(q));
});
test('a fire pump supply takes 125% of every load, the same on both pages', () => {
  assert.equal(calc.firePump({ pumpA: 100, jockeyA: 5, auxiliaryA: 20 }).requiredConductorAmpacityA, 156.25); assert.equal(calc.firePump({ pumpA: 100 }).requiredConductorAmpacityA, 125); assert.throws(() => calc.firePump({ pumpA: 0 })); assert.throws(() => calc.firePump({ pumpA: 10, jockeyA: -1 }));
  for (const f of ['calculators.html', 'guided-calculators.html']) assert.match(read(f), /EWBOfflineCalculators\.firePump\(/, f);
});
test('transformer limits by voltage, type and size', () => {
  const t = q => calc.transformerProtection({ primaryVoltage: 600, secondaryVoltage: 208, phases: 3, ...q }), range = r => [r.minimumA, r.recommendedA, r.maximumA];
  assert.deepEqual(range(t({ kva: 75 })), [80, 90, 100]); assert.deepEqual(range(t({ kva: 225 })), [225, 250, 300]); assert.deepEqual(range(t({ kva: 50, secondaryProtected: true })), [50, 60, 125]); assert.equal(t({ kva: 50, secondaryProtected: true }).secondaryMaximumA, 150);
  // 750 V is the last low-voltage step in C22.1:24.
  assert.equal(t({ kva: 75, primaryVoltage: 750 }).rule, '26-254'); assert.equal(t({ kva: 75, primaryVoltage: 751 }).rule, '26-250');
  const mv = device => t({ kva: 200, primaryVoltage: 4160, secondaryVoltage: 600, device }); assert.equal(mv('fuse').maximumA, 45); assert.equal(mv('breaker').maximumA, 80); assert.throws(() => t({ kva: 200, primaryVoltage: 4160, secondaryProtected: true }), /Table 50/);
  // Liquid-filled: 9 A and 2 A are the steps, and only 9 A or more may go up a size.
  const l = amps => t({ kva: amps * .24, primaryVoltage: 240, secondaryVoltage: 120, phases: 1, type: 'liquid' }); assert.deepEqual([l(9).limitFactor, l(9).nextSizeUpAllowed, l(9).maximumA], [1.5, true, 15]); assert.deepEqual([l(8.99).limitFactor, l(8.99).nextSizeUpAllowed, l(8.99).maximumA], [1.67, false, 15]); assert.equal(l(1.99).limitFactor, 3); assert.equal(l(2).limitFactor, 1.67); assert.equal(l(41.6666667).maximumA, 70);
  // Too small for a listed size: said, not answered with 15 A.
  const small = l(5); assert.equal(small.maximumA, null); assert.equal(small.noListedSize, true); assert.equal(small.wireWithMaximum, null);
  // The device must protect the wire on both sides: 100 A × 600 ÷ 208.
  assert.deepEqual(t({ kva: 75 }).wireWithMaximum, { primaryA: 100, secondaryA: 288.46 });
});
test('no device is reported over its own limit when the equipment is small', () => {
  const c = calc.calculate; assert.equal(c('transformer-dry-worksheet', { kva: 3, primaryVoltage: 600, secondaryVoltage: 208, phases: 3 }).primaryAlternateCommonOcpdA, null); assert.equal(c('capacitor-worksheet', { kvar: 3, voltage: 600, phases: 3 }).maximumCommonOcpdA, null);
  assert.equal(c('transformer-hv-worksheet', { mva: .1, primaryKv: 27.6, secondaryKv: .6 }).primaryProtectionCommonA, null); assert.equal(c('capacitor-bank', { kw: 5, existingPf: .8, targetPf: .95, voltage: 600, phases: 3 }).capacitorOcpdStandardA, null);
  for (let kvar = 1; kvar < 300; kvar += 3) { const r = c('capacitor-worksheet', { kvar, voltage: 600, phases: 3 }); assert.ok(r.maximumCommonOcpdA === null || r.maximumCommonOcpdA <= r.ocpdCalculatedA, kvar + ' kvar'); }
});
test('motors that start together follow 28-204(2), and starting never enlarges the wire', () => {
  const m = (list, extra = 0) => calc.calculate('multi-motor-detailed', { simultaneousStartExtra: extra, motors: list.map(([flc, startsTogether, branchOcpdFactor = 1.75]) => ({ flc, continuous: true, branchOcpdFactor, startsTogether })) });
  const r = m([[40, true], [40, true], [10, false]]); assert.equal(r.feederOcpdStandardMaximumA, 110); assert.equal(r.simultaneousStartCalculatedMaximumA, 150); assert.equal(r.splitterSupplyAmpacityA, 100);
  assert.equal(m([[40, true], [40, false]]).simultaneousStartStandardMaximumA, null, 'One motor cannot start together with itself');
  // Fast fuses, 300%: 3 × 30 × 3 = 270 A is under the cap of 3 × 97.5. A typed 500 A is held to 300% of the feeder.
  assert.equal(m([[30, true, 3], [30, true, 3], [30, true, 3]]).simultaneousStartCalculatedMaximumA, 270); assert.equal(m([[40], [40], [10]], 500).feederOcpdCalculatedMaximumA, 300);
  assert.doesNotMatch(read('advanced-calculations.html'), /cond=l\*cf\+o\+non\+start/);
});
test('smallest, usual and largest device sizes stay in order', () => {
  assert.deepEqual(calc.deviceRange(34, 50, 70), { minimumA: 35, recommendedA: 50, maximumA: 70 }); assert.deepEqual(calc.deviceRange(34, 30), { minimumA: null, recommendedA: null, maximumA: null }, 'A limit under the load is no answer');
  for (let kva = 3; kva < 2000; kva *= 1.3) for (const type of ['dry', 'liquid']) for (const secondaryProtected of [false, true]) { const r = calc.transformerProtection({ kva, primaryVoltage: 600, secondaryVoltage: 208, phases: 3, type, secondaryProtected }), v = [r.minimumA, r.recommendedA, r.maximumA].filter(x => x !== null); assert.deepEqual(v, [...v].sort((a, b) => a - b), kva + ' kVA ' + type); if (r.maximumA) assert.ok(r.maximumA >= r.primaryCurrentA); }
});
test('a hotel is worked out to 900 m² and refused above it', () => {
  assert.equal(calc.hotel({ totalArea: 800, otherKw: 6 }).calculatedDemandW, 17600); assert.equal(calc.hotel({ totalArea: 900 }).calculatedDemandW, 14400); assert.equal(calc.hotel({ totalArea: 900, heatKw: 10 }).calculatedDemandW, 21900); assert.throws(() => calc.hotel({ totalArea: 900.1 }), /up to 900/);
});
test('exactly 3% and 5% pass, whatever the binary rounding', () => {
  assert.equal(power.voltagePath([3.0000000000000004, 2]).segmentFits, true); assert.equal(power.voltagePath([3.001, 1]).segmentFits, false); assert.equal(power.voltagePath([3, 2]).pathFits, true); assert.equal(power.voltagePath([3, 2.001]).pathFits, false);
});
test('no United States rule is left in a calculator', () => {
  for (const f of fs.readdirSync(S).filter(f => /\.(html|js)$/.test(f) && !/text-reader|pdf-reader/.test(f))) assert.doesNotMatch(read(f), /\bNEC (?:Table|Article|Section|2\d\d|4\d\d)\b|250\.66|250\.122|430\.52|\bArticle (?:250|310|430|450)\b/, f);
  assert.doesNotMatch(read('advanced-calculations.html'), /0\.125|g_fac/, 'The 12.5% bonding factor has no Canadian rule behind it');
});
test('every calculator matches its worked example and the register is up to date', () => {
  const rows = register.work(); assert.deepEqual(rows.filter(r => r.status === 'FAIL').map(r => r.id + ' ' + r.error), []); assert.ok(rows.length >= 55); assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  for (const r of rows) { for (const k of ['rule', 'formula', 'example', 'evidence', 'platforms']) assert.ok(r[k], r.id + ' needs ' + k); if (r.basis !== 'published') assert.ok(r.open || r.basis === 'none', r.id + ' must say what is open'); }
  execFileSync(process.execPath, [path.join(root, 'scripts/calculation-register.cjs'), '--check'], { stdio: 'pipe' });
});
test('each result says what was checked, and an unknown one is never called checked', () => {
  for (const id of Object.values(register.SHOW)) assert.ok(status.ITEMS[id], id);
  assert.equal(status.find('o_neutral').status, 'PASS'); assert.equal(status.find('o_tp', { calculator: 'TRANSFORMER_PROTECTION', rule: '26-252' }).status, 'UNVERIFIED'); assert.equal(status.find('o_tp', { calculator: 'TRANSFORMER_PROTECTION', rule: '26-254' }).status, 'PASS');
  assert.equal(status.find('o_service', { calculator: 'HOTEL' }).status, 'UNVERIFIED'); assert.equal(status.find('o_new').status, 'UNVERIFIED'); assert.match(status.find('o_neutral').text, /not a licensed Code book/);
  for (const f of ['calculators.html', 'guided-calculators.html', 'advanced-calculations.html']) { const h = read(f); assert.ok(h.indexOf('/calculation-status.js') < h.indexOf('/calculation-results.js') && h.includes('/calculation-status.js'), f); }
  for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'windows-client-preview/PreviewPolicy.cs', 'portal/src/main/resources/static/field-tools-sw.js']) assert.ok(fs.readFileSync(path.join(root, f), 'utf8').includes('calculation-status.js'), f);
});
test('every page note and native note names a register entry', () => {
  const pages = fs.readdirSync(S).filter(f => f.endsWith('.html') && /data-calculation-check=/.test(read(f))); assert.ok(pages.length >= 12, String(pages.length));
  for (const f of pages) { const h = read(f); assert.match(h, /<script src="\/calculation-status\.js\?v=\d+" defer>/, f); for (const [, id] of h.matchAll(/data-calculation-check="([^"]+)"/g)) assert.ok(id === 'none' || status.ITEMS[id], f + ' ' + id); }
  for (const id of register.NATIVE_IDS) assert.ok(status.ITEMS[id], id);
  for (const [dir, ext] of [['android-client/app/src/main/java/com/gfh/electricalworkbench', '.kt'], ['ios-client/ElectricalWorkbench', '.swift']]) for (const f of fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(ext))) for (const [, id] of fs.readFileSync(path.join(root, dir, f), 'utf8').matchAll(/CheckStatus\.note\("([^"]+)"\)/g)) assert.ok(register.NATIVE_IDS.includes(id), f + ' ' + id);
});
