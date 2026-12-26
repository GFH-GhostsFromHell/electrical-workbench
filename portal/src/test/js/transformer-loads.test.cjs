'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), T = require(path.join(dir, 'transformer-loads.js')), R = require(path.join(dir, 'saved-records.js')), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const cases = JSON.parse(read('portal/src/test/resources/transformer-loads-cases.json')), load = ([name, type, qty, l, unit, pf, demand, cont]) => ({ name, type, qty, load: l, unit, pf, demand, cont });

test('answers match the Windows design desk line for line', () => {
  assert.equal(cases.length, 6); for (const c of cases) assert.equal(T.report(T.calculate({ ...c, loads: c.loads.map(load) })), c.text);
});
test('a hand-worked example', () => {
  // 12 kW / 0.95 x 1.25 + 8 + 18 = 41.79 kVA, + 20% = 50.15 kVA. 75 kVA at 208 V, three-phase = 208.2 A.
  const r = T.calculate({ ...cases[0], loads: cases[0].loads.map(load) }); assert.ok(Math.abs(r.design - (12 / .95 * 1.25 + 26)) < 1e-9); assert.equal(r.pick, 75); assert.ok(Math.abs(r.secondary - 75000 / (208 * Math.sqrt(3))) < 1e-9);
});
test('unclear or impossible entries are refused', () => {
  const ok = { three: true, pv: 600, sv: 208, spare: 20, loads: [load(['A', 'General', 1, 10, 'kVA', 1, 100, false])] };
  for (const bad of [{ pv: 0 }, { sv: NaN }, { spare: 201 }, { spare: -1 }, { loads: [] }, { loads: [{ ...ok.loads[0], load: NaN }] }, { loads: [{ ...ok.loads[0], pf: 1.2 }] }, { loads: [{ ...ok.loads[0], demand: 0 }] }]) assert.throws(() => T.calculate({ ...ok, ...bad }), JSON.stringify(bad));
});
test('typed numbers follow the rules every app shares', () => {
  for (const line of read('portal/src/test/resources/number-entry-cases.txt').split('\n').filter(l => l.startsWith('['))) { const [, typed, point] = /^\[(.*?)\]\|([^|]*)\|/.exec(line), text = typed.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); assert.equal(R.number(text), point === 'refused' ? null : Number(point), line); }
});
test('the report reads each app’s records', () => {
  const d = R.describe({ _syncId: 'x', date: '2026-12-25', project: 'Mill', equipment: 'MCC 1', voltage: 600, torque: true, covers: false, notes: '', photoData: 'data:image/png;base64,AAAA' }, 'Test sheets');
  assert.deepEqual([d.title, d.project, d.when, d.body], ['MCC 1', 'Mill', '2026-12-25', 'Voltage: 600\nTorque: Yes\nCovers: No']);
  assert.equal(R.describe({ kind: 'circuitWorksheet', title: 'Pump', inputs: { loadA: 40 }, results: { conductorSize: '8 AWG' } }, '').body, 'Load A: 40\nConductor Size: 8 AWG');
  assert.deepEqual(R.projectRows([{ name: 'Mill', records: [{ id: 'r1', title: 'Quote', summary: '$5' }] }, { name: 'Shop', client: 'Bo' }, { records: [] }]).map(r => [r.title || r.name, r.project]), [['Quote', 'Mill'], ['Shop', undefined]]);
  assert.deepEqual(R.merge([{ _syncId: 'a', v: 1 }], [{ id: 'a', v: 2 }, { id: 'b' }, null]).map(r => r.v), [1, undefined]);
});
test('every app holds the pages, and private records are never handed over', () => {
  const files = ['transformer-loads.html', 'transformer-loads.js', 'calculation-report.html', 'calculation-report.js', 'saved-records.js', 'saved-records.css'], A = 'android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt';
  for (const f of files) for (const list of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'portal/src/main/resources/static/field-tools-sw.js']) assert.ok(read(list).includes(f), list + ' ' + f);
  const sent = /REPORT_RECORDS = listOf\(([^)]*)\)/.exec(read(A))[1].match(/"(\w+)"/g).map(x => x.slice(1, -1)), listed = read('portal/src/main/resources/static/calculation-report.js'); for (const b of sent) assert.ok(listed.includes(`['${b}'`), b); for (const b of ['hours', 'credentials', 'quizHistory']) assert.ok(!sent.includes(b) && !listed.includes(b), b);
});
