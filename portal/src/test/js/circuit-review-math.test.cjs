const test = require('node:test');
const assert = require('node:assert/strict');
const {circuitReview} = require('../../main/resources/static/circuit-review-math.js');

const input = {
  loadA: 20, designMultiplier: 1.25, voltageV: 120, phases: 1,
  oneWayLengthM: 30.48, circularMils: 10000, kOhmCircularMilPerFoot: 9,
  terminalColumnAmpacityA: 35, terminalC: 75, insulationC: 90,
  ambientFactor: 1, groupingFactor: 1, selectedOcpdA: 30,
  maxVoltageDropPercent: 3
};

test('single-phase drop at the 3% boundary passes; longer run fails', () => {
  const result = circuitReview(input);
  assert.ok(Math.abs(result.voltageDropV - 3.6) < 1e-9);
  assert.ok(Math.abs(result.maximumOneWayLengthM - 30.48) < 1e-9);
  assert.equal(result.designCurrentA, 25);
  assert.equal(result.voltageDropArithmeticFits, true);
  assert.equal(circuitReview({...input, oneWayLengthM: 30.49}).voltageDropArithmeticFits, false);
});

test('balanced three-phase uses line-to-line voltage and preserves arithmetic-only status', () => {
  const result = circuitReview({...input, phases: 3, voltageV: 208, maxVoltageDropPercent: 4});
  assert.ok(Math.abs(result.voltageDropV - 1.8 * Math.sqrt(3)) < 1e-9);
  assert.ok(Math.abs(result.voltageDropPercent - 1.8 * Math.sqrt(3) / 208 * 100) < 1e-9);
  assert.equal(result.codeComplianceVerified, false);
});

test('ampacity applies both corrections to the entered termination-column value', () => {
  const derated = {...input, terminalColumnAmpacityA: 50, ambientFactor: 0.8, groupingFactor: 0.75};
  const atLimit = circuitReview({...derated, loadA: 24});
  assert.equal(atLimit.adjustedAmpacityA, 30);
  assert.equal(atLimit.conductorMarginA, 0);
  assert.equal(atLimit.ampacityArithmeticFits, true);
  assert.equal(circuitReview({...derated, loadA: 24.01}).ampacityArithmeticFits, false);
});

test('ampacity rejects an entered column hotter than the conductor insulation rating', () => {
  assert.throws(() => circuitReview({...input, terminalC: 90, insulationC: 75}), /compatible insulation/);
});
