'use strict';
// Distances were checked by hand: one degree of latitude is 111.2 km, one degree of longitude at 44.39 north is 79.5 km.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const M = require('../../main/resources/static/lightning-math.js'), site = { lat: 44.39, lon: -79.69 }, MIN = 60000, T = Date.UTC(2026, 6, 1, 19, 20), radius = 30;
function painted(places) { const n = M.PIXELS, a = new Uint8ClampedArray(n * n * 4), b = M.box(site); for (const [lat, lon, alpha = 255] of places) { const p = M.merc(lat, lon), x = Math.floor((p.x - b.x + b.half) / (2 * b.half) * n), y = Math.floor((b.y + b.half - p.y) / (2 * b.half) * n); a[(y * n + x) * 4 + 3] = alpha; } return a; }
const read = places => M.spots(painted(places), M.PIXELS, M.box(site), site);
// Nineteen frames, oldest first. at(i) gives the closest distance in that frame, null for none, undefined for not loaded.
const run = at => Array.from({ length: 19 }, (_, i) => { const d = at(i); return { t: T - (18 - i) * 10 * MIN, spots: d === undefined ? null : { list: [], nearest: d === null ? null : { km: d, lat: site.lat + .1, lon: site.lon } } }; });

test('map positions go there and back, and distances match hand values', () => {
  const p = M.merc(site.lat, site.lon), q = M.unmerc(p.x, p.y); assert.ok(Math.abs(q.lat - site.lat) < 1e-9 && Math.abs(q.lon - site.lon) < 1e-9);
  assert.ok(Math.abs(M.km(site, { lat: 45.39, lon: site.lon }) - 111.2) < .1); assert.ok(Math.abs(M.km(site, { lat: site.lat, lon: -78.69 }) - 79.5) < .1);
  assert.equal(M.direction(site, { lat: 45, lon: site.lon }), 'north'); assert.equal(M.direction(site, { lat: site.lat, lon: -80.5 }), 'west'); assert.equal(M.direction(site, { lat: 43.9, lon: -79 }), 'southeast');
});
test('lightning in a picture is found at the right distance and direction', () => {
  const r = read([[44.66, -79.69], [45.2, -80.5]]); assert.ok(Math.abs(r.nearest.km - 30.0) < 1, String(r.nearest.km)); assert.equal(M.direction(site, r.nearest), 'north'); assert.equal(r.list.length, 2);
  assert.equal(read([]).nearest, null); assert.equal(read([[44.5, -79.7, 10]]).nearest, null, 'a nearly clear pixel is not lightning');
  assert.throws(() => M.spots(new Uint8ClampedArray(4), M.PIXELS, M.box(site), site));
});
test('the time list is read, and anything unexpected is refused', () => {
  const xml = r => `<Layer><Dimension name="time" units="ISO8601" default="x" nearestValue="0">${r}</Dimension></Layer>`, t = M.times(xml('2026-07-01T16:20:00Z/2026-07-01T19:20:00Z/PT10M'));
  assert.equal(t.length, 19); assert.equal(t[18], T); assert.equal(t[18] - t[17], 10 * MIN);
  for (const bad of ['', '<html>down</html>', xml(''), xml('a/b/PT10M'), xml('2026-07-01T19:20:00Z/2026-07-01T16:20:00Z/PT10M'), xml('2026-07-01T16:20:00Z/2026-07-01T19:20:00Z/PT0M')]) assert.throws(() => M.times(bad), undefined, bad);
});
test('lightning inside the alarm distance in the last 30 minutes is near', () => {
  assert.equal(M.judge(run(i => i === 16 ? 30 : null), site, radius, T).level, 'near'); assert.equal(M.judge(run(i => i === 16 ? 30.1 : null), site, radius, T).level, 'away'); assert.equal(M.judge(run(i => i === 15 ? 5 : null), site, radius, T).level, 'none');
  assert.equal(M.judge(run(i => i === 18 ? undefined : 12), site, radius, T).level, 'near', 'a missing picture must not hide lightning already seen');
});
test('of equal distances the newest time is shown', () => assert.equal(M.judge(run(() => 12), site, radius, T).best.t, T));
test('missing or old pictures are never reported as no lightning', () => {
  for (const i of [16, 17, 18]) assert.equal(M.judge(run(k => k === i ? undefined : null), site, radius, T).level, 'unknown'); assert.equal(M.judge(run(i => i === 2 ? undefined : null), site, radius, T).level, 'none');
  assert.equal(M.judge([], site, radius, T).level, 'unknown'); assert.equal(M.judge(run(() => null), site, radius, T + 31 * MIN).reason, 'old'); assert.equal(M.judge(run(() => null), site, radius, T + 29 * MIN).level, 'none');
});
test('the trend compares 20 minutes with the 20 before', () => {
  const t = (a, b) => M.trend(run(i => i > 16 ? b : i > 14 ? a : null)); assert.equal(t(80, 60), 'closer'); assert.equal(t(60, 80), 'farther'); assert.equal(t(60, 57), 'steady'); assert.equal(t(null, 90), 'new'); assert.equal(t(60, null), ''); assert.equal(t(undefined, 60), '');
});
test('distances are rounded down, never up', () => { assert.equal(M.say(29.9), '29 km'); assert.equal(M.say(2.9), 'under 3 km'); assert.equal(M.thunder(30), 10); assert.throws(() => M.thunder(-1)); assert.throws(() => M.thunder(NaN)); });
test('every app carries the page', () => {
  const root = path.resolve(__dirname, '../../../..'), get = f => fs.readFileSync(path.join(root, f), 'utf8');
  for (const f of ['lightning.html', 'lightning.js', 'lightning-math.js']) { assert.ok(get('android-client/app/build.gradle.kts').includes(`"${f}"`)); assert.ok(get('windows-client-preview/PreviewPolicy.cs').includes(`"${f}"`)); assert.ok(get('portal/src/main/resources/static/field-tools-sw.js').includes(`'/${f}'`)); }
  assert.ok(get('ios-client/ElectricalWorkbench/NativeSafetyWorkspaceView.swift').includes('"/lightning.html?timer=app"')); assert.match(get('ios-client/ElectricalWorkbench/PortalBrowser.swift'), /components\.query = /);
});
