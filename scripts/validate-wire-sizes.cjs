'use strict';
// The Android and iPhone circuit screens hold their own copy of the planning wire sizes. They must equal the web and one-line list.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), web = path.join(root, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const { tables } = require(path.join(web, 'offline-calculators.js')), { SMALL } = require(path.join(web, 'one-line-panels.js')), { area, KOHM } = require(path.join(web, 'one-line-engine.js'));
const apps = { Android: [read('android-client/app/src/main/java/com/gfh/electricalworkbench/CircuitReviewMath.kt'), /Size\("([^"]+)",([\d.]+),([\d.]+)\)/g, /"([^"]+)" to ([\d.]+)/g], iPhone: [read('ios-client/ElectricalWorkbench/UnifiedCircuitMath.swift'), /Size\(name: "([^"]+)", amps: ([\d.]+), circularMils: ([\d.]+)\)/g, /"(\d+ AWG)": ([\d.]+)/g] };
for (const [app, [text, size, small]] of Object.entries(apps)) {
  const rows = [...text.matchAll(size)].map(m => [m[1], Number(m[2]), Number(m[3])]);
  assert.deepEqual(rows, ['copper', 'aluminum'].flatMap(m => tables[m].map(([name, amps]) => [name, amps, area(name)])), app + ' wire sizes differ from the web list');
  assert.deepEqual([...text.matchAll(small)].map(m => [m[1], Number(m[2])]), [...Object.entries(SMALL.aluminum), ...Object.entries(SMALL.copper)], app + ' small-wire limits differ');
  assert.ok(text.includes(`${KOHM.aluminum}`) && text.includes(`${KOHM.copper}`), app + ' K factors differ');
}
console.log('Wire sizes match: web, one-line, Android and iPhone.');
