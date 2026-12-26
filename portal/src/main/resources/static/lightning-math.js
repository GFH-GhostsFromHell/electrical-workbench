/* Lightning tracker arithmetic: map positions, distances and what the picture says. No network and no page here.
   The data is Environment and Climate Change Canada's lightning density: squares about 2.5 km wide, one picture every 10 minutes.
   Rules and limits: docs/LIGHTNING_TRACKER.md */
(function (root, build) { const api = build(); if (typeof module === 'object' && module.exports) module.exports = api; root.EWBLightningMath = api; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const EARTH = 6378137, MEAN = 6371.0088, RAD = Math.PI / 180, MIN = 60000;
  const RANGE = 250, PIXELS = 640, RECENT = 30 * MIN, STALE = 30 * MIN;
  const merc = (lat, lon) => ({ x: EARTH * lon * RAD, y: EARTH * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) });
  const unmerc = (x, y) => ({ lat: (2 * Math.atan(Math.exp(y / EARTH)) - Math.PI / 2) / RAD, lon: x / EARTH / RAD });
  function km(a, b) { const p = (b.lat - a.lat) * RAD / 2, q = (b.lon - a.lon) * RAD / 2, h = Math.sin(p) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(q) ** 2; return 2 * MEAN * Math.asin(Math.min(1, Math.sqrt(h))); }
  function direction(a, b) { const d = (b.lon - a.lon) * RAD, y = Math.sin(d) * Math.cos(b.lat * RAD), x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(d); return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(((Math.atan2(y, x) / RAD + 360) % 360) / 45) % 8]; }
  // Map metres stretch away from the equator, so ground distance is divided by the cosine of the latitude.
  const stretch = (lat, ground) => ground * 1000 / Math.cos(lat * RAD);
  /** The square picture asked for around a site, in whole map metres. */
  function box(site) { const c = merc(site.lat, site.lon); return { x: Math.round(c.x), y: Math.round(c.y), half: Math.round(stretch(site.lat, RANGE)) }; }
  function validSite(s) { return !!s && Number.isFinite(s.lat) && Number.isFinite(s.lon) && s.lat >= 41 && s.lat <= 72 && s.lon >= -142 && s.lon <= -52; }

  /** Times the service says it has, oldest first. Throws when the answer is not what is expected. */
  function times(xml) {
    const m = /<Dimension\b[^>]*\bname="time"[^>]*>([^<]+)</.exec(String(xml)), last = m && m[1].trim().split(',').pop().trim(), p = last && /^(\S+)\/(\S+)\/PT(\d+)M$/.exec(last);
    const from = p && Date.parse(p[1]), to = p && Date.parse(p[2]), step = p && Number(p[3]) * MIN;
    if (!p || !Number.isFinite(from) || !Number.isFinite(to) || !(step > 0) || to < from || (to - from) / step > 500) throw new Error('The weather service answered in a form this page does not know.');
    const out = []; for (let t = to; t >= from && t > to - 185 * MIN; t -= step) out.unshift(t); return out;
  }
  const stamp = t => new Date(t).toISOString().slice(0, 19) + 'Z';

  /** Painted squares in one picture: position, and distance from the site. rgba is top row first. */
  function spots(rgba, size, area, site) {
    if (rgba.length !== size * size * 4) throw new Error('Wrong picture size.');
    const metres = 2 * area.half / size, bin = 4, groups = new Map(); let nearest = null;
    for (let i = 3, n = 0; i < rgba.length; i += 4, n++) {
      if (rgba[i] < 32) continue;
      const px = n % size, py = (n - px) / size, x = area.x - area.half + (px + .5) * metres, y = area.y + area.half - (py + .5) * metres, at = unmerc(x, y), d = km(site, at);
      if (d > RANGE) continue;
      if (!nearest || d < nearest.km) nearest = { km: d, lat: at.lat, lon: at.lon };
      const k = (px / bin | 0) + '|' + (py / bin | 0), g = groups.get(k); if (g) { g.x += x; g.y += y; g.n++; } else groups.set(k, { x, y, n: 1 });
    }
    return { nearest, list: [...groups.values()].map(g => ({ x: g.x / g.n, y: g.y / g.n })) };
  }

  /** What to tell the person. frames: [{t, spots}] with spots null when that picture did not load.
      A missing or old picture is never reported as "no lightning". */
  function judge(frames, site, radius, now) {
    if (!frames.length) return { level: 'unknown', reason: 'none' };
    const last = frames[frames.length - 1].t, age = now - last, recent = frames.filter(f => f.t > last - RECENT), seen = recent.filter(f => f.spots && f.spots.nearest);
    const best = seen.reduce((a, f) => !a || f.spots.nearest.km <= a.km ? { km: f.spots.nearest.km, t: f.t, to: direction(site, f.spots.nearest) } : a, null), base = { last, age };
    if (age > STALE) return { ...base, level: 'unknown', reason: 'old', best };
    if (best && best.km <= radius) return { ...base, level: 'near', best, trend: trend(frames) };
    if (recent.some(f => !f.spots)) return { ...base, level: 'unknown', reason: 'gaps', best };
    return best ? { ...base, level: 'away', best, trend: trend(frames) } : { ...base, level: 'none' };
  }
  // Compares the closest lightning in the last 20 minutes with the 20 minutes before that.
  function trend(frames) {
    const close = part => part.length && part.every(f => f.spots) ? Math.min(...part.map(f => f.spots.nearest ? f.spots.nearest.km : Infinity)) : NaN, a = close(frames.slice(-4, -2)), b = close(frames.slice(-2));
    if (Number.isNaN(a) || Number.isNaN(b) || b === Infinity) return ''; if (a === Infinity) return 'new'; return a - b >= 8 ? 'closer' : b - a >= 8 ? 'farther' : 'steady';
  }
  /** Rounded down, so the page never says lightning is farther than the picture shows. The squares are 2.5 km wide. */
  const say = d => d < 3 ? 'under 3 km' : Math.floor(d) + ' km';
  const thunder = seconds => { if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Enter the seconds between the flash and the thunder.'); return seconds / 3; };

  /* ---- finding a place ----
     The government lookup answers almost anything, even nonsense, with some town. A wrong site is worse than none here,
     so a result is offered only when its own name holds the words that were typed. */
  const PROVINCES = { ontario: 'on', quebec: 'qc', manitoba: 'mb', saskatchewan: 'sk', alberta: 'ab', 'british columbia': 'bc', 'new brunswick': 'nb', 'nova scotia': 'ns', 'prince edward island': 'pe', 'newfoundland and labrador': 'nl', yukon: 'yt', 'northwest territories': 'nt', nunavut: 'nu' };
  const SHORT = { street: 'st', saint: 'st', sainte: 'ste', avenue: 'ave', av: 'ave', road: 'rd', drive: 'dr', highway: 'hwy', boulevard: 'blvd', crescent: 'cres', cr: 'cres', lane: 'ln', court: 'crt', ct: 'crt', concession: 'conc', parkway: 'pkwy', place: 'pl', terrace: 'terr', north: 'n', nord: 'n', south: 's', sud: 's', east: 'e', est: 'e', west: 'w', ouest: 'w', mount: 'mt', fort: 'ft' };
  const LOOSE = /^(\d+[a-z]?|st|ave|rd|dr|hwy|blvd|cres|ln|crt|conc|pkwy|pl|terr|line|way|n|s|e|w|unit|apt|suite)$/, SKIP = /^(of|the|canada|city|town|village|municipality|township)$/;
  const plain = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), words = t => plain(t).split(/[^a-z0-9]+/).filter(Boolean).map(w => SHORT[w] || w);
  const provinceOf = t => PROVINCES[plain(t).trim()] || '', POSTAL = /^([a-z]\d[a-z])$|\b([a-z]\d[a-z])\s*-?\s*\d[a-z]\d\b/i, COORDS = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
  /** Splits what was typed into the words that must match, the province and the postal area. */
  function wanted(raw) {
    let text = plain(raw).replace(/\s+/g, ' ').trim(), postal = '', province = ''; const spot = COORDS.exec(text); if (spot) return { text, spot: { lat: +spot[1], lon: +spot[2] }, words: [], town: [], province, postal };
    const code = POSTAL.exec(text), rest = code ? text.replace(code[0], ' ').replace(/[\s,]+/g, ' ').trim() : ''; if (code) { postal = (code[1] || code[2]).toUpperCase(); if (rest) text = plain(raw).replace(code[0], ' ').replace(/\s+/g, ' ').trim(); }
    text = text.replace(/[\s,]*\bcanada\W*$/, '').replace(/[\s,]+$/, ''); for (const [name, short] of Object.entries(PROVINCES)) { const m = new RegExp('[\\s,]+(' + name + '|' + short + ')\\.?$').exec(text); if (m) { province = short; text = text.slice(0, m.index); break; } }
    const parts = text.split(',').map(t => words(t).filter(w => !SKIP.test(w))).filter(p => p.length); return { text, words: parts.flat(), town: parts.length > 1 ? parts[parts.length - 1].filter(w => !LOOSE.test(w)) : [], province, postal: code && !rest ? postal : '' };
  }
  /** The text to send: the province stays, a postal code beside an address goes, because it pulls in unrelated places. */
  const lookup = raw => { const w = wanted(raw); return w.postal || w.spot ? w.postal : (w.text + (w.province ? ', ' + w.province.toUpperCase() : '')).slice(0, 120); };
  const LIVED = /city|town|village|communit|hamlet|locality|municipality|place|boundary|unincorporated|settlement|reserve|street|intersection|highway/i, NOT_A_TOWN = /county|census|geographic|region|division/i, FROM = { geonames: 0, nominatim: 1, locate: 2, fsa: 3 };
  /** Up to six matches to choose from: [{ name, lat, lon, rough }]. rough: 'street' (no such house number), 'town' (street not found), 'postal' (area centre). */
  function places(rows, raw) {
    const w = wanted(raw); if (w.spot) return validSite(w.spot) ? [{ name: w.spot.lat + ', ' + w.spot.lon, lat: w.spot.lat, lon: w.spot.lon, rough: '' }] : [];
    const number = /^\d/.test(w.words[0] || '') ? w.words[0] : '', must = w.words.filter(x => !LOOSE.test(x)), all = must.length ? must : w.words, found = [];
    (Array.isArray(rows) ? rows : []).forEach((r, order) => {
      const lat = Number(r && r.lat), lon = Number(r && r.lng); if (!r || typeof r.name !== 'string' || r.lat === null || r.lng === null || !validSite({ lat, lon })) return; const kind = String(r.category || ''), province = provinceOf(r.province);
      if (w.postal) { if (r.key === 'fsa' && r.name.toUpperCase() === w.postal) found.push({ name: 'Postal area ' + w.postal + (r.province ? ', ' + r.province : ''), lat, lon, rough: 'postal', rank: 0, order, first: w.postal, province }); return; }
      if (r.key === 'fsa' || /postal|nts/i.test(kind) || NOT_A_TOWN.test(kind) || !w.words.length || w.province && province !== w.province) return;
      let label = r.name.replace(/\s*\([^)]*\)\s*$/, '').replace(/^(\d+[a-z]?),\s*/i, '$1 '); const tag = r.key === 'geonames' && Array.isArray(r.tag) ? String(r.tag[0] || '').split(';')[0].trim() : '';
      if (tag && !words(label).includes(words(tag)[0])) label += ', ' + tag; if (r.province && !plain(label).includes(plain(r.province))) label += ', ' + r.province;
      const have = words(label), has = x => have.includes(x) || x.length > 3 && !/\d/.test(x) && have.some(h => h.startsWith(x)), first = words(label.split(',')[0]), street = /street|intersection|highway/i.test(kind) || /^\d/.test(first[0] || ''); let rough = ''; const area = words(label.split(',').slice(1).join(' ')); if (street && !w.town.every(x => area.includes(x))) return;
      if (all.every(has)) { if (number && !have.includes(number)) { if (/intersection/i.test(kind) || !street) return; rough = 'street'; } if (!street && w.words.some(x => !has(x) && !/^[nsew]$/.test(x))) rough = 'town'; }
      // The street is unknown, but the town itself was named: offer the town and say so.
      else if (all.length > 1 && !street && LIVED.test(kind) && first.length && first.every(x => w.words.includes(x))) rough = 'town'; else return;
      const exact = first.join(' ') === w.words.join(' '), missing = w.words.filter(x => !has(x)).length; found.push({ name: label, lat, lon, rough, order, first: first.join(' '), province, street, lived: LIVED.test(kind), rank: (rough === 'town' ? 1000 : rough ? 500 : 0) + (exact ? 0 : 100) + (LIVED.test(kind) ? 0 : 50) + missing * 5 + (street && !number ? 20 : 0) + (FROM[r.key] || 0) });
    });
    found.sort((a, b) => a.rank - b.rank || a.order - b.order); const good = found.some(f => f.rank < 500) ? found.filter(f => f.rank < 500) : found.some(f => f.rank < 1000) ? found.filter(f => f.rank < 1000) : found, tidy = good.some(f => f.lived) ? good.filter(f => f.lived) : good, list = [];
    const town = tidy.some(f => !f.street && f.rank < 100); for (const f of tidy) if (!(town && f.street) && !list.some(o => o.first === f.first && o.province === f.province && km(o, f) < (f.street || o.street ? 0.6 : 20))) list.push(f);
    return list.slice(0, 6).map(({ name, lat, lon, rough }) => ({ name, lat: +lat.toFixed(4), lon: +lon.toFixed(4), rough }));
  }
  /** Towns whose name starts with what has been typed so far, Ontario and larger places first. */
  const HOMES = /city|town|village|communit|hamlet|locality|unincorporated|settlement|reserve/i;
  function suggest(rows, typed) {
    const want = words(typed).join(' '), list = []; if (want.length < 2) return [];
    (Array.isArray(rows) ? rows : []).map((r, order) => {
      const lat = Number(r && r.lat), lon = Number(r && r.lng); if (!r || typeof r.name !== 'string' || r.lat === null || r.lng === null || !validSite({ lat, lon }) || !HOMES.test(r.category || '') || NOT_A_TOWN.test(r.category || '') || /municipality/i.test(r.category || '')) return null;
      const name = words(r.name).join(' '); if (!name.startsWith(want)) return null; const tag = Array.isArray(r.tag) ? String(r.tag[0] || '').split(';')[0].trim() : '', where = tag && !plain(r.name).includes(plain(tag)) ? ', ' + tag : '';
      return { name: r.name + where + (r.province ? ', ' + r.province : ''), key: name + provinceOf(r.province), lat: +lat.toFixed(4), lon: +lon.toFixed(4), rough: '', order, rank: (provinceOf(r.province) === 'on' ? 0 : 10) + (name === want ? 0 : 4) + (/city/i.test(r.category) ? 0 : /town/i.test(r.category) ? 1 : 2) };
    }).filter(Boolean).sort((a, b) => a.rank - b.rank || a.order - b.order).forEach(f => { if (list.length < 5 && !list.some(o => o.key === f.key && km(o, f) < 20)) list.push(f); });
    return list.map(({ name, lat, lon, rough }) => ({ name, lat, lon, rough }));
  }
  /** The one word sent while typing: the longest, so typing a second word asks nothing new. Empty for addresses, postal codes and short text. */
  const hint = typed => { if (/\d/.test(typed)) return ''; const w = plain(typed).split(/[^a-z]+/).sort((a, b) => b.length - a.length)[0] || ''; return w.length < 3 ? '' : w.slice(0, 40); };
  /** Recent sites, newest first, without repeats. */
  const remember = (list, s) => [{ lat: s.lat, lon: s.lon, name: s.name }, ...(Array.isArray(list) ? list : []).filter(o => o && typeof o.name === 'string' && o.name && validSite(o) && o.name !== s.name && km(o, s) > 0.2)].slice(0, 5);
  return { suggest, hint, remember, lookup, places, RANGE, PIXELS, MIN, merc, unmerc, km, direction, stretch, box, validSite, times, stamp, spots, judge, trend, say, thunder };
});
