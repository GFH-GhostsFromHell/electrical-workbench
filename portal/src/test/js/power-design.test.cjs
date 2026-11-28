const test = require('node:test');
const assert = require('node:assert/strict');
const {busbar, standby, voltagePath, serviceCapacity, bondingBasis, continuousLimit} = require('../../main/resources/static/power-design.js');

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

test('service capacity screens unmanaged, capped and separately verified excluded loads', () => {
  assert.deepEqual(serviceCapacity(170, 48, 200, 'unmanaged'), {addedDemand:48,total:218,margin:-18});
  assert.deepEqual(serviceCapacity(170, 48, 200, 'managed', 30), {addedDemand:30,total:200,margin:0});
  assert.deepEqual(serviceCapacity(170, 48, 200, 'eligible-exclusion'), {addedDemand:0,total:170,margin:30});
  assert.throws(() => serviceCapacity(170, 48, 200, 'managed', 49));
  assert.throws(() => serviceCapacity(170, 48, 200, 'managed'));
});

test('bonding basis divides the device rating but keeps individual conductor ampacity', () => {
  assert.deepEqual(bondingBasis('downstream', 600, 0, 3), {amps:200, usesAmpacity:false});
  assert.deepEqual(bondingBasis('upsized', 600, 255, 1), {amps:255, usesAmpacity:true});
  assert.throws(() => bondingBasis('upsized', 600, 255, 3));
  assert.deepEqual(bondingBasis('service', 600, 255, 1), {amps:255, usesAmpacity:true});
  assert.throws(() => bondingBasis('jumper', 600, 0, 3));
});

test('continuous limits account for device marking and single-conductor treatment', () => {
  assert.deepEqual(continuousLimit(200, 200, 80, true), {deviceLimit:160, conductorLimit:140, limit:140});
  assert.equal(continuousLimit(200, 200, 100, true).limit, 170);
  assert.equal(continuousLimit(200, 250, 80, false).limit, 160);
});
