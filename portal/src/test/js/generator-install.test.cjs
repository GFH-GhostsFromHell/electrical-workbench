'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const E = require(path.join(dir, 'generator-install-engine.js')), power = require(path.join(dir, 'power-design.js'));
const house = [{ name: 'Heat', hookup: 'll', amps: 20 }, { name: 'AC', hookup: 'll', amps: 16, motor: true, lra: 80 }], base = { system: '120/240', scope: 'service', neutral: 'solid', fuel: 'ng', auto: true, spare: 20, unit: 'm', loads: house, equip: {} };
const plan = (o = {}) => E.plan({ ...base, ...o }), all = p => p.stages.flatMap(s => s.steps), step = (p, id) => all(p).find(s => s.id === id), check = (p, id) => p.checks.find(c => c.id === id), close = (a, b) => assert.ok(Math.abs(a - b) < .006, a + ' ' + b), words = p => JSON.stringify([p.stages, p.materials, p.checks, p.readings]);
const order = (p, ...ids) => { const at = ids.map(i => all(p).findIndex(s => s.id === i)); assert.ok(at.every((x, i) => x >= 0 && (!i || x > at[i - 1])), ids + ' ' + at); };
const full = { kw: 20, kva: null, start: 30, startAs: 'kva', breaker: 90, mark: 'floating', normal: 200, ats: 200, fault: 10, wcr: 22, gas: 280000, otherGas: 150000, meter: 450000 };

