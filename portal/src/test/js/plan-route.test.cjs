'use strict';
// Routes on a drawing. Lengths and parts below are worked by hand from the made-up layouts, not read back from the engine.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../main/resources/static'), R = require(path.join(root, 'plan-route-engine.js')), C = require(path.join(root, 'plan-circuits.js')), E = require(path.join(root, 'plan-takeoff-engine.js')), D = require(path.join(root, 'drawing-read-engine.js'));
const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, a + ' is not ' + b), page = o => ({ marks: [], runs: [], scale: .02, zones: [], risers: [], floor: { level: 0 }, ...o });
const route = o => ({ id: 'r1', name: 'Route 1', system: 'power', method: 'emt', place: 'ceiling', count: 1, size: '21 (3/4 in)', via: [], a: { page: 0, x: 100, y: 100 }, b: { page: 0, x: 900, y: 100 }, options: [], pick: 0, ...o });
// 1000 x 600 px at 0.02 m: 20 m by 12 m.
const plan = (pages, routes = []) => ({ name: 'Test', types: [], pages: Object.fromEntries(pages.map((p, i) => [i, p])), sizes: Object.fromEntries(pages.map((p, i) => [i, { W: 1000, H: 600 }])), routes, routeSet: {} });
const go = (S, r) => { r.options = R.alternatives(S, r); r.key = R.basisKey(S, r); r.pick = 0; if (!S.routes.includes(r)) S.routes.push(r); return r; };
const row = (m, name) => m.rows.find(q => q.desc === name)?.qty;

