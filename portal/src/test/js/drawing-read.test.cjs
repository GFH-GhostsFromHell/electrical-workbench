'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname, '../../main/resources/static'), root = path.resolve(__dirname, '../../../..'), D = require(path.join(dir, 'drawing-read-engine.js')), E = require(path.join(dir, 'one-line-engine.js')), P = require(path.join(dir, 'one-line-panels.js'));
const word = (s, x, y) => ({ s, x, y, w: s.length * 9, h: 14, sure: 95 }), row = (y, cells) => cells.flatMap(([x, t]) => String(t).split(' ').map((s, i, a) => word(s, x + a.slice(0, i).join(' ').length * 9 + (i ? 9 : 0), y)));
const HEAD = [[10, 'CCT'], [70, 'DESCRIPTION'], [300, 'BKR'], [360, 'VA'], [420, 'VA'], [480, 'BKR'], [540, 'DESCRIPTION'], [760, 'CCT']];

test('A label becomes equipment, and only what is printed is filled in', () => {
  for (const [s, t] of [['PANEL LP-1', 'panel'], ['TX-1 75 KVA', 'transformer'], ['75 KVA 600-208/120V', 'transformer'], ['ATS-1', 'ats'], ['100A/3P', 'breaker'], ['400A FUSED DISC', 'fuse'], ['25 HP', 'motor'], ['400A SPLITTER', 'splitter'], ['MCC-2', 'mcc'], ['HYDRO SERVICE', 'utility'], ['250KW GENERATOR', 'generator']]) assert.equal(D.typeOf(s)?.type, t, s);
  assert.equal(D.typeOf('SINGLE LINE DIAGRAM'), null);
  assert.deepEqual(D.valuesOf('transformer', 'T1 150KVA 600V-120/208V Z=4.5%'), { kva: 150, vp: 600, volts: 208, z: 4.5 }); assert.deepEqual(D.valuesOf('transformer', 'T1'), { kva: null, vp: null, volts: null, z: null });
  assert.equal(D.valuesOf('breaker', '1200AF/1000AT').rating, 1000); assert.equal(D.valuesOf('fuse', '400A FUSED DISC. 350A CLASS J').rating, 350); assert.equal(D.valuesOf('motor', '7-1/2 HP').hp, 7.5); assert.equal(D.tagOf('panel', ['PANEL LP-1', '225A 208/120V']), 'LP-1');
  assert.deepEqual(D.voltsIn('13.8KV-600/347V'), [13800, 600]); assert.deepEqual(D.voltsIn('120/246V'), [240]);
});
test('A schedule: poles across rows, spaces left out, a missing number worked out from its row', () => {
  const s = D.schedule([...row(0, [[10, 'PANEL 2A 120/208V 3PH 4W 200A MAIN']]), ...row(60, HEAD), ...row(90, [[10, 1], [70, 'LIGHTING OFFICE'], [300, '15/1'], [360, 900], [420, 1500], [480, '20/1'], [540, 'RECEPT LAB'], [760, 2]]), ...row(120, [[70, 'WATER HEATER'], [300, '30/2'], [360, 1500], [540, 'SPACE'], [760, 4]]), ...row(150, [[10, 5], [360, 1500], [420, 1000], [480, '20/1'], [540, 'RECEPT HALL'], [760, 6]]), ...row(180, [[10, 7], [70, 'SPARE'], [300, '20/1'], [540, 'FAN'], [760, 8]]), ...row(230, [[70, 'TOTAL'], [360, 6400]])]);
  assert.equal(s.name, '2A'); assert.equal(s.volts, 208); assert.equal(s.phase, 3); assert.equal(s.main, 200); assert.deepEqual(s.circuits.map(c => [c.slot, c.name, c.amps, c.poles, c.load]), [[1, 'LIGHTING OFFICE', 15, 1, 900], [2, 'RECEPT LAB', 20, 1, 1500], [3, 'WATER HEATER', 30, 2, 3000], [6, 'RECEPT HALL', 20, 1, 1000], [7, 'SPARE', 20, 1, null], [8, 'FAN', null, 1, null]]);
  assert.equal(s.circuits.at(-1).guess, true, 'a breaker that was not read is marked');
  const list = P.clean(D.circuits(s, P.KINDS)), w = P.work({ circuits: list }, 208, 3, E.wireOhms); assert.ok(Math.abs(w.connected - 6400) < 1); assert.equal(list[2].kind, 'water'); assert.equal(list[4].qty, 0);
  assert.throws(() => D.schedule(row(0, [[0, 'KITCHEN LAYOUT']])), /No panel schedule/);
});
test('Four corners become a straight picture', () => {
  const W = 200, H = 160, src = new Uint8ClampedArray(W * H * 4).fill(255), q = [{ x: 30, y: 20 }, { x: 170, y: 35 }, { x: 160, y: 140 }, { x: 20, y: 130 }]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let inside = true; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; if ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) < 0) inside = false; } if (inside) src[(y * W + x) * 4] = 0; }
  const f = D.flatten(src, W, H, q); let red = 0; for (let y = 3; y < f.h - 3; y++) for (let x = 3; x < f.w - 3; x++) if (f.data[(y * f.w + x) * 4] > 40) red++; assert.equal(red, 0); assert.ok(D.convex(q)); assert.equal(D.convex([q[0], q[2], q[1], q[3]]), false);
});
test('The checked list becomes a drawing that opens again, and values not read stay empty', () => {
  const d = D.build([{ id: 'a', type: 'utility', tag: 'HYDRO', props: { volts: 600, faultKA: null }, from: null }, { id: 'g', type: 'generator', tag: 'GEN', props: { volts: 600 }, from: null }, { id: 'b', type: 'ats', tag: '', props: { rating: 400 }, from: 'a', also: 'g' }, { id: 'c', type: 'panel', tag: 'DP', props: { rating: null }, from: 'b' }], 'x', E);
  assert.equal(d.items.length, 4); assert.equal(d.wires.length, 3); assert.equal(d.items[3].rating, null); assert.equal(d.items[0].faultKA, null); const r = E.calculate(d); assert.ok(r.items[d.items[3].id].live);
});
test('Every app carries the reader', () => {
  const need = ['drawing-read.js', 'drawing-read.css', 'drawing-read-engine.js', 'text-reader.js', 'text-reader-core.js', 'text-reader-english.js']; for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj']) { const t = fs.readFileSync(path.join(root, f), 'utf8'); for (const n of need) assert.ok(t.includes(n), f + ' lacks ' + n); } for (const n of need) assert.ok(fs.existsSync(path.join(dir, n)));
});