test('house load worked by hand', () => {
  // 20 A and 16 A at 240 V: 4.8 + 3.84 = 8.64 kVA, 36 A. With 20% spare, 10.368 kW. Start: 4.8 + 80 × 240 = 24 kVA.
  const L = plan().load; close(L.kw, 8.64); close(L.needKw, 10.368); close(L.amps, 36); close(L.startKva, 24); close(L.startAmps, 80); assert.equal(L.biggest, 'AC');
});
test('three-phase load worked by hand', () => {
  // 50 A at 600 V: 1.7321 × 600 × 50 = 51.96 kVA, × 0.85 = 44.17 kW. Two 10 A, 347 V loads add 6.94. One start at 300 A = 311.77.
  const L = E.load(E.SYSTEMS[2], [{ hookup: '3p', amps: 50, pf: .85, motor: true, lra: 300 }, { hookup: 'ln', amps: 10, qty: 2 }], 0); close(L.kva, 58.9015); close(L.kw, 44.1673 + 6.94); close(L.startKva, 311.769 + 6.94); close(L.amps, 56.678);
});
test('only one of several equal motors starts at a time', () => { const L = E.load(E.SYSTEMS[0], [{ hookup: 'll', amps: 10, qty: 3, motor: true, lra: 50 }], 0); close(L.kva, 7.2); close(L.startKva, 4.8 + 12); });
test('agrees with the older generator worksheet', () => { const p = plan({ equip: { ...full, start: 24 } }), L = p.load, r = power.standby(L.kw, L.kva, L.startKva, 240, 20, 20, 200, 200); close(r.loadA, L.amps); assert.equal(r.runningFits, check(p, 'kw').state === 'ok'); assert.equal(r.atsFits, check(p, 'ats').state === 'ok'); assert.equal(power.modelRatings(L.startKva, 24, 10, 22, true).startup, 'within'); assert.equal(check(p, 'start').state, 'ok'); assert.equal(check(plan({ equip: { ...full, start: 23.9 } }), 'start').state, 'fix'); });
test('a blank or wrong load stops the answer and is never zero', () => {
  const no = (row, m) => { const L = E.load(E.SYSTEMS[0], [house[0], { name: 'Pump', hookup: 'll', amps: 5, ...row }], 20); assert.equal(L.ok, false); assert.equal(L.needKw, undefined); assert.match(L.missing.join(), m); };
  no({ amps: null }, /Pump: enter the running amps/); no({ amps: NaN }, /running amps/); no({ amps: -4 }, /running amps/); no({ motor: true }, /locked-rotor/); no({ motor: true, lra: 3 }, /less than the running/); no({ pf: 1.2 }, /Power factor|power factor/); no({ pf: 0 }, /power factor/); no({ qty: 1.5 }, /whole number/); no({ qty: 0 }, /whole number/); no({ hookup: '3p' }, /voltage/);
  assert.equal(E.load(E.SYSTEMS[0], [], 20).ok, false); assert.equal(E.load(E.SYSTEMS[0], house, null).ok, false); assert.equal(E.load(E.SYSTEMS[0], [{ ...house[0], held: true }], 20).ok, false);
  const p = plan({ loads: [{ hookup: 'll', amps: null }] }); assert.equal(check(p, 'kw'), undefined); assert.ok(p.todo > 0);
});
test('locked-out loads are not counted, running or starting', () => { const L = plan({ loads: [house[0], { ...house[1], held: true }] }).load; close(L.kw, 4.8); assert.equal(L.startKva, null); assert.equal(L.held, 1); });
test('equipment checks: nothing passes until it is entered', () => {
  assert.deepEqual(plan().checks.filter(c => c.state === 'ok').map(c => c.id), []); const p = plan({ equip: full }); assert.deepEqual(p.checks.map(c => c.id + ':' + c.state), ['kw:ok', 'kva:ok', 'start:ok', 'breaker:ok', 'ats:ok', 'fault:ok', 'neutral:ok', 'gas:ok']); assert.equal(p.fix, 0);
  const s = (o, id) => check(plan({ equip: { ...full, ...o } }), id).state; assert.equal(s({ kw: 10 }, 'kw'), 'fix'); assert.equal(s({ kw: 10.368 }, 'kw'), 'ok'); assert.equal(s({ ats: 150 }, 'ats'), 'fix'); assert.equal(s({ normal: 60, ats: 80 }, 'ats'), 'fix', 'switch is smaller than the generator breaker'); assert.equal(s({ breaker: 30 }, 'breaker'), 'fix'); assert.equal(s({ breaker: 40 }, 'breaker'), 'look'); assert.equal(s({ breaker: 45 }, 'breaker'), 'ok'); assert.equal(s({ wcr: 5 }, 'fault'), 'fix'); assert.equal(s({ fault: null }, 'fault'), 'todo'); assert.equal(s({ meter: 400000 }, 'gas'), 'fix'); assert.equal(s({ otherGas: null }, 'gas'), 'todo'); assert.equal(s({ otherGas: 0 }, 'gas'), 'ok'); assert.equal(s({ startAs: 'lra', start: 79 }, 'start'), 'fix'); assert.equal(s({ startAs: 'lra', start: 80 }, 'start'), 'ok');
  assert.equal(check(plan({ fuel: 'diesel' }), 'gas'), undefined); assert.equal(check(plan({ system: '120/208', equip: { ...full } }), 'kva').state, 'todo', 'three-phase kVA is never guessed from kW');
});
test('ESA plan review starts at 600 A single-phase and 400 A three-phase', () => { const has = (system, normal) => !!check(plan({ system, equip: { ...full, normal, ats: normal } }), 'review'); assert.deepEqual([has('120/240', 599), has('120/240', 600), has('120/208', 399), has('120/208', 400)], [false, true, false, true]); });
test('the neutral is bonded where ESA Bulletin 10-10-10 puts it', () => {
  const solid = plan(), sw = plan({ neutral: 'switched' }), none = plan({ system: '347/600', neutral: 'none', loads: [{ hookup: '3p', amps: 5 }] }), m = (neutral, mark) => check(plan({ neutral, equip: { mark } }), 'neutral').state;
  assert.ok(step(solid, 'ground-float').stop); assert.equal(step(solid, 'ground-jumper'), undefined); assert.equal(step(solid, 'ground-electrode'), undefined); assert.match(step(solid, 'ground-label').text, /FLOATING/);
  for (const p of [sw, none]) { assert.ok(step(p, 'ground-jumper').stop && step(p, 'ground-electrode').stop); assert.equal(step(p, 'ground-float'), undefined); assert.match(step(p, 'ground-label').text, /BONDED TO FRAME/); }
  assert.ok(step(none, 'ground-noneutral') && step(none, 'ground-capneutral')); assert.doesNotMatch(step(none, 'wire-pull').text, /the neutral/); assert.match(step(solid, 'wire-pull').text, /the neutral/);
  assert.deepEqual([m('solid', 'floating'), m('solid', 'bonded'), m('switched', 'bonded'), m('switched', 'floating'), m('solid', '')], ['ok', 'fix', 'ok', 'fix', 'todo']);
  assert.deepEqual([solid.poles, sw.poles, plan({ system: '120/208' }).poles, plan({ system: '120/208', neutral: 'switched' }).poles, none.poles], [2, 3, 3, 4, 3]);
});
test('no-neutral hookup is refused where something needs a neutral', () => { assert.throws(() => plan({ neutral: 'none' }), /120\/240/); assert.throws(() => plan({ system: '120/208', neutral: 'none', loads: [{ hookup: 'ln', amps: 5 }] }), /uses the neutral/); for (const k of ['system', 'scope', 'neutral', 'fuel']) assert.throws(() => plan({ [k]: 'toString' }), /Choose/); });
test('the service bond follows the hookup', () => { assert.match(step(plan(), 'ground-service').text, /transfer switch the one place/); assert.match(step(plan({ scope: 'after' }), 'ground-service').text, /Leave the neutral bond in the existing main switch/); assert.match(step(plan({ scope: 'selected' }), 'ground-service').text, /bonding screw out of the new panel/); assert.ok(step(plan({ scope: 'selected' }), 'wire-move')); });
test('every choice gives a full procedure in a safe order', () => {
  for (const sy of E.SYSTEMS) for (const sc of E.SCOPES) for (const nt of E.NEUTRALS) for (const fu of E.FUELS) for (const auto of [true, false]) for (const lifeSafety of [true, false]) {
    if (nt.id === 'none' && sy.phases === 1) continue; const p = plan({ system: sy.id, scope: sc.id, neutral: nt.id, fuel: fu.id, auto, lifeSafety }), ids = all(p).map(s => s.id); assert.equal(new Set(ids).size, ids.length); assert.equal(p.count, ids.length); assert.doesNotMatch(words(p), /undefined|NaN|null,"text|\[object/);
    order(p, 'plan-permit', 'lock-off', 'lock-zero', 'wire-pull', 'ground-bond', 'control-battery', 'check-megger', 'check-covers', 'start-breaker', 'start-noload', 'start-load', 'outage-nofeed', 'handover-inspect'); assert.equal(!!step(p, 'plan-life'), lifeSafety); assert.equal(!!step(p, 'start-phase'), sy.phases === 3);
  }
  assert.ok(check(plan({ lifeSafety: true }), 'life').state === 'fix');
});
test('ticks follow the hookup, not a typed number', () => { assert.equal(plan().key, plan({ equip: full, runM: 9 }).key); assert.notEqual(plan().key, plan({ neutral: 'switched' }).key); assert.notEqual(plan().key, plan({ auto: false }).key); });
test('clearances: blank is not a pass, the maker’s figure can change, the gas vent distance cannot', () => {
  const at = (fuel, needs, got) => Object.fromEntries(E.site(fuel, needs, got).map(c => [c.id, c.state])); assert.ok(Object.values(at('ng', {}, {})).every(s => s === 'todo')); assert.equal(at('ng', {}, { back: .457 }).back, 'ok'); assert.equal(at('ng', {}, { back: .45 }).back, 'fix'); assert.equal(at('ng', {}, { back: 0 }).back, 'fix'); assert.equal(at('ng', { back: .9 }, { back: .5 }).back, 'fix'); assert.equal(at('ng', { relief: .1 }, { relief: .9 }).relief, 'fix'); assert.equal(at('ng', {}, { relief: 1 }).relief, 'ok'); assert.equal(at('lp', {}, { relief: 2.9 }).relief, 'fix'); assert.equal(at('diesel', {}, {}).relief, undefined);
  assert.equal(E.site('ng', {}, { back: 18 * .0254 })[0].state, 'ok', '18 in typed in feet is enough'); assert.equal(E.site('lp', {}, { relief: 3 }).find(c => c.id === 'relief').state, 'ok');
});
test('material list follows the run', () => { const q = o => plan(o).materials.find(m => /^Power wire/.test(m.what)).qty; assert.equal(q({ runM: 20 }), '3 wires, 66 m in all'); assert.equal(q({ runM: 20, system: '120/208' }), '4 wires, 88 m in all'); assert.equal(q({ runM: 30.48, unit: 'ft' }), '3 wires, 330 ft in all'); assert.equal(q({}), '3 wires, 3 × the run in all'); assert.ok(!plan({ auto: false }).materials.some(m => /Control wire/.test(m.what))); });
test('readings point to the fault', () => {
  const list = E.readings(plan()), ok = { gs: 6, ab: 240, an: 120, bn: 120, hz: 60, lv: 236, lhz: 59.6, gl: 5 }, gas = { min: 3.5, max: 7 }, say = o => E.judge(list, { ...ok, ...o }, gas); assert.equal(list.length, 8); assert.ok(say({}).ok); assert.equal(E.judge(list, { ab: 240 }, gas).ok, false); assert.equal(E.judge(list, ok, {}).ok, false, 'gas is not judged without its limits'); assert.match(E.judge(list, ok, {}).notes[0], /data plate/);
  assert.match(say({ gl: 2 }).notes[0], /pipe size/); assert.match(say({ gs: 9 }).notes[0], /gas fitter/); assert.match(say({ an: 90, bn: 150 }).notes[0], /open neutral/); assert.match(say({ ab: 200, an: 100, bn: 100 }).notes[0], /Do not transfer/); assert.match(say({ hz: 62 }).notes[0], /63 Hz/); assert.match(say({ lv: 210 }).notes[0], /overloaded/); assert.equal(say({ ab: 252 }).ok, true); assert.equal(say({ ab: 253 }).ok, false);
  const three = E.readings(plan({ system: '347/600' })); assert.equal(Math.round(three.find(r => r.id === 'an').want), 346); assert.ok(!E.readings(plan({ system: '120/208', neutral: 'none', fuel: 'diesel', loads: [{ hookup: '3p', amps: 1 }] })).some(r => r.kind === 'neutral' || r.kind === 'gas'));
});
test('every link is a real page, and the page ships in every app', () => {
  for (const s of all(plan())) if (s.link && s.link[0] !== '#gas') assert.ok(fs.existsSync(path.join(dir, s.link[0].split(/[?#]/)[0])), s.link[0]);
  for (const f of ['generator-install.html', 'generator-install.js', 'generator-install-engine.js']) { assert.ok(read('android-client/app/build.gradle.kts').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/PreviewPolicy.cs').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/Workbench.WindowsPreview.csproj').includes('/' + f), f); assert.ok(read('portal/src/main/resources/static/field-tools-sw.js').includes(`'/${f}'`), f); }
  assert.ok(read('ios-client/ElectricalWorkbench/NativeWorkspacesView.swift').includes('"/generator-install.html"')); assert.ok(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt').includes('"/generator-install.html"')); assert.ok(read('portal/src/main/resources/static/power-design.html').includes('/generator-install.html'));
});
