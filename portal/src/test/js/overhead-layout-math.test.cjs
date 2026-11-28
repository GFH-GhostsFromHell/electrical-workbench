const test = require('node:test');
const assert = require('node:assert/strict');
const {mastGuying, span, lineAngle, guyGeometry} = require('../../main/resources/static/overhead-layout-math.js');

test('Ontario mast guying evaluates strict triggers and missing loaded tension', () => {
  assert.equal(mastGuying(30, 1.5, 270), 'below-triggers');
  assert.equal(mastGuying(30.01, 1.5, null), 'required');
  assert.equal(mastGuying(30, 1.51, 270), 'required');
  assert.equal(mastGuying(30, 1.5, 270.01), 'required');
  assert.equal(mastGuying(30, 1.5, null), 'unknown');
});

test('distribution layout calculates span, deflection and guy geometry', () => {
  assert.equal(span([0, 0], [3, 4]), 5);
  assert.equal(lineAngle([0, 0], [3, 0], [3, 4]), 90);
  assert.equal(lineAngle([0, 0], [3, 0], [7, 0]), 0);
  assert.equal(guyGeometry(8, 6).lengthM, 10);
  assert.throws(() => lineAngle([0, 0], [0, 0], [3, 4]));
});
