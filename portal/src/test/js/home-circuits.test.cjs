'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), dir = path.resolve(__dirname, '../../main/resources/static'), H = require(path.join(dir, 'home-circuits.js')), L = require(path.join(dir, 'one-line-engine.js'));
const run = (metres, metal = 'copper', size = '', own = NaN) => ({ metres, metal, size, own }), none = { method: 'none', ems: 'none' }, near = (a, b, d = .01) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const ev = o => H.calculate({ kind: 'ev', amps: 32, volts: 240, factor: 100, terminal: 75, plug: false, lowered: false, guarded: true, disconnect: false, runs: [run(10), run(2)], buried: 'none', service: none, ...o });
const tub = o => H.calculate({ kind: 'tub', amps: 40, volts: 240, factor: 100, terminal: 75, nameplate: 50, disconnect: true, gfci: 'disconnect', distance: 3, barrier: false, surface: 'ground', runs: [run(10), run(5)], buried: 'none', service: none, ...o });
const has = (r, level, text) => r.checks.some(c => c.level === level && text.test(c.text)), history = o => ({ method: 'history', limit: 100, peak: 9.99, ems: 'none', cap: 16, ...o });
const house = o => ({ method: 'house', limit: 125, above: 140, basement: 0, range: 12, heat: 0, ac: 4, interlocked: true, other: 9.5, already: 0, ems: 'none', cap: 16, ...o });

