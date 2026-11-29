const test = require('node:test');
const assert = require('node:assert/strict');
const {busbar, standby, voltagePath, segmentDrop, voltageDropCurrent, dwellingLengthCheck, serviceCapacity, bondingBasis, continuousLimit, terminationColumn, suiteDiversity, modelRatings, barProjection} = require('../../main/resources/static/power-design.js');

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
  assert.deepEqual(bondingBasis('upsized', 600, 255, 3), {amps:255, usesAmpacity:true});
  assert.deepEqual(bondingBasis('service', 600, 255, 1), {amps:255, usesAmpacity:true});
  assert.throws(() => bondingBasis('jumper', 600, 0, 3));
});

test('continuous limits account for device marking and single-conductor treatment', () => {
  assert.deepEqual(continuousLimit(200, 200, 80, true), {deviceLimit:160, conductorLimit:140, limit:140});
  assert.equal(continuousLimit(200, 200, 100, true).limit, 170);
  assert.equal(continuousLimit(200, 250, 80, false).limit, 160);
});

test('termination defaults respect the 100 A boundary and defer conflicting cases', () => {
  assert.equal(terminationColumn(0, 100, 'none', false), 60);
  assert.equal(terminationColumn(0, 101, 'none', false), 75);
  assert.equal(terminationColumn(90, 100, 'small', false), 90);
  assert.equal(terminationColumn(0, 100, 'none', true), null);
  assert.equal(terminationColumn(0, 100, 'large', false), null);
});

test('mixed suites are ranked before Ontario diversity and use the final tier at suite 21', () => {
  assert.equal(suiteDiversity([4, 10, 6, 8]), 10 + 14 * 0.65 + 4 * 0.4);
  assert.ok(Math.abs(suiteDiversity(Array(21).fill(10)) - 69.5) < 1e-9);
  assert.throws(() => suiteDiversity([10]));
});

test('model-specific ratings remain unverified without matching protection or startup data', () => {
  assert.deepEqual(modelRatings(20, 20, 22, 22, true), {startup:'within', atsFault:'within'});
  assert.deepEqual(modelRatings(20, 19, 23, 22, true), {startup:'exceeds', atsFault:'exceeds'});
  assert.deepEqual(modelRatings(20, 0, 23, 22, false), {startup:'unverified', atsFault:'unverified'});
});

test('segment drop calculates one-way single-phase and balanced three-phase drops', () => {
  assert.equal(segmentDrop(240, 1, 30, 40, 1.25), 1.25);
  assert.ok(Math.abs(segmentDrop(240, 3, 30, 40, 1.25) - 1.25 * Math.sqrt(3) / 2) < 1e-12);
  assert.throws(() => segmentDrop(240, 2, 30, 40, 1.25));
});

test('voltage-drop basis applies the OCPD fallback only when selected', () => {
  assert.equal(voltageDropCurrent(50, 'ocpd'), 40);
  assert.equal(voltageDropCurrent(50, 'connected'), 50);
  assert.equal(voltageDropCurrent(50, 'demand'), 50);
  assert.throws(() => voltageDropCurrent(50, 'other'));
});

test('lagging voltage drop includes reactance and rejects invalid power factor', () => {
  assert.ok(Math.abs(segmentDrop(240, 1, 30, 40, 1.25, 0.5, 0.8) - 1.3) < 1e-12);
  assert.throws(() => segmentDrop(240, 1, 30, 40, 1.25, 0.5, 1.1));
});

test('dwelling length screen accepts equality and rejects a longer run', () => {
  assert.deepEqual(dwellingLengthCheck(40, 40), {fits:true, marginM:0});
  assert.equal(dwellingLengthCheck(40.01, 40).fits, false);
  assert.throws(() => dwellingLengthCheck(40, 0));
});

test('busbar model uses real proportions and rotation',()=>{
 const a=barProjection(50,6,250,35,25),b=barProjection(50,6,250,-30,45);
 assert.equal(a.points.length,8);assert.equal(a.faces.length,6);
 assert.ok(a.points.flat().every(Number.isFinite));
 assert.notDeepEqual(a.points,b.points);
 assert.notDeepEqual(a.points,barProjection(50,6,100,35,25).points);
 assert.throws(()=>barProjection(50,0,250,35,25));
});
