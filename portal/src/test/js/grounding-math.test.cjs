'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const M = require(path.join(__dirname, '../../main/resources/static/grounding-math.js')), power = require(path.join(__dirname, '../../main/resources/static/power-design.js'));
const near = (a, b, percent) => assert.ok(Math.abs(a - b) <= Math.abs(b) * percent / 100, `${a} is not within ${percent}% of ${b}`);
// IEEE Std 80 Annex B sample grid: 70 m x 70 m, 7 m spacing, 0.5 m deep, 10 mm conductor, 400 ohm-m, 1908 A.
const sample = { length: 70, width: 70, spacing: 7, depth: .5, diameter: .01, rods: 0, rodLength: 0, rho: 400, current: 1908 };

test('grid without rods matches the published IEEE 80 answers', () => {
  const g = M.grid(sample);
  assert.equal(g.conductor, 1540); near(g.resistance, 2.78, .3); near(g.rise, 5304, .3); near(g.touch, 1002.1, .3); near(g.Km, .89, .5); near(g.Ki, 2.272, .1); assert.deepEqual(g.limits, []);
});
test('grid with 20 rods matches the published IEEE 80 answers', () => {
  const g = M.grid({ ...sample, rods: 20, rodLength: 7.5 });
  near(g.resistance, 2.75, .3); near(g.touch, 747.4, .4); near(g.step, 548.9, .3);
});
test('tolerable voltages match the published IEEE 80 answers', () => {
  const t = M.tolerable({ rho: 400, surfaceRho: 2500, surfaceDepth: .102, time: .5, weight: 70 });
  near(t.touch, 838.2, .4); near(t.step, 2686.6, .4);
  const bare = M.tolerable({ rho: 100, surfaceRho: 3000, surfaceDepth: 0, time: .5, weight: 50 }); assert.equal(bare.cs, 1); near(bare.touch, 1150 * .116 / Math.sqrt(.5), .001);
  assert.ok(M.tolerable({ rho: 100, surfaceRho: 3000, surfaceDepth: .15, time: .5, weight: 50 }).touch > bare.touch);
});
test('fault conductor size agrees with an independent copper check', () => {
  // KME busbar data: 115 A·√s/mm² from 70 °C to 160 °C, tested here through the same equation at 250 °C and 1084 °C limits.
  near(M.faultConductor(1, 1, 'weld').mm2, 7.06 * .5067, .3); near(M.faultConductor(1, 1, 'bolt').mm2, 11.78 * .5067, .6);
  assert.equal(M.faultConductor(10, .5, 'bolt').size.id, '1'); assert.equal(M.faultConductor(500, 3, 'bolt').size, null);
});
test('a closer spacing is suggested only when it really works', () => {
  const g = { ...sample, rods: 20, rodLength: 7.5, current: 2600 }, limit = M.tolerable({ rho: 400, surfaceRho: 2500, surfaceDepth: .102, time: .5, weight: 70 });
  assert.ok(M.grid(g).touch > limit.touch); const s = M.spacingThatWorks(g, limit); assert.ok(s && s.spacing < 7); assert.ok(M.grid({ ...g, spacing: s.spacing }).touch <= limit.touch); assert.ok(M.grid({ ...g, spacing: s.spacing + .5 }).touch > limit.touch);
  assert.equal(M.spacingThatWorks({ ...g, current: 60000 }, limit), null);
});
test('uneven grids use whole meshes no wider than entered, and out-of-range designs are named', () => {
  const g = M.grid({ ...sample, length: 30, width: 20, spacing: 7 }); assert.equal(g.nx, 5); assert.equal(g.ny, 3); assert.ok(g.dx <= 7 && g.dy <= 7); assert.equal(g.conductor, 30 * 4 + 20 * 6);
  assert.ok(M.grid({ ...sample, spacing: 2 }).limits.length); assert.ok(M.grid({ ...sample, depth: .1 }).limits.length);
  for (const bad of [{ length: 0 }, { rho: NaN }, { spacing: 80 }, { rods: 1.5 }, { current: -1 }]) assert.throws(() => M.grid({ ...sample, ...bad }));
});
test('fence bonds: corners, both gate posts, and nothing further apart than entered', () => {
  const f = M.fence({ length: 30, width: 20, interval: 12, strands: 3, gates: [{ side: 0, width: 5, leaves: 2, outward: true }] });
  // Front 30 m with a 5 m gate leaves two 12.5 m runs: one bond in each. Back 30 m: two. Each 20 m end: one.
  assert.equal(f.corners, 4); assert.equal(f.gatePosts, 2); assert.equal(f.between, 2 + 2 + 1 + 1); assert.equal(f.taps, 12); assert.equal(f.braids, 2); assert.deepEqual(f.past, [3.5, 1, 1, 1]); assert.equal(f.joints, 7); assert.ok(f.widest <= 12);
  assert.equal(M.fence({ length: 12, width: 12, interval: 12, strands: 0, gates: [] }).between, 0); assert.equal(M.fence({ length: 12.1, width: 12, interval: 12, strands: 0, gates: [] }).between, 2);
  assert.deepEqual(M.fence({ length: 20, width: 20, interval: 12, strands: 3, gates: [{ side: 0, width: 4, leaves: 1, outward: false }] }).past, [1, 1, 1, 1]);
  assert.throws(() => M.fence({ length: 4, width: 20, interval: 12, strands: 3, gates: [{ side: 0, width: 5, leaves: 1 }] }));
});
test('equipment connections and counts', () => {
  assert.equal(M.equipment('tank').item.min, '2/0'); assert.equal(M.equipment('cable').item.min, '4'); assert.equal(M.equipment('meter').item.min, '10');
  assert.equal(M.equipment('column', null, 6).places, 6); assert.equal(M.equipment('building', 10).places, 2); assert.equal(M.equipment('building', 48).places, 4); assert.equal(M.equipment('building', 48.5).places, 5); assert.equal(M.equipment('water', 24).places, 3); assert.throws(() => M.equipment('water', 0)); assert.throws(() => M.equipment('column', null, 0));
});
test('the Table 16 current is the same as the existing bonding worksheet', () => {
  for (const a of [['jumper', 200, 0, 1], ['service', 0, 255, 1], ['downstream', 400, 0, 2], ['upsized', 60, 85, 1]]) assert.equal(M.bondingBasis(...a).amps, power.bondingBasis(...a).amps);
  assert.throws(() => M.bondingBasis('service', 100, 100, 2)); assert.throws(() => M.bondingBasis('downstream', 0, 0, 1));
});
test('sizes compare by area and rods share the soil', () => {
  assert.ok(M.atLeast('2/0', '2/0')); assert.ok(!M.atLeast('1/0', '2/0')); assert.ok(M.atLeast('250', '4/0')); assert.ok(!M.atLeast('8', '6')); assert.ok(M.SIZES.every((s, i, a) => !i || s.mm2 > a[i - 1].mm2)); assert.equal(M.groundingMinimum('cu'), '6'); assert.equal(M.groundingMinimum('al'), '4');
  const r = M.rodResistance(100, 3, .016, 2, 3); near(r.one, 100 / (2 * Math.PI * 3) * (Math.log(1500) - 1), .001); assert.ok(r.all > r.one / 2 && r.all < r.one);
  // Dwight's published series for two rods, spacing longer than the rod.
  const L = 3, s = 6, a = .008, dwight = 100 / (4 * Math.PI * L) * (Math.log(4 * L / a) - 1) + 100 / (4 * Math.PI * s) * (1 - L * L / (3 * s * s) + 2 * L ** 4 / (5 * s ** 4)); near(M.rodResistance(100, L, 2 * a, 2, s).all, dwight, .5);
  near(M.secondaryAmps(75, 208, 3), 208.2, .1); near(M.secondaryAmps(25, 240, 1), 104.17, .1);
});
test('rods go on the corners first, then fill the longest gaps', () => {
  assert.deepEqual(M.perimeterRods(5, 4, 2), [[0, 0], [5, 4]]); assert.equal(M.perimeterRods(5, 4, 4).length, 4);
  const six = M.perimeterRods(10, 4, 6); assert.equal(six.length, 6); assert.deepEqual(six.slice(4), [[5, 0], [5, 4]]); assert.equal(new Set(M.perimeterRods(30, 20, 37).map(String)).size, 37);
});
test('feet-to-metres rounding never adds a conductor or a bond', () => {
  const ft = m => Number((m / .3048).toPrecision(5)) * .3048;
  assert.equal(M.grid({ ...sample, length: ft(30), width: ft(20), spacing: ft(5) }).nx, 6); assert.equal(M.fence({ length: ft(24), width: ft(12), interval: ft(12), strands: 3, gates: [] }).between, 2); assert.equal(M.equipment('building', ft(48)).places, 4);
});
