'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { GROUPS, convert, readNumber, lineCurrent } = require('../../main/resources/static/unit-conversions.js');
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= Math.abs(b) * tol + 1e-12, `${a} is not ${b}`);

// Published values (NIST SP 811 appendix B and the exact definitions of the inch, pound and foot), typed in by hand.
test('conversions match published values', () => {
  for (const [group, value, from, to, answer] of [
    ['length', 1, 'ft', 'm', .3048], ['length', 1, 'in', 'mm', 25.4], ['length', 100, 'm', 'ft', 328.0839895], ['length', 1, 'mi', 'km', 1.609344], ['length', 1, 'yd', 'in', 36],
    ['area', 1, 'kcmil', 'mm²', .5067075], ['area', 250, 'kcmil', 'mm²', 126.6769], ['area', 1, 'in²', 'mm²', 645.16], ['area', 1, 'in²', 'kcmil', 1273.2395],
    ['torque', 1, 'lb·ft', 'N·m', 1.355818], ['torque', 1, 'lb·in', 'N·m', .1129848], ['torque', 1, 'lb·ft', 'lb·in', 12],
    ['power', 1, 'hp', 'W', 746], ['power', 1, 'kW', 'BTU/h', 3412.142], ['pressure', 1, 'psi', 'kPa', 6.894757], ['pressure', 1, 'bar', 'psi', 14.50377],
    ['weight', 1, 'lb', 'kg', .45359237], ['light', 1, 'foot-candle', 'lux', 10.76391],
    ['temperature', 100, '°C', '°F', 212], ['temperature', -40, '°F', '°C', -40], ['temperature', 0, 'K', '°C', -273.15], ['temperature', 75, '°C', '°F', 167], ['temperature', 90, '°C', '°F', 194]
  ]) near(convert(group, value, from, to), answer);
});
test('every pair of units comes back to the value entered', () => {
  for (const [k, g] of Object.entries(GROUPS)) for (const a of Object.keys(g.units)) for (const b of Object.keys(g.units)) near(convert(k, convert(k, 412.5, a, b), b, a), 412.5, 1e-12);
});
test('impossible entries are refused, not converted', () => {
  assert.throws(() => convert('length', -1, 'ft', 'm'), /cannot be negative/);
  assert.throws(() => convert('temperature', -274, '°C', '°F'), /absolute zero/); assert.throws(() => convert('temperature', -1, 'K', '°C'), /absolute zero/);
  near(convert('temperature', -459.67, '°F', 'K') + 1, 1);
  assert.throws(() => convert('length', NaN, 'ft', 'm'), /Enter a value/); assert.throws(() => convert('length', 2e9, 'ft', 'm'), /or less/);
  assert.throws(() => convert('length', 1, 'ft', 'kg'), /Choose the units/); assert.throws(() => convert('constructor', 1, 'ft', 'm'), /Choose the units/);
});
test('reads numbers the way they are written on site', () => {
  for (const [s, v] of [['12.5', 12.5], ['1,250', 1250], ['3/4', .75], ['1 1/2', 1.5], ['1-1/2', 1.5], ['-40', -40], ['−40', -40], ['.5', .5], [' 7 ', 7]]) near(readNumber(s), v);
  assert.throws(() => readNumber(''), /Enter a value/); assert.throws(() => readNumber('1/0'), /divided by zero/);
  for (const s of ['1,5', '12 ft', '1.2.3', '1e5', 'abc', '1/']) assert.throws(() => readNumber(s), /as a number/, s);
});
test('line current from kVA or kW', () => {
  near(lineCurrent({ phases: 3, volts: 600, load: 75, unit: 'kVA' }).amps, 72.1688, 1e-5);
  near(lineCurrent({ phases: 1, volts: 240, load: 24, unit: 'kVA' }).amps, 100);
  const r = lineCurrent({ phases: 3, volts: 208, load: 30, unit: 'kW', pf: .9 }); near(r.kva, 33.33333); near(r.amps, 92.5241, 1e-5);
  for (const d of [{ volts: 0 }, { load: 0 }, { load: -5 }, { phases: 2 }, { unit: 'kW', pf: 0 }, { unit: 'kW', pf: 1.1 }, { unit: 'hp' }]) assert.throws(() => lineCurrent({ phases: 3, volts: 600, load: 75, unit: 'kVA', ...d }));
});
