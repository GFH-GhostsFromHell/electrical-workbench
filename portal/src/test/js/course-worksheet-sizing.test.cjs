'use strict';
// Conductor, raceway, box and bonding answers from the owner's trade-school keys. See docs/CALCULATION_ENGINE_AUDIT.md.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test');
const at = f => path.join(__dirname, '../../main/resources/static', f);
const { tables } = require(at('offline-calculators.js')), { circuitReview } = require(at('circuit-review-math.js')), { bondingBasis } = require(at('grounding-math.js')), { calculate: box } = require(at('box-fill-engine.js'));
const amps = (metal, size) => tables[metal].find(r => r[0] === size)[1], pick = (metal, need) => tables[metal].find(r => r[1] >= need)[0];
const corrected = (base, ambientFactor, groupingFactor) => circuitReview({ loadA: 1, designMultiplier: 1, voltageV: 600, phases: 3, oneWayLengthM: 1, circularMils: 10380, kOhmCircularMilPerFoot: 12.9, terminalColumnAmpacityA: base, terminalC: 75, insulationC: 90, ambientFactor, groupingFactor, selectedOcpdA: 15, maxVoltageDropPercent: 3 }).adjustedAmpacityA;

test('conductor ampacity keys 1 and 2: 75 °C column times the correction factors', () => {
  for (const [metal, size, base, ambient, group, want] of [['copper', '10 AWG', 35, 1, .8, 28], ['aluminum', '10 AWG', 30, 1, .7, 21], ['copper', '8 AWG', 50, .67, 1, 33.5], ['copper', '14 AWG', 20, .82, 1, 16.4], ['copper', '6 AWG', 65, .82, 1, 53.3], ['copper', '6 AWG', 65, .88, .7, 40.04], ['aluminum', '4/0 AWG', 180, .88, 1, 158.4], ['copper', '10 AWG', 35, .82, .7, 20.09], ['copper', '12 AWG', 25, .75, .7, 13.125], ['copper', '14 AWG', 20, .94, .6, 11.28]]) {
    assert.equal(amps(metal, size), base, size + ' ' + metal); assert.ok(Math.abs(corrected(base, ambient, group) - want) < .005, size + ' corrected');
  }
});
test('conductor sizing keys: load divided by the factors, then the 75 °C column', () => {
  for (const [metal, need, want] of [['aluminum', 38, '8 AWG'], ['copper', 15 / .82, '14 AWG'], ['copper', 16 / .7, '12 AWG'], ['copper', 15 / (.7 * .88), '12 AWG'], ['copper', 200 / (.8 * .82), '350 kcmil'], ['copper', 200 / .88, '4/0 AWG'], ['aluminum', 75 / (.8 * .88), '1/0 AWG'],
    ['copper', 132 / .8, '2/0 AWG'], ['copper', 72 / .8, '3 AWG'], ['copper', 255 / .88 / .8, '500 kcmil'], ['copper', 150 / .8, '3/0 AWG'], ['copper', 166.56, '2/0 AWG'], ['aluminum', 100, '1 AWG'], ['copper', 220.9, '4/0 AWG'], ['copper', 197, '3/0 AWG'],
    // Handwritten motor handout 1, recalculated: full-load current times 125%.
    ['copper', 27 * 1.25, '10 AWG'], ['copper', 50 * 1.25, '6 AWG'], ['copper', 30.8 * 1.25, '8 AWG'], ['copper', 76 * 1.25, '3 AWG'], ['copper', 74.8 * 1.25, '3 AWG'], ['copper', 96 * 1.25, '1 AWG'], ['copper', 46.2 * .85, '8 AWG']]) assert.equal(pick(metal, need), want, need.toFixed(1) + ' A ' + metal);
});
test('single wires in free air: Section 8 questions 24 and 25, Review 2 question 34', () => {
  const run = (loadA, designMultiplier, freeAir, table, selectedOcpdA) => circuitReview({ loadA, designMultiplier, freeAir, voltageV: 600, phases: 3, oneWayLengthM: 10, circularMils: 52620, kOhmCircularMilPerFoot: 21.2, terminalColumnAmpacityA: table, terminalC: 75, insulationC: 75, ambientFactor: 1, groupingFactor: 1, selectedOcpdA, maxVoltageDropPercent: 3 });
  const a = run(72, 1.25, 1, 115, 90); assert.equal(a.designCurrentA.toFixed(1), '102.9'); assert.equal(a.breakerMinimumA, 90); assert.ok(a.ampacityArithmeticFits && a.protectionScreenFits);
  assert.equal(run(72, 1.25, 1, 100, 90).ampacityArithmeticFits, false); assert.equal(run(72, 1.25, 0, 100, 90).ampacityArithmeticFits, true);
  assert.equal(run(72, 1, 1, 100, 80).designCurrentA.toFixed(1), '84.7'); assert.equal(run(175, 1.25, 1, 265, 225).designCurrentA.toFixed(1), '250.0');
  assert.equal(run(40, 1.25, undefined, 85, 50).designCurrentA, 50); // worksheets saved before this choice existed
  assert.throws(() => run(72, 1.25, 2, 115, 90), /how the wires run/);
});
test('raceway keys give the same trade sizes and the same number of conductors', () => {
  const raceways = Function('return ' + fs.readFileSync(at('conduit-fill.html'), 'utf8').match(/const raceways=(\{.*?\});/s)[1])();
  const metric = (type, area) => +Object.entries(raceways[type]).find(([, inside]) => inside * .4 >= area)[0].split(' ')[0];
  const P = 'Rigid PVC conduit', M = 'Rigid metal conduit';
  for (const [type, area, want] of [['EMT', 125.52, 21], [P, 636.9, 53], ['EMT', 131.75, 21], ['EMT', 154, 27], [M, 958.82, 63], [M, 114.01, 21], [P, 467.5, 53], ['EMT', 117.8, 21], [P, 75.53, 21], ['EMT', 186.97, 27], [M, 725.56, 53], ['ENT', 152.41, 27], [P, 1405.01, 78], ['Metallic liquid-tight flexible conduit', 306.89, 35], [P, 1195.64, 78]]) assert.equal(metric(type, area), want, area + ' mm² in ' + type);
  for (const [type, size, each, want] of [['EMT', '16 (1/2 in)', 7.12, 10], [M, '35 (1-1/4 in)', 46.69, 8], [P, '78 (3 in)', 583.21, 3]]) assert.equal(Math.floor(raceways[type][size] * .4 / each), want, size);
});
test('outlet box keys, including a deep device', () => {
  const fill = (ml, n, volume, more) => box({ rows: [{ n, pairs: 0, ml }], studs: 0, hickeys: 0, devices: 0, deep: [], volume, extension: 0, table23: null, ...more });
  const most = (ml, volume, more) => { let n = 1; while (fill(ml, n + 1, volume, more).remaining >= 0) n++; return n; };
  assert.equal(most(28.7, 245 * 3), 25); assert.equal(most(24.6, 163 * 3), 19); assert.equal(most(28.7, 163 * 2), 11); assert.equal(most(24.6, 256 / .061), 170); assert.equal(most(28.7, 144 / .061), 82);
  const units = (ml, n, pairs, studs, devices) => box({ rows: [{ n, pairs, ml }], studs, hickeys: 0, devices, deep: [], volume: 5000, extension: 0, table23: null }).equivalent;
  assert.deepEqual([units(24.6, 4, 1, 1, 0), units(24.6, 6, 1, 0, 1), units(36.9, 3, 0, 0, 1), units(24.6, 8, 1, 0, 3), units(24.6, 10, 1, 0, 2), units(28.7, 20, 5, 0, 0)], [6, 9, 5, 15, 15, 25]);
  // Question 16: a timer 3 cm deep takes 96 mL in place of its two wires, so 5 fit. A shallow device leaves room for 6.
  assert.equal(most(28.7, 245, { devices: 1, deep: [3] }), 5); assert.equal(most(28.7, 245, { devices: 1 }), 6);
  assert.throws(() => fill(28.7, 2, 245, { deep: [3] }), /Count each deep device/);
  assert.equal(fill(73.7, 1, 500, { devices: 1, deep: [2.6] }).deepMl, 147.4); // never less than the two wires
});
test('bonding keys start from the right current', () => {
  assert.equal(bondingBasis('jumper', 200, undefined, 1).amps, 200); assert.equal(bondingBasis('service', 300, amps('copper', '350 kcmil'), 1).amps, 310); assert.equal(bondingBasis('service', 125, amps('copper', '1 AWG'), 1).amps, 130);
  assert.equal(bondingBasis('downstream', 2000, undefined, 8).amps, 250); assert.equal(bondingBasis('downstream', 1000, undefined, 3).amps.toFixed(1), '333.3'); assert.equal(bondingBasis('upsized', 200, amps('copper', '4/0 AWG'), 1).amps, 230);
});
