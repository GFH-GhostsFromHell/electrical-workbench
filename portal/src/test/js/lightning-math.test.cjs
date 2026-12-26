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

// Real answers from the Natural Resources Canada lookup, shortened, captured 2026-12-25.
const answers = {
  "70 Collier Street, Barrie, ON L4M 1G7": ["nominatim|70, Collier Street, Downtown Barrie|Ontario|Place|44.3906|-79.6857|place", "locate|70 Collier Street, City Of Barrie, Ontario|Ontario|Street|44.3904|-79.6859|INTERPOLATED_POSITION", "locate|Barrie, Simcoe, Ontario (City)|Ontario|City|44.3767|-79.6788|LOCATION", "locate|Collier Lake, Manitoba (Lake)|Manitoba|Lake|59.9201|-98.1853|LOCATION", "locate|Collier Street & Mulcaster Street, City Of Barrie, Ontario|Ontario|Intersection|44.3905|-79.6855|LOCATION"],
  "123 King St W, Kincardine": ["locate|123 King Street, Municipality Of Kincardine, Ontario|Ontario|Street|44.2644|-81.546|x", "locate|West Johnston Lake, 123-5W, Manitoba (Lake)|Manitoba|Lake|59.732|-98.249|x", "locate|King City, York, Ontario (Unincorporated area)|Ontario|Unincorporated area|43.9286|-79.5192|x", "locate|King Street & Lois Street, Municipality Of Kincardine, Ontario|Ontario|Intersection|44.2739|-81.5384|x", "locate|123 Rue King Ouest, Sherbrooke, Quebec|Quebec|Street|45.4012|-71.8906|x", "locate|West Street, Municipality Of Kincardine, Ontario|Ontario|Street|44.1852|-81.6338|x"],
  "99999 Collier St Barrie": ["locate|Collier Street, City Of Barrie, Ontario|Ontario|Street|44.3905|-79.684|x", "locate|Collier Lake, Manitoba (Lake)|Manitoba|Lake|59.9201|-98.1853|x", "locate|Collier Street & Owen Street, City Of Barrie, Ontario|Ontario|Intersection|44.3904|-79.6878|x", "locate|Barrie, Simcoe, Ontario (City)|Ontario|City|44.3767|-79.6788|x"],
  "12 Nowhere Rd, Barrie": ["locate|Collier Lake, Manitoba (Lake)|Manitoba|Lake|59.9201|-98.1853|x", "locate|Barrie, Simcoe, Ontario (City)|Ontario|City|44.3767|-79.6788|x"],
  "Barrie": ["geonames|Barrie|Ontario|City|44.3712|-79.677|Simcoe", "geonames|Barrie Island|Ontario|Island|45.9291|-82.6523|Manitoulin", "geonames|Lac Barrie|Quebec|Lake|58.1726|-69.2776|Rivière-Koksoak; Nord-du-Québec", "geonames|Barrie Island|Ontario|Geographic Township|45.9297|-82.6397|Manitoulin", "geonames|Barrie Island|Ontario|Locality|45.9333|-82.6167|Manitoulin", "nominatim|Barrie, Central Ontario|Ontario|Boundary|44.3893|-79.6901|boundary", "locate|Barrie, Simcoe, Ontario (City)|Ontario|City|44.3767|-79.6788|x"],
  "Angus Ontario": ["nominatim|Angus, Essa, Simcoe County|Ontario|Place|44.3247|-79.8882|place", "nominatim|Angus, Unorganized North Algoma, Algoma District|Ontario||49.5288|-84.5631|water", "locate|East Angus, East Angus; Le Haut-Saint-François, Quebec (City)|Quebec|City|45.4815|-71.6604|x", "locate|Angus Lake, Nipissing, Ontario (Lake)|Ontario|Lake|46.8959|-79.7596|x"],
  "L4M 1G7": ["locate|L4M||PostalCode|44.4234|-79.6454|x", "fsa|L4M|Ontario|Postal Code|44.4843|-79.6748|x", "nominatim|Landings of Willow Creek golf Course, Highway 400, Springwater|Ontario|Leisure|44.4221|-79.6493|x", "geonames|Oro|Ontario|Geographic Township|44.5097|-79.5929|Simcoe"],
  "Montreal": ["geonames|Montréal-Nord|Quebec|Town|45.5088|-73.5541|Montréal; Montréal", "geonames|Montréal|Quebec|Town|45.5088|-73.5541|Montréal; Montréal", "geonames|Montréal|Quebec|Census Division|45.5|-73.6833|Montréal; Montréal", "geonames|Montreal Lake|Saskatchewan|Locality|54.0514|-105.7952|"],
  "St. Catharines": ["geonames|St. Catharines|Ontario|City|43.1654|-79.2533|Niagara", "locate|St. Catharines, Niagara, Ontario (City)|Ontario|City|43.2749|-79.2628|x", "locate|Saint Lawrence Drive, City Of St. Catharines, Ontario|Ontario|Street|43.1982|-79.209|x", "locate|Saint Anns Crescent, City Of St. Catharines, Ontario|Ontario|Street|43.1461|-79.205|x"],
  "Tiverton": ["geonames|Tiverton|Ontario|Community|44.2669|-81.5444|Bruce", "geonames|Tiverton|Nova Scotia|Village|44.3915|-66.2128|Digby", "geonames|Kincardine-Bruce-Tiverton|Ontario|Township Municipality|44.2333|-81.4833|", "nominatim|Tiverton, Kincardine, Bruce County|Ontario|Place|44.2676|-81.5434|place", "locate|Tiverton Bay, Winnipeg, Manitoba|Manitoba|Street|49.8071|-97.0975|x", "locate|041A05 TIVERTON||NTS|44.375|-81.75|x"],
  "zzzxqv": ["locate|Rapid City, 20,29-13-19-W, Manitoba (Town)|Manitoba|Town|50.1188|-100.0382|x", "locate|Star City, 12-45-17-W2, Saskatchewan (Town)|Saskatchewan|Town|52.8618|-104.3317|x"],
  "44.39,-79.69": ["locate|Rapid City, 20,29-13-19-W, Manitoba (Town)|Manitoba|Town|50.1188|-100.0382|x"],
  "191 king st, port elgin, ON": ["nominatim|King Street, Port Elgin, Saugeen Shores|Ontario|Highway|44.442|-81.397|x", "locate|191 Port Elgin Road, Neyaashiinigmiing, Ontario|Ontario|Street|44.879|-81.045|x", "locate|Elgin Street & King Street, City Of Port Colborne, Ontario|Ontario|Intersection|42.888|-79.252|x", "locate|St. Thomas, Elgin, Ontario (City)|Ontario|City|42.774|-81.182|x"],
  "concession 2, tiverton, ON": ["locate|2 Tiverton Bay, Winnipeg, Manitoba|Manitoba|Street|49.807|-97.096|x", "locate|Tiverton, Digby, Nova Scotia (Village)|Nova Scotia|Village|44.391|-66.213|x", "locate|Tiverton, Bruce, Ontario (Unincorporated area)|Ontario|Unincorporated area|44.267|-81.544|x", "locate|2 Tiverton Lane, Town Of Whitby, Ontario|Ontario|Street|43.9|-78.972|x"],
  "tottenham": ["geonames|Alliston, Beeton, Tecumseth and Tottenham|Ontario|Town|44.085|-79.766|", "geonames|Tottenham Conservation Area|Ontario|Conservation Area|44.02|-79.81|", "geonames|Tottenham|Ontario|Urban Community|44.023|-79.805|Simcoe", "geonames|Tottenham Range|British Columbia|Range|51.1|-126.967|"],
};
const found = q => M.places(answers[q].map(l => { const [key, name, province, category, lat, lng, tag] = l.split('|'); return { key, name, province: province || null, category, lat: +lat, lng: +lng, tag: tag ? [tag] : [] }; }), q);
test('a town or address finds the right place, and says when it is only close', () => {
  const first = (q, name, rough = '') => { const p = found(q); assert.equal(p[0].name, name, q); assert.equal(p[0].rough, rough, q); return p; };
  first('Barrie', 'Barrie, Simcoe, Ontario'); assert.equal(first('70 Collier Street, Barrie, ON L4M 1G7', '70 Collier Street, Downtown Barrie, Ontario').length, 1);
  first('99999 Collier St Barrie', 'Collier Street, City Of Barrie, Ontario', 'street'); first('191 king st, port elgin, ON', 'King Street, Port Elgin, Saugeen Shores, Ontario', 'street');
  first('12 Nowhere Rd, Barrie', 'Barrie, Simcoe, Ontario', 'town'); assert.equal(first('concession 2, tiverton, ON', 'Tiverton, Bruce, Ontario', 'town').length, 1); first('L4M 1G7', 'Postal area L4M, Ontario', 'postal');
  assert.equal(first('Angus Ontario', 'Angus, Essa, Simcoe County, Ontario').length, 1); first('Montreal', 'Montréal, Quebec'); assert.equal(first('St. Catharines', 'St. Catharines, Niagara, Ontario').length, 1); first('tottenham', 'Tottenham, Simcoe, Ontario');
  assert.deepEqual(first('Tiverton', 'Tiverton, Bruce, Ontario')[1].name, 'Tiverton, Digby, Nova Scotia', 'two towns with one name are both offered');
});
test('nonsense never becomes a site, though the lookup answers it with real towns', () => {
  assert.deepEqual(found('zzzxqv'), []); assert.deepEqual(found('44.39,-79.69'), [{ name: '44.39, -79.69', lat: 44.39, lon: -79.69, rough: '' }]);
  for (const bad of [null, {}, [null], [{}], [{ name: 'Barrie' }], [{ key: 'geonames', name: 'Barrie', category: 'City', lat: null, lng: null }], [{ key: 'geonames', name: 'Barrie', category: 'City', lat: 0, lng: 0 }]]) assert.deepEqual(M.places(bad, 'Barrie'), []);
});
test('only the words needed are sent to the lookup', () => {
  assert.equal(M.lookup('70 Collier St., Barrie, Ontario L4M 1G7, Canada'), '70 collier st., barrie, ON'); assert.equal(M.lookup('l4m 1g7'), 'L4M'); assert.equal(M.lookup('44.39,-79.69'), ''); assert.equal(M.lookup('B2B Road'), 'b2b road'); assert.ok(M.lookup('a'.repeat(300)).length <= 120);
});
test('suggestions are towns that start with the typed letters, and recent sites do not repeat', () => {
  const t = (name, province, category, lat, lng, tag = '') => ({ key: 'geonames', name, province, category, lat, lng, tag: [tag] }), rows = [t('Kincardine', 'New Brunswick', 'Dispersed Rural Community', 46.7, -67.7), t('Kincardine', 'Ontario', 'Community', 44.18, -81.64, 'Bruce'), t('Kincardine', 'Ontario', 'Geographic Township', 44.2, -81.6), t('Kincardine Creek', 'Ontario', 'Creek', 44.2, -81.6), t('New Kincardine', 'Ontario', 'Community', 44, -81)];
  assert.deepEqual(M.suggest(rows, 'Kinc').map(p => p.name), ['Kincardine, Bruce, Ontario', 'Kincardine, New Brunswick']); assert.deepEqual(M.suggest(null, 'kinc'), []); assert.deepEqual(M.suggest(rows, ''), []);
  assert.equal(M.hint('Owen S'), 'owen'); assert.equal(M.hint('St. Cath'), 'cath'); assert.equal(M.hint('70 Collier'), ''); assert.equal(M.hint('L4M'), ''); assert.equal(M.hint('Montré'), 'montre'); assert.equal(M.hint('ba'), '');
  let list = []; for (const [i, name] of ['a', 'b', 'c', 'd', 'e', 'f', 'b'].entries()) list = M.remember(list, { lat: 44 + i, lon: -80, name }); assert.deepEqual(list.map(s => s.name), ['b', 'f', 'e', 'd', 'c']); assert.equal(M.remember([null, { name: 'x' }, 5], { lat: 44, lon: -80, name: 'a' }).length, 1);
});
