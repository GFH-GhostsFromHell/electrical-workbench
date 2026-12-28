'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), dir = path.resolve(__dirname, '../../main/resources/static'), X = require(path.join(dir, 'calc-modules.js')), E = require(path.join(dir, 'one-line-engine.js')), D = X.drawing;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, a + ' is not ' + b), solve = (job, v) => { const r = X.solve(X.job(job), v); assert.ok(r.complete, JSON.stringify([r.errors, r.missing])); return r; };
const LOAD = { loadA: 32, continuous: true, volts: 208, branchM: 35, panelKA: 14, raceway: 'EMT' }, MOTOR = { flcA: 27, volts: 600, branchM: 40, panelKA: 18, ratedKA: 100 }, FULL = { flcA: 52, volts: 208, branchM: 40, supply: 'transformer', primaryV: 600, zPct: 4, feederM: 10, othersA: [12, 8], sparePct: 20 };

test('the drawing has the sizes the job worked out and gives the same fault current and drop', () => {
  let n = 0;
  for (const metal of ['copper', 'aluminum']) for (const correction of [100, 80]) for (const flcA of [4.8, 14, 27, 52, 96, 180]) for (const device of ['fuse', 'breaker', 'fast']) {
    const r = solve('motor-circuit', { ...FULL, flcA, device, metal, correction, branchM: 15 }), g = D.draw(r), k = r.steps.fault.outputs, c = E.calculate(E.clean(JSON.parse(JSON.stringify(g.d)))), at = c.items[g.device.id], end = c.items[g.end.id];
    near(at.faultKA, k.panelKA); near(end.faultKA, k.motorKA); near(end.drop, k.totalDropPct); near(end.startDip, k.startDipPct); assert.equal(at.suggested, r.steps.motor.outputs.deviceA); assert.equal(g.device.type, device === 'breaker' ? 'breaker' : 'fuse');
    const w = g.d.wires.find(q => q.to === g.end.id); assert.equal((w.sets > 1 ? w.sets + ' × ' : '') + w.size, r.steps.branch.outputs.size); near(c.wires[w.id].ampacity, r.steps.branch.outputs.ampacityA); assert.deepEqual(c.issues.filter(q => q.level === 'bad').map(q => q.text), [], JSON.stringify([flcA, device, metal])); n++;
  }
  assert.equal(n, 72);
  for (const v of [MOTOR, { ...MOTOR, volts: 240, phases: 1, flcA: 17, device: 'breaker' }]) { const r = solve('motor-circuit', v), g = D.draw(r), c = E.calculate(g.d); near(c.items[g.device.id].faultKA, r.steps.fault.outputs.panelKA); near(c.items[g.end.id].faultKA, r.steps.fault.outputs.motorKA); assert.equal(g.device.kaic, 100); }
  for (const v of [LOAD, { ...LOAD, volts: 120, phases: 1, loadA: 12 }]) { const r = solve('load-circuit', v), g = D.draw(r), c = E.calculate(g.d), w = g.d.wires.find(q => q.to === g.end.id); near(c.items[g.device.id].faultKA, 14); near(c.items[g.end.id].faultKA, r.steps.fault.outputs.loadKA); assert.equal(w.raceway, 'EMT'); assert.equal(g.end.continuous, true); assert.deepEqual(c.issues.filter(q => q.level === 'bad'), []); }
});
test('what was not entered stays blank', () => {
  const g = D.draw(solve('load-circuit', { ...LOAD, panelKA: null, raceway: null })), u = g.d.items.find(i => i.type === 'utility'); assert.equal(u.faultKA, null); assert.equal(g.device.kaic, null); assert.ok(!('raceway' in g.d.wires.find(q => q.to === g.end.id))); assert.ok(g.items.every(i => /not verified|not worked out/.test(i.notes)));
  assert.equal(D.draw(X.solve(X.job('load-circuit'), { loadA: 32 })), null); assert.equal(D.pack(X.solve(X.job('load-circuit'), { loadA: 32 })), null);
});
test('a circuit joins a bar without touching anything already there', () => {
  const d = E.blank('Site'), u = E.item(d, 'utility', 0, 0, { volts: 600, faultKA: 22 }), bus = E.item(d, 'bus', 0, 104, {}); E.wire(d, u.id, bus.id); const before = JSON.stringify([d.items, d.wires]), had = d.items.length, r = solve('motor-circuit', MOTOR), g = D.draw(r, d, bus, () => ({ x: 300, y: 208 }));
  assert.equal(JSON.stringify([d.items.slice(0, had), d.wires.slice(0, 1)]), before); assert.equal(d.items.length, had + 2); assert.equal(g.device.x, 300); const c = E.calculate(d); near(c.items[g.device.id].faultKA, 22 + 4 * 27 / 1000, 1e-6); assert.equal(c.items[g.end.id].live, true);
  const t = solve('motor-circuit', FULL), h = D.draw(t, d, bus), k = E.calculate(d); assert.equal(h.items.filter(i => i.type === 'motor').length, 3); assert.equal(k.items[h.end.id].v, 208); assert.equal(new Set(d.items.map(i => i.tag)).size, d.items.length);
});
test('only a bar at the right voltage and phase is offered, and a panel takes only a breaker', () => {
  const bus = { type: 'bus' }, panel = { type: 'panel' }, m = solve('motor-circuit', MOTOR), b = solve('motor-circuit', { ...MOTOR, device: 'breaker' }), l = solve('load-circuit', { ...LOAD, phases: 1 }), t = solve('motor-circuit', FULL);
  assert.ok(D.fits(m, bus, 600, 3)); assert.ok(!D.fits(m, bus, 480, 3)); assert.ok(!D.fits(m, bus, 600, 1)); assert.ok(!D.fits(m, panel, 600, 3)); assert.ok(D.fits(b, panel, 600, 3)); assert.ok(D.fits(l, panel, 208, 3)); assert.ok(!D.fits(l, panel, 120, 1)); assert.ok(D.fits(t, bus, 600, 3)); assert.ok(!D.fits(t, bus, 208, 3)); assert.ok(!D.fits(t, panel, 600, 3));
});
test('what is carried is worked out again, and anything odd is refused', () => {
  const r = solve('motor-circuit', FULL), now = 1e12, raw = D.pack(r, now), x = JSON.parse(raw); assert.ok(!/AWG|kcmil/.test(raw), 'no size is carried'); assert.equal(JSON.stringify(D.unpack(raw, now + 1000).steps), JSON.stringify(r.steps));
  assert.equal(D.unpack(raw, now + 300001), null); assert.equal(D.unpack(raw, now - 1), null); for (const bad of [null, '', '{', '[]', 'x'.repeat(3000), ...[{ v: 2 }, { job: 'nope' }, { version: '0' }, { until: 'soon' }, { values: null }, { values: { ...x.values, flcA: '52' } }, { values: { ...x.values, extra: 1 } }, { values: { ...x.values, flcA: -1 } }, { values: { ...x.values, volts: null } }].map(q => JSON.stringify({ ...x, ...q }))]) assert.equal(D.unpack(bad, now), null, String(bad).slice(0, 80));
});
