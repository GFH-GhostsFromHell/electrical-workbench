/* Lightning tracker page. Arithmetic and wording rules are in lightning-math.js, limits in docs/LIGHTNING_TRACKER.md.
   Pictures come straight from the two government map services, or through the Windows app, which fetches them itself. */
(function () {
  'use strict';
  const M = window.EWBLightningMath, $ = id => document.getElementById(id), ls = window.localStorage, MIN = M.MIN;
  const windowsApp = location.hostname === 'ewb-preview.invalid', params = new URLSearchParams(location.search);
  const packaged = location.protocol === 'file:' || /(^|\.)appassets\.androidplatform\.net$/.test(location.hostname) || /ElectricalWorkbenchApp\/Android/.test(navigator.userAgent);
  const appTimer = params.get('timer') === 'app';
  const TOWNS = { Toronto: [43.65, -79.38], Ottawa: [45.42, -75.70], Hamilton: [43.26, -79.87], London: [42.98, -81.25], Barrie: [44.39, -79.69], Orillia: [44.61, -79.42], Midland: [44.75, -79.88], Collingwood: [44.50, -80.22], 'Owen Sound': [44.57, -80.94], Kincardine: [44.18, -81.64], Peterborough: [44.31, -78.32], Lindsay: [44.35, -78.74], Oshawa: [43.90, -78.86], Belleville: [44.16, -77.38], Kingston: [44.23, -76.49], Cornwall: [45.02, -74.73], Pembroke: [45.82, -77.11], Huntsville: [45.33, -79.22], Bracebridge: [45.04, -79.31], 'Parry Sound': [45.35, -80.03], 'North Bay': [46.31, -79.46], Sudbury: [46.49, -81.00], Timmins: [48.48, -81.33], 'Sault Ste. Marie': [46.52, -84.35], 'Thunder Bay': [48.38, -89.25], Kenora: [49.77, -94.49], Windsor: [42.31, -83.04], Sarnia: [42.97, -82.40], Kitchener: [43.45, -80.49], Guelph: [43.54, -80.25], Brantford: [43.14, -80.26], 'St. Catharines': [43.16, -79.24], Mississauga: [43.59, -79.64], Brampton: [43.73, -79.76], Newmarket: [44.06, -79.46], Montreal: [45.50, -73.57], 'Quebec City': [46.81, -71.21], Gatineau: [45.48, -75.70], Winnipeg: [49.90, -97.14], Regina: [50.45, -104.62], Saskatoon: [52.13, -106.67], Calgary: [51.05, -114.07], Edmonton: [53.55, -113.49], 'Fort McMurray': [56.73, -111.38], Vancouver: [49.28, -123.12], Kelowna: [49.89, -119.50], Halifax: [44.65, -63.57], Moncton: [46.09, -64.77], Fredericton: [45.96, -66.64], Charlottetown: [46.24, -63.13], "St. John's": [47.56, -52.71] };

  /* ---- pictures ---- */
  const WMS = 'https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0', LAYER = { lightning: ['Lightning_2.5km_Density', 'Lightning'], radar: ['RADAR_1KM_RRAI', 'Radar-Rain'], clouds: ['GOES-East_1km_DayVis-NightIR', ''] };
  const BASE = 'https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/', NAMES = { map: 'CBMT_CBCT_GEOM_3857', names: 'CBMT_TXT_3857' }, SPACE = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/';
  const url = windowsApp ? {
    times: k => '/api/desktop/weather-times/' + k,
    frame: (k, t, b) => `/api/desktop/weather/${k}/${M.stamp(t).replace(/\D/g, '').slice(0, 12)}/${b.x}/${b.y}/${b.half}`,
    tile: (k, z, x, y) => `/api/desktop/base-map/${k}/${z}/${y}/${x}`,
    place: q => '/api/desktop/find-place?q=' + encodeURIComponent(q),
    town: q => '/api/desktop/find-town?q=' + encodeURIComponent(q)
  } : {
    times: k => `${WMS}&REQUEST=GetCapabilities&LAYER=${LAYER[k][0]}`,
    frame: (k, t, b) => `${WMS}&REQUEST=GetMap&LAYERS=${LAYER[k][0]}&STYLES=${LAYER[k][1]}&CRS=EPSG:3857&BBOX=${b.x - b.half},${b.y - b.half},${b.x + b.half},${b.y + b.half}&WIDTH=${M.PIXELS}&HEIGHT=${M.PIXELS}&FORMAT=image/png&TRANSPARENT=TRUE&TIME=${M.stamp(t)}`,
    tile: (k, z, x, y) => k === 'satellite' ? `${SPACE}${z}/${y}/${x}.jpg` : `${BASE}${NAMES[k]}/MapServer/tile/${z}/${y}/${x}`,
    place: q => 'https://geolocator.api.geo.ca/?lang=en&keys=geonames,nominatim,locate,fsa&q=' + encodeURIComponent(q),
    town: q => 'https://geolocator.api.geo.ca/?lang=en&keys=geonames&q=' + encodeURIComponent(q + '*')
  };
  async function get(address, as) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
    try { const r = await fetch(address, { signal: stop.signal, credentials: windowsApp ? 'same-origin' : 'omit', cache: 'no-store' }); if (!r.ok) throw Error('HTTP ' + r.status); return as === 'text' ? await r.text() : await r.blob(); } finally { clearTimeout(timer); }
  }
  function picture(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error('No picture')); i.src = src; }); }
  async function fetched(address) {
    // The weather service sends its errors as text with a good status, so only a real picture counts.
    const b = await get(address); if (!/^image\//.test(b.type)) throw Error('No picture'); const u = URL.createObjectURL(b); try { return await picture(u); } finally { URL.revokeObjectURL(u); }
  }
  const reader = document.createElement('canvas'); reader.width = reader.height = M.PIXELS; const readerInk = reader.getContext('2d', { willReadFrequently: true });

  /* ---- state ---- */
  const SITE = 'ewb.lightning.site.v1', KEY = 'ewb.records.v1.stormStandDowns', ACCOUNT = 'ewb.lightning.account.v1';
  let site = null, radius = 30, view = { ...M.merc(44.6, -79.6), res: 1100 }, frames = [], sky = { radar: { times: [], pics: new Map() }, clouds: { times: [], pics: new Map() } }, look = { satellite: true, radar: true, clouds: false }, shown = -1, follow = true, playing = 0, loading = false, again = false, trouble = '', alarmOn = false, alarmed = 0, blind = false, sound = null, awake = null;
  try { const p = JSON.parse(ls.getItem(SITE) || 'null'); if (p && M.validSite(p)) { site = { lat: p.lat, lon: p.lon, name: String(p.name || '') }; if (p.radius > 0 && [...$('radius').options].some(o => Number(o.value) === p.radius)) radius = p.radius; } } catch (e) { /* storage is off */ }
  const LOOK = 'ewb.lightning.view.v1'; try { const v = JSON.parse(ls.getItem(LOOK) || 'null'); if (v) for (const k of Object.keys(look)) if (typeof v[k] === 'boolean') look[k] = v[k]; } catch (e) { /* storage is off */ }
  const keep = () => { try { ls.setItem(SITE, JSON.stringify({ ...site, radius })); } catch (e) { /* works without it */ } };
  const clock = t => new Date(t).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', hour12: false }), say = text => { $('say').textContent = text; };

  /* ---- map ---- */
  const map = $('map'), ink = map.getContext('2d'), tiles = new Map(); let queued = false;
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
  const W = () => map.clientWidth, H = () => map.clientHeight, sx = x => W() / 2 + (x - view.x) / view.res, sy = y => mid - (y - view.y) / view.res;
  // The middle of the open map. On a phone the panels cover the top and bottom, so the site sits between them.
  let mid = 0; const open = () => W() < 700 ? [$('hud').offsetTop + $('hud').offsetHeight, $('deck').offsetTop] : [0, H()], centre = () => { const [a, b] = open(); mid = b - a > 120 ? (a + b) / 2 : H() / 2; };
  function tile(k, z, x, y) {
    const id = k + z + '/' + y + '/' + x; let t = tiles.get(id); if (t) return t.img; t = { img: null }; tiles.set(id, t);
    if (tiles.size > 500) for (const old of [...tiles.keys()].slice(0, 150)) tiles.delete(old);
    (windowsApp ? fetched : picture)(url.tile(k, z, x, y)).then(i => { t.img = i; draw(); }, () => setTimeout(() => tiles.delete(id), 30000)); return null;
  }
  function layer(k) {
    const world = 20037508.342787, z = Math.max(3, Math.min(14, Math.round(Math.log2(156543.03392804 / view.res)))), n = 2 ** z, size = 2 * world / n;
    const x0 = Math.floor((view.x - W() / 2 * view.res + world) / size), x1 = Math.floor((view.x + W() / 2 * view.res + world) / size), y0 = Math.floor((world - view.y - mid * view.res) / size), y1 = Math.floor((world - view.y + (H() - mid) * view.res) / size);
    for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) { const i = tile(k, z, x, y); if (i) ink.drawImage(i, sx(x * size - world), sy(world - y * size), size / view.res + .5, size / view.res + .5); }
  }
  // Soft glowing marks, drawn once and stamped many times. The newest are bolts, so age does not depend on colour alone.
  const AGES = [[10, 30, '#ffe45c', '#fff7c2', true], [30, 22, '#ff9a2e', '#ffd9a6'], [60, 17, '#ff4a3d', '#ffc0ba'], [181, 13, '#b58ae0', '#e5d3fa']];
  for (const a of AGES) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), n = 96, m = n / 2; c.width = c.height = n; const glow = g.createRadialGradient(m, m, 4, m, m, m); glow.addColorStop(0, a[2] + 'e6'); glow.addColorStop(.35, a[2] + '66'); glow.addColorStop(1, a[2] + '00'); g.fillStyle = glow; g.fillRect(0, 0, n, n);
    g.lineJoin = 'round'; g.strokeStyle = '#14202e'; g.fillStyle = a[4] ? a[2] : a[3]; g.beginPath(); if (a[4]) { [[54, 20], [32, 52], [46, 52], [40, 78], [66, 42], [51, 42]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.lineWidth = 8; } else { g.arc(m, m, 15, 0, 7); g.lineWidth = 6; } g.stroke(); g.fill(); a.push(c);
  }
  function pill(text, x, y, back, front) { ink.font = '700 13px system-ui,sans-serif'; const w = ink.measureText(text).width + 16; x = Math.max(4, Math.min(W() - w - 4, x - w / 2)); ink.fillStyle = back; ink.beginPath(); if (ink.roundRect) ink.roundRect(x, y - 12, w, 24, 12); else ink.rect(x, y - 12, w, 24); ink.fill(); ink.fillStyle = front; ink.textBaseline = 'middle'; ink.fillText(text, x + 8, y + 1); }
  function paint() {
    const dpr = Math.min(2, window.devicePixelRatio || 1); if (map.width !== Math.round(W() * dpr) || map.height !== Math.round(H() * dpr)) { map.width = Math.round(W() * dpr); map.height = Math.round(H() * dpr); }
    if (!mid || !fingers.size && !$('places').children.length) centre(); ink.setTransform(dpr, 0, 0, dpr, 0, 0); ink.fillStyle = look.satellite ? '#0d1b2a' : '#dfe8ee'; ink.fillRect(0, 0, W(), H()); layer(look.satellite ? 'satellite' : 'map');
    // The satellite mosaic is dark. This lifts it without the filter option, which older iPhones do not have.
    if (look.satellite) { ink.globalCompositeOperation = 'color-dodge'; ink.fillStyle = '#5a5a5a'; ink.fillRect(0, 0, W(), H()); ink.globalCompositeOperation = 'source-over'; }
    const at = frames[shown] && frames[shown].t, over = (k, limit, alpha) => { const i = look[k] && site && at && weather(k, at, limit), b = i && M.box(site); if (!i) return; ink.globalAlpha = alpha; ink.drawImage(i, sx(b.x - b.half), sy(b.y + b.half), 2 * b.half / view.res, 2 * b.half / view.res); ink.globalAlpha = 1; };
    over('clouds', 45, .85); over('radar', 12, look.satellite ? .72 : .55); layer('names'); const latest = shown === frames.length - 1; let ping = null;
    if (site) {
      const c = M.merc(site.lat, site.lon), x = sx(c.x), y = sy(c.y), r = M.stretch(site.lat, radius) / view.res;
      ink.fillStyle = 'rgba(255,90,77,.1)'; ink.beginPath(); ink.arc(x, y, r, 0, 7); ink.fill(); ink.lineWidth = 5; ink.strokeStyle = 'rgba(10,20,32,.55)'; ink.stroke(); ink.lineWidth = 2.5; ink.strokeStyle = '#ff7468'; ink.setLineDash([10, 7]); ink.stroke(); ink.setLineDash([]);
      // Oldest first, so the newest lightning is on top.
      if (at) for (const f of frames) { const age = (at - f.t) / MIN; if (age < 0 || !f.spots) continue; const a = AGES.find(z => age < z[0]) || AGES[3], size = a[1], mark = a[a.length - 1]; for (const s of f.spots.list) { const px = sx(s.x), py = sy(s.y); if (px < -20 || py < -20 || px > W() + 20 || py > H() + 20) continue; ink.drawImage(mark, px - size / 2, py - size / 2, size, size); } }
      const near = latest && frames.slice(-3).filter(f => f.spots && f.spots.nearest).sort((a, b) => a.spots.nearest.km - b.spots.nearest.km || b.t - a.t)[0];
      if (near) { const n = near.spots.nearest, q = M.merc(n.lat, n.lon), nx = sx(q.x), ny = sy(q.y); ping = [nx, ny]; for (const [w, s] of [[5, 'rgba(10,20,32,.6)'], [2.5, '#ffe45c']]) { ink.lineWidth = w; ink.strokeStyle = s; ink.beginPath(); ink.moveTo(x, y); ink.lineTo(nx, ny); ink.stroke(); } if (Math.hypot(nx - x, ny - y) > 70) pill(M.say(n.km), (x + nx) / 2, (y + ny) / 2, '#ffe45c', '#14202e'); }
      pill('Alarm ' + radius + ' km', x, y + r, 'rgba(66,10,12,.92)', '#fff');
      ink.shadowColor = 'rgba(0,0,0,.5)'; ink.shadowBlur = 8; ink.fillStyle = '#fff'; ink.beginPath(); ink.arc(x, y, 11, 0, 7); ink.fill(); ink.shadowBlur = 0; ink.fillStyle = '#1688d4'; ink.beginPath(); ink.arc(x, y, 7.5, 0, 7); ink.fill();
    }
    $('ping').hidden = !ping; if (ping) $('ping').style.transform = `translate(${ping[0]}px,${ping[1]}px)`;
    const c = site && M.merc(site.lat, site.lon), moved = !c || Math.hypot(c.x - view.x, c.y - view.y) > 12 * view.res; $('here').hidden = !moved;
    if (moved) { const x = W() / 2, y = mid; for (const [w, s] of [[5, '#fff'], [2, '#14283e']]) { ink.lineWidth = w; ink.strokeStyle = s; ink.beginPath(); ink.moveTo(x - 13, y); ink.lineTo(x + 13, y); ink.moveTo(x, y - 13); ink.lineTo(x, y + 13); ink.stroke(); } }
    $('mapMsg').textContent = at ? (latest ? 'Latest ' : 'Earlier ') + clock(at) : '–';
  }
  // The rain or cloud picture for a time, fetched once. Clouds arrive as a solid grey picture: dark becomes clear, bright becomes white.
  function weather(k, at, limit) {
    const mine = sky[k], t = mine.times.filter(x => x <= at).pop(); if (!t || at - t > limit * MIN) return null; const got = mine.pics.get(t); if (got !== undefined) return got; mine.pics.set(t, null);
    fetched(url.frame(k, t, M.box(site))).then(i => { mine.pics.set(t, k === 'clouds' ? clear(i) : i); if (mine === sky[k]) draw(); }, () => {}); return null;
  }
  function clear(i) {
    const c = document.createElement('canvas'), n = M.PIXELS; c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, n, n); const p = g.getImageData(0, 0, n, n), d = p.data;
    for (let q = 0; q < d.length; q += 4) { const v = (d[q] + d[q + 1] + d[q + 2]) / 3; d[q + 3] = d[q + 3] < 32 ? 0 : Math.max(0, Math.min(205, (v - 120) * 1.8)); d[q] = d[q + 1] = d[q + 2] = 246; } g.putImageData(p, 0, 0); return c;
  }
  const clampView = () => { view.res = Math.max(25, Math.min(3200, view.res)); const a = M.merc(41, -142), b = M.merc(72, -52); view.x = Math.max(a.x, Math.min(b.x, view.x)); view.y = Math.max(a.y, Math.min(b.y, view.y)); draw(); };
  const zoom = f => { view.res *= f; clampView(); };
  function goHome() { if (!site) return; const c = M.merc(site.lat, site.lon); view = { ...c, res: M.stretch(site.lat, Math.max(45, radius * (W() < 700 ? 1.3 : 1.6))) / Math.max(90, Math.min(W(), W() < 700 ? open()[1] - open()[0] : H() - 230) / 2) }; clampView(); }
  const fingers = new Map(); let pinch = 0;
  map.addEventListener('pointerdown', e => { map.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  map.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId); if (!was) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 1) { view.x -= (e.clientX - was[0]) * view.res; view.y += (e.clientY - was[1]) * view.res; clampView(); return; }
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && d) zoom(pinch / d); pinch = d;
  });
  for (const n of ['pointerup', 'pointercancel']) map.addEventListener(n, e => { fingers.delete(e.pointerId); pinch = 0; });
  map.addEventListener('keydown', e => { const step = 60 * view.res, go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (go) { view.x += go[0] * step; view.y += go[1] * step; clampView(); } else if (e.key === '+' || e.key === '=') zoom(.67); else if (e.key === '-') zoom(1.5); else return; e.preventDefault(); });
  $('in').addEventListener('click', () => zoom(.6)); $('out').addEventListener('click', () => zoom(1 / .6)); $('home').addEventListener('click', goHome); new ResizeObserver(draw).observe(map);

  /* ---- loading ---- */
  // Rain and clouds: only what is switched on. The map works without them.
  async function extras() { for (const k of ['radar', 'clouds']) if (look[k] && site) { const mine = sky[k]; try { const t = M.times(await get(url.times(k), 'text')); mine.times = t; for (const old of mine.pics.keys()) if (old < t[0]) mine.pics.delete(old); draw(); } catch (e) { /* no picture */ } } }
  async function load() {
    if (!site) return; if (loading) { again = true; return; } loading = true; $('refresh').disabled = true; const mine = site, area = M.box(site); trouble = '';
    try {
      const list = M.times(await get(url.times('lightning'), 'text')); if (mine !== site) return;
      const had = new Map(frames.filter(f => f.spots).map(f => [f.t, f])); frames = list.map(t => had.get(t) || { t, spots: null, wait: true });
      if (follow || shown < 0) shown = frames.length - 1; else shown = Math.min(shown, frames.length - 1); report();
      // Newest first: that is what the person needs.
      const todo = frames.filter(f => !f.spots).reverse(), one = async f => { try { const i = await fetched(url.frame('lightning', f.t, area)); if (mine !== site) return; readerInk.clearRect(0, 0, M.PIXELS, M.PIXELS); readerInk.drawImage(i, 0, 0, M.PIXELS, M.PIXELS); f.spots = M.spots(readerInk.getImageData(0, 0, M.PIXELS, M.PIXELS).data, M.PIXELS, area, mine); } catch (e) { /* stays unknown */ } f.wait = false; if (mine === site) report(); };
      await Promise.all([0, 1, 2].map(async () => { while (todo.length && mine === site) await one(todo.shift()); }));
      if (mine === site) await extras();
    } catch (e) { trouble = 'load'; }
    finally { loading = false; $('refresh').disabled = false; report(); if (again || mine !== site) { again = false; load(); } }
  }
  function report() {
    const box = $('status'), [head, line, small] = box.children.length === 3 ? box.children : (box.append(document.createElement('small')), box.children);
    const now = Date.now(), first = frames.slice(-3).some(f => f.wait), r = site ? M.judge(frames, site, radius, now) : null; $('time').max = Math.max(0, frames.length - 1); $('time').value = Math.max(0, shown); $('timeLabel').textContent = frames[shown] ? clock(frames[shown].t) : '–'; $('play').disabled = frames.length < 2; $('time').disabled = frames.length < 2; $('share').disabled = !site;
    draw(); chart(); if (!r) return; const where = site.name || 'your site', put = (level, a, b) => { box.dataset.level = $('hud').dataset.level = level; if (head.textContent !== a) head.textContent = a; if (line.textContent !== b) line.textContent = b; };
    small.textContent = r.last ? 'Data to ' + clock(r.last) + ', ' + Math.max(0, Math.round(r.age / MIN)) + ' min old. ' + where : where;
    const turn = r.best && r.level !== 'unknown' ? ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'].indexOf(r.best.to) * 45 : -1; $('compass').hidden = turn < 0; if (turn >= 0) $('needle').setAttribute('transform', `rotate(${turn} 29 29)`);
    const trend = { closer: ' Getting closer.', farther: ' Moving away.', new: ' New in the last 20 minutes.', steady: '' }[r.trend] || '';
    if (r.level === 'near') put('near', 'Lightning ' + M.say(r.best.km) + ' ' + r.best.to, 'Mapped by ' + clock(r.best.t) + '.' + trend + ' Take shelter and follow your site procedure.');
    else if ((loading && first) || (!frames.length && !trouble)) put('loading', 'Checking for lightning…', 'Not known yet. Watch and listen.');
    else if (r.level === 'unknown') put('unknown', 'Lightning data not available', (r.reason === 'old' ? 'The newest picture is too old to rely on.' : r.reason === 'gaps' ? 'Some recent pictures did not load.' : 'The weather service could not be reached.') + ' This does not mean it is clear. Watch, listen and use your site procedure.');
    else if (r.level === 'away') put('away', 'Nearest lightning ' + M.say(r.best.km) + ' ' + r.best.to, 'In the last 30 minutes.' + trend);
    else put('none', 'No lightning mapped nearby', 'None within ' + M.RANGE + ' km in the last 30 minutes. This does not mean it is safe.');
    ring(r, first);
  }
  function chart() {
    const all = frames.filter(f => f.spots); $('chartPanel').hidden = !all.length; if (!all.length) return;
    const n = frames.length, X = i => 34 + i * (310 / Math.max(1, n - 1)), Y = d => 12 + Math.min(d, M.RANGE) / M.RANGE * 92; let out = `<rect x="34" y="12" width="310" height="${Y(radius) - 12}" fill="#ff4a3d" opacity=".16"/><line x1="34" x2="344" y1="${Y(radius)}" y2="${Y(radius)}" stroke="#d8322a" stroke-width="2" stroke-dasharray="6 4"/><line x1="34" x2="344" y1="104" y2="104" stroke="currentColor" opacity=".5"/>`;
    for (const d of [0, 100, 200]) out += `<text x="28" y="${Y(d) + 4}" text-anchor="end">${d}</text>`;
    frames.forEach((f, i) => { const g = frames[i + 1]; if (f.spots && f.spots.nearest && g && g.spots && g.spots.nearest) out += `<line x1="${X(i)}" y1="${Y(f.spots.nearest.km)}" x2="${X(i + 1)}" y2="${Y(g.spots.nearest.km)}" stroke="#ff9a2e" stroke-width="3"/>`; });
    frames.forEach((f, i) => { if (f.spots && f.spots.nearest) out += `<circle cx="${X(i)}" cy="${Y(f.spots.nearest.km)}" r="4.5" fill="${f.spots.nearest.km <= radius ? '#ff4a3d' : '#ffe45c'}" stroke="#14202e" stroke-width="1.5"/>`; });
    out += `<text x="34" y="122">${clock(frames[0].t)}</text><text x="344" y="122" text-anchor="end">${clock(frames[n - 1].t)}</text>`; const near = all.filter(f => f.spots.nearest).sort((a, b) => a.spots.nearest.km - b.spots.nearest.km)[0];
    $('chart').innerHTML = `<svg viewBox="0 0 352 128" role="img" aria-label="${near ? 'Closest in 3 hours: ' + M.say(near.spots.nearest.km) + ' at ' + clock(near.t) : 'No lightning mapped within ' + M.RANGE + ' km in 3 hours'}">${out}</svg><p class="note">${near ? 'Kilometres from the site. The dashed line is your alarm distance.' : 'None mapped within ' + M.RANGE + ' km.'}</p>`;
  }

  /* ---- alarm: only while this page is open ---- */
  function beep(times) {
    if (!sound) return; const t = sound.currentTime; for (let i = 0; i < times; i++) { const o = sound.createOscillator(), g = sound.createGain(); o.type = 'square'; o.frequency.value = i % 2 ? 660 : 880; g.gain.setValueAtTime(.0001, t + i * .45); g.gain.exponentialRampToValueAtTime(.35, t + i * .45 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .45 + .4); o.connect(g).connect(sound.destination); o.start(t + i * .45); o.stop(t + i * .45 + .42); }
    if (navigator.vibrate) navigator.vibrate(Array(times).fill([350, 100]).flat());
  }
  function ring(r, first) {
    if (!alarmOn) return;
    if (r.level === 'near' && r.best.t > alarmed) { alarmed = r.last; blind = false; beep(8); say('Alarm: lightning ' + M.say(r.best.km) + ' ' + r.best.to + ' at ' + clock(r.best.t) + '.'); }
    else if (r.level === 'unknown' && !loading && !first) { if (!blind) { blind = true; beep(2); say('The alarm cannot see right now. Watch and listen.'); } }
    else if (r.level === 'away' || r.level === 'none') { if (blind) { blind = false; say('The alarm can see again.'); } }
  }
  async function stayAwake() { try { if (alarmOn && navigator.wakeLock && document.visibilityState === 'visible') awake = await navigator.wakeLock.request('screen'); } catch (e) { /* the screen may turn off */ } }
  $('alarm').addEventListener('click', async () => {
    if (!site) { tell('Choose your site first.'); $('town').focus(); return; } alarmOn = !alarmOn; $('alarm').setAttribute('aria-checked', alarmOn); $('alarm').textContent = alarmOn ? 'Alarm: on' : 'Alarm: off';
    if (!alarmOn) { if (awake) awake.release().catch(() => {}); awake = null; say('Alarm is off.'); return; }
    try { sound = sound || new (window.AudioContext || window.webkitAudioContext)(); await sound.resume(); } catch (e) { sound = null; } alarmed = 0; blind = false; stayAwake();
    say(sound ? 'Alarm is on. You should have heard one beep. Keep this page open and the sound up.' : 'This device cannot play the alarm. Watch the screen.'); beep(1); setTimeout(report, 900);
  });

  /* ---- site ---- */
  function choose(lat, lon, name) { const s = { lat, lon, name }; if (!M.validSite(s)) { tell('That is outside the area Environment Canada maps.'); return; } site = s; frames = []; shown = -1; follow = true; stop(); sky = { radar: { times: [], pics: new Map() }, clouds: { times: [], pics: new Map() } }; alarmed = 0; $('town').value = name; if (name && name !== MINE) { recent = M.remember(recent, s); saveRecent(); } keep(); chips(); goHome(); report(); load(); }
  // Recent sites: kept on this device only.
  const RECENT = 'ewb.lightning.sites.v1', MINE = 'My location'; let recent = []; try { recent = JSON.parse(ls.getItem(RECENT) || '[]'); recent = Array.isArray(recent) ? recent.filter(o => o && typeof o.name === 'string' && o.name && M.validSite(o)).slice(0, 5) : []; } catch (e) { /* storage is off */ }
  const saveRecent = () => { try { ls.setItem(RECENT, JSON.stringify(recent)); } catch (e) { /* works without it */ } };
  function chips() {
    const short = n => n.split(',')[0]; for (const old of $('recent').querySelectorAll('span')) old.remove();
    $('recent').append(...recent.map(o => { const box = document.createElement('span'), go = document.createElement('button'), off = document.createElement('button'), same = recent.filter(p => short(p.name) === short(o.name)).length > 1; go.type = off.type = 'button'; go.textContent = same ? o.name : short(o.name); go.title = o.name; if (site && o.lat === site.lat && o.lon === site.lon) go.setAttribute('aria-current', 'true'); off.textContent = '×'; off.setAttribute('aria-label', 'Forget ' + o.name);
      go.addEventListener('click', () => { search++; offer([]); tell(''); choose(o.lat, o.lon, o.name); $('recent').scrollLeft = 0; }); off.addEventListener('click', () => { recent = recent.filter(p => p !== o); saveRecent(); chips(); $('town').focus(); }); box.append(go, off); return box; }));
  }
  // Find a town or address. Nothing is chosen until the person picks a match, because the lookup can answer with the wrong place.
  let search = 0; const tell = t => { $('findMsg').textContent = t; }, ROUGH = { street: 'That house number was not found, so this is a point on the street.', town: 'That street was not found, so this is the middle of the town.', postal: 'A postal code covers a wide area, so this is only its middle.' };
  function offer(list) {
    $('places').replaceChildren(...list.map(f => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = f.name; b.addEventListener('click', () => { $('places').replaceChildren(); choose(f.lat, f.lon, f.name); tell('Site set to ' + f.name + '. ' + (ROUGH[f.rough] || '') + ' Check the marker on the map. If it is off, move the map and press “Put site here”.'); $('town').blur(); }); li.append(b); return li; }));
  }
  $('find').addEventListener('submit', async e => {
    e.preventDefault(); clearTimeout(pause); const typed = $('town').value.trim(), mine = ++search; offer([]); if (typed.length < 2) { tell('Type a city, town or address.'); return; }
    tell('Looking for ' + typed + '…'); $('findGo').disabled = true; let rows = null; const q = M.lookup(typed);
    try { rows = q ? JSON.parse(await get(url.place(q), 'text')) : []; if (!Array.isArray(rows)) rows = null; } catch (x) { rows = null; } if (mine !== search) return; $('findGo').disabled = false;
    if (!rows) rows = LOCAL, tell('The address lookup did not answer.'); else tell('');
    const list = M.places(rows, typed), down = $('findMsg').textContent; offer(list);
    tell(down ? down + (list.length ? ' Pick a town from the built-in list, or try again.' : ' Try again, or move the map and press “Put site here”.') : !list.length ? 'No match for “' + typed + '”. Check the spelling, add the town or province, or move the map and press “Put site here”.' : (list[0].rough ? ROUGH[list[0].rough] + ' ' : '') + (list.length > 1 ? 'Pick the right one:' : 'Press it to set your site:'));
  });
  // Suggestions: the built-in towns at once, then official place names. One word is asked for once, after a short pause.
  const asked = new Map(); let pause = 0; const LOCAL = Object.entries(TOWNS).map(([name, p]) => ({ key: 'geonames', name, province: 'Ontario', category: 'City', lat: p[0], lng: p[1] }));
  $('town').addEventListener('input', () => {
    const mine = ++search, typed = $('town').value.trim(), word = M.hint(typed); clearTimeout(pause); $('findGo').disabled = false; tell(''); const known = asked.get(word); offer(typed.length < 2 || /\d/.test(typed) ? [] : M.suggest(known || LOCAL, typed)); if (!word || known) return;
    pause = setTimeout(async () => { try { const rows = JSON.parse(await get(url.town(word), 'text')); if (!Array.isArray(rows)) return; if (asked.size > 60) asked.clear(); asked.set(word, rows); if (mine === search) { const list = M.suggest(rows, typed); offer(list.length ? list : M.suggest(LOCAL, typed)); } } catch (e) { /* Find still works, and says when it does not */ } }, 350);
  });
  $('find').addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [$('town'), ...$('places').querySelectorAll('button')], at = all.indexOf(document.activeElement); if (step && at >= 0 && all.length > 1) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, at + step))].focus(); }
    else if (e.key === 'Escape' && $('places').children.length) { e.stopPropagation(); search++; clearTimeout(pause); offer([]); tell(''); $('town').focus(); }
  });
  $('here').addEventListener('click', () => { const p = M.unmerc(view.x, view.y); offer([]); const lat = +p.lat.toFixed(4), lon = +p.lon.toFixed(4), near = site && site.name && site.name !== MINE && !/^Map point/.test(site.name) && M.km(site, { lat, lon }) < 15;
    choose(lat, lon, near ? site.name.replace(/ \(moved\)$/, '') + ' (moved)' : 'Map point ' + lat.toFixed(2) + ', ' + lon.toFixed(2)); tell('Site moved to the middle of the map.'); });
  $('locate').hidden = windowsApp || packaged || !navigator.geolocation;
  $('locate').addEventListener('click', () => { offer([]); tell('Finding your location…'); navigator.geolocation.getCurrentPosition(p => { tell('Site set to your location.'); choose(+p.coords.latitude.toFixed(4), +p.coords.longitude.toFixed(4), MINE); }, () => tell('Location is not available. Type a town or address.'), { timeout: 15000, maximumAge: 60000 }); });
  $('radius').addEventListener('change', () => { radius = Number($('radius').value); alarmed = 0; if (site) keep(); report(); });
  function dress() { for (const k of Object.keys(look)) $(k).setAttribute('aria-checked', look[k]); $('credit').innerHTML = 'Data Source: Environment and Climate Change Canada. Map and place lookup: Natural Resources Canada, Open Government Licence. Some addresses © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.' + (look.satellite ? ' Satellite: <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 &amp; 2017), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, brightened.' : ''); draw(); }
  const change = (k, v) => { look[k] = v; try { ls.setItem(LOOK, JSON.stringify(look)); } catch (e) { /* works without it */ } dress(); if (v && k !== 'satellite') extras(); };
  for (const k of Object.keys(look)) $(k).addEventListener('click', () => change(k, !look[k])); $('refresh').addEventListener('click', () => { if (site) load(); else { tell('Choose your site first.'); $('town').focus(); } });
  $('share').addEventListener('click', async () => { const text = $('status').children[0].textContent + ' (' + (site.name || site.lat + ', ' + site.lon) + '). ' + $('status').children[1].textContent + (frames.length ? ' Data to ' + clock(frames[frames.length - 1].t) + ', Environment and Climate Change Canada.' : '') + ' Official map: https://weather.gc.ca/?layers=lightning'; try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); say('Copied. Paste it in a message.'); } } catch (e) { if (e.name !== 'AbortError') { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); say(ok ? 'Copied. Paste it in a message.' : 'Could not share from this device.'); } } });

  /* ---- playback ---- */
  function stop() { clearInterval(playing); playing = 0; $('play').textContent = '▶'; $('play').setAttribute('aria-label', 'Play the last 3 hours'); }
  $('play').addEventListener('click', () => { if (playing) { stop(); return; } if (shown >= frames.length - 1) shown = 0; follow = false; $('play').textContent = '❚❚'; $('play').setAttribute('aria-label', 'Pause'); report(); playing = setInterval(() => { if (shown >= frames.length - 1) { stop(); follow = true; } else shown++; report(); }, 650); });
  $('time').addEventListener('input', () => { stop(); shown = Number($('time').value); follow = shown === frames.length - 1; report(); });

  /* ---- stand-down timer: same records as the Windows safety page and the account ---- */
  const TYPES = { THUNDER_HEARD: 'Thunder heard', LIGHTNING_SEEN: 'Lightning seen', SUPERVISOR_SITE_STAND_DOWN: 'Supervisor stand-down', RESTART_AUTHORIZATION_RECORDED: 'Restart recorded' };
  let account = ''; try { if (!windowsApp && !packaged) account = ls.getItem(ACCOUNT) || ''; } catch (e) { /* storage is off */ }
  const key = () => KEY + (account ? '.' + encodeURIComponent(account) : ''), rows = () => { const v = JSON.parse(ls.getItem(key()) || '[]'); if (!Array.isArray(v)) throw Error('unreadable'); return v; };
  function tick() {
    if (appTimer) return; const t = $('timer'); let r; try { r = rows().filter(x => x && x.instant).sort((a, b) => String(b.instant).localeCompare(String(a.instant)))[0]; } catch (e) { t.className = 'warn'; t.textContent = 'Saved events could not be read. Time the 30 minutes yourself.'; return; }
    let text = 'No stand-down is active.', kind = ''; if (r && r.eventType === 'RESTART_AUTHORIZATION_RECORDED') text = 'Restart was recorded. This is a record, not permission from the app.';
    else if (r) { const s = Math.ceil((Date.parse(r.clearAfter) - Date.now()) / 1000); if (s > 0) { kind = 'bad'; text = 'STAND DOWN: ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + ' left'; } else { kind = 'warn'; text = '30 minutes have passed. Do not restart automatically. Rule 108, your site procedure and your supervisor decide.'; } }
    if (t.textContent !== text) { t.className = kind; t.setAttribute('aria-live', kind === 'bad' ? 'off' : 'polite'); t.textContent = text; }
  }
  function events() { let list = []; try { list = rows().slice().sort((a, b) => String(b.instant).localeCompare(String(a.instant))).slice(0, 20); } catch (e) { /* the timer says so */ } $('events').replaceChildren(...(list.length ? list : [null]).map(r => Object.assign(document.createElement('li'), { textContent: r ? new Date(r.instant).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + (TYPES[r.eventType] || r.eventType) + (r.site ? ' · ' + r.site : '') : 'Nothing saved yet.' }))); tick(); }
  function record(type) {
    const now = new Date(), r = { _syncId: 'w' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)), timestamp: now.toLocaleString('en-CA'), instant: now.toISOString(), eventType: type, site: site ? site.name : '', latitude: site ? String(site.lat) : '', longitude: site ? String(site.lon) : '', procedureReference: '', notes: '' };
    if (type !== 'RESTART_AUTHORIZATION_RECORDED') r.clearAfter = new Date(now.getTime() + 30 * MIN).toISOString();
    try { ls.setItem(key(), JSON.stringify(rows().concat(r))); if (window.EWAccountSync) window.EWAccountSync.run(); } catch (e) { $('timer').className = 'warn'; $('timer').textContent = 'Not saved. Time the 30 minutes yourself.'; return; } events();
  }
  async function connect() {
    if (appTimer || packaged || !window.EWAccountSync) return;
    if (!windowsApp) try { const r = await fetch('/api/profile', { credentials: 'same-origin', cache: 'no-store' }), name = r.ok && !r.redirected ? String((await r.json()).username || '') : ''; if (r.ok || r.status === 401 || r.status === 403) { account = name; if (name) ls.setItem(ACCOUNT, name); else ls.removeItem(ACCOUNT); events(); } if (!name) { $('sync').textContent = 'Saved on this device only.'; return; } } catch (e) { if (!account) return; }
    window.EWAccountSync.onStatus(m => { $('sync').textContent = m; }); window.EWAccountSync.register('stormStandDowns', key(), events);
  }
  for (const [id, type] of [['thunder', 'THUNDER_HEARD'], ['flash', 'LIGHTNING_SEEN'], ['super', 'SUPERVISOR_SITE_STAND_DOWN'], ['restart', 'RESTART_AUTHORIZATION_RECORDED']]) $(id).addEventListener('click', () => record(type));
  $('seconds').addEventListener('input', () => { const v = $('seconds').value.trim().replace(',', '.'); try { const s = v === '' ? NaN : Number(v), d = M.thunder(s); $('flashOut').textContent = 'About ' + d.toFixed(1) + ' km away. ' + (s < 30 ? 'Under 30 seconds: seek shelter now.' : 'This does not clear the work.'); } catch (e) { $('flashOut').textContent = v ? e.message : ''; } });

  $('standDown').hidden = appTimer; $('appTimer').hidden = !appTimer; $('radius').value = String(radius); if (site) $('town').value = site.name;
  // Full screen. The credits move with the map, because its licences ask for them beside the picture.
  function big(on) { $('stage').classList.toggle('big', on); if (on) $('stage').append($('credit')); else $('stage').after($('credit')); document.documentElement.style.overflow = on ? 'hidden' : ''; for (const e of document.querySelectorAll('#top,.cards')) e.inert = on; $('big').textContent = on ? '✕' : '⛶'; $('big').setAttribute('aria-label', on ? 'Close full screen map' : 'Full screen map'); requestAnimationFrame(() => { if (site) goHome(); else draw(); }); }
  $('big').addEventListener('click', () => big(!$('stage').classList.contains('big'))); document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('stage').classList.contains('big')) { big(false); $('big').focus(); } });
  chips(); dress(); events(); connect(); if (site) goHome(); report(); load(); setInterval(tick, 1000); setInterval(() => { report(); load(); }, 2 * MIN);
  // Words typed on another page of the app, such as the Windows safety page.
  try { const words = ls.getItem('ewb.lightning.find'); if (words) { ls.removeItem('ewb.lightning.find'); $('town').value = words.slice(0, 120); $('find').requestSubmit(); } } catch (e) { /* storage is off */ }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { report(); load(); stayAwake(); if (alarmOn && sound) sound.resume().catch(() => {}); } }); window.addEventListener('online', load);
})();
