'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), S = path.join(__dirname, '../../main/resources/static/');
const P = require(S + 'suggested-parts.js'), names = (id, W, H, D) => P.boxes(id, { W, H, D }).map(b => b.part);

test('the listed sizes are whole, unique and named after their size', () => {
  assert.deepEqual(P.LINES.map(l => l.boxes.length), [45, 10, 12, 8]);
  const all = P.LINES.flatMap(l => l.boxes); assert.equal(new Set(all.map(b => b.part)).size, all.length);
  for (const b of all) for (const k of ['h', 'w', 'd']) assert.ok(b[k] >= 3 && b[k] <= 36, b.part);
  for (const b of P.LINES[0].boxes) assert.equal(b.part, 'CS' + b.h + b.w + b.d);
  for (const b of P.LINES[1].boxes) assert.equal(b.part, 'C3R' + b.h + b.w + b.d + 'ESCNK');
  for (const l of P.LINES) assert.match(l.page, /^https:\/\/www\.hammfg\.com\//);
});
test('every box offered holds the need on all three sides, after the steel is taken off', () => {
  for (const l of P.LINES) for (let W = 80; W < 950; W += 47) for (let H = 80; H < 950; H += 53) for (const D of [70, 100, 150, 250]) for (const b of P.boxes(l.id, { W, H, D })) {
    assert.ok(b.inside.W >= W && b.inside.H >= H && b.inside.D >= D, b.part); assert.ok(b.inside.W < b.outside.W); if (l.id === 'rain') assert.equal(b.turned, false, 'The drip shield stays on top');
  }
});
test('the smallest box comes first, and an exact listed size is not enough', () => {
  assert.equal(names('dry', 424, 125, 125)[0], 'CS18126'); assert.equal(P.boxes('dry', { W: 424, H: 125, D: 125 })[0].turned, true);
  assert.equal(names('dry', 304.8, 304.8, 95)[0], 'CS18184', 'A 12 in box is less than 12 in inside');
  assert.equal(names('rain', 424, 125, 125)[0], 'C3R18186ESCNK');
  assert.equal(names('dry', 304.8, 304.8, 100)[0], 'CS16166', 'A 4 in deep box is less than 100 mm inside');
  const v = P.boxes('dry', { W: 100, H: 100, D: 80 }).map(b => b.h * b.w * b.d); assert.deepEqual(v, [...v].sort((a, b) => a - b));
});
test('nothing is offered when nothing fits or a size is missing', () => {
  assert.deepEqual(names('dry', 1240, 100, 100), []); assert.deepEqual(names('corrosive', 424, 125, 125), []); assert.deepEqual(names('nowhere', 10, 10, 10), []);
  for (const bad of [NaN, 0, -5, undefined, Infinity]) assert.deepEqual(names('dry', bad, 100, 100), []);
});
test('the hand-off names the exact part, and the drawing says what it shows', () => {
  const b = P.boxes('dry', { W: 424, H: 125, D: 125 })[0], q = new URLSearchParams(P.find(b).split('#')[1]);
  assert.equal(q.get('part'), 'CS18126'); assert.equal(q.get('maker'), 'Hammond Manufacturing'); assert.equal(q.get('size'), '18 × 12 × 6 in'); assert.match(P.photos(b), /^https:\/\/www\.google\.com\/search\?/);
  const svg = P.draw(b, [{ wall: 'Left', od: 60, at: .5 }, { wall: 'Right', od: 60, at: .5 }]); assert.match(svg, /18 in wide, 12 in high and 6 in deep/); assert.equal((svg.match(/class="pipe"/g) || []).length, 2); assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
});
const pick = (kind, trade, shape, ...wires) => P.bodies({ kind, trade, shape, wires: wires.map(([label, count]) => ({ label, count })) });
test('conduit bodies: every wire limit falls as the wire grows, and ends at three', () => {
  assert.equal(new Set(P.BODIES.map(b => b.part)).size, P.BODIES.length); assert.equal(P.BODIES.filter(b => b.kind === 'pvc').length, 50);
  for (const b of P.BODIES) { assert.ok(b.most.length <= P.WIRES.length && b.most.every((n, i) => Number.isInteger(n) && n >= 3 && (!i || n <= b.most[i - 1])), b.part); if (b.most.length) assert.equal(b.most.at(-1), 3, b.part); assert.ok(b.part.startsWith(b.kind === 'pvc' ? 'S' + b.shape : b.shape), b.part); }
});
test('conduit bodies: the largest wires agree with a second maker\'s chart for the same pattern', () => {
  /* Appleton FM7 lists these largest sizes for three conductors. Eaton is the same for these patterns, and differs for others. This checks that the columns were read correctly. */
  const largest = part => { const b = P.BODIES.find(x => x.part === part); return P.WIRES[b.most.length - 1]; };
  for (const [part, size] of [['LB37', '4 AWG'], ['LB47', '3 AWG'], ['LL47', '2 AWG'], ['LB67', '1/0 AWG'], ['C67', '1/0 AWG'], ['LL67', '3/0 AWG'], ['C77', '2/0 AWG'], ['C87', '2/0 AWG'], ['LL87', '250 kcmil'], ['LB97', '300 kcmil']]) assert.equal(largest(part), size, part);
});
test('conduit bodies: a pick always takes the wires, in the same conduit size or larger', () => {
  for (const shape of Object.keys(P.SHAPES)) for (const trade of P.TRADES) P.WIRES.forEach((label, at) => { for (const count of [1, 3, 4, 9]) { const r = pick('metal', trade, shape, [label, count]); for (const b of r.list) assert.ok(b.most[at] >= count && b.trade >= trade && b.shape === shape, b.part); if (!r.list.length) assert.equal(r.why, 'big'); } });
  assert.equal(pick('metal', 53, 'LB', ['3/0 AWG', 3]).list[0].part, 'LB68', 'The ordinary 2 in LB stops at 1/0'); assert.equal(pick('metal', 53, 'LL', ['3/0 AWG', 3]).list[0].part, 'LL67');
  assert.deepEqual(pick('metal', 53, 'LB', ['3/0 AWG', 3], ['6 AWG', 2]).list.map(b => b.trade), [63, 63, 78], 'Small wires count too');
  assert.equal(pick('metal', 103, 'LB', ['450 kcmil', 3]).top, '500 kcmil', 'A size the chart lacks is read as the next one up');
});
test('conduit bodies: small wires follow the conduit, and nothing is guessed', () => {
  assert.deepEqual(pick('metal', 21, 'LR', ['12 AWG', 5]).list.map(b => b.part), ['LR27', 'LR29']); assert.equal(pick('pvc', 21, 'LR', ['12 AWG', 5]).list[0].part, 'SLR20S');
  assert.equal(pick('pvc', 53, 'LB', ['4 AWG', 3]).why, 'pvc'); assert.equal(pick('metal', 27, 'LB', ['Custom area', 3]).why, 'custom'); assert.equal(pick('metal', 129, 'C', ['12 AWG', 3]).why, 'size'); assert.equal(pick('metal', 103, 'LB', ['500 kcmil', 4]).why, 'big'); assert.equal(pick('metal', 27, 'LB').why, 'wires'); assert.equal(pick('metal', 27, 'LB', ['12 AWG', 0]).why, 'custom');
  assert.equal(new URLSearchParams(P.find(P.BODIES.find(b => b.part === 'LB68')).split('#')[1]).get('maker'), 'Eaton'); for (const s of Object.keys(P.SHAPES)) assert.doesNotMatch(P.drawBody(s), /NaN|undefined/);
});
test('all four apps pack the file', () => { for (const f of ['android-client/app/build.gradle.kts', 'ios-client/project.yml', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'docs/ios-packed-files.json', 'portal/src/main/resources/static/field-tools-sw.js']) assert.match(fs.readFileSync(path.join(__dirname, '../../../../', f), 'utf8'), /suggested-parts\.js/, f); });
