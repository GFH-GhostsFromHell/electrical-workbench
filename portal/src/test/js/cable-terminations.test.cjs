const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), C = require(path.join(S, 'cable-termination-math.js')), root = path.resolve(__dirname, '../../../..');
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);
const FT = .3048, IN = .0254;

test('cut marks add up from the conductor end', () => {
  const r = C.marks({ barrel: .05, growth: .006, kitX: .229, semicon: .03, shield: .04 });
  near(r.bare, .056, 1e-12); near(r.insulation, .159, 1e-12); near(r.semiconEdge, .215, 1e-12); near(r.shieldEdge, .245, 1e-12); near(r.jacket, .285, 1e-12);
  assert.throws(() => C.marks({ barrel: .05, growth: 0, kitX: .07, semicon: .03, shield: .04 }), /whole kit length/);
});
test('insulation stress matches a hand-worked cable', () => {
  // 15 kV, 10 mm core, 5 mm wall: 8.660 kV over ln 2 = 0.6931.
  const r = C.stress({ kv: 15, core: .01, wall: .005 }); near(r.toGround, 8.660, .001); near(r.inner, 2.499, .001); near(r.outer, 1.2494, .001); near(r.average, 1.732, .001);
});
test('tape build-up: layers, finished size and tape used', () => {
  // 20 mm core, 5 mm build, 100 mm straight and 50 mm cone. Ring pi(15²-10²)x100 = 39270 mm³. Cone frustum less core: 15708+... = pi x 50 x (50 + 25/3) = 9163 mm³.
  const r = C.taped({ over: .02, build: .005, straight: .1, slope: .05, tape: .001, width: .02, pull: 100 });
  near(r.finished, .03, 1e-12); assert.equal(r.turns, 5); assert.equal(r.passes, 3); near(r.volume * 1e9, 48433, 2); near(r.tape, 2.4216, .001); near(r.angle, 5.711, .001);
  assert.equal(C.taped({ over: .02, build: .005, straight: .1, slope: .05, tape: .001, width: .02, pull: 50 }).turns, 10);
});
test('open-end shield voltage follows the published EPRI formula', () => {
  // Xm = 2 pi f x 0.1404 log10(S/rm) micro-ohm per foot. A published example, 1.48 in, 600 A, prints 9.65 V per 1000 ft. The formula itself gives 9.47, so the example is rounded or slightly off.
  const e = C.ends({ amps: 600, length: 1000 * FT, spacing: 1.49 * IN, dia: 1.49 * IN, hz: 60, limit: 25 }), xm = 2 * Math.PI * 60 * .1404 * Math.log10(1.48 / (1.49 / 2));
  near(xm * 600 * 1000 / 1e6, 9.47, .01); near(e.volts, 2 * Math.PI * 60 * .1404 * Math.log10(2) * 600 * 1000 / 1e6, .02); near(e.longest, 25 / e.worst, 1e-9);
});
test('flat spacing matches the separate published formulas for outer and middle cables', () => {
  const s = .1, d = .04, I = 400, w = 2 * Math.PI * 60 * 2e-7, Xm = w * Math.log(s / (d / 2)), A = w * Math.log(2), Y = Xm + A, e = C.ends({ amps: I, length: 1000, spacing: s, dia: d, hz: 60, flat: true });
  near(e.perM[1], I * Xm, 1e-9); near(e.perM[0], I / 2 * Math.sqrt(3 * Y * Y + (Xm - A) ** 2), 1e-9); near(e.perM[2], e.perM[0], 1e-9);
});
test('circulating shield current: triangle formula, and it cannot pass the load current', () => {
  const s = .05, d = .04, I = 500, rs = .5, Xm = 2 * Math.PI * 60 * 2e-7 * Math.log(s / (d / 2)) * 1000, e = C.ends({ amps: I, length: 100, spacing: s, dia: d, hz: 60, ohms: rs });
  for (const c of e.currents) near(c, I * Xm / Math.hypot(rs, Xm), 1e-6); near(e.loss, 3 * e.current ** 2 * rs / 1000, 1e-9);
  near(C.ends({ amps: I, length: 100, spacing: s, dia: d, hz: 60, flat: true, ohms: .0001 }).current, I, .5); assert.equal(C.ends({ amps: I, length: 100, spacing: s, dia: d, hz: 60 }).current, null);
  assert.throws(() => C.ends({ amps: I, length: 100, spacing: .03, dia: .04, hz: 60 }), /wider than the spacing/);
});
test('copper shield area and short-time current', () => {
  near(C.awgMm2(14), 2.081, .002); near(C.shieldArea({ kind: 'wire', count: 16, awg: 14 }), 33.3, .05);
  // 5 mil tape, 1 in over the shield, 12.5% overlap: 4 x 5 x 1000 x sqrt(100/175) = 15119 circular mils = 7.661 mm².
  near(C.shieldArea({ kind: 'tape', tape: .005 * IN, dia: IN, lap: 12.5 }), 7.661, .003);
  // ICEA copper equation by hand: 65 to 200 °C is 0.0297 log10(434/299) = 0.0048057; 100000 circular mils for 1 s = 6932 A.
  const r = C.fault({ kind: 'area', area: 100000 / 1973.525241, time: 1, t1: 65, t2: 200, amps: 7000 }); near(r.most, 6932, 3); assert.equal(r.ok, false); near(r.slowest, .981, .002);
  assert.equal(C.fault({ kind: 'area', area: 50, time: 1, t1: 65, t2: 200 }).ok, null); assert.throws(() => C.fault({ kind: 'area', area: 50, time: 1, t1: 200, t2: 200 }), /above the starting/);
});
test('a shield grounded above the window CT hides its own fault current', () => {
  const ct = o => C.windowCt({ fault: 100, share: 95, pickup: 10, route: 'back', ...o }); assert.equal(ct().trips, true); near(ct().seen, 100, 1e-9); near(ct({ route: 'above' }).seen, 5, 1e-9); assert.equal(ct({ route: 'above' }).trips, false); assert.equal(ct({ route: 'below' }).trips, true); assert.throws(() => ct({ route: '' }));
});
test('gland ranges at and past each end', () => {
  const g = o => C.glandFit({ jacket: .038, jMin: .033, jMax: .041, armoured: true, armour: .034, aMin: .029, aMax: .037, ...o });
  assert.equal(g().ok, true); assert.equal(g().edge, false); assert.equal(g({ jacket: .041 }).ok, true); assert.equal(g({ jacket: .041 }).edge, true); assert.equal(g({ jacket: .0411 }).jacket, 'big'); assert.equal(g({ jacket: .036, jMin: .037 }).jacket, 'small'); assert.equal(g({ aMax: .033 }).armour, 'big');
  assert.throws(() => g({ armour: .038 }), /armour must be smaller/); assert.equal(g({ armoured: false, armour: null }).armour, null);
});
test('plates: 200 A, 425 A and 6 mm are limits that must be passed, not met', () => {
  const p = o => C.plate({ amps: 300, cable: 'armoured', plate: 'aluminum', hardware: 'nonferrous', together: true, thick: .006, sheath: 'none', ...o });
  assert.equal(p().ok, true); assert.deepEqual(p({ plate: 'steel', hardware: 'steel' }).problems, ['plate', 'hardware']); assert.equal(p({ amps: 200, plate: 'steel', hardware: 'steel' }).ok, true); assert.equal(p({ amps: 200.1, plate: 'steel' }).ok, false);
  assert.deepEqual(p({ thick: .0059 }).problems, ['thin']); assert.deepEqual(p({ thick: null }).problems, ['thickness']); assert.deepEqual(p({ together: false }).problems, ['together']); assert.deepEqual(p({ plate: 'stainless' }).problems, ['stainless']);
  assert.equal(p({ amps: 425 }).sheath, false); assert.deepEqual(p({ amps: 426 }).problems, ['sheath']); assert.equal(p({ amps: 426, cable: 'plain' }).ok, true); near(p({ amps: 500, sheath: 'derate', table: 800 }).derated, 560, 1e-9);
  assert.equal(p({ amps: 900, cable: 'multi', plate: 'steel', hardware: 'steel', thick: null }).ok, true);
});
test('gland plate rows', () => {
  const l = o => C.layout({ count: 6, w: .4, h: .2, nut: .06, gap: .02, edge: .03, hole: .045, ...o }); assert.deepEqual([l().across, l().down, l().room, l().ok], [4, 2, 8, true]); assert.equal(l({ count: 9 }).ok, false); assert.equal(l({ count: 40 }).rows, 2); near(l({ w: .06 + .06 }).across, 1, 0); assert.equal(l({ w: .1 }).ok, false); near(l().bridge, .035, 1e-12); assert.throws(() => l({ hole: .06 }), /smaller than the locknut/);
});
test('metals: aluminum never lands in or on bare copper', () => {
  const m = (wire, lug, pad, duty) => C.lug({ wire, lug, pad, duty });
  assert.deepEqual(m('al', 'cu', 'cu').stop, ['wire-lug']); assert.deepEqual(m('al', 'cutin', 'cutin').stop, ['wire-lug']); assert.equal(m('al', 'altin', 'cu').ok, true); assert.deepEqual(m('al', 'al', 'cu').stop, ['bare-mix']); assert.deepEqual(m('al', 'al', 'cutin').check, ['one-bare']); assert.deepEqual(m('cu', 'al', 'al').stop, ['lug-marking']); assert.deepEqual(m('cu', 'cu', 'al').stop, ['bare-mix']);
  assert.equal(m('cu', 'cu', 'cu').inhibitor, false); assert.equal(m('al', 'altin', 'cu').spring, true); assert.deepEqual(m('cu', 'cu', 'steel').stop, ['steel']); assert.equal(m('cu', 'cu', 'steel', 'bond').ok, true);
});
test('missing or impossible numbers are refused, never counted as zero', () => {
  for (const bad of [NaN, null, undefined, Infinity, -1, '4']) { assert.throws(() => C.marks({ barrel: bad, growth: 0, kitX: .2, semicon: .02, shield: .02 })); assert.throws(() => C.stress({ kv: bad, core: .01, wall: .005 })); assert.throws(() => C.ends({ amps: bad, length: 1, spacing: .05, dia: .04, hz: 60 })); assert.throws(() => C.plate({ amps: bad, cable: 'multi', plate: 'steel', hardware: 'steel' })); assert.throws(() => C.windowCt({ fault: bad, share: 1, pickup: 1, route: 'back' })); }
});
test('every app carries the page and its files', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), files = ['cable-terminations.html', 'cable-terminations.js', 'cable-termination-math.js'];
  for (const list of ['portal/src/main/resources/static/field-tools-sw.js', 'android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj']) for (const f of files) assert.ok(read(list).includes(f), list + ' ' + f);
  assert.ok(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt').includes('"/cable-terminations.html"')); assert.match(read('portal/src/main/resources/static/tool-directory.json'), /"id": "cable-terminations"[\s\S]{0,900}"path": "\/cable-terminations\.html"/);
});
