const test = require('node:test');
const assert = require('node:assert/strict');
const {busbar, standby, voltagePath} = require('../../main/resources/static/power-design.js');

test('bare busbar screen distinguishes material, thickness and ceiling', () => {
  assert.equal(busbar(645, 1, 'copper').ampacity, 1000);
  assert.equal(busbar(645, 1, 'aluminum').ampacity, 700);
  assert.equal(busbar(500, 6.35, 'copper').ampacity, 1200);
  assert.equal(busbar(500, 6.36, 'copper').ampacity, null);
  assert.throws(() => busbar(0, 6, 'copper'));
});

test('standby screens both power ratings and the normal-source ATS rating', () => {
  assert.deepEqual(standby(10, 12, 20, 240, 10, 12, 100, 100),
    {loadA: 50, startKva: 20, runningFits: true, atsFits: true});
  assert.equal(standby(10, 12, 20, 240, 10, 11, 99, 100).atsFits, false);
  assert.equal(standby(10, 12, 20, 240, 10, 11, 100, 100).runningFits, false);
  assert.throws(() => standby(10, 12, 11, 240, 10, 12, 100, 100));
});

test('voltage path independently evaluates segment and cumulative limits', () => {
  assert.deepEqual(voltagePath([3, 2]), {total: 5, segmentFits: true, pathFits: true});
  assert.equal(voltagePath([2.6, 2.6]).pathFits, false);
  assert.equal(voltagePath([3.1, 1]).segmentFits, false);
  assert.throws(() => voltagePath([2, NaN]));
});
