'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), dir = path.resolve(__dirname, '../../main/resources/static'), A = require(path.join(dir, 'ai-assist-engine.js')), K = require(path.join(dir, 'one-line-takeoff.js'));
const ask = t => A.circuitRequest(t), set = t => ask(t).set, why = t => ask(t).refused.map(x => x.text);

test('a load, a motor and a motor with a transformer are read as written', () => {
  const r = ask('32 A load, 208 V, 35 m away'); assert.equal(r.mode, 'load'); assert.deepEqual({ ...r.set }, { unit: 'm', amps: '32', volts: '208', branchM: '35' });
  assert.deepEqual({ ...set('What size breaker and wire for a 32A continuous load at 208 volts three phase 115 feet away in PVC') }, { unit: 'ft', amps: '32', volts: '208', branchM: '115', phases: '3', continuous: 'yes', raceway: 'Rigid PVC conduit' });
  const m = ask('27 A motor, 600 V 3 phase, 40 m away, 18 kA at the panel, EMT'); assert.equal(m.mode, 'motor'); assert.equal(m.set.panelKA, '18'); assert.equal(m.set.raceway, 'EMT');
  const t = ask('52 A motor from a new 600 V to 208 V transformer, 4%Z, feeder 10 m, 40 m to the motor, other motors 12 A and 8 A'); assert.equal(t.mode, 'transformer'); assert.deepEqual({ ...t.set }, { others: '12, 8', unit: 'm', amps: '52', primaryV: '600', volts: '208', zPct: '4', feederM: '10', branchM: '40' });
  assert.equal(ask('make it 50 m').mode, null); assert.equal(set('voltage 0.6 kV, 14 A load, 1.2 km').volts, '600'); assert.equal(set('14 A 347 V lighting 1 phase 1,200 ft').branchM, '1200'); assert.equal(set('30 A load, 100 ft then 10 m').unit, 'ft');
});
test('the order of the words does not change what is read', () => {
  const parts = ['52 A motor', '3 phase', 'transformer from 600 V to 208 V', '4%Z', 'feeder 10 m', '40 m to the motor', 'other motors 12 A and 8 A'], want = JSON.stringify(Object.entries(set(parts.join(', '))).sort());
  assert.match(want, /"primaryV","600"/); assert.match(want, /"zPct","4"/); assert.match(want, /"others","12, 8"/);
  for (let n = 1; n < parts.length; n++) { const turned = [...parts.slice(n), ...parts.slice(0, n)].join(', '); assert.equal(JSON.stringify(Object.entries(set(turned)).sort()), want, turned); }
  assert.equal(JSON.stringify(Object.entries(set([...parts].reverse().join(', '))).sort()), want);
});
test('nothing that was not said is filled in', () => {
  const r = ask('32 A load, 208 V, 35 m away'); for (const k of ['phases', 'continuous', 'metal', 'raceway', 'panelKA', 'device']) assert.ok(!(k in r.set), k);
  assert.ok(!('amps' in set('10 hp pump 575 V 3 phase 60 m'))); assert.match(ask('10 hp pump 575 V 60 m').refused[0].why, /nameplate/); assert.ok(!('amps' in set('20 kW heater 600 V 30 m'))); assert.ok(!('amps' in set('45 kVA load at 600 V, 30 m')));
  assert.ok(!('phases' in set('30 A load, single phase or three phase, 208 V'))); assert.ok(!('metal' in set('30 A load, copper or aluminum, 208 V'))); assert.ok(!('device' in set('30 A motor, 600 V, fuse or breaker')));
});
test('sizes the job works out are not taken as inputs', () => {
  for (const [t, amps, left] of [['24 A heater 240 V 100 ft, 60 A breaker panel', '24', '60 A'], ['30 A load on a 100 A panel, 208 V, 20 m', '30', '100 A'], ['60 A breaker motor 27A 600V', '27', '60 A'], ['motor 27 A 600 V breaker is 60 A', '27', '60 A'], ['27 A motor on 45 A fuses 600 V', '27', '45 A']]) { assert.equal(set(t).amps, amps, t); assert.deepEqual(why(t), [left], t); }
  assert.deepEqual(why('32 A load 208 V 35 m on #8 copper'), ['#8']); assert.deepEqual(why('32 A load, 208 V, 35 m in 3/4" EMT'), ['3/4 in']); assert.equal(set('60 A breaker motor 27A 600V').device, 'breaker');
});
test('amounts that could mean two things are asked about', () => {
  const r = ask('12 A or 16 A load 120 V 1ph 20 m'); assert.ok(!('amps' in r.set)); assert.deepEqual(r.asks[0].options.map(o => o[0]), ['12', '16']); assert.ok(A.wholeCircuit(r));
  assert.equal(ask('30 A motor with a transformer, 10 kA').asks[0].key, 'ka'); assert.equal(ask('30 A load 208 V 20 m in conduit').asks[0].key, 'raceway');
  for (const t of ['30 A load 208 V 20 m in conduit', '30 A load in HDPE']) for (const [v] of ask(t).asks[0].options) assert.ok(v === 'none' || v in K.RACEWAY, v);
});
test('conduit and cable names match the engine', () => {
  for (const [t, v] of [['EMT', 'EMT'], ['ENT', 'ENT'], ['rigid PVC', 'Rigid PVC conduit'], ['PVC', 'Rigid PVC conduit'], ['rigid', 'Rigid metal conduit'], ['flex', 'Flexible metal conduit'], ['liquid-tight', 'Metallic liquid-tight flexible conduit'], ['non-metallic liquid-tight', 'Non-metallic liquid-tight flexible conduit']]) { assert.equal(set('30 A load, ' + t).raceway, v, t); assert.ok(v in K.RACEWAY, v); }
  for (const t of ['teck', 'AC90', 'BX', 'NMD90', 'no conduit']) assert.equal(set('30 A load, ' + t).raceway, 'none', t);
});
test('words about the motor and the wires', () => {
  assert.equal(set('27 A motor, sf 1.15').overloadFactor, '1.25'); assert.equal(set('27 A motor, service factor of 1.0').overloadFactor, '1.15'); assert.equal(set('27 A motor trips on start').failsToStart, 'yes'); assert.equal(set('27 A motor non-time-delay fuses').device, 'fast');
  assert.equal(set('27 A motor, fuses rated 100 kA').ratedKA, '100'); assert.equal(set('30 A load, breaker 22 kAIC').ratedKA, '22'); assert.equal(set('30 A load, 120/208 V 3 phase 4-wire').neutral, 'yes'); assert.equal(set('30 A load, 120/208 V 3 phase 4-wire').volts, '208'); assert.ok(!('neutral' in set('10 A load 120 V single phase with neutral')));
  assert.equal(set('30 A non-continuous load').continuous, 'no'); assert.match(ask('27 A motor, intermittent').refused[0].why, /continuous duty/); assert.equal(set('30 A load, 2% voltage drop').branchLimit, '2'); assert.equal(set('30 A load, wire correction 80%').correction, '80');
});
test('equipment with its own rules is sent elsewhere', () => {
  for (const t of ['40 A fire pump 600 V 20 m', '50 A welder 600 V 20 m', '30 A air conditioner 240 V 15 m', '20 A compressor 208 V 10 m', '12 A capacitor 600 V', '30 A DC motor 240 V 10 m']) { const r = ask(t); assert.ok(r.stop, t); assert.ok(!A.wholeCircuit(r)); }
  for (const t of ['two 10 A motors 600 V 30 m', '3 motors at 12 A 600 V']) assert.match(ask(t).stop, /one motor at a time/); assert.equal(ask('27 A motors 600 V 30 m').stop, null);
});
test('other questions are left to the rest of AI Assist', () => {
  for (const t of ['hello', '', 'why is the wire #8?', 'increase the load by 10%', 'double the run', 'reduce the voltage drop limit to 2%', 'what rule covers this']) assert.equal(ask(t), null, t);
  assert.ok(A.wholeCircuit(ask('32 A load, 208 V, 35 m'))); for (const t of ['32 A load, 208 V', '600 V to 208 V', '35 m of EMT']) assert.ok(!A.wholeCircuit(ask(t)), t);
});
