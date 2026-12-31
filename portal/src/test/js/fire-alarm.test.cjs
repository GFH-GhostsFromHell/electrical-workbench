'use strict';
// Expected answers were worked out by hand; the working is beside each one.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), F = require(path.join(S, 'fire-alarm-math.js')), root = path.resolve(__dirname, '../../../..');
const near = (a, b, d = .005) => assert.ok(Math.abs(a - b) <= d, a + ' is not ' + b);
const nac = o => F.nac({ count: 4, each: 100, start: 20.4, min: 16, first: 30, gap: 10, awg: 14, limit: 2.5, dropLimit: null, classA: false, back: null, ...o });
const bat = o => F.battery({ building: 'min30', hours: 24, margin: 20, max: 26, supply: 7, panelStandby: 150, panelAlarm: 300, detectors: 20, detectorEach: .1, otherStandby: 40, otherAlarm: 60, horns: 1.5, ...o });
const met = o => F.meter({ eol: 4700, run: 100, awg: 18, ohms: 4700, ...o });

test('wire resistance at 75 °C agrees with the 3.07 Ω per 1000 ft commonly used for No. 14', () => near(F.ohmsKm(14) * .3048, 3.07, .005));
test('each length of a horn circuit carries every device past it', () => {
  // No. 14 at 75 °C: 8.286 × 1.21615 = 10.077 Ω/km. 0.4 A × 0.6046 Ω = 0.2418 V, then (0.3 + 0.2 + 0.1) A × 0.20154 Ω = 0.1209 V.
  const r = nac(); near(r.total, .4, 1e-9); near(r.volts[0], 20.1582, .0005); near(r.end, 20.0372, .0005); near(r.lump, 20.4 - .4 * 2 * 10.077 * .06, .0005); assert.ok(r.lump < r.end); assert.ok(r.voltsOk && r.currentOk);
});
test('a horn circuit fails on voltage, current or the panel’s own drop limit, each by itself', () => {
  assert.equal(nac({ awg: 18, first: 500 }).voltsOk, false); assert.equal(nac({ awg: 18, first: 500 }).currentOk, true);
  assert.equal(nac({ limit: .4 }).currentOk, true, 'exactly at the limit'); assert.equal(nac({ limit: .399 }).currentOk, false);
  assert.equal(nac({ dropLimit: .37 }).dropOk, true); assert.equal(nac({ dropLimit: .36 }).dropOk, false);
});
test('the smallest wire and most devices are the true edges', () => {
  const far = { count: 10, each: 150, first: 80, gap: 15 }, r = nac(far), fits = o => { const x = nac({ ...far, ...o }); return x.voltsOk && x.currentOk; };
  for (const a of F.SIZES) if (a > r.smallest) assert.ok(!fits({ awg: a }), a + ' should fail'); assert.ok(fits({ awg: r.smallest }));
  assert.ok(fits({ count: r.most })); assert.ok(!fits({ count: r.most + 1 })); assert.equal(nac({ first: 5000 }).smallest, null); assert.equal(nac({ first: 5000 }).most, 0);
});
test('Class A is judged from its worse end', () => {
  const b = nac(), far = nac({ classA: true, back: 200 }), same = nac({ classA: true, back: 5 });
  near(same.end, b.end, 1e-9); assert.equal(far.from, 'return'); near(far.end, nac({ first: 200 }).end, 1e-9); assert.ok(far.volts[0] < far.volts[3]);
});
test('battery size: standby plus alarm plus margin', () => {
  // Standby .150 + .002 + .040 = .192 A × 24 h = 4.608 Ah. Alarm .300 + .002 + .060 + 1.5 = 1.862 A × 0.5 h = .931 Ah. Sum 5.539 × 1.2 = 6.6468 Ah.
  const r = bat(); near(r.ah, 6.6468, 1e-6); assert.equal(r.size, 7); assert.equal(r.chargeOk, true);
  near(bat({ building: 'min5' }).ah, (4.608 + 1.862 / 12) * 1.2, 1e-6); assert.equal(bat({ building: 'h2' }).size, 12); assert.equal(bat({ panelStandby: 900 }).size, 33); assert.equal(bat({ panelStandby: 900 }).chargeOk, false); assert.equal(bat({ supply: 1.8 }).supplyOk, false); assert.equal(bat({ max: null }).chargeOk, null); assert.equal(bat({ panelStandby: 9000 }).size, null);
});
test('meter readings point to the right trouble', () => {
  // 100 m of No. 18 is 4.19 Ω there and back at 20 °C.
  assert.equal(met().kind, 'good'); assert.equal(met({ ohms: null }).kind, 'open'); near(met().loop, 4.19, .001);
  const s = met({ ohms: 2.095 }); assert.equal(s.kind, 'short'); near(s.metres, 50, .01); assert.equal(met({ ohms: 0 }).metres, 0);
  assert.equal(met({ ohms: 2350 }).kind, 'double'); assert.equal(met({ ohms: 900 }).kind, 'leak'); assert.equal(met({ ohms: 9000 }).kind, 'high'); assert.equal(met({ ohms: null, ground: true }).kind, 'ground');
  near(met({ ohms: 900 }).across, 1 / (1 / 900 - 1 / 4704.19), .1);
});
test('a broken wire: Class B loses what is past it, Class A loses nothing, a branch hides it', () => {
  const b = o => F.broken({ count: 4, classA: false, tee: false, at: 0, ...o });
  assert.deepEqual(b({ at: 2 }).lost, [2, 3, 4]); assert.ok(b({ at: 2 }).trouble); assert.deepEqual(b({ at: 5 }).lost, []); assert.ok(b({ at: 5 }).trouble); assert.deepEqual(b({ at: 2, classA: true }).lost, []); assert.ok(b({ at: 2, classA: true }).trouble);
  const t = b({ at: 99, tee: true }); assert.deepEqual(t.lost, [2]); assert.equal(t.trouble, false); assert.ok(t.hidden); assert.equal(b({ at: 99 }).at, 0); assert.equal(b().trouble, false);
});
test('security panel load, battery and transformer wire', () => {
  const p = o => F.panel({ keypads: 1, keypadEach: 125, motions: 2, motionEach: 25, smokes: 2, smokeEach: 40, other: 100, limit: 700, siren: 400, minutes: 5, hours: 4, board: 110, volts: 16.5, va: 40, run: 10, awg: 18, ...o }), r = p();
  assert.equal(r.aux, 355); assert.equal(r.spare, 345); near(r.ah, 1.86 + .4 * 5 / 60, 1e-6); assert.equal(r.size, 4);
  // 40 ÷ 16.5 = 2.4242 A through 2 × 10 m of 25.478 Ω/km = 1.2353 V.
  near(r.drop, 1.2353, .001); near(r.atPanel, 15.2647, .001); assert.equal(p({ other: 445 }).auxOk, true); assert.equal(p({ other: 446 }).auxOk, false);
  // The panel label: 24 h needs 14 Ah when the devices draw no more than 470 mA.
  const label = p({ keypads: 0, motions: 0, smokes: 0, other: 470, siren: 0, hours: 24 }); assert.ok(label.ah > 13.5 && label.ah <= 14);
});
test('zone readings for every wiring and state', () => {
  const z = (style, contact, atPanel) => ['normal', 'active', 'cut', 'short'].map(state => F.zone({ eol: 5600, style, contact, atPanel, state })), o = a => a.map(x => x.ohms);
  assert.deepEqual(o(z('eol', 'nc')), [5600, null, null, 0]); assert.deepEqual(o(z('eol', 'no')), [5600, 0, null, 0]); assert.deepEqual(o(z('deol', 'nc')), [5600, 11200, null, 0]); assert.deepEqual(z('deol', 'nc').map(x => x.sees), ['normal', 'open', 'tamper', 'fault']);
  assert.deepEqual(z('eol', 'nc', true).map(x => x.missed), [false, false, false, true]); assert.deepEqual(z('eol', 'no', true).map(x => x.missed), [false, false, true, false]); assert.ok(z('eol', 'nc').every(x => !x.missed));
});
test('house alarms: one per storey and per sleeping area, bedrooms too in a newer home', () => {
  const h = o => F.home({ storeys: 3, sleeping: 1, areas: 1, bedrooms: 3, fuel: true, work: 'old', ...o });
  assert.equal(h().smoke, 3); assert.equal(h().co, 3); assert.equal(h({ work: 'new' }).smoke, 6); assert.equal(h({ work: 'new' }).co, 3); assert.equal(h({ areas: 2, sleeping: 2 }).smoke, 3); assert.equal(h({ areas: 3, sleeping: 2 }).smoke, 4); assert.equal(h({ fuel: false }).co, 0);
  assert.throws(() => h({ sleeping: 4, areas: 4, bedrooms: 4 }), /cannot be more/); assert.throws(() => h({ sleeping: 2 }), /at least one sleeping area/); assert.throws(() => h({ areas: 4 }), /at least one bedroom/);
});
test('isolators: what a short or a break takes down', () => {
  const z = o => F.isolator({ devices: 20, bases: 0, classA: true, fitted: true, fault: 'short', at: 2, ...o });
  assert.deepEqual(z().lost, [2]); assert.deepEqual(z().open, [2, 3]); assert.deepEqual(z({ classA: false }).lost, [2, 3]); assert.deepEqual(z({ classA: false }).open, [2]); assert.deepEqual(z({ fitted: false }).lost, [1, 2, 3]); assert.ok(z({ fitted: false }).whole);
  assert.deepEqual(z({ fault: 'open' }).lost, []); assert.deepEqual(z({ fault: 'open', classA: false }).lost, [2, 3]); assert.deepEqual(z({ fault: 'open' }).open, []); assert.equal(z({ at: 99 }).at, 0, 'a break picked in another job is ignored');
  assert.equal(z({ devices: 25 }).groupOk, true); assert.equal(z({ devices: 26 }).groupOk, false); assert.equal(z({ devices: 15, bases: 4 }).groupOk, true, '15 + 4 × 2.5 = 25'); assert.equal(z({ devices: 16, bases: 4 }).groupOk, false); assert.throws(() => z({ devices: 0 }));
});
test('four floors: a short takes down only what sits between the nearest isolators', () => {
  const f = o => F.floors({ layout: 'loop', fit: 'two', fault: 'short', at: 2, each: 20, ...o });
  assert.deepEqual(f().lost, [2]); assert.deepEqual(f().open, ['a2', 'b2']); assert.equal(f().devices, 20); assert.equal(f().fitted, 8);
  assert.deepEqual(f({ at: 6 }).lost, [], 'riser above floor 2, isolated by itself'); assert.deepEqual(f({ at: 6 }).open, ['b2', 'a3']);
  assert.deepEqual(f({ fit: 'one', at: 6 }).lost, [2], 'one a floor joins the riser to the floor below'); assert.equal(f({ fit: 'one' }).fitted, 5); assert.deepEqual(f({ fit: 'one', at: 4 }).open, ['a4', 'b4']); assert.deepEqual(f({ at: 1 }).lost, [1]);
  assert.deepEqual(f({ fit: 'none' }).lost, [1, 2, 3, 4]); assert.ok(f({ fit: 'none', at: 7 }).whole);
  assert.deepEqual(f({ layout: 'oneway' }).lost, [2, 3, 4]); assert.deepEqual(f({ layout: 'oneway', at: 6 }).lost, [3, 4]); assert.deepEqual(f({ layout: 'oneway', at: 6, fit: 'one' }).lost, [2, 3, 4]); assert.deepEqual(f({ layout: 'oneway' }).open, ['a2']); assert.equal(f({ layout: 'oneway' }).fitted, 7); assert.deepEqual(f({ layout: 'oneway', at: 4 }).lost, [4]);
  assert.deepEqual(f({ fault: 'open' }).lost, []); assert.deepEqual(f({ fault: 'open', layout: 'oneway' }).lost, [2, 3, 4]); assert.deepEqual(f({ fault: 'open', layout: 'oneway', at: 7 }).lost, [4]);
  assert.deepEqual(f({ layout: 'panel', at: 3 }).lost, [3]); assert.deepEqual(f({ layout: 'panel', at: 3 }).open, ['p3']); assert.equal(f({ layout: 'panel', at: 6 }).at, 0, 'no shared riser to fault'); assert.deepEqual(f({ layout: 'panel', fit: 'none' }).lost, [1, 2, 3, 4]); assert.deepEqual(f({ layout: 'panel', fit: 'none', fault: 'open' }).lost, [2]);
  assert.equal(f({ at: -398 }).at, 0, 'a fault picked in another job is ignored'); assert.throws(() => f({ each: 0 })); assert.throws(() => f({ layout: 'x' }));
});
test('a cover switch past the device never blocks an alarm; ahead of it, it does', () => {
  const m = o => F.tamper({ eol: 4700, active: false, cover: false, cut: false, before: false, ...o });
  assert.equal(m().ohms, 4700); assert.equal(m({ active: true }).ohms, 0); assert.equal(m({ cover: true }).ohms, null); assert.ok(m({ cover: true }).trouble); assert.ok(m({ cut: true }).trouble);
  assert.ok(m({ active: true, cover: true }).heard); assert.ok(m({ active: true, cover: true, before: true }).missed); assert.ok(m({ active: true, cover: true, before: true }).trouble); assert.ok(m({ active: true, cut: true }).missed); assert.ok(m({ active: true, before: true }).heard); assert.equal(m({ active: true }).trouble, false); assert.throws(() => m({ eol: NaN }));
});
test('sprinkler switches: delay, closed valve and a shared address', () => {
  const s = (event, o) => F.sprinkler({ event, delay: 30, surge: 5, shared: false, ...o });
  assert.equal(s('surge').flow, false); assert.equal(s('surge', { surge: 30 }).flow, false, 'stops as the delay ends'); assert.ok(s('surge', { surge: 31 }).falseAlarm); assert.ok(s('fire').flow); assert.equal(s('fire').valve, false);
  assert.ok(s('valve').valve); assert.equal(s('valve').flow, false); assert.ok(s('both').noWater); assert.equal(s('both').flow, false, 'no water moves'); assert.ok(s('cut').trouble); assert.ok(s('fire', { shared: true }).unclear); assert.ok(s('valve', { shared: true }).unclear); assert.equal(s('normal', { shared: true }).unclear, false); assert.throws(() => s('x')); assert.throws(() => s('fire', { delay: NaN }));
});
test('loop cable against the panel’s resistance and capacitance limits', () => {
  // No. 18: 600 m × 2 × 20.95 Ω/km = 25.14 Ω. 600 m × 100 pF = 0.06 µF. 40 Ω allows 40 ÷ 0.0419 = 954.65 m. 0.5 µF allows 5,000 m.
  const c = o => F.loopCable({ run: 600, extra: 0, awg: 18, pf: 100, add: 0, maxOhms: 40, maxUf: .5, ...o }), r = c(); near(r.ohms, 25.14, 1e-6); near(r.uf, .06, 1e-9); near(r.longest, 954.654, .001); assert.equal(r.tight, 'ohms'); assert.equal(r.smallest, 18);
  assert.equal(c({ run: 954 }).ohmsOk, true); assert.equal(c({ run: 955 }).ohmsOk, false); assert.equal(c({ run: 955 }).smallest, 16); near(c({ add: 5 }).ohms, 30.14, 1e-6);
  // Branches add capacitance, not resistance: 600 + 4,400 m is exactly 0.5 µF.
  assert.equal(c({ extra: 4400 }).ufOk, true); assert.equal(c({ extra: 4401 }).ufOk, false); assert.equal(c({ extra: 4401 }).ohmsOk, true); assert.equal(c({ add: 41 }).longest, 0); assert.equal(c({ add: 41 }).smallest, null);
  for (const bad of [NaN, null, -1]) { assert.throws(() => c({ run: bad })); assert.throws(() => c({ pf: bad })); assert.throws(() => c({ extra: bad })); }
});
test('mounting marks and checks use only the limits typed in', () => {
  // Made-up rule, 1,000 to 1,200 mm: aim for 1,100. A 120 mm device over 40 mm of floor to come: 1,140 centre, 1,200 top, 1,080 bottom.
  const m = o => F.mount({ min: 1, max: 1.2, ref: 'centre', height: .12, floor: .04, ...o }), r = m(); near(r.centre, 1.14, 1e-9); near(r.top, 1.2, 1e-9); near(r.bottom, 1.08, 1e-9); assert.ok(r.ok);
  near(m({ ref: 'top' }).centre, 1.08, 1e-9); near(m({ ref: 'bottom' }).centre, 1.2, 1e-9); near(m({ max: null }).target, 1, 1e-9); near(m({ min: null }).target, 1.2, 1e-9); assert.equal(m({ want: 1.21 }).ok, false); assert.equal(m({ want: 1.2 }).ok, true);
  assert.equal(m({ min: null, max: null }).state, 'norule', 'no rule, no answer'); assert.equal(m({ min: undefined, max: undefined }).state, 'norule'); assert.equal(m({ check: true }).state, 'nomeasure');
  const c = at => m({ check: true, measured: at }); assert.ok(c(1.24).ok, 'exactly the highest once the floor is in'); assert.equal(c(1.245).ok, false); near(c(1.245).move, -.005, 1e-9); near(c(1.02).move, .02, 1e-9); assert.equal(c(1.02).ok, false);
  assert.throws(() => m({ min: 1.3 }), /above the highest/); assert.throws(() => m({ height: null })); assert.throws(() => m({ floor: NaN })); assert.throws(() => m({ min: .01, max: .02 }), /in the floor/); assert.throws(() => m({ ref: 'x' }));
});
test('ceiling distances: blank is never a pass', () => {
  const c = o => F.ceiling({ wall: .3, wallAt: .3, vent: null, ventAt: null, ...o }); assert.ok(c().ok); assert.equal(c({ wallAt: .299 }).ok, false); assert.equal(c({ wallAt: null }).ok, false); assert.equal(c({ wallAt: null }).state, 'nomeasure'); assert.equal(c({ wall: null }).ok, false); assert.equal(c({ wall: null }).state, 'norule'); assert.equal(c({ vent: 1, ventAt: .5 }).ok, false); assert.equal(c({ vent: 1 }).state, 'nomeasure');
});
test('Ontario Fire Code: every job points at quoted words', () => {
  const yes = { central: true, voice: true, monitored: true, integrated: true }, all = ['alarm', 'smoke', 'rental'].flatMap(system => F.duties({ system, ...yes })); for (const d of all) { assert.ok(F.FIRE_CODE[d[3]], d[3]); assert.ok(d[0] >= 1 && d[0] <= 5); }
  const bare = F.duties({ system: 'alarm' }); assert.deepEqual(bare.map(d => d[3]), ['6.3.2.2.(1)', '6.3.2.2.(4)', '6.3.2.2.(3)']); assert.equal(F.duties({ system: 'alarm', ...yes }).length, 9); assert.throws(() => F.duties({ system: 'x' }));
  const at = (system, w) => F.duties({ system }).filter(d => d[0] === w).map(d => d[3]); assert.deepEqual(at('smoke', 2), ['6.3.2.6.(3)', '6.3.2.6.(6)']); assert.deepEqual(at('smoke', 3), ['6.3.2.6.(4)']); assert.deepEqual(at('rental', 4), ['6.3.3.8.(2)', '6.3.4.8.(2)']);
  assert.match(F.FIRE_CODE['6.3.2.6.(3)'], /^The power supply shall be checked weekly\.$/); for (const w of Object.values(F.FIRE_CODE)) assert.match(w, /^[A-Z].*\.$/);
});
test('who may work, and which records stay', () => {
  const w = o => F.mayWork({ person: 'helper', helpers: 2, onSite: true, ...o }); assert.ok(w().ok); assert.equal(w({ helpers: 3 }).why, 'count'); assert.equal(w({ onSite: false }).why, 'site'); assert.ok(w({ person: 'course', onSite: false }).ok); assert.equal(w({ person: 'none' }).ok, false); assert.throws(() => w({ helpers: null }));
  const k = o => F.keepRecord({ kind: 'test', age: 3, newer: 2, ...o }); assert.equal(k().keep, false); assert.equal(k({ newer: 1 }).why, 'lastTwo'); assert.equal(k({ age: 1.9, newer: 9 }).why, 'years'); assert.equal(k({ age: 2 }).keep, false, 'two full years'); assert.equal(k({ kind: 'first', after2007: true, age: null, newer: null }).why, 'life'); assert.equal(k({ kind: 'first' }).keep, false); assert.throws(() => k({ age: NaN }));
});
test('relay contact choice and limits, and the address switches', () => {
  const y = o => F.relay({ use: 'nc', load: 'dccoil', amps: .2, state: 'normal', ...o });
  assert.equal(y().closed, true); assert.equal(y({ state: 'alarm' }).closed, false); assert.equal(y({ use: 'no' }).closed, false); assert.equal(y({ use: 'no', state: 'alarm' }).closed, true); assert.equal(y({ amps: .46 }).ok, true); assert.equal(y({ amps: .47 }).ok, false); assert.equal(y({ load: 'dc', amps: 3 }).ok, true); assert.equal(y({ load: 'ac120', amps: .31 }).ok, false);
  assert.deepEqual(F.dials(7), { tens: 0, ones: 7, stop: false }); assert.deepEqual(F.dials(159), { tens: 15, ones: 9, stop: true }); assert.equal(F.dials(99).stop, false); assert.throws(() => F.dials(160)); assert.throws(() => F.dials(0));
});
test('a monitor module hears a device past a break only in Class A', () => {
  const m = (classA, state) => F.monitor({ classA, state }); assert.equal(m(false, 'both').missed, true); assert.equal(m(true, 'both').heard, true); assert.ok(m(true, 'both').trouble); assert.equal(m(false, 'active').heard, true); assert.equal(m(false, 'cut').heard, false); assert.ok(m(false, 'cut').trouble); assert.equal(m(false, 'normal').ohms, 47000);
});
test('annunciator power pair', () => {
  // 0.048 A × 2 × 25.478 Ω/km × 0.06 km = 0.14675 V. Longest at 1.2 V: 490.6 m.
  const a = o => F.annunciator({ count: 1, each: 48, other: 0, run: 60, limit: 1.2, awg: 18, ...o }); near(a().drop, .14675, .0001); near(a().longest, 490.6, .1); assert.equal(a().smallest, 18); assert.equal(a({ run: 500 }).dropOk, false); assert.equal(a({ run: 500 }).smallest, 16); assert.equal(a({ count: 9 }).tooMany, true); assert.equal(a({ count: 8 }).tooMany, false); assert.equal(a({ run: 1830, awg: 12 }).far, true); assert.equal(a({ run: 1830 }).smallest, null);
});
test('booster output and total limits are separate', () => {
  const b = (loads, o) => F.booster({ each: 3, total: 10, loads, aux: 0, ...o }); near(b([1.8, 1.2, 1.5, 0]).spare, 5.5, 1e-9); assert.deepEqual(b([3, 3.01, 0, 0]).over, [2]); assert.equal(b([3, 3, 3, 1]).totalOk, true); assert.equal(b([3, 3, 3, 1], { aux: 50 }).totalOk, false); assert.deepEqual(b([3, 3, 3, 2]).over, []); assert.equal(b([3, 3, 3, 2]).totalOk, false); assert.throws(() => b([0, 0, 0, 0])); assert.throws(() => b([NaN, 1, 1, 1]));
});
test('missing or impossible numbers are refused, never counted as zero', () => {
  for (const bad of [NaN, null, undefined, Infinity, -1, '4']) { assert.throws(() => nac({ each: bad })); assert.throws(() => bat({ horns: bad })); assert.throws(() => met({ eol: bad })); }
  assert.throws(() => nac({ count: 2.5 }), /whole number/); assert.throws(() => nac({ min: 21 }), /higher than/); assert.throws(() => nac({ classA: true }), /back to the panel/);
});
test('every app carries the page and its files', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), files = ['fire-alarm.html', 'fire-alarm.js', 'fire-alarm-math.js'];
  for (const list of ['portal/src/main/resources/static/field-tools-sw.js', 'android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj']) for (const f of files) assert.ok(read(list).includes(f), list + ' ' + f);
  assert.ok(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt').includes('"/fire-alarm.html"')); assert.match(read('portal/src/main/resources/static/tool-directory.json'), /"id": "calc-firealarm"[\s\S]{0,1500}"path": "\/fire-alarm\.html"/);
});
