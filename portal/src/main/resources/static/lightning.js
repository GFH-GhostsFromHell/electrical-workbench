/* Lightning tracker page. Arithmetic and wording rules are in lightning-math.js, limits in docs/LIGHTNING_TRACKER.md.
   Pictures come straight from the two government map services, or through the Windows app, which fetches them itself. */
(function () {
  'use strict';
  const M = window.EWBLightningMath, $ = id => document.getElementById(id), ls = window.localStorage, MIN = M.MIN;
  const windowsApp = location.hostname === 'ewb-preview.invalid', params = new URLSearchParams(location.search);
  const packaged = /(^|\.)appassets\.androidplatform\.net$/.test(location.hostname) || /ElectricalWorkbenchApp\/Android/.test(navigator.userAgent);
  const appTimer = params.get('timer') === 'app';
  const TOWNS = { Toronto: [43.65, -79.38], Ottawa: [45.42, -75.70], Hamilton: [43.26, -79.87], London: [42.98, -81.25], Barrie: [44.39, -79.69], Orillia: [44.61, -79.42], Midland: [44.75, -79.88], Collingwood: [44.50, -80.22], 'Owen Sound': [44.57, -80.94], Kincardine: [44.18, -81.64], Peterborough: [44.31, -78.32], Lindsay: [44.35, -78.74], Oshawa: [43.90, -78.86], Belleville: [44.16, -77.38], Kingston: [44.23, -76.49], Cornwall: [45.02, -74.73], Pembroke: [45.82, -77.11], Huntsville: [45.33, -79.22], Bracebridge: [45.04, -79.31], 'Parry Sound': [45.35, -80.03], 'North Bay': [46.31, -79.46], Sudbury: [46.49, -81.00], Timmins: [48.48, -81.33], 'Sault Ste. Marie': [46.52, -84.35], 'Thunder Bay': [48.38, -89.25], Kenora: [49.77, -94.49], Windsor: [42.31, -83.04], Sarnia: [42.97, -82.40], Kitchener: [43.45, -80.49], Guelph: [43.54, -80.25], Brantford: [43.14, -80.26], 'St. Catharines': [43.16, -79.24], Mississauga: [43.59, -79.64], Brampton: [43.73, -79.76], Newmarket: [44.06, -79.46], Montreal: [45.50, -73.57], 'Quebec City': [46.81, -71.21], Gatineau: [45.48, -75.70], Winnipeg: [49.90, -97.14], Regina: [50.45, -104.62], Saskatoon: [52.13, -106.67], Calgary: [51.05, -114.07], Edmonton: [53.55, -113.49], 'Fort McMurray': [56.73, -111.38], Vancouver: [49.28, -123.12], Kelowna: [49.89, -119.50], Halifax: [44.65, -63.57], Moncton: [46.09, -64.77], Fredericton: [45.96, -66.64], Charlottetown: [46.24, -63.13], "St. John's": [47.56, -52.71] };

  /* ---- pictures ---- */
  const WMS = 'https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0', LAYER = { lightning: ['Lightning_2.5km_Density', 'Lightning'], radar: ['RADAR_1KM_RRAI', 'Radar-Rain'] };
  const BASE = 'https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/', NAMES = { map: 'CBMT_CBCT_GEOM_3857', names: 'CBMT_TXT_3857' };
  const url = windowsApp ? {
    times: k => '/api/desktop/weather-times/' + k,
    frame: (k, t, b) => `/api/desktop/weather/${k}/${M.stamp(t).replace(/\D/g, '').slice(0, 12)}/${b.x}/${b.y}/${b.half}`,
    tile: (k, z, x, y) => `/api/desktop/base-map/${k}/${z}/${y}/${x}`
  } : {
    times: k => `${WMS}&REQUEST=GetCapabilities&LAYER=${LAYER[k][0]}`,
    frame: (k, t, b) => `${WMS}&REQUEST=GetMap&LAYERS=${LAYER[k][0]}&STYLES=${LAYER[k][1]}&CRS=EPSG:3857&BBOX=${b.x - b.half},${b.y - b.half},${b.x + b.half},${b.y + b.half}&WIDTH=${M.PIXELS}&HEIGHT=${M.PIXELS}&FORMAT=image/png&TRANSPARENT=TRUE&TIME=${M.stamp(t)}`,
    tile: (k, z, x, y) => `${BASE}${NAMES[k]}/MapServer/tile/${z}/${y}/${x}`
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
  let site = null, radius = 30, view = { ...M.merc(44.6, -79.6), res: 1100 }, frames = [], radar = { times: [], pics: new Map() }, shown = -1, follow = true, playing = 0, loading = false, again = false, trouble = '', alarmOn = false, alarmed = 0, blind = false, sound = null, awake = null;
  try { const p = JSON.parse(ls.getItem(SITE) || 'null'); if (p && M.validSite(p)) { site = { lat: p.lat, lon: p.lon, name: String(p.name || '') }; if (p.radius > 0 && [...$('radius').options].some(o => Number(o.value) === p.radius)) radius = p.radius; } } catch (e) { /* storage is off */ }
  const keep = () => { try { ls.setItem(SITE, JSON.stringify({ ...site, radius })); } catch (e) { /* works without it */ } };
  const clock = t => new Date(t).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', hour12: false }), say = text => { $('say').textContent = text; };

  /* ---- map ---- */
  const map = $('map'), ink = map.getContext('2d'), tiles = new Map(); let queued = false;
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
  const W = () => map.clientWidth, H = () => map.clientHeight, sx = x => W() / 2 + (x - view.x) / view.res, sy = y => H() / 2 - (y - view.y) / view.res;
  function tile(k, z, x, y) {
    const id = k + z + '/' + y + '/' + x; let t = tiles.get(id); if (t) return t.img; t = { img: null }; tiles.set(id, t);
    if (tiles.size > 500) for (const old of [...tiles.keys()].slice(0, 150)) tiles.delete(old);
    (windowsApp ? fetched : picture)(url.tile(k, z, x, y)).then(i => { t.img = i; draw(); }, () => setTimeout(() => tiles.delete(id), 30000)); return null;
  }
  function layer(k) {
    const world = 20037508.342787, z = Math.max(3, Math.min(14, Math.round(Math.log2(156543.03392804 / view.res)))), n = 2 ** z, size = 2 * world / n;
    const x0 = Math.floor((view.x - W() / 2 * view.res + world) / size), x1 = Math.floor((view.x + W() / 2 * view.res + world) / size), y0 = Math.floor((world - view.y - H() / 2 * view.res) / size), y1 = Math.floor((world - view.y + H() / 2 * view.res) / size);
    for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) { const i = tile(k, z, x, y); if (i) ink.drawImage(i, sx(x * size - world), sy(world - y * size), size / view.res + .5, size / view.res + .5); }
  }
  const AGES = [[10, 8, '#ffe100'], [30, 6.5, '#ff8c00'], [60, 5, '#d8322a'], [181, 4, '#7d5a94']];
  function paint() {
    const dpr = Math.min(2, window.devicePixelRatio || 1); if (map.width !== Math.round(W() * dpr) || map.height !== Math.round(H() * dpr)) { map.width = Math.round(W() * dpr); map.height = Math.round(H() * dpr); }
    ink.setTransform(dpr, 0, 0, dpr, 0, 0); ink.fillStyle = '#dfe8ee'; ink.fillRect(0, 0, W(), H()); layer('map');
    const at = frames[shown] && frames[shown].t;
    if (site && at && $('radar').checked) { const i = rain(at), b = M.box(site); if (i) { ink.globalAlpha = .55; ink.drawImage(i, sx(b.x - b.half), sy(b.y + b.half), 2 * b.half / view.res, 2 * b.half / view.res); ink.globalAlpha = 1; } }
    layer('names');
    if (site) {
      const c = M.merc(site.lat, site.lon), x = sx(c.x), y = sy(c.y), r = M.stretch(site.lat, radius) / view.res;
      ink.lineWidth = 5; ink.strokeStyle = '#ffffffcc'; ink.beginPath(); ink.arc(x, y, r, 0, 7); ink.stroke(); ink.lineWidth = 2.5; ink.strokeStyle = '#ab271c'; ink.setLineDash([9, 6]); ink.stroke(); ink.setLineDash([]);
      // Oldest first, so the newest lightning is on top.
      if (at) for (const f of frames) { const age = (at - f.t) / MIN; if (age < 0 || !f.spots) continue; const [, size, colour] = AGES.find(a => age < a[0]) || AGES[3]; ink.fillStyle = colour; ink.strokeStyle = '#14283e'; ink.lineWidth = 1.5; for (const s of f.spots.list) { const px = sx(s.x), py = sy(s.y); if (px < -10 || py < -10 || px > W() + 10 || py > H() + 10) continue; ink.beginPath(); ink.arc(px, py, size, 0, 7); ink.fill(); ink.stroke(); } }
      ink.fillStyle = '#145a7f'; ink.strokeStyle = '#fff'; ink.lineWidth = 3; ink.beginPath(); ink.moveTo(x, y); ink.lineTo(x - 9, y - 17); ink.arc(x, y - 21, 10, Math.PI * .85, Math.PI * .15); ink.closePath(); ink.stroke(); ink.fill(); ink.fillStyle = '#fff'; ink.beginPath(); ink.arc(x, y - 21, 4, 0, 7); ink.fill();
    }
    const c = site && M.merc(site.lat, site.lon), moved = !c || Math.hypot(c.x - view.x, c.y - view.y) > 12 * view.res; $('here').disabled = !moved;
    if (moved) { const x = W() / 2, y = H() / 2; for (const [w, s] of [[5, '#fff'], [2, '#14283e']]) { ink.lineWidth = w; ink.strokeStyle = s; ink.beginPath(); ink.moveTo(x - 13, y); ink.lineTo(x + 13, y); ink.moveTo(x, y - 13); ink.lineTo(x, y + 13); ink.stroke(); } }
    const latest = shown === frames.length - 1; $('mapMsg').textContent = at ? (latest ? 'Latest: ' : 'Earlier: ') + clock(at) : '';
  }
  function rain(at) {
    const t = radar.times.filter(x => x <= at).pop(); if (!t || at - t > 12 * MIN) return null; const got = radar.pics.get(t); if (got !== undefined) return got; radar.pics.set(t, null);
    const mine = radar; fetched(url.frame('radar', t, M.box(site))).then(i => { mine.pics.set(t, i); if (mine === radar) draw(); }, () => {}); return null;
  }
  const clampView = () => { view.res = Math.max(25, Math.min(3200, view.res)); const a = M.merc(41, -142), b = M.merc(72, -52); view.x = Math.max(a.x, Math.min(b.x, view.x)); view.y = Math.max(a.y, Math.min(b.y, view.y)); draw(); };
  const zoom = f => { view.res *= f; clampView(); };
  function goHome() { if (!site) return; const c = M.merc(site.lat, site.lon); view = { ...c, res: M.stretch(site.lat, Math.max(45, radius * 1.7)) / (Math.min(W(), H()) / 2) }; clampView(); }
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
  async function load() {
    if (!site) return; if (loading) { again = true; return; } loading = true; $('refresh').disabled = true; const mine = site, area = M.box(site); trouble = '';
    try {
      const list = M.times(await get(url.times('lightning'), 'text')); if (mine !== site) return;
      const had = new Map(frames.filter(f => f.spots).map(f => [f.t, f])); frames = list.map(t => had.get(t) || { t, spots: null, wait: true });
      if (follow || shown < 0) shown = frames.length - 1; else shown = Math.min(shown, frames.length - 1); report();
      // Newest first: that is what the person needs.
      const todo = frames.filter(f => !f.spots).reverse(), one = async f => { try { const i = await fetched(url.frame('lightning', f.t, area)); if (mine !== site) return; readerInk.clearRect(0, 0, M.PIXELS, M.PIXELS); readerInk.drawImage(i, 0, 0, M.PIXELS, M.PIXELS); f.spots = M.spots(readerInk.getImageData(0, 0, M.PIXELS, M.PIXELS).data, M.PIXELS, area, mine); } catch (e) { /* stays unknown */ } f.wait = false; if (mine === site) report(); };
      await Promise.all([0, 1, 2].map(async () => { while (todo.length && mine === site) await one(todo.shift()); }));
      try { const t = M.times(await get(url.times('radar'), 'text')); if (mine === site) { radar.times = t; for (const k of radar.pics.keys()) if (k < t[0]) radar.pics.delete(k); draw(); } } catch (e) { /* the map works without rain */ }
    } catch (e) { trouble = 'load'; }
    finally { loading = false; $('refresh').disabled = false; report(); if (again || mine !== site) { again = false; load(); } }
  }
  function report() {
    const box = $('status'), [head, line, small] = box.children.length === 3 ? box.children : (box.append(document.createElement('small')), box.children);
    const now = Date.now(), first = frames.slice(-3).some(f => f.wait), r = site ? M.judge(frames, site, radius, now) : null; $('time').max = Math.max(0, frames.length - 1); $('time').value = Math.max(0, shown); $('timeLabel').textContent = frames[shown] ? clock(frames[shown].t) : '–'; $('play').disabled = frames.length < 2; $('time').disabled = frames.length < 2; $('share').disabled = !site;
    draw(); chart(); if (!r) return; const where = site.name || 'your site', put = (level, a, b) => { box.dataset.level = level; if (head.textContent !== a) head.textContent = a; if (line.textContent !== b) line.textContent = b; };
    small.textContent = r.last ? 'Data to ' + clock(r.last) + ', ' + Math.max(0, Math.round(r.age / MIN)) + ' min old. ' + where + ', alarm at ' + radius + ' km.' : where;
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
    const n = frames.length, X = i => 34 + i * (310 / Math.max(1, n - 1)), Y = d => 12 + Math.min(d, M.RANGE) / M.RANGE * 92; let out = `<line x1="34" x2="344" y1="${Y(radius)}" y2="${Y(radius)}" stroke="#ab271c" stroke-width="2" stroke-dasharray="6 4"/><line x1="34" x2="344" y1="104" y2="104" stroke="currentColor"/>`;
    for (const d of [0, 100, 200]) out += `<text x="28" y="${Y(d) + 4}" text-anchor="end">${d}</text>`;
    frames.forEach((f, i) => { if (f.spots && f.spots.nearest) out += `<circle cx="${X(i)}" cy="${Y(f.spots.nearest.km)}" r="5.5" fill="${f.spots.nearest.km <= radius ? '#d8322a' : '#ff8c00'}" stroke="#14283e" stroke-width="1.5"/>`; });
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
    if (!site) { say('Choose your site first.'); return; } alarmOn = !alarmOn; $('alarm').setAttribute('aria-pressed', alarmOn); $('alarm').textContent = alarmOn ? 'Alarm is on' : 'Turn alarm on';
    if (!alarmOn) { if (awake) awake.release().catch(() => {}); awake = null; say('Alarm is off.'); return; }
    try { sound = sound || new (window.AudioContext || window.webkitAudioContext)(); await sound.resume(); } catch (e) { sound = null; } alarmed = 0; blind = false; stayAwake();
    say(sound ? 'Alarm is on. You should have heard one beep. Keep this page open and the sound up.' : 'This device cannot play the alarm. Watch the screen.'); beep(1); setTimeout(report, 900);
  });

  /* ---- site ---- */
  function choose(lat, lon, name) { const s = { lat, lon, name }; if (!M.validSite(s)) { say('That is outside the area Environment Canada maps.'); return; } site = s; frames = []; shown = -1; follow = true; stop(); radar = { times: [], pics: new Map() }; alarmed = 0; $('town').value = name; keep(); goHome(); report(); load(); }
  $('towns').append(...Object.keys(TOWNS).sort().map(n => Object.assign(document.createElement('option'), { value: n })));
  $('town').addEventListener('change', () => { const q = $('town').value.trim().toLowerCase(), name = q && (Object.keys(TOWNS).find(n => n.toLowerCase() === q) || Object.keys(TOWNS).find(n => n.toLowerCase().startsWith(q))); if (name) { say('Site set to the middle of ' + name + '. Move the map and press “Put site here” to be exact.'); choose(...TOWNS[name], name); } else if (q) say('That town is not listed. Move the map to your site and press “Put site here”.'); });
  $('here').addEventListener('click', () => { const p = M.unmerc(view.x, view.y); say('Site moved.'); choose(+p.lat.toFixed(4), +p.lon.toFixed(4), ''); });
  $('locate').hidden = windowsApp || packaged || !navigator.geolocation;
  $('locate').addEventListener('click', () => { say('Finding your location…'); navigator.geolocation.getCurrentPosition(p => { say('Site set to your location.'); choose(+p.coords.latitude.toFixed(4), +p.coords.longitude.toFixed(4), ''); }, () => say('Location is not available. Type a town or move the map.'), { timeout: 15000, maximumAge: 60000 }); });
  $('radius').addEventListener('change', () => { radius = Number($('radius').value); alarmed = 0; if (site) keep(); report(); });
  $('radar').addEventListener('change', draw); $('refresh').addEventListener('click', () => site ? load() : say('Choose your site first.'));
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
  events(); connect(); if (site) goHome(); report(); load(); setInterval(tick, 1000); setInterval(() => { report(); load(); }, 2 * MIN);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { report(); load(); stayAwake(); if (alarmOn && sound) sound.resume().catch(() => {}); } }); window.addEventListener('online', load);
})();