test('a clear floor gives a straight route that starts and ends exactly where it was marked', () => {
  const S = plan([page()]), r = go(S, route()); assert.deepEqual(r.options[0].legs[0].pts, [{ x: 100, y: 100 }, { x: 900, y: 100 }]); const q = R.measure(S, r); near(q.length, 16); assert.equal(q.bends, 0); assert.equal(q.basis, 'scaled');
});
test('a route goes around a duct, with the clearance kept, and the straight line is refused', () => {
  // The duct is 40 px deep each side of the line. Going round it at 5 px clearance (0.1 m) adds 2 x 45 px = 1.8 m.
  const S = plan([page({ zones: [{ id: 'z', kind: 'hvac', x: 400, y: 60, w: 100, h: 80 }] })]), r = go(S, route()), short = r.options.find(o => o.name === 'Shortest'); r.pick = r.options.indexOf(short); const q = R.measure(S, r); near(q.length, 16 + 1.8, .001); assert.equal(q.bends, 2); assert.deepEqual(R.clashes(S, r).filter(c => c.level === 'bad'), []);
  r.options = [{ name: 'By hand', legs: [{ page: 0, pts: [{ x: 100, y: 100 }, { x: 900, y: 100 }] }] }]; r.pick = 0; assert.equal(R.clashes(S, r)[0].kind, 'hvac'); assert.equal(R.clashes(S, r)[0].level, 'bad');
});
test('moving an obstruction makes the old route out of date', () => {
  const z = { id: 'z', kind: 'keep', x: 400, y: 300, w: 100, h: 80 }, S = plan([page({ zones: [z] })]), r = go(S, route()); assert.equal(r.key, R.basisKey(S, r)); z.y = 60; assert.notEqual(r.key, R.basisKey(S, r)); assert.equal(R.clashes(S, r).some(c => c.level === 'bad'), true);
});
test('no way through is an error, not a route through the obstruction', () => {
  const S = plan([page({ zones: [{ id: 'z', kind: 'keep', x: 400, y: 0, w: 60, h: 600 }] })]); assert.throws(() => R.alternatives(S, route()), /no way through/);
});
test('equipment marked as an obstruction can still be where the route ends', () => {
  const S = plan([page({ zones: [{ id: 'z', kind: 'hvac', name: 'RTU-1', x: 850, y: 50, w: 120, h: 100 }] })]), r = go(S, route()); near(R.measure(S, r).length, 16); assert.deepEqual(R.clashes(S, r), []);
});
test('the hallway is favoured when one is marked, and every other option stays different', () => {
  const S = plan([page({ zones: [{ id: 'h', kind: 'hall', x: 80, y: 280, w: 840, h: 60 }] })]), r = go(S, route({ a: { page: 0, x: 100, y: 200 }, b: { page: 0, x: 900, y: 200 } })); assert.equal(r.options[0].name, 'Along the hallway'); assert.ok(r.options[0].legs[0].pts.some(p => p.y >= 280 && p.y <= 340)); assert.ok(r.options.some(o => o.name === 'Shortest' && o.legs[0].pts.length === 2)); assert.equal(new Set(r.options.map(o => JSON.stringify(o.legs))).size, r.options.length);
});
test('a pass-through point is used', () => {
  const S = plan([page()]), r = go(S, route({ via: [{ page: 0, x: 500, y: 400 }] })); assert.ok(r.options.every(o => o.legs[0].pts.some((p, i, all) => i && Math.min(all[i - 1].y, p.y) <= 400 && Math.max(all[i - 1].y, p.y) >= 400))); near(R.measure(S, r).length, 16 + 12);
});
test('fire alarm wiring keeps off power routes, and side by side parts are reported', () => {
  const S = plan([page()]), p = go(S, route()), f = route({ id: 'r2', name: 'FA', system: 'fire', method: 'emt', a: { page: 0, x: 100, y: 105 }, b: { page: 0, x: 900, y: 105 } }); f.options = [{ name: 'By hand', legs: [{ page: 0, pts: [{ x: 100, y: 105 }, { x: 900, y: 105 }] }] }]; S.routes.push(f); const c = R.clashes(S, f).find(q => q.kind === 'apart'); near(c.metres, 16, .01); f.options = R.alternatives(S, f); f.pick = 0; const after = R.clashes(S, f).find(q => q.kind === 'apart'); assert.ok(!after || after.metres < 2, 'it moves away'); assert.ok(R.material(S, f).rows.every(q => q.desc.startsWith('Fire alarm: '))); assert.ok(p);
});
test('two floors join at the riser of the same name, and the height is added once', () => {
  // 8 m to the riser, 3.2 m up, 8 m on, plus 1.1 m up from a 1.6 m panel and 1.1 m down to one.
  const a = page({ risers: [{ id: 'q', name: 'E1', x: 500, y: 100 }], floor: { level: 0 } }), b = page({ risers: [{ id: 'w', name: 'e1', x: 500, y: 100 }], floor: { level: 3.2 } }), S = plan([a, b]), r = go(S, route({ a: { page: 0, x: 100, y: 100, up: 1.6 }, b: { page: 1, x: 900, y: 100, up: 1.6 } })), q = R.measure(S, r); near(q.length, 8 + 3.2 + 8 + 2.2); assert.equal(q.bends, 4); assert.equal(q.floors, 1); assert.throws(() => R.alternatives(plan([a, page()]), route({ b: { page: 1, x: 9, y: 9 } })), /riser on both floors/);
  b.floor.level = null; const u = R.measure(S, r); assert.equal(u.length, null); assert.match(u.missing.join(), /height of page 2/);
});
test('without a scale there are corners and connectors but never a length', () => {
  const S = plan([page({ scale: null })]), r = go(S, route({ b: { page: 0, x: 900, y: 400 } })), m = R.material(S, r); assert.equal(m.measure.length, null); assert.equal(m.measure.total, null); assert.equal(m.measure.basis, 'sketch'); assert.ok(m.rows.length && m.rows.every(q => q.unit === 'each' && q.basis === 'sketch')); assert.ok(!m.rows.some(q => /lengths|couplings|straps|rod/i.test(q.desc)));
  const t = R.takeoff(S); assert.deepEqual(t.rows, []); assert.ok(t.sketch.length); assert.match(t.left[0], /sketch/);
});
test('a length measured on site replaces the drawing and says so', () => {
  const S = plan([page({ scale: null })]), r = go(S, route({ measured: 30.5 })), m = R.material(S, r); assert.equal(m.measure.basis, 'measured'); near(m.measure.length, 30.5); assert.equal(m.rows[0].basis, 'measured'); near(m.rows[0].qty, 33.6); assert.equal(row(m, '21 mm EMT couplings'), 9); S.pages[0].scale = .02; near(R.measure(S, r).length, 30.5);
});
test('EMT parts by hand: 16 m of 21 mm', () => {
  // 17.6 m with 10 % waste is 6 lengths of 3.05 m. 16 m is 6 pieces, so 5 couplings. Straps: (16 - 2) / 1.5 = 9.33, so 10 + 1.
  const S = plan([page()]), m = R.material(S, go(S, route({ wires: 3, wire: '12 AWG' }))); near(row(m, '21 mm EMT'), 17.6); assert.equal(row(m, '21 mm EMT, 3.05 m lengths'), 6); assert.equal(row(m, '21 mm EMT couplings'), 5); assert.equal(row(m, '21 mm EMT connectors'), 2); assert.equal(row(m, '21 mm EMT straps'), 11); near(row(m, 'Wire, 12 AWG, all conductors'), 54.8); assert.equal(m.rows.find(q => /straps/.test(q.desc)).basis, 'assumed');
});
test('conduits side by side: the outside one of each bend is longer, and a rack is counted', () => {
  // Two conduits 0.1 m apart around one corner of an 8 m by 6 m L: 14 m on the centreline, 13.9 and 14.1 m each.
  const S = plan([page()]), r = go(S, route({ count: 2, centres: .1, hang: 'rack', b: { page: 0, x: 500, y: 400 } })), q = R.measure(S, r); near(q.each[0] + q.each[1], 28); near(Math.abs(q.each[0] - q.each[1]), .2); const m = R.material(S, r); // 14 m: (14 - 2) / 1.5 = 8, so 9 racks, each 0.3 m of strut.
  assert.equal(row(m, 'Supports hung on two rods'), 9); near(row(m, 'Strut, cut to 300 mm'), 2.7); near(row(m, 'Threaded rod'), 9); assert.equal(row(m, 'Rod anchors'), 18); assert.equal(row(m, '21 mm EMT strut clamps'), 18); assert.equal(row(m, '21 mm EMT straps'), undefined);
});
test('a pull box goes in before the bends pass the limit, and at the longest length entered', () => {
  const S = plan([page()]), pts = [[100, 100], [200, 100], [200, 200], [300, 200], [300, 300], [400, 300], [400, 400]].map(([x, y]) => ({ x, y })), r = route({ hand: true, options: [{ name: 'By hand', legs: [{ page: 0, pts }] }] }); S.routes.push(r); let q = R.measure(S, r); assert.equal(q.bends, 5); assert.equal(q.pulls.length, 1); assert.equal(R.material(S, r).rows.find(z => z.desc === '21 mm EMT connectors').qty, 4); near(q.stretch.reduce((a, b) => a + b), 12);
  S.routeSet.quarters = 5; assert.equal(R.measure(S, r).pulls.length, 0); S.routeSet.pullMax = 5; q = R.measure(S, r); assert.equal(q.pulls.length, 2); assert.deepEqual(q.stretch.map(v => Math.round(v * 1000) / 1000), [5, 5, 2]);
});
test('a beam is crossed with an offset, and walls are counted', () => {
  const S = plan([page({ zones: [{ id: 'b', kind: 'beam', x: 480, y: 0, w: 20, h: 600 }, { id: 'w', kind: 'wall', x: 700, y: 0, w: 8, h: 600 }] })]), r = go(S, route()), q = R.measure(S, r); assert.equal(q.offsets, 1); assert.equal(q.walls, 1); assert.equal(R.material(S, r).rows.find(z => /offsets/.test(z.desc)).qty, 1);
});
test('BX and cable tray parts by hand', () => {
  const S = plan([page()]), b = R.material(S, go(S, route({ method: 'bx', count: 2 }))); near(row(b, 'BX (AC90) cable'), 36.6); assert.equal(row(b, 'BX connectors'), 4); assert.equal(row(b, 'Cable straps'), 24); // (16 - 0.6) / 1.5 = 10.27, so 12 for each cable
  const t = R.material(S, go(plan([page()]), route({ method: 'tray' })) && S.routes[0].method ? Object.assign(route({ method: 'tray' }), { options: S.routes[0].options }) : null); assert.equal(row(t, 'Cable tray sections, 3.05 m'), 6); assert.equal(row(t, 'Supports hung on two rods'), 12); near(row(t, 'Strut, cut to 500 mm'), 6); // (16 - 0.6) / 1.5 gives 11 bays
});
test('EMT support spacing is the same as the conduit support calculator', () => {
  const page = fs.readFileSync(path.join(root, 'calculators.html'), 'utf8'), rule = new Function(/function conduitSupportRule\(t,z\)\{.*?\n?\}(?=\nfunction|\r?\n)/.exec(page)[0] + ';return conduitSupportRule')(); for (const z of [16, 21, 27, 35, 41, 53, 63, 78, 91, 103]) assert.equal(R.spacing(String(z)), rule('EMT', z)[0]); assert.equal(R.SET.near, rule('EMT', 21)[1]);
});
test('only checked symbols get a box', () => {
  const t = { id: 't', name: 'Duplex', kind: 'receptacle' }, k = { id: 'm1', type: 't', x: 1, y: 1, w: 9, h: 9 }, S = plan([page({ marks: [k, E.confirmMark({ ...k, id: 'm2' }, t)] })]); S.types = [t]; assert.deepEqual(R.boxes(S), [{ desc: 'Boxes for receptacles', qty: 1, unit: 'each', basis: 'counted' }]);
});
const wired = () => { const types = [{ id: 'o', name: 'GFCI receptacle', kind: 'receptacle' }, { id: 'f', name: 'Smoke alarm', kind: 'fire' }], S = plan([page({ panel: { x: 100, y: 100 }, marks: [{ id: 'a', type: 'o', x: 595, y: 95, w: 10, h: 10 }, { id: 'b', type: 'o', x: 795, y: 95, w: 10, h: 10 }, { id: 'c', type: 'f', x: 300, y: 300, w: 10, h: 10 }], runs: [{ stops: ['a', 'b'] }] })]); S.types = types; S.set = { method: 'bx', ceiling: 2.7, slack: .3, straps: 1.5, endBx: .3, endEmt: 1, stick: 3.05, wires: 3, through: 'ceiling', up: { receptacle: .4, panel: 1.6 } }; return S; };
test('runs become circuits only after every symbol on them is checked', () => {
  const S = wired(); assert.throws(() => C.circuits(S, 0), /Check the 2 unreviewed/); S.pages[0].marks = S.pages[0].marks.map(k => k.type === 'o' ? E.confirmMark(k, S.types[0]) : k); const q = C.circuits(S, 0, 5000); assert.equal(q.circuits.length, 1); assert.deepEqual(q.circuits[0].devices.map(d => d.type), ['gfci', 'gfci']);
  // Panel to the first: 10 m across, 1.1 m up, 2.3 m down, 0.6 m slack. Then 4 m, 2.3 m up and down, 0.6 m.
  near(q.circuits[0].devices[0].lenM, 14); near(q.circuits[0].devices[1].lenM, 9.2); assert.ok(C.validCircuits(q, 5000)); assert.ok(!C.validCircuits(q, 5000 + 600000)); S.pages[0].marks[0].x += 3; assert.throws(() => C.circuits(S, 0), /unreviewed/, 'a moved symbol needs checking again');
  S.pages[0].marks = S.pages[0].marks.map(k => k.type === 'o' ? E.confirmMark(k, S.types[0]) : k); S.pages[0].scale = null; assert.equal(C.circuits(S, 0).circuits[0].devices[0].lenM, null); S.pages[0].runs[0].stops.push('c'); assert.throws(() => C.circuits(S, 0), /Fire alarm/);
});
test('the 3D view and the Revit file line floors up on the riser', () => {
  const a = page({ risers: [{ id: 'q', name: 'E1', x: 500, y: 100 }] }), b = page({ risers: [{ id: 'w', name: 'E1', x: 450, y: 80 }], floor: { level: 3.2 } }), S = plan([a, b]), r = go(S, route({ a: { page: 0, x: 100, y: 100, up: 1.6 }, b: { page: 1, x: 850, y: 80, up: 1.6 } })), Q = R.space(S); assert.equal(Q.real, true); near(Q.floors[1].x, 1); near(Q.floors[1].y, .4);
  const m = R.toRevit(S, new Date(0)).planModel; assert.equal(m.runs.length, 1); assert.deepEqual(m.runs[0].points, [[2, 2, 1.6], [2, 2, 2.7], [10, 2, 2.7], [10, 2, 5.9], [18, 2, 5.9], [18, 2, 4.8]]); near(m.runs[0].nominalMm, 19.05); assert.match(m.status, /Not a Revit model/);
  a.zones.push({ id: 'z', kind: 'keep', x: 200, y: 50, w: 50, h: 90 }); assert.throws(() => R.toRevit(S), /planned again/); a.zones = []; b.scale = null; assert.throws(() => R.toRevit(S), /scale of every page/); assert.equal(R.space(S).real, false); assert.ok(r);
});
test('trade sizes turn into the inch sizes Revit lists', () => { near(R.inch('16 (1/2 in)'), 12.7); near(R.inch('35 (1-1/4 in)'), 31.75); near(R.inch('103 (4 in)'), 101.6); assert.throws(() => R.inch(''), /size/); });
test('a wall photo is straightened to scale from one door', () => {
  // A made-up camera: the wall point (x, y) in metres lands here in the picture. The door is 0.9 by 2.1 m at the origin.
  const cam = (x, y) => { const z = 1 + .06 * x + .01 * y; return { x: (300 + 210 * x + 6 * y) / z, y: (200 + 12 * x + 205 * y) / z }; }, q = [cam(0, 0), cam(.9, 0), cam(.9, 2.1), cam(0, 2.1)], w = R.wallPlane(q, 1200, 900, .9, 2.1, D), h = D.homography(w.corners, w.size.w, w.size.h), at = (x, y) => { const z = h[6] * x + h[7] * y + 1; return { x: (h[0] * x + h[1] * y + h[2]) / z, y: (h[3] * x + h[4] * y + h[5]) / z }; };
  // Any two wall points must be the right distance apart in the straightened picture. Search for the pixel that shows each one.
  const find = p => { let u = w.size.w / 2, v = w.size.h / 2; for (let i = 0; i < 60; i++) { const a = at(u, v), b = at(u + 1, v), c = at(u, v + 1), j = [b.x - a.x, c.x - a.x, b.y - a.y, c.y - a.y], k = j[0] * j[3] - j[1] * j[2], dx = p.x - a.x, dy = p.y - a.y; u += (dx * j[3] - j[1] * dy) / k; v += (j[0] * dy - j[2] * dx) / k; } return { x: u, y: v }; }; const s = find(cam(1, .5)), t = find(cam(3, 1.5)); near(Math.hypot(s.x - t.x, s.y - t.y) * w.scale, Math.hypot(2, 1), .01); assert.throws(() => R.wallPlane([q[0], q[2], q[1], q[3]], 1200, 900, .9, 2.1, D), /order/);
});
test('the route files are the ones each app and the website keep for Tier 3', () => {
  const up = path.resolve(root, '../../../../..'), files = fs.readdirSync(root).filter(f => f.startsWith('plan-route')).sort(), named = p => [...new Set(fs.readFileSync(path.join(up, p), 'utf8').match(/plan-route[\w-]*\.js/g))].sort(); assert.equal(files.length, 6); assert.deepEqual(named('portal/src/main/java/com/example/remoteportal/web/PlanRouteFilesController.java'), files); assert.deepEqual(named('android-client/app/src/main/java/com/gfh/electricalworkbench/PlanRouteAccess.kt'), files); assert.doesNotMatch(fs.readFileSync(path.join(root, 'field-tools-sw.js'), 'utf8'), /plan-route/, 'a shared offline copy would skip the check');
});
module.exports = { route, page, plan };
test('two feeders side by side do not take the same space', () => {
  const S = plan([page()]), a = go(S, route()), b = go(S, route({ id: 'r2', name: 'Two', a: { page: 0, x: 100, y: 120 }, b: { page: 0, x: 900, y: 80 } })), over = R.chosen(b).legs[0].pts.slice(1).reduce((t, p, i) => { const q = R.chosen(b).legs[0].pts[i]; return t + (Math.abs(p.y - q.y) < .01 && Math.abs(p.y - 100) < 4 ? Math.abs(p.x - q.x) : 0); }, 0); assert.equal(over, 0); assert.deepEqual(R.clashes(S, b), []); assert.ok(a);
});
test('a riser kept for fire alarm carries nothing else', () => {
  const at = (fire, x) => ({ id: 'q' + x, name: fire ? 'FA1' : 'E1', fire, x, y: 100 }), a = page({ risers: [at(false, 200), at(true, 500)] }), b = page({ risers: [at(false, 200), at(true, 500)], floor: { level: 3 } }), S = plan([a, b]), ends = { a: { page: 0, x: 480, y: 100 }, b: { page: 1, x: 900, y: 100 } }; assert.ok(go(S, route(ends)).options.every(o => o.riser === 'E1'), 'even when it is the shorter way'); assert.ok(go(S, route({ ...ends, id: 'f', system: 'fire' })).options.every(o => o.riser === 'FA1')); a.risers.shift(); assert.throws(() => R.alternatives(S, route(ends)), /only riser these floors share is for fire alarm/);
});

