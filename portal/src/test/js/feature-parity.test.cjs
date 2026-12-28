'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '../../../..');
const { build, OUT } = require(path.join(root, 'scripts/parity-matrix.cjs'));
test('the feature parity matrix matches the source, and every proof in it still stands', () => {
  const { text, problems } = build(); assert.deepEqual(problems, []);
  assert.equal(fs.readFileSync(path.join(root, OUT), 'utf8'), text, 'run node scripts/parity-matrix.cjs');
});
test('every priority feature has a cell for each app and a test', () => {
  for (const r of build().rows) { for (const app of ['web', 'android', 'ios', 'windows']) assert.ok(r.cell[app], r.f.name + ' ' + app); assert.ok(r.found.length, r.f.name); }
});
