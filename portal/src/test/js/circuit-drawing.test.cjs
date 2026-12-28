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
const again = (job, v) => X.solve(X.job(job), v), back = got => again(got.mode + '-circuit', got.values), copy = o => JSON.parse(JSON.stringify(o));
test('a circuit read back from the drawing gives the job it was drawn from', () => {
  for (const [job, v] of [['motor-circuit', { ...MOTOR, raceway: 'EMT', correction: 80 }], ['motor-circuit', { ...MOTOR, device: 'breaker' }], ['motor-circuit', { ...MOTOR, device: 'fast', metal: 'aluminum' }], ['motor-circuit', { ...MOTOR, volts: 240, phases: 1 }], ['load-circuit', LOAD], ['load-circuit', { ...LOAD, volts: 120, phases: 1, loadA: 12, continuous: false }]]) {
    const r = solve(job, v), g = D.draw(r), before = JSON.stringify(g.d), got = D.read(g.d, g.end.id), r2 = back(got); assert.equal(JSON.stringify(g.d), before, 'reading changes nothing'); assert.ok(r2.complete, JSON.stringify(r2.missing));
    for (const k of ['volts', 'phases', 'metal', 'branchM', job === 'motor-circuit' ? 'flcA' : 'loadA']) assert.equal(r2.entered[k], r.entered[k], k); assert.equal(r2.steps.branch.outputs.size, r.steps.branch.outputs.size); near(r2.steps.fault.outputs.panelKA, r.steps.fault.outputs.panelKA, 1e-3);
    assert.deepEqual(D.update(r2, g.d, g.end.id).changes, []);
  }
});
test('sending it back changes that circuit and nothing else, and lists every change', () => {
  const g = D.draw(solve('motor-circuit', FULL)), was = copy(g.d), got = D.read(g.d, g.end.id); assert.equal(got.values.flcA, 52); assert.equal(got.values.volts, 208); const r = again('motor-circuit', { ...got.values, flcA: 65, branchM: 80, raceway: 'EMT', ratedKA: 10 }), u = D.update(r, g.d, g.end.id), names = u.changes.map(c => c[0]);
  assert.deepEqual(names, ['Fuses size', 'Interrupting rating', 'Motor current', 'Wire', 'Run', 'Conduit']); assert.deepEqual(u.changes[4], ['Run', '40 m', '80 m']);
  const mine = new Set([g.end.id, g.device.id]), rest = x => JSON.stringify([x.items.filter(i => !mine.has(i.id)), x.wires.filter(w => w.to !== g.end.id)]); assert.equal(rest(g.d), rest(was)); assert.equal(g.end.tag, was.items.find(i => i.id === g.end.id).tag); assert.equal(g.device.rating, r.steps.motor.outputs.deviceA); assert.deepEqual(D.read(g.d, g.end.id).values.flcA, 65);
});
test('a motor drawn with no protection gets it, and its place moves down', () => {
  const g = D.draw(solve('motor-circuit', FULL)), m = g.d.items.filter(i => i.type === 'motor')[1], y = m.y, got = D.read(g.d, m.id); assert.ok(got.gaps.some(t => /No breaker or fuse is drawn/.test(t))); assert.ok(!('branchM' in got.values)); assert.deepEqual(back(got).missing.map(q => q.input), ['branchM']);
  const r = again('motor-circuit', { ...got.values, branchM: 20, device: 'breaker' }), n = g.d.items.length, u = D.update(r, g.d, m.id), c = E.calculate(g.d); assert.equal(g.d.items.length, n + 1); assert.equal(u.device.type, 'breaker'); assert.equal(u.device.y, y); assert.equal(m.y, y + 104); assert.equal(c.items[m.id].live, true); assert.equal(c.items[u.device.id].suggested, u.device.rating); assert.equal(D.read(g.d, m.id).values.branchM, 20);
});
test('a starter after the fuses is part of the run, and its own lengths are kept', () => {
  const d = E.blank('x'), u = E.item(d, 'utility', 0, 0, { volts: 600, faultKA: 18 }), b = E.item(d, 'bus', 0, 104), q = E.item(d, 'fuse', 0, 208, { rating: 45 }), s = E.item(d, 'starter', 0, 312), m = E.item(d, 'motor', 0, 416, { fla: 27, ocf: 1.75 }); E.wire(d, u.id, b.id); E.wire(d, b.id, q.id); const w1 = E.wire(d, q.id, s.id, { lenM: 5, size: '10 AWG' }), w2 = E.wire(d, s.id, m.id, { lenM: 35, size: '10 AWG' }), got = D.read(d, m.id); assert.equal(got.values.branchM, 40);
  D.update(again('motor-circuit', { ...got.values, branchM: 60 }), d, m.id); assert.equal(w1.lenM, 5); assert.equal(w2.lenM, 55); const before = JSON.stringify(d); assert.throws(() => D.update(again('motor-circuit', { ...got.values, branchM: 4 }), d, m.id), /shorter than/); assert.equal(JSON.stringify(d), before);
});
test('circuits the jobs do not cover are refused with the reason, and nothing changes', () => {
  const g = D.draw(solve('motor-circuit', MOTOR)), id = g.end.id, r = solve('motor-circuit', MOTOR), stop = (set, words, res = null) => { const d = copy(g.d); set(d, d.items.find(i => i.id === id)); const b = JSON.stringify(d); assert.throws(() => res ? D.update(res, d, id) : D.read(d, id), words); assert.equal(JSON.stringify(d), b); };
  stop((d, m) => { m.continuous = false; }, /continuous duty/); stop((d, m) => { m.type = 'load'; m.kind = 'arc'; }, /welder/); stop(d => { d.items.find(i => i.type === 'fuse').open = true; }, /live supply/); stop(d => { d.items.find(i => i.type === 'fuse').type = 'vfd'; }, /does not cover/); stop(d => { d.wires = []; }, /live supply/); assert.throws(() => D.read(g.d, g.device.id), /Pick a motor/);
  stop(() => {}, /480 V/, solve('motor-circuit', { ...MOTOR, volts: 480 })); stop(() => {}, /different kind/, solve('load-circuit', LOAD)); stop(() => {}, /different kind/, solve('motor-circuit', FULL)); stop(d => { d.items.find(i => i.type === 'bus').type = 'panel'; d.items.find(i => i.type === 'fuse').type = 'breaker'; }, /panel takes a breaker/, r);
  const hp = copy(g.d), m = hp.items.find(i => i.id === id); m.fla = null; m.hp = 25; const got = D.read(hp, id); assert.ok(!('flcA' in got.values)); assert.match(got.gaps[0], /nameplate/);
  const far = copy(g.d); far.items.find(i => i.type === 'utility').faultKA = null; assert.ok(D.read(far, id).gaps.some(t => /highest it could be|no fault current/.test(t)));
});
test('the place to update is carried, and a damaged one is refused', () => {
  const r = solve('motor-circuit', MOTOR), t = { drawing: 'd1', item: 'i1' }, raw = D.pack(r, 1e12, t); assert.deepEqual(D.unpack(raw, 1e12).target, t); assert.ok(!('target' in D.unpack(D.pack(r, 1e12), 1e12))); for (const target of [null, 'x', {}, { drawing: 'd' }, { drawing: '', item: 'i' }, { drawing: 'd', item: 5 }]) assert.equal(D.unpack(JSON.stringify({ ...JSON.parse(raw), target }), 1e12), null);
});