test('charger breakers carry the current at 125%', () => { for (const [a, b] of [[16, 20], [24, 30], [32, 40], [40, 50], [48, 60], [64, 80], [80, 100]]) assert.equal(ev({ amps: a, disconnect: true }).breaker, b, a + ' A'); });
test('a 50 A plug keeps its 50 A breaker and limits the charger to 40 A', () => { assert.equal(ev({ plug: true }).breaker, 50); assert.ok(!has(ev({ plug: true, amps: 40 }), 'bad', /40 A or less/)); assert.ok(has(ev({ plug: true, amps: 48 }), 'bad', /40 A or less/)); });
test('the ESA disconnect examples: not at 48 A, needed at 64 A', () => { assert.ok(!has(ev({ amps: 48 }), 'bad', /disconnect/)); assert.ok(has(ev({ amps: 64 }), 'bad', /disconnect/)); assert.ok(!has(ev({ amps: 64, disconnect: true }), 'bad', /disconnect/)); });
test('the house example in ESA Bulletin 8-3-16', () => {
  // 5000 + 1000 + 4000 + 6000 + 7680 + 25% of 9500 = 26,055 W, 108.6 A.
  const r = ev({ service: house() }).room; near(r.total, 26055 / 240); assert.ok(r.ok); const small = ev({ service: house({ limit: 100 }) }); assert.ok(!small.room.ok); assert.equal(small.room.fits, 16); near(small.room.room, 100 - 18375 / 240);
});
test('the utility peak example in ESA Bulletin 8-3-16', () => {
  // 9.99 kWh gives 52.04 A, leaving 47.96 A of 100 A and 37.96 A of 90 A.
  near(ev({ service: history() }).room.room, 47.96, .011); near(ev({ service: history({ limit: 90 }) }).room.room, 37.96, .011); assert.ok(tub({ service: history() }).room.ok); assert.ok(!tub({ service: history({ limit: 90 }) }).room.ok); assert.equal(ev({ amps: 48, service: history() }).room.fits, 40);
});
test('load management counts only what it allows', () => { assert.equal(ev({ service: history({ ems: 'cap', cap: 16 }) }).room.added, 16); assert.equal(ev({ service: history({ ems: 'monitor' }) }).room.added, 0); near(ev({ service: house({ ems: 'cap', cap: 16 }) }).room.total, (26055 - 3840) / 240 > 100 ? (26055 - 3840) / 240 : 100); assert.equal(tub({ service: history({ ems: 'monitor' }) }).room.added, 40); });
test('a tub heater counts at 100%, and an undersized service is over before anything is added', () => { near(tub({ service: house() }).room.total, (18375 + 9600) / 240); const r = ev({ service: house({ limit: 60 }) }).room; assert.ok(!r.ok); assert.equal(r.fits, null); });
test('each run gets its own wire', () => {
  const r = tub({ nameplate: 60, amps: 48, runs: [run(10, 'aluminum'), run(5)] }); assert.deepEqual(r.wires.map(w => w.size), ['4 AWG', '6 AWG']); assert.ok(r.drop < 3);
  const long = tub({ nameplate: 60, amps: 48, runs: [run(60), run(5)] }); assert.equal(long.wires[0].raised, '6 AWG'); assert.ok(long.drop <= 3 + 1e-9);
  assert.equal(ev({ amps: 24 }).wires[0].size, '10 AWG'); assert.equal(ev({ amps: 16, runs: [run(5, 'aluminum')] }).wires[0].size, '10 AWG'); assert.ok(has(ev({ amps: 48, runs: [run(10, 'copper', '8 AWG')] }), 'bad', /good for 50 A/)); assert.equal(ev({ amps: 48, factor: 80 }).wires[0].size, '4 AWG');
});
test('60 °C terminals use only the code book value typed in', () => { assert.throws(() => ev({ terminal: 60 }), /pick the wire size/); assert.throws(() => ev({ terminal: 60, runs: [run(10, 'copper', '6 AWG')] }), /ampacity/); const r = ev({ amps: 48, terminal: 60, runs: [run(10, 'copper', '6 AWG', 55)] }); assert.ok(has(r, 'warn', /14-104/)); assert.ok(!has(ev({ terminal: 60, runs: [run(10, 'copper', '6 AWG', 55)] }), 'warn', /14-104/)); });
test('voltage drop agrees with the one-line drawing', () => { for (const s of ['14 AWG', '10 AWG', '6 AWG', '4 AWG', '1/0 AWG', '4/0 AWG', '250 kcmil']) assert.ok(Math.abs(H.area(s) / L.area(s) - 1) < .006, s); assert.deepEqual(H.KOHM, L.KOHM); near(H.percent(32, 240, 30.48, '8 AWG', 'copper'), 2 * 12.9 * 32 * 100 / 16510 / 240 * 100); });
test('tub distances', () => {
  assert.ok(has(tub({ distance: 2.9 }), 'bad', /68-068/)); assert.ok(!has(tub({ distance: 3 }), 'bad', /68-/)); assert.ok(!has(tub({ distance: 2, barrier: true }), 'bad', /68-/)); assert.ok(!has(tub({ distance: 2, gfci: 'panel' }), 'bad', /68-/)); assert.ok(has(tub({ distance: .9, gfci: 'panel' }), 'bad', /68-404/));
  assert.ok(has(tub({}), 'do', /450 to 600 mm/)); assert.ok(!has(tub({ surface: 'deck' }), 'do', /Bury a bare/));
});
test('nameplates that do not make sense are refused or flagged', () => { assert.throws(() => tub({ nameplate: 55 }), /standard size/); assert.throws(() => tub({ amps: 52 }), /more than that breaker/); assert.ok(has(tub({ amps: 46 }), 'warn', /over 80%/)); assert.ok(has(tub({ nameplate: null }), 'warn', /estimate/)); });
test('missing or impossible entries give no answer', () => { for (const o of [{ amps: NaN }, { amps: 0 }, { amps: 100 }, { factor: 0 }, { runs: [run(NaN)] }, { runs: [run(0)] }, { service: history({ peak: NaN }) }, { service: history({ limit: 0 }) }, { service: house({ above: 0 }) }, { service: house({ range: NaN }) }]) assert.throws(() => ev(o), JSON.stringify(o)); assert.throws(() => tub({ distance: NaN })); });
test('burial cover comes from the burial tool', () => { assert.equal(ev({ buried: 'raceway' }).cover, 450); assert.equal(ev({ buried: 'unarmoured', driveway: true }).cover, 900); });
test('the report says what is not checked', () => { assert.match(H.report(ev({})), /CHECK: Service not checked/); assert.match(H.report(tub({ service: history() })), /9\.99 kWh × 1\.25 × 1000 ÷ 240 V = 52\.03 A/); });
test('a total just over the limit does not look equal to it', () => { assert.ok(has(tub({ amps: 48, nameplate: 60, service: history() }), 'bad', /100\.03 A of 100 A/)); });
