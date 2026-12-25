'use strict';
// The owner's trade-school answer keys against the calculation engine. See docs/CALCULATION_ENGINE_AUDIT.md.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test');
const { calculate, tables } = require('../../main/resources/static/offline-calculators.js');
const { cases } = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/course-worksheets.json'), 'utf8'));
const pages = path.join(__dirname, '../../main/resources/static/calculators.html');

// The keys round currents to one decimal before multiplying, so amps may differ by 0.2 A or 0.1%. Device sizes must match exactly.
const DEVICE = /Ocpd(Standard|Common)|CommonOcpd|CommonA$|Disconnect(A)?$|StandardMaximumA|MaximumStandardA|startingOutcome|nuisanceTrip|OcpdStandardA|FusedDisconnect|FusibleDisconnect/;
test('every worksheet answer is reproduced', () => {
  const wrong = [];
  for (const c of cases) {
    const got = calculate(c.route, c.request);
    for (const [key, want] of Object.entries(c.expect)) {
      const close = want === null || typeof want === 'string' || DEVICE.test(key) ? got[key] === want : Math.abs(got[key] - want) <= Math.max(.2, want / 1000);
      if (!close) wrong.push(`${c.source}, question ${c.question}: ${key} is ${got[key]}, the key says ${want}`);
    }
  }
  assert.deepEqual(wrong, []); assert.ok(cases.length > 90);
});
test('the 75 °C conductor lists give the sizes in the transformer, motor and refrigeration keys', () => {
  const size = (list, amps) => tables[list].find(r => r[1] >= amps)[0];
  for (const [amps, want] of [[100, '3 AWG'], [90.2, '3 AWG'], [230.8, '250 kcmil'], [208.2, '4/0 AWG'], [70, '4 AWG'], [62.5, '6 AWG'], [87.5, '3 AWG'], [78.1, '4 AWG'], [175, '2/0 AWG'], [225, '4/0 AWG'], [109.5, '2 AWG'], [245, '250 kcmil'], [20.9, '12 AWG'], [38.5, '8 AWG'], [15, '14 AWG'], [30.25, '10 AWG'], [112.8, '2 AWG'], [125, '1 AWG']]) assert.equal(size('copper', amps), want, amps + ' A copper');
  for (const [amps, want] of [[100, '1 AWG'], [288.5, '500 kcmil'], [260.3, '400 kcmil'], [186.7, '250 kcmil'], [68.75, '3 AWG'], [161.5, '4/0 AWG'], [55.5, '4 AWG'], [97.11, '1 AWG']]) assert.equal(size('aluminum', amps), want, amps + ' A aluminum');
});
test('the five-welder feeder adds up to 81.95 A, not the 81 A printed in the key', () => {
  assert.match(fs.readFileSync(pages, 'utf8'), /factors=\[1,1,\.85,\.70,\.60\]/);
  const loads = [[25, .55], [63, .45], [33, .55], [25, .63], [42, .45]].map(([a, d]) => a * d).sort((a, b) => b - a), total = loads.reduce((sum, a, i) => sum + a * [1, 1, .85, .7, .6][i], 0);
  assert.equal(total.toFixed(4), '81.9525');
});
