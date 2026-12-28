'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), D = require(path.join(dir, 'hardware-data.js')), A = require(path.join(dir, 'hardware-art.js')), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const first = q => { const r = D.search(q)[0]; return r && r.hits[0] ? r.hits[0].id : ''; }, ids = q => D.search(q)[0].hits.map(p => p.id);

test('every part has a picture, a use, something to look for and links that lead somewhere', () => {
  assert.ok(D.list.length >= 150); assert.equal(new Set(D.list.map(p => p.id)).size, D.list.length); assert.deepEqual([...A.ids].sort(), D.list.map(p => p.id).sort());
  for (const p of D.list) {
    const art = A.draw(p.id, p.look); assert.ok(p.use && p.look.length && Object.hasOwn(D.CATS, p.cat), p.id); assert.doesNotMatch(art, /NaN|undefined/, p.id); assert.ok(p.look.every(([x, y, t]) => x >= 9 && x <= 191 && y >= 9 && y <= 141 && t), p.id + ' dot off the picture');
    for (let i = 0; i < p.look.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(p.look[i][0] - p.look[j][0], p.look[i][1] - p.look[j][1]) > 17, p.id + ' dots overlap');
    for (const [k, how] of p.not) assert.ok(D.find(k) && k !== p.id && how, p.id + ' ' + k); if (p.link) assert.ok(fs.existsSync(path.join(dir, p.link[0].split(/[?#]/)[0])), p.id); assert.equal(first(p.name), p.id, p.name);
  }
});
test('site names find the part', () => {
  const want = { LB: 'lb', 'mud ring': 'mud-ring', 'plaster ring': 'mud-ring', '4 square': 'four-square', 'four square box': 'four-square', '1900 box': 'four-square', '4x4 box': 'four-square', '4 11/16 box': 'four-eleven', '4-11': 'four-eleven', marrette: 'wire-nut', minnie: 'minerallac', 'handy box': 'utility-box', 'jiffy clip': 'stud-clip', unistrut: 'strut', bx: 'bx-cable', loomex: 'nmd', sealtite: 'liquidtight', 'red head': 'anti-short', disco: 'disconnect', eys: 'seal-off', acorn: 'acorn-clamp', polaris: 'insulated-tap', '3 way switch': 'three-way', 'three way switch': 'three-way', '2 pole breaker': 'breaker-2p', 'one hole strap': 'one-hole-strap', 'tech connector': 'teck-connector', 'ice cube': 'ice-cube-relay', hoa: 'selector-switch', 'the thing that goes on a square box for drywall': 'mud-ring' };
  for (const [q, id] of Object.entries(want)) assert.equal(first(q), id, q);
  for (const [q, id] of Object.entries({ marets: 'wire-nut', marrett: 'wire-nut', minneralac: 'minerallac', octogon: 'octagon-box', recepticle: 'duplex-receptacle', condulett: 'lb' })) assert.equal(first(q), id, 'misspelled ' + q);
});
test('a name that fits more than one part shows them all', () => {
  assert.ok(ids('3/4 emt connector').includes('emt-comp-connector')); assert.ok(ids('red head').includes('wedge-anchor')); assert.ok(['lb', 'll', 'lr', 'c-body', 't-body'].every(k => ids('condulet').includes(k))); assert.ok(ids('strap').length > 3); assert.ok(ids('bx connector').includes('bx-duplex'));
});
test('sizes, ratings and counts are read apart from the name', () => {
  const r = q => { const x = D.search(q)[0]; return [x.count, x.size, x.hits[0] && x.hits[0].id]; };
  assert.deepEqual(r('10 3/4 emt couplings'), [10, '3/4', 'emt-set-coupling']); assert.deepEqual(r('10-3/4 emt couplings'), [10, '3/4', 'emt-set-coupling']); assert.deepEqual(r('1 1/4 LB'), [0, '1-1/4', 'lb']); assert.deepEqual(r('1¼" LB'), [0, '1-1/4', 'lb']); assert.deepEqual(r('½ emt'), [0, '1/2', 'emt']); assert.deepEqual(r('1 inch emt'), [0, '1', 'emt']); assert.deepEqual(r('2 emt connector'), [0, '2', 'emt-set-connector']); assert.deepEqual(r('2 emt connectors'), [2, '', 'emt-set-connector']);
  assert.deepEqual(r('three quarter emt'), [0, '3/4', 'emt']); assert.deepEqual(r('inch and a quarter lb'), [0, '1-1/4', 'lb']); assert.deepEqual(r('two 3 way switches'), [2, '', 'three-way']); assert.deepEqual(r('4 octagon boxes'), [4, '', 'octagon-box']); assert.deepEqual(r('100 14/2 staples'), [100, '14/2', 'cable-staple']); assert.deepEqual(r('200 amp panel'), [0, '200 A', 'panelboard']); assert.deepEqual(r('45 kva transformer'), [0, '45 kVA', 'transformer']); assert.deepEqual(r('600 volt disconnect'), [0, '600 V', 'disconnect']); assert.deepEqual(r('#6 split bolt'), [0, '#6', 'split-bolt']); assert.deepEqual(r('6-32'), [0, '6-32', 'machine-screw']);
  assert.equal(D.fits(D.find('panelboard'), '200 A'), '200 A'); assert.equal(D.fits(D.find('toggle-switch'), '15 A'), '15 A, 120 V'); assert.equal(D.fits(D.find('disconnect'), '600 V'), '');
});
test('a list is split, a single name with "and" is not, and an unknown word is owned up to', () => {
  assert.deepEqual(D.search('LB, 4 square and a mud ring').map(r => r.hits[0].id), ['lb', 'four-square', 'mud-ring']); assert.deepEqual(D.search('5 1/2 set screw connectors and 5 locknuts').map(r => [r.count, r.size]), [[5, '1/2'], [5, '']]); assert.equal(D.search('smoke and CO').length, 1); assert.equal(D.search('smoke and CO')[0].hits[0].id, 'smoke-alarm');
  assert.deepEqual(D.search('zzyzx')[0].hits, []); assert.deepEqual(D.search('zzyzx')[0].unknown, ['zzyzx']); assert.deepEqual(D.search('zzyzx mud ring')[0].unknown, ['zzyzx']); assert.deepEqual(D.search(''), []); assert.deepEqual(D.search('   '), []); for (const q of ['3/4', '10', '///', '"', '<b>', '((((', 'and and', '#', '-', 'a'.repeat(5000), '1/2 1/2 1/2']) assert.ok(Array.isArray(D.search(q)), q);
});
// Published figures: EMT outside from ANSI C80.3 tube charts, rigid outside from ANSI C80.1, knockouts from NEMA Bulletin 71.
test('trade sizes measure what the published charts say', () => {
  assert.deepEqual(D.measures(D.find('emt-set-connector'), '3/4'), [['Metric mark', '21'], ['EMT outside', '.922 in. (23 mm)'], ['Knockout hole', '1.109 in. (28 mm)']].map(([a, b]) => [a, b])); assert.deepEqual(D.measures(D.find('rigid'), '2'), [['Metric mark', '53'], ['Pipe outside', '2.375 in. (60 mm)']]); assert.equal(D.measures(D.find('ko-plug'), '3').some(([k]) => /hole/i.test(k)), false); assert.deepEqual(D.measures(D.find('nmd'), '14/2'), []); assert.deepEqual(D.measures(D.find('splitter'), '200 A'), []);
});
// Grip the short hub like a pistol: cover on the left is an LL. Seen from the cover with the end hub to the left, its side hub points down.
test('LL and LR are drawn the right way round', () => { assert.match(A.draw('ll'), /x="119" y="102"/); assert.doesNotMatch(A.draw('ll'), /x="119" y="14"/); assert.match(A.draw('lr'), /x="119" y="14"/); assert.doesNotMatch(A.draw('lr'), /x="119" y="102"/); });
test('no Code rule or table is quoted', () => { for (const p of D.list) assert.doesNotMatch(JSON.stringify(p), /\bRule \d|\bTable \d|\bNEC\b/, p.id); });
test('the page ships in every app', () => { for (const f of ['hardware-lookup.html', 'hardware-lookup.js', 'hardware-data.js', 'hardware-art.js']) { assert.ok(read('android-client/app/build.gradle.kts').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/PreviewPolicy.cs').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/Workbench.WindowsPreview.csproj').includes('/' + f), f); assert.ok(read('portal/src/main/resources/static/field-tools-sw.js').includes(`'/${f}'`), f); } assert.ok(read('ios-client/ElectricalWorkbench/NativeWorkspacesView.swift').includes('"/hardware-lookup.html"')); assert.ok(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt').includes('"/hardware-lookup.html"')); });
