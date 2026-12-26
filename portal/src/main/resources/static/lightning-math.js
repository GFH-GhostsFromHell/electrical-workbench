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
  return { RANGE, PIXELS, MIN, merc, unmerc, km, direction, stretch, box, validSite, times, stamp, spots, judge, trend, say, thunder };
});
