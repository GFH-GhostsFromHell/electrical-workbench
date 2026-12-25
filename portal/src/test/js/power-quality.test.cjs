'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const P = require('../../main/resources/static/power-quality.js');
const near = (a, b, tol = .01) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b), tile = (r, k) => (r.tiles.find(t => t[0].startsWith(k)) || [])[1], heads = r => r.findings.map(q => q.head).join(' | '), H = d => P.harmonics({ sys: '1', ...d });

test('voltage THD is compared with the limit for its voltage', () => {
  assert.equal(H({ thdv: 5 }).level, 'ok'); assert.equal(H({ thdv: 5.1 }).level, 'warn'); assert.equal(H({ thdv: 8 }).level, 'warn'); assert.equal(H({ thdv: 8.1 }).level, 'bad');
  assert.equal(H({ thdv: 5.1, level: 'medium' }).level, 'bad'); assert.equal(H({ thdv: 5, level: 'medium' }).level, 'ok');
  assert.equal(H({ thdv: 7, vh: 5.1 }).level, 'bad'); assert.throws(() => H({ thdv: 3, vh: 4 }), /cannot be more/);
});
test('nothing is called fine when the voltage THD was not entered', () => {
  assert.ok(H({}).need); const r = H({ thdi: 8 }); assert.equal(r.head, 'Nothing high in what was entered'); assert.match(r.missing.join(), /voltage THD/); assert.match(H({ thdv: 2 }).missing.join(), /current THD/);
});
test('extra amps, harmonic amps and % r readings match hand work', () => {
  // THD 75 %: total = 1.25 × fundamental. 125 A reads as 100 A plus 75 A of harmonics, 25 % extra.
  const r = H({ thdi: 75, a: 125 }); assert.equal(tile(r, 'Harmonic current'), '75 A'); assert.equal(tile(r, 'Extra RMS'), '25%');
  assert.equal(tile(H({ thdi: 60, basis: 'R', a: 125 }), 'Harmonic current'), '75 A'); assert.throws(() => H({ thdi: 100, basis: 'R' }), /below 100/);
});
test('TDD picks the right row of the guide', () => {
  const at = isc => tile(H({ thdi: 75, a: 125, il: 1000, isc }), 'Current TDD'); assert.equal(at(null), '7.5%'); assert.equal(at(19.9), '7.5% of 5%'); assert.equal(at(20), '7.5% of 8%'); assert.equal(at(50), '7.5% of 12%'); assert.equal(at(100), '7.5% of 15%'); assert.equal(at(1500), '7.5% of 20%');
  assert.match(heads(H({ thdi: 75, a: 125, il: 1000, isc: 10 })), /over the 5% guide/); assert.match(heads(H({ thdi: 75, a: 125, il: 1000, isc: 20 })), /light load/);
  assert.match(heads(H({ thdi: 75, a: 125, il: 200, isc: 3, spectrum: { 5: 20 } })), /single harmonic guide: 5th/);
});
test('neutral current is separated from ordinary unbalance', () => {
  const n = (a, b, c, neutral) => P.harmonics({ sys: '3w4', thdv: 2, a, b, c, neutral });
  assert.equal(n(100, 0, 0, 100).level, 'ok', 'one loaded phase returns on the neutral'); assert.equal(n(100, 100, 0, 100).level, 'ok');
  assert.match(heads(n(100, 100, 100, 60)), /more than unbalance/); assert.match(heads(n(100, 100, 100, 130)), /more than the phases/); assert.equal(n(100, 100, 100, 10).level, 'ok');
  assert.match(P.harmonics({ sys: '3w4', thdv: 2, a: 100, neutral: 130 }).missing.join(), /all three phase amps/);
});
test('K-factor and resonance match hand work', () => {
  // (1 + (0.2×5)² + (0.1×7)²) ÷ (1 + 0.04 + 0.01) = 2.49 ÷ 1.05
  const r = H({ thdi: 22.4, krate: 1, spectrum: { 5: 20, 7: 10 } }); assert.equal(tile(r, 'K-factor'), '2.37'); assert.match(heads(r), /K-1 rating/); assert.doesNotMatch(heads(H({ thdi: 22.4, krate: 4, spectrum: { 5: 20, 7: 10 } })), /K-4/);
  assert.ok(H({ thdi: 40, spectrum: { 5: 20 } }).tiles.some(t => t[0] === 'K-factor, at least')); assert.throws(() => H({ thdi: 10, spectrum: { 5: 20 } }), /add up to/);
  // 1500 kVA at 6 % = 25 000 kVA. √(25 000 ÷ 500) = 7.07
  assert.match(heads(H({ thdv: 2, kvar: 500, kva: 1500, z: 6 })), /near the 7th/); assert.doesNotMatch(heads(H({ thdv: 2, kvar: 100, kva: 1500, z: 6 })), /resonate/); assert.match(H({ thdv: 2, kvar: 100 }).missing.join(), /%Z/);
  assert.match(heads(H({ thdv: 2, spectrum: { 2: 3, 5: 10 } })), /2nd harmonic/);
});
const M = d => P.highCurrent({ kind: 'motor', phases: '3', expected: 100, ...d });
test('a rise in current is put down to the readings that explain it', () => {
  assert.ok(M({}).need); assert.equal(M({ a: 90, b: 90, c: 90, rated: 575, vab: 575, vbc: 575, vca: 575, thdi: 0 }).level, 'ok');
  const low = M({ a: 110, b: 110, c: 110, rated: 575, vab: 523, vbc: 523, vca: 523, thdi: 3 }); assert.match(heads(low), /below rated/); assert.doesNotMatch(heads(low), /too much load/);
  assert.match(heads(M({ a: 125, b: 125, c: 125, rated: 575, vab: 575, vbc: 575, vca: 575, thdi: 3 })), /too much load/); assert.match(M({ a: 125, b: 125, c: 125 }).findings.map(q => q.text).join(), /Enter the missing readings/);
  assert.match(heads(P.highCurrent({ kind: 'other', phases: '1', expected: 100, a: 125, rated: 120, vab: 120, thdi: 75 })), /Harmonics add about 25%/);
});
test('unbalance: supply or motor, and an open phase', () => {
  // 460, 467, 450 V: average 459, furthest 9, so 1.96 % (Pumps & Systems example)
  near(P.unbalance([460, 467, 450]), 1.96); const v = { rated: 460, vab: 460, vbc: 467, vca: 450 };
  assert.match(M({ a: 110, b: 95, c: 85, ...v }).findings.map(q => q.text).join(), /enough to explain/); assert.match(M({ a: 110, b: 95, c: 85, rated: 460, vab: 460, vbc: 461, vca: 460 }).findings.map(q => q.text).join(), /too small to explain/);
  const open = M({ a: 170, b: 168, c: 0 }); assert.match(heads(open), /almost no current/); assert.equal(open.level, 'bad'); assert.doesNotMatch(heads(open), /too much load/); assert.ok(P.steps('current', { kind: 'motor', phases: '3' }, open).some(s => s.key === 'c-open'));
  assert.equal(M({ a: 90, b: 90, c: 90, rated: 460, vab: 460, vbc: 460, vca: 400 }).level, 'bad'); assert.throws(() => M({ a: 90, rated: 460, vab: 0 }), /open supply/);
});
const V = d => P.lowVoltage({ system: '600-3', v1: 600, ...d });
test('voltage drop is split between the supply, the wire and bad connections', () => {
  assert.ok(V({}).need); assert.equal(V({ v2: 582 }).level, 'ok'); assert.equal(V({ v2: 581 }).level, 'warn'); assert.equal(V({ v2: 569 }).level, 'bad'); assert.match(heads(V({ v2: 590, v0: 625 })), /supply itself sags/); assert.match(heads(V({ v2: 610 })), /higher than the supply/);
  const run = { amps: 80, metres: 60, size: '3 AWG', metal: 'copper' }; assert.match(heads(V({ v2: 575, ...run })), /more than the wire should/); assert.equal(V({ v2: 594, ...run }).level, 'ok');
  assert.match(heads(P.lowVoltage({ system: '120-1', v1: 120, v2: 113, amps: 16, metres: 45, size: '12 AWG', metal: 'copper' })), /wire explains the drop/); assert.throws(() => V({ v2: 590, ...run, sets: 0 }), /Wires per phase/);
  assert.match(heads(V({ v2: 549, v1: 549, place: 'service' })), /outside the normal range/); assert.match(heads(V({ v2: 529, v1: 529, place: 'service' })), /extreme range/); assert.doesNotMatch(heads(V({ v2: 549, v1: 549, place: 'panel' })), /range/);
});
test('wire ohms are the ones the one-line drawing uses', () => {
  const E = require('../../main/resources/static/one-line-engine.js');
  for (const size of Object.keys(P.KCMIL)) for (const material of ['copper', 'aluminum']) { const w = E.wireOhms({ lenM: 100, material }, size, 2); near(P.runOhms(100 / .3048, size, material, 2), Math.hypot(w.re, w.im), 1e-9); }
});
test('typed numbers follow the shared rules', () => {
  for (const row of fs.readFileSync(path.join(__dirname, '../resources/number-entry-cases.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#'))) {
    const [, typed, want] = /^\[(.*)\]\|(.*)\|/.exec(row), text = JSON.parse('"' + typed + '"'); if (!text.trim()) assert.equal(P.amount(text, 'x'), null); else if (want === 'refused') assert.throws(() => P.amount(text, 'x'), /one number only/, typed); else assert.equal(P.amount(text, 'x'), Number(want), typed);
  }
});
test('steps have fixed, separate keys for each problem', () => { for (const m of ['harmonics', 'current', 'voltage']) { const s = P.steps(m, { kind: 'motor', phases: '3', sys: '3w4', kvar: 5 }, null); assert.ok(s.length >= 7); assert.equal(new Set(s.map(q => q.key)).size, s.length); assert.ok(s.every(q => q.key[0] === m[0])); } });
