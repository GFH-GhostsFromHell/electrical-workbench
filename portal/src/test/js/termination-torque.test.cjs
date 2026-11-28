const test = require('node:test');
const assert = require('node:assert/strict');
const {convertTorque} = require('../../main/resources/static/termination-torque.js');

test('torque conversion keeps inch-pounds and foot-pounds distinct', () => {
  const result = convertTorque(12, 'lbf·in');
  assert.ok(Math.abs(result['lbf·ft'] - 1) < 1e-12);
  assert.ok(Math.abs(result['N·m'] - 1.3558179483314004) < 1e-12);
  assert.ok(Math.abs(convertTorque(result['N·m'], 'N·m')['lbf·in'] - 12) < 1e-12);
});

test('torque conversion rejects unsupported units and invalid values', () => {
  for (const value of [0, -1, Infinity, NaN]) assert.throws(() => convertTorque(value, 'N·m'));
  assert.throws(() => convertTorque(12, 'lb'));
});