/* Teck, heights and walkdowns. Worked by hand. */
test('Teck by hand: length follows the bend, supports and connectors', () => {
  // 3C 3/0 is 46.9 mm, so the inside bend is 7 x 46.9 = 328.3 mm and the middle of the cable turns at 351.75 mm. One corner saves 0.4292 x 0.35175 = 0.151 m.
  const S = plan([page()]), r = go(S, route({ method: 'teck', cable: '3/0 AWG', b: { page: 0, x: 500, y: 400 } })), q = R.measure(S, r); near(q.length, 14 - .15097, 1e-4); near(R.bendOf(r, R.setOf(S)), .3283); assert.equal(q.tight, 0);
  // 13.849 m, 0.3 m at each end, 10 % more: 15.894, so 15.9. Straps: (13.849 - 0.6) / 1.5 = 8.83, so 9 + 1.
  const m = R.material(S, r); near(row(m, 'Teck90 cable, 3C 3/0 AWG'), 15.9); assert.equal(row(m, 'Teck connectors for 46.9 mm cable'), 2); assert.equal(row(m, 'Teck straps'), 10); r.od = 50; assert.equal(row(R.material(S, r), 'Teck connectors for 50 mm cable'), 2);
  r.hang = 'rack'; assert.equal(row(R.material(S, r), 'Teck strut clamps'), 10);
});
test('Teck corners closer than two bends are reported, and nothing is taken off the length', () => {
  const S = plan([page()]), pts = [[100, 100], [500, 100], [500, 125], [900, 125]].map(([x, y]) => ({ x, y })), r = route({ method: 'teck', cable: '500 kcmil', hand: true, options: [{ name: 'By hand', legs: [{ page: 0, pts }] }] }); S.routes.push(r); // 0.5 m between corners; 67 mm needs 2 x 0.5025 m
  const h = R.clashes(S, r).find(q => q.kind === 'tight'); assert.equal(h.count, 1); near(h.radius, .469); near(R.measure(S, r).length, 16.5); assert.match(R.says(h, R.setOf(S)), /469 mm/); r.cable = '12 AWG'; assert.ok(!R.clashes(S, r).some(q => q.kind === 'tight'));
});
test('every Teck size is wider than the one before it', () => { const all = Object.values(R.TECK); assert.ok(all.every((v, i) => !i || v > all[i - 1])); });
const ducted = o => plan([page({ zones: [{ id: 'z', kind: 'hvac', x: 400, y: 0, w: 100, h: 600, ...o }] })]);
test('a duct with a known underside is passed under, dropped under, or blocks the way', () => {
  assert.throws(() => R.alternatives(ducted({}), route()), /no way through/, 'no height, no way under');
  // Run at 2.7 m. 21 mm conduit takes 11.55 mm above its middle, and 0.1 m is kept clear.
  let S = ducted({ low: 2.9 }), r = go(S, route()); near(R.measure(S, r).length, 16); assert.equal(R.measure(S, r).offsets, 0);
  // Underside at 2.5 m: the middle drops to 2.5 - 0.1 - 0.01155 = 2.388 m, down 0.312 and up 0.312.
  S = ducted({ low: 2.5 }); r = go(S, route()); let q = R.measure(S, r); near(q.length, 16.624, 1e-6); assert.equal(q.offsets, 2); assert.equal(q.bends, 0); assert.deepEqual(R.clashes(S, r).filter(c => c.level === 'bad'), []);
  // Underside at 1.9 m would mean 1.79 m, below the 2.1 m entered. Allowed only when that is lowered.
  S = ducted({ low: 1.9 }); assert.throws(() => R.alternatives(S, route()), /no way through/); r = route({ options: [{ name: 'By hand', legs: [{ page: 0, pts: [{ x: 100, y: 100 }, { x: 900, y: 100 }] }] }] }); S.routes = [r]; assert.match(R.says(R.clashes(S, r)[0], R.setOf(S)), /1\.79 m above the floor, lower than the 2\.1 m/); S.routeSet.least = 1.5; r = go(S, route()); q = R.measure(S, r); near(q.length, 16 + 2 * (2.7 - 1.788), 1e-6); assert.equal(q.bends, 4, 'a big drop is four square bends'); assert.equal(q.offsets, 0);
  // Over the top.
  S = ducted({ low: 1, high: 2.5 }); r = go(S, route()); near(R.measure(S, r).length, 16);
});
test('two ducts close together are one drop, and far apart are two', () => {
  const two = x => { const S = plan([page({ zones: [400, x].map((v, i) => ({ id: 'z' + i, kind: 'hvac', x: v, y: 0, w: 50, h: 600, low: 2.5 })) })]); return R.measure(S, go(S, route())); }; near(two(480).length, 16.624, 1e-6); assert.equal(two(480).offsets, 2); near(two(700).length, 17.248, 1e-6); assert.equal(two(700).offsets, 4);
});
test('a route has its own height, and it counts to the panel and in space', () => {
  const S = ducted({ low: 2.5 }), r = go(S, route({ up: 2.3, a: { page: 0, x: 100, y: 100, up: 1.6 } })); near(R.measure(S, r).length, 16.7); r.up = 2.7; assert.notEqual(r.key, R.basisKey(S, r)); go(S, r); near(R.measure(S, r).length, 16 + 1.1 + .624, 1e-6);
  const zs = R.space(S).lines[0].pts.map(p => Math.round(p[2] * 1000) / 1000); assert.deepEqual(zs, [1.6, 2.7, 2.7, 2.388, 2.388, 2.7, 2.7]); const m = R.toRevit(S).planModel; assert.equal(m.runs[0].points.length, 7);
});
test('changing a height makes the old route out of date', () => { const S = ducted({ low: 2.9 }), r = go(S, route()); S.pages[0].zones[0].low = 2.4; assert.notEqual(r.key, R.basisKey(S, r)); });
test('fire alarm wiring well above other wiring is apart from it', () => {
  const S = plan([page()]), p = go(S, route()), f = route({ id: 'f', system: 'fire', up: 3.2, options: [{ name: 'By hand', legs: [{ page: 0, pts: [{ x: 100, y: 100 }, { x: 900, y: 100 }] }] }] }); S.routes.push(f); assert.ok(!R.clashes(S, f).some(c => c.kind === 'apart')); f.up = 2.9; assert.ok(R.clashes(S, f).some(c => c.kind === 'apart')); assert.ok(p);
});
test('lengths are read the way people write them', () => {
  for (const [t, u, v] of [['3.2', 'm', 3.2], ['3,2 m', 'm', 3.2], ['320 cm', 'm', 3.2], ['3200mm', 'ft', 3.2], ['10', 'ft', 3.048], ["10'6\"", 'ft', 3.2004], ["10' 6 1/2\"", 'm', 3.2131], ['10 ft 6 in', 'm', 3.2004], ['10’ 6”', 'm', 3.2004], ['6"', 'm', .1524], ["10'", 'm', 3.048], ['1/2"', 'ft', .0127]]) near(R.lengthM(t, u), v, 1e-9);
  for (const t of ['', 'abc', '3 4', "10' 14\"", '-3', '3.2.1', '1/0"', '6 1/2']) assert.equal(R.lengthM(t, 'm'), null, t);
});
const leg = (turn, len, o) => ({ turn, len, how: 'laser', note: '', photos: [], ...o }), stroll = (legs, o) => ({ method: 'emt', size: '21 (3/4 in)', system: 'power', count: 1, legs, ...o });
test('a walkdown adds up, finds its end point and counts its bends', () => {
  // Up 1.1, ahead 6, right 8, down 1.5: 16.6 m and three bends. The end is 8 across, 6 along, 0.4 lower: 10.008 m away.
  const w = stroll([leg('up', 1.1), leg('ahead', 6), leg('right', 8), leg('down', 1.5)], { check: 10 }), z = R.walk(w); near(z.measure.length, 16.6); assert.equal(z.measure.bends, 3); assert.equal(z.measure.basis, 'measured'); near(z.line, Math.sqrt(100.16)); assert.equal(z.check.ok, true); assert.equal(z.rows[0].basis, 'measured'); near(z.rows[0].qty, 18.3);
  w.legs[2].turn = 'left'; near(R.walk(w).line, Math.sqrt(100.16)); w.check = 14; assert.equal(R.walk(w).check.ok, false);
});
test('straight on is one straight part, not a bend', () => { const z = R.walk(stroll([leg('ahead', 3), leg('ahead', 4), leg('left', 2)])); assert.equal(z.measure.bends, 1); near(z.measure.length, 9); });
test('one guessed part means the walkdown is not measured, and a missing one means no length', () => {
  const g = R.walk(stroll([leg('ahead', 3), leg('left', 4, { how: 'guess' })])); assert.equal(g.measure.basis, 'paced'); assert.ok(g.rows.every(q => q.basis !== 'measured')); const n = R.walk(stroll([leg('ahead', 3), leg('left', null)])); assert.equal(n.measure.length, null); assert.ok(n.rows.every(q => q.unit === 'each')); assert.equal(R.walk(stroll([])), null);
});
test('a run cannot double back on itself', () => { assert.throws(() => R.walk(stroll([leg('up', 1), leg('down', 1)])), /doubles back/); assert.ok(!R.nextTurns([leg('ahead', 1)]).includes('back')); assert.ok(R.nextTurns([leg('ahead', 1), leg('up', 1)]).includes('back')); });
test('a box where the run turns takes the place of the bend', () => {
  const z = R.walk(stroll([leg('ahead', 3, { box: true }), leg('left', 4)])); assert.equal(z.measure.bends, 0); assert.equal(row(z, 'Pull boxes'), 1); assert.equal(row(z, '21 mm EMT connectors'), 4); assert.deepEqual(z.measure.stretch.map(v => Math.round(v * 1000) / 1000), [3, 4]);
  const t = R.walk(stroll([leg('ahead', 3, { box: true }), leg('ahead', 4)], { method: 'teck', cable: '6 AWG' })); assert.equal(t.measure.bends, 0); near(t.measure.length, 7); assert.equal(row(t, 'Teck connectors for 28 mm cable'), 4); near(row(t, 'Teck90 cable, 3C 6 AWG'), 9.1); // (7 + 4 x 0.3) x 1.1 = 9.02
});
test('a walked Teck run is shortened at its bends', () => { const z = R.walk(stroll([leg('ahead', 5), leg('left', 5)], { method: 'teck', od: 50 })); near(z.measure.length, 10 - (2 - Math.PI / 2) * .375, 1e-6); });
test('a way around a duct keeps clear of it and has no drop', () => {
  const S = plan([page({ zones: [{ id: 'z', kind: 'hvac', x: 400, y: 60, w: 100, h: 500, low: 2.5 }] })]), r = go(S, route()), all = r.options.map((o, i) => R.measure(S, { ...r, pick: i })); assert.equal(all.length, 2); assert.deepEqual(all.map(q => [q.bends, q.offsets]).sort(), [[0, 2], [2, 0]]);
});
