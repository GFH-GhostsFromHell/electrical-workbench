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
test('all four apps pack the file', () => { for (const f of ['android-client/app/build.gradle.kts', 'ios-client/project.yml', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'docs/ios-packed-files.json', 'portal/src/main/resources/static/field-tools-sw.js']) assert.match(fs.readFileSync(path.join(__dirname, '../../../../', f), 'utf8'), /suggested-parts\.js/, f); });
