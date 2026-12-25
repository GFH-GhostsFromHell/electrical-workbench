'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), E = require(path.join(dir, 'plan-takeoff-engine.js')), read = f => fs.readFileSync(path.join(root, f), 'utf8');
// A tiny drawing board, so these tests need no browser.
function board(W, H, paper = 255) { const g = new Uint8Array(W * H).fill(paper), dot = (x, y, v = 0) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = v; }, line = (a, b, c, d, v) => { const n = Math.ceil(Math.hypot(c - a, d - b) * 2) || 1; for (let i = 0; i <= n; i++) for (const o of [0, 1]) { dot(a + (c - a) * i / n + o, b + (d - b) * i / n, v); dot(a + (c - a) * i / n, b + (d - b) * i / n + o, v); } }, ring = (x, y, r, v) => { for (let i = 0; i < 400; i++) { const t = i * Math.PI / 200; for (const q of [r, r + .7]) dot(x + q * Math.cos(t), y + q * Math.sin(t), v); } }; return { g, W, H, line, ring }; }
const outlet = (b, x, y, turn = 0, v) => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), at = (u, w) => [x + u * c - w * s, y + u * s + w * c]; b.ring(x, y, 12, v); for (const u of [-5, 5]) b.line(...at(u, -19), ...at(u, 19), v); }, lamp = (b, x, y, v) => { b.ring(x, y, 14, v); b.line(x - 10, y - 10, x + 10, y + 10, v); b.line(x + 10, y - 10, x - 10, y + 10, v); };
const centres = l => l.map(k => [Math.round(k.x + k.w / 2), Math.round(k.y + k.h / 2)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), near = (got, want) => { assert.equal(got.length, want.length, JSON.stringify(got)); want.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach((w, i) => assert.ok(Math.hypot(w[0] - got[i][0], w[1] - got[i][1]) < 3, JSON.stringify([w, got[i]]))); };

test('one example finds every copy, turned and against walls, and nothing else', async () => {
  const b = board(700, 420); outlet(b, 60, 60); outlet(b, 250, 80, 90); outlet(b, 420, 200); outlet(b, 600, 300, 90); lamp(b, 150, 250); lamp(b, 340, 320); b.ring(520, 90, 12); b.line(20, 222, 680, 222); b.line(580, 20, 580, 400);
  const p = E.page(b.g, 700, 420), box = E.pick(p, 60, 60), s = E.shape(p, box), got = await E.find(p, s); near(centres(got), [[60, 60], [250, 80], [420, 200], [600, 300]]); assert.equal(E.openShape(s), false);
  near(centres(await E.find(p, E.shape(p, E.pick(p, 150, 250)))), [[150, 250], [340, 320]]); near(centres(await E.find(p, s, { skip: [{ x: 0, y: 0, w: 120, h: 120 }] })), [[250, 80], [420, 200], [600, 300]]); assert.deepEqual(await E.find(p, s, { stop: () => true }).then(l => l.length <= 4), true);
});
test('light lines on a dark screen, and paper in a shadow, read the same', async () => {
  const dark = board(400, 200, 20); outlet(dark, 60, 60, 0, 235); outlet(dark, 300, 120, 90, 235); const p = E.page(dark.g, 400, 200); assert.equal(p.kind, 'dark'); near(centres(await E.find(p, E.shape(p, E.pick(p, 60, 60)))), [[60, 60], [300, 120]]);
  const photo = board(400, 200); outlet(photo, 60, 60); outlet(photo, 300, 120, 90); for (let y = 0; y < 200; y++) for (let x = 0; x < 400; x++) photo.g[y * 400 + x] = photo.g[y * 400 + x] ? 215 - x * .3 : 60 - x * .1; const q = E.page(photo.g, 400, 200); assert.equal(q.kind, 'photo'); near(centres(await E.find(q, E.shape(q, E.pick(q, 60, 60)))), [[60, 60], [300, 120]]);
});
test('a wall through the example is trimmed off, and a joined symbol cannot be tapped', () => {
  const b = board(400, 200); outlet(b, 100, 80); b.line(0, 99, 399, 99); const p = E.page(b.g, 400, 200); assert.equal(E.pick(p, 100, 80), null); const s = E.shape(p, { x: 78, y: 56, w: 44, h: 48 }); assert.ok(s.w < 34, 'the wall is gone: ' + s.w); assert.equal(E.shape(p, { x: 200, y: 20, w: 40, h: 40 }), null);
});
test('two kinds at one place: the closer one wins and a near tie is marked for checking', () => {
  const at = (type, score) => ({ type, found: [{ x: 10, y: 10, w: 20, h: 20, score, sure: true }] }); let r = E.settle([at('a', .9), at('b', .97)]); assert.deepEqual(r.map(k => [k.type, k.sure]), [['b', true]]); r = E.settle([at('a', .95), at('b', .97)]); assert.deepEqual(r.map(k => [k.type, k.sure]), [['b', false]]);
});
test('words: split labels join, letter symbols match exactly, and legend lines get a kind', () => {
  const w = E.tokens([{ s: 'S', x: 10, y: 10, w: 9, h: 14 }, { s: '3', x: 19.5, y: 16, w: 5, h: 8 }, { s: 'S', x: 60, y: 10, w: 9, h: 14 }, { s: 'STORAGE', x: 100, y: 10, w: 60, h: 14 }]); assert.deepEqual(w.map(t => t.s), ['S3', 'S', 'STORAGE']); assert.equal(E.lettersOn(w, 'S').length, 1); assert.equal(E.lettersOn(w, 'S3').length, 1);
  for (const [t, k] of [['DUPLEX RECEPTACLE', 'receptacle'], ['Telephone outlet', 'data'], ['SMOKE DETECTOR', 'fire'], ['3-WAY SWITCH', 'switch'], ['2x4 LED troffer', 'light'], ['Fused disconnect switch', 'equipment'], ['PANELBOARD', 'panel'], ['Junction box', 'box'], ['Existing to remain', 'other']]) assert.equal(E.kindFor(t), k, t);
});
test('a printed legend gives each symbol its words', () => {
  const b = board(700, 400); outlet(b, 420, 110); lamp(b, 420, 170); lamp(b, 100, 200); const p = E.page(b.g, 700, 400), l = E.legend(p, [{ s: 'LEGEND', x: 400, y: 40, w: 90, h: 20 }, { s: 'DUPLEX', x: 470, y: 100, w: 60, h: 16 }, { s: 'RECEPTACLE', x: 540, y: 100, w: 90, h: 16 }, { s: 'LIGHT', x: 470, y: 162, w: 60, h: 16 }]);
  assert.deepEqual(l.rows.map(r => [r.text, r.kind]), [['DUPLEX RECEPTACLE', 'receptacle'], ['LIGHT', 'light']]); assert.ok(E.inside(420, 170, l.area) && !E.inside(100, 200, l.area)); assert.equal(E.legend(p, []).rows.length, 0); assert.equal(E.legendRows(p, { x: 390, y: 80, w: 250, h: 120 }).length, 2);
});
const BX = { perPx: .01, ceiling: 2.7, slack: .3, straps: 1.5, end: .3, method: 'bx', through: 'ceiling', waste: 0 };
test('BX length and parts match a run worked out by hand', () => {
  // Panel at 1.6 m, two receptacles at 0.4 m. Panel to first: 5 m across + 1.1 m up + 2.3 m down + 0.6 m slack = 9.0 m. First to second: 3 m + 4.6 m + 0.6 m = 8.2 m.
  const run = { panel: { x: 0, y: 0, up: 1.6 }, stops: [{ x: 300, y: 200, up: .4 }, { x: 600, y: 200, up: .4 }] }, r = E.runTakeoff(run, BX); assert.deepEqual(r.legs.map(l => +l.length.toFixed(6)), [9, 8.2]); assert.equal(r.connectors, 4);
  // Straps: 8.4 m run: 0.3 m from each end, then 7.8 / 1.5 = 5.2, so 6 spaces and 7 straps. 7.6 m run: 7 / 1.5 = 4.67, so 5 spaces and 6 straps.
  assert.equal(r.straps, 13); assert.deepEqual(E.materials([run], { ...BX, waste: 10 }).rows, [{ desc: 'BX (AC90) cable', qty: 19, unit: 'm' }, { desc: 'BX connectors', qty: 4, unit: 'each' }, { desc: 'Anti-short bushings', qty: 4, unit: 'each' }, { desc: 'Cable straps', qty: 13, unit: 'each' }]);
  assert.equal(+E.runTakeoff(run, { ...BX, through: 'wall' }).length.toFixed(6), +(5 + 1.2 + .6 + 3 + .6).toFixed(6)); const light = { panel: { x: 0, y: 0, up: 1.6 }, stops: [{ x: 300, y: 0, up: 9 }] }; assert.equal(+E.runTakeoff(light, BX).run.toFixed(6), 4.1, 'a ceiling box is at the ceiling');
});
test('EMT counts whole lengths, couplings and wire', () => {
  // One 8.4 m leg: 3 lengths, 2 couplings, 2 connectors, straps 1 m from each end: 6.4 / 1.5 = 4.27, so 6. Wire: (8.4 + 0.6) x 3 = 27 m.
  const run = { panel: { x: 0, y: 0, up: 1.6 }, stops: [{ x: 300, y: 200, up: .4 }] }, q = Object.fromEntries(E.materials([run], { ...BX, method: 'emt', end: 1, stick: 3.05, wires: 3 }).rows.map(r => [r.desc, r.qty])); assert.deepEqual(q, { 'EMT conduit': 8.4, 'Conduit lengths, 3.05 m': 3, Couplings: 2, 'EMT connectors': 2, 'Conduit straps': 6, 'Wire, all conductors': 27 });
});
test('strap spacing starts from the same figures as the strap and support calculators, and counts them the same way', () => {
  const page = fs.readFileSync(path.join(dir, 'calculators.html'), 'utf8'), take = n => /function [^]*?\n/.exec(page.slice(page.indexOf('function ' + n)))[0], f = new Function(take('cableStrapRule') + take('minimumCableStraps') + take('conduitSupportRule') + 'return {cableStrapRule,minimumCableStraps,conduitSupportRule}')(), js = fs.readFileSync(path.join(dir, 'plan-takeoff.js'), 'utf8');
  assert.deepEqual(f.cableStrapRule('BX / AC90 armoured cable', '<=35 mm').slice(0, 2), [1.5, .3]); assert.deepEqual(f.conduitSupportRule('EMT', 21).slice(0, 2), [1.5, 1]); assert.match(js, /straps: 1\.5, endBx: \.3, endEmt: 1,/);
  for (const m of [.4, .6, .7, 2.1, 5, 9.99, 24]) assert.equal(E.runTakeoff({ panel: { x: 0, y: 0, up: 2.7 }, stops: [{ x: m * 100, y: 0, up: 2.7 }] }, BX).straps, f.minimumCableStraps(m, 1.5, .3), m + ' m');
});
test('missing or impossible values stop the answer instead of counting as zero', () => {
  const run = { panel: { x: 0, y: 0 }, stops: [{ x: 300, y: 0 }] }; for (const bad of [{ perPx: null }, { perPx: 0 }, { ceiling: NaN }, { slack: -1 }, { straps: 0 }, { method: 'emt', stick: 0, wires: 3 }, { method: 'emt', stick: 3, wires: 2.5 }]) assert.throws(() => E.runTakeoff(run, { ...BX, ...bad }), /Set|Enter/, JSON.stringify(bad));
  assert.throws(() => E.scaleFrom({ x: 0, y: 0 }, { x: 3, y: 0 }, 5), /farther/); assert.throws(() => E.scaleFrom({ x: 0, y: 0 }, { x: 300, y: 0 }, NaN), /real distance/); assert.equal(E.scaleFrom({ x: 0, y: 0 }, { x: 300, y: 400 }, 10), .02);
});
test('runs hold every device once, stay within the limit and are ordered from the panel', () => {
  const d = Array.from({ length: 37 }, (_, i) => ({ id: i, x: (i * 137) % 900, y: (i * 211) % 700 })), c = E.chains(d, { x: 0, y: 0 }, 8); assert.ok(c.every(r => r.length <= 8)); assert.deepEqual(c.flat().map(x => x.id).sort((a, b) => a - b), d.map(x => x.id)); assert.deepEqual(E.order([{ x: 300, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }], { x: 0, y: 0 }).map(p => p.x), [100, 200, 300]);
});
test('a legend line cannot run as a spreadsheet formula', () => { const t = E.csv([['=HYPERLINK("x")', 'say "hi"', -3]]); assert.equal(t, '\ufeff"\'=HYPERLINK(""x"")","say ""hi""","-3"'); });
test('every app packages the page and the PDF reader, and nothing is loaded from the internet', () => {
  const need = ['plan-takeoff.html', 'plan-takeoff.css', 'plan-takeoff.js', 'plan-takeoff-engine.js', 'pdf-reader.js', 'pdf-reader-worker.js', 'pdf-reader-jbig2.js', 'pdf-reader-jpeg2000.js']; for (const n of need) { assert.ok(fs.existsSync(path.join(dir, n)), n); for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'portal/src/main/resources/static/field-tools-sw.js']) assert.ok(read(f).includes(n), f + ' ' + n); }
  assert.match(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), /"\/plan-takeoff\.html"/); assert.match(read('ios-client/ElectricalWorkbench/WorkbenchTools.swift'), /path: "\/plan-takeoff\.html"/);
  const pin = /<artifactId>pdfjs-dist<\/artifactId><version>([\d.]+)</.exec(read('portal/pom.xml'))[1]; assert.ok(fs.readFileSync(path.join(dir, 'pdf-reader.js'), 'utf8').includes('pdfjsVersion = ' + pin)); for (const n of need.slice(0, 4)) assert.doesNotMatch(fs.readFileSync(path.join(dir, n), 'utf8'), /https?:\/\/|fetch\(|XMLHttpRequest|sendBeacon/, n);
});
