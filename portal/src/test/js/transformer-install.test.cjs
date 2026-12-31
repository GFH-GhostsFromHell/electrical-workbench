'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const E = require(path.join(dir, 'transformer-install-engine.js')), calc = require(path.join(dir, 'offline-calculators.js')), M = require(path.join(dir, 'utility-math.js'));
const start = (id, more) => { const c = E.find(id); return E.plan({ config: id, kva: c.start[0], pv: c.start[1], sv: c.start[2], ...more }); };
const step = (p, id) => p.stages.flatMap(s => s.steps).find(s => s.id === id), words = p => p.stages.flatMap(s => s.steps).map(s => s.text + ' ' + (s.why || '')).join('\n'), order = (p, ...ids) => { const all = p.stages.flatMap(s => s.steps).map(s => s.id); const at = ids.map(i => all.indexOf(i)); assert.ok(at.every((x, i) => x >= 0 && (!i || x > at[i - 1])), ids + ' ' + at); };

test('every connection has a full procedure with its own step names, whatever is chosen', () => {
  for (const c of E.CONFIGS) for (const protect of ['both', 'primary']) for (const bond of ['unit', 'panel']) for (const way of ['electrode', 'supply']) for (const device of ['breaker', 'fuse']) {
    const p = start(c.id, { protect, bond, path: way, device }), ids = p.stages.flatMap(s => s.steps).map(s => s.id); assert.equal(new Set(ids).size, ids.length); assert.equal(p.count, ids.length); assert.doesNotMatch(words(p), /undefined|NaN|null|\[object|the video/i, c.id);
    order(p, 'lock-off', 'lock-zero', 'wire-pull-supply', 'connect-taps', 'connect-torque', 'ground-case', 'check-phase', 'check-megger', 'check-covers', 'power-open', 'power-on', 'power-read', 'power-loads');
  }
});
test('sizes are the existing calculator’s, not a second copy', () => {
  for (const c of E.CONFIGS) for (const both of [true, false]) { const p = start(c.id, { protect: both ? 'both' : 'primary' }), r = calc.transformerProtection({ kva: c.start[0], primaryVoltage: c.start[1], secondaryVoltage: c.start[2], phases: c.phases, secondaryProtected: both, device: 'breaker' }); assert.deepEqual([p.sizing.primaryA, p.sizing.secondaryA, p.sizing.pick, p.sizing.most, p.sizing.second], [r.primaryCurrentA, r.secondaryCurrentA, r.recommendedA, r.maximumA, r.secondaryMaximumA], c.id); }
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'transformer-install-engine.js'), 'utf8'), /1\.25|\* 1000/);
});
test('the 15 kVA, 208 V to 480 V job, worked by hand', () => {
  // 15 000 ÷ (208 × 1.732) = 41.6 A, × 1.25 = 52 A, next size 60 A. 60 × 208 ÷ 480 = 26 A on the load side.
  const p = E.plan({ config: 'step-up', kva: 15, pv: 208, sv: 480, protect: 'primary' }); assert.ok(Math.abs(p.sizing.primaryA - 41.64) < .01); assert.ok(Math.abs(p.sizing.secondaryA - 18.04) < .01); assert.deepEqual([p.sizing.pick, p.sizing.most], [50, 60]); assert.equal(p.title, '15 kVA, 208 V to 277/480 V');
  assert.match(step(p, 'wire-load-device').why, /21\.7 A.*58%.*main breaker/s); assert.ok(step(p, 'wire-load-device').stop); assert.match(step(p, 'connect-supply').text, /A to X1, B to X2, C to X3/); assert.match(step(p, 'connect-load').text, /H1.*H2.*H3.*neutral to H0/); assert.match(step(p, 'ground-jumper').text, /H0 to the ground bar/);
});
test('the neutral is bonded in one place, and only where there is one', () => {
  for (const c of E.CONFIGS) { const u = start(c.id), q = start(c.id, { bond: 'panel' });
    if (!c.neutral) { assert.equal(step(u, 'ground-jumper'), undefined); assert.ok(step(u, 'ground-nojumper').stop && step(u, 'ground-detector').stop); assert.doesNotMatch(step(u, 'wire-pull-load').text, /neutral/); assert.equal(u.key, q.key); continue; }
    assert.match(step(u, 'ground-jumper').text, /inside the transformer/); assert.match(step(u, 'ground-one').text, /Take out the bonding screw .* first panel/); assert.match(step(q, 'ground-jumper').text, /first disconnect or panel/); assert.match(step(q, 'ground-one').text, /clear of the case/); assert.match(step(u, 'check-megger').text, /Lift the system bonding jumper first.*put the jumper back/); assert.notEqual(u.key, q.key); }
  for (const c of E.CONFIGS) assert.match(step(start(c.id), 'wire-pull-supply').text, /Do not bring a neutral/);
});
test('a unit fed backwards leaves X0 empty and asks the maker first', () => { const p = start('reverse'); order(p, 'plan-allowed', 'connect-supply', 'connect-float'); assert.match(step(p, 'connect-float').text, /Leave X0 empty.*factory strap/); assert.ok(step(p, 'connect-float').stop && step(p, 'plan-allowed').stop && step(p, 'plan-noneutral').stop); assert.equal(p.loadVolts, '600 V'); assert.deepEqual(p.readings.map(r => r.kind), ['line', 'line', 'line']); });
test('H is the high side when a delta or a bank steps up', () => { const p = E.plan({ config: 'delta-delta', kva: 45, pv: 240, sv: 600 }); assert.match(step(p, 'connect-supply').text, /A to X1/); assert.match(step(p, 'connect-load').text, /A to H1/); assert.ok(step(p, 'plan-allowed')); const b = E.plan({ config: 'bank-wye', kva: 75, pv: 208, sv: 600 }); assert.match(step(b, 'connect-load').text, /three H2 bushings/); assert.match(step(b, 'connect-supply').text, /X1 to A and X2 to C/); });
test('bank connections are the ones the connection simulator uses', () => {
  for (const [id, connection] of [['bank-wye', 'delta-wye'], ['bank-delta', 'delta-delta']]) { const w = M.bank({ connection, lineVolts: 600, coilPrimary: 600, coilSecondary: 120, kvaEach: 25 }).wiring, text = step(start(id), 'connect-supply').text; w.forEach((u, i) => assert.ok(text.includes(`unit ${i + 1}, H1 to ${u.h1} and H2 to ${u.h2}`), text)); }
  const p = start('bank-delta'); order(p, 'connect-load', 'corner-meter', 'corner-close', 'power-on'); assert.match(step(p, 'corner-meter').why, /480 V/); assert.equal(Math.round(M.bank({ connection: 'delta-delta', lineVolts: 600, coilPrimary: 600, coilSecondary: 240, kvaEach: 25, reversed: true }).closing), 480); assert.equal(p.stages.some(s => s.id === 'corner') && start('bank-wye').stages.some(s => s.id === 'corner'), false);
});
test('access space appears above 50 kVA, by unit', () => { assert.equal(step(E.plan({ config: 'step-down', kva: 50, pv: 600, sv: 208 }), 'place-access'), undefined); assert.ok(step(E.plan({ config: 'step-down', kva: 75, pv: 600, sv: 208 }), 'place-access')); assert.equal(step(E.plan({ config: 'bank-wye', kva: 150, pv: 600, sv: 208 }), 'place-access'), undefined); });
test('wrong or missing entries give no procedure', () => {
  const bad = (o, m) => assert.throws(() => E.plan({ config: 'step-down', kva: 75, pv: 600, sv: 208, ...o }), m); bad({ kva: null }, /kVA/); bad({ kva: 0 }, /kVA/); bad({ pv: NaN }, /supply/); bad({ sv: null }, /load/); bad({ pv: 4160 }, /750 V/); bad({ pv: 208, sv: 600 }, /steps down/); bad({ config: 'step-up' }, /steps up/); bad({ config: 'reverse' }, /steps up/); bad({ config: 'toString' }, /Choose/); bad({ config: 'single-2w', sv: 240 }, /120 V/); bad({ kva: 5000 }, /Check the kVA/);
  assert.ok(E.plan({ config: 'step-down', kva: 75, pv: 750, sv: 208 })); assert.doesNotMatch(words(E.plan({ config: 'single-2w', kva: .5, pv: 600, sv: 120, protect: 'primary' })), /undefined|null|NaN/);
});
test('readings point to the fault', () => {
  const list = E.readings(E.find('step-down'), 208), all = (o = {}) => ({ ab: 208, bc: 207, ca: 209, an: 120, bn: 120, cn: 120, ag: 120, bg: 120, cg: 120, ng: 0, ...o }), say = o => E.judge(list, all(o)); assert.equal(list.length, 10); assert.ok(say().ok); assert.equal(E.judge(list, { ab: 208 }).ok, false);
  assert.match(say({ ab: 190, bc: 191, ca: 190 }).notes[0], /taps/); assert.match(say({ ab: 120, bc: 208, ca: 120 }).notes[0], /nameplate drawing/); assert.match(say({ an: 60 }).notes[0], /neutral bushing/); assert.match(say({ ag: 40, ng: 70 }).notes[0], /system bonding jumper/); assert.match(say({ ng: 15 }).notes[0], /jumper/); assert.equal(say({ ab: 208 * 1.05 }).rows[0].ok, true); assert.equal(say({ ab: 208 * 1.06 }).rows[0].ok, false);
  // The video’s own readings: 474, 476 and 473 V on a 480 V load.
  assert.ok(E.judge(E.readings(E.find('reverse'), 480), { ab: 474, bc: 476, ca: 473 }).ok); assert.deepEqual(E.readings(E.find('single-3w'), 240).map(r => r.want), [240, 120, 120, 120, 120, 0]); assert.equal(E.readings(E.find('step-up'), 600)[3].want.toFixed(0), '346');
});
test('sizes come over from the other calculators', () => { const back = o => E.fromLink(E.link(o).split('#')[1]); assert.deepEqual(back({ kva: 112.5, pv: 600, sv: 208, ph: 3 }), { kva: 112.5, pv: 600, sv: 208, config: 'step-down' }); assert.equal(back({ kva: 15, pv: 208, sv: 600, ph: 3 }).config, 'step-up'); assert.equal(back({ kva: 25, pv: 600, sv: 240, ph: 1 }).config, 'single-3w'); assert.equal(back({ kva: 5, pv: 600, sv: 120, ph: 1 }).config, 'single-2w'); assert.equal(back({ config: 'bank-delta', kva: 75, pv: 600, sv: 240 }).config, 'bank-delta'); assert.equal(E.fromLink('kva=75&pv=600'), null); assert.equal(E.fromLink('kva=x&pv=1&sv=1'), null); assert.equal(E.fromLink(''), null); });
test('every link is a real page, and the page ships in every app', () => {
  for (const c of E.CONFIGS) for (const s of start(c.id).stages.flatMap(x => x.steps)) if (s.link) assert.ok(fs.existsSync(path.join(dir, s.link[0].split(/[?#]/)[0])), s.link[0]);
  for (const f of ['transformer-install.html', 'transformer-install.js', 'transformer-install-engine.js']) { assert.ok(read('android-client/app/build.gradle.kts').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/PreviewPolicy.cs').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/Workbench.WindowsPreview.csproj').includes('/' + f), f); assert.ok(read('portal/src/main/resources/static/field-tools-sw.js').includes(`'/${f}'`), f); }
  assert.ok(read('ios-client/ElectricalWorkbench/NativeWorkspacesView.swift').includes('"/transformer-install.html"')); assert.ok(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt').includes('"/transformer-install.html"'));
});
