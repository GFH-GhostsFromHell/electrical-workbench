/*
 * Routes on a drawing: conduit, BX and cable tray between two points, around marked obstructions and between floors. No page code here.
 *
 *  - A drawing page is one floor. Positions are in its pixels; page.scale (metres for one pixel) is set only from a real dimension.
 *  - Without a scale a route is a sketch. It has corners and connectors, but no length, and nothing here turns a sketch into metres.
 *  - The search looks only at what a person marked. It does not see beams, ducts or walls that are drawn but not marked.
 *  - Spacing, waste and heights are starting values from the person, not Code values. Every quantity says what it rests on.
 */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, T = () => node ? require('./cable-tray-math.js') : root.EWBCableTray, P = () => node ? require('./plan-takeoff-engine.js') : root.EWBPlan, F = () => node ? require('./one-line-takeoff.js') : root.EWBTakeoff;
/** What can be marked. `pass`: no = never through it, dear = through it only when it saves a lot, easy = a good place to run. */
const ZONES = {
  hvac: { name: 'Duct or HVAC unit', pass: 'no', colour: '#0b7285' }, beam: { name: 'Beam', pass: 'dear', colour: '#7a4b00' }, wall: { name: 'Wall', pass: 'dear', colour: '#343a40' },
  keep: { name: 'Keep out', pass: 'no', colour: '#b3261e' }, hall: { name: 'Hallway or open ceiling', pass: 'easy', colour: '#2b7a3d' }
};
const METHODS = { emt: 'EMT conduit', bx: 'BX (AC90)', tray: 'Cable tray' }, SYSTEMS = { power: 'Power', fire: 'Fire alarm', low: 'Data and low voltage' };
const BASIS = { counted: 'Counted and checked', measured: 'From a length measured on site', scaled: 'Estimate from the scaled drawing', assumed: 'Estimate with assumed spacing or allowance', sketch: 'From the sketch, no scale' };
const SET = { up: 2.7, clear: .1, apart: .3, slack: .3, waste: 10, stick: 3.05, section: 3.05, traySpan: 1.5, trayWide: .3, near: 1, nearBx: .3, bxStraps: 1.5, drop: .5, edge: .1, quarters: 4, pullMax: null };
const good = (n, zero) => typeof n === 'number' && Number.isFinite(n) && (zero ? n >= 0 : n > 0), whole = (n, max) => Number.isInteger(n) && n > 0 && n <= max, same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const round = (n, k = 1000) => Math.round(n * k) / k;
/** EMT support spacing starts from the same values as the conduit support calculator; a test keeps the two alike. */
const spacing = trade => { const z = parseInt(trade, 10); return z <= 21 ? 1.5 : z <= 35 ? 2 : 3; };
/** Starting centre-to-centre distance for conduits side by side, from the inside area on file plus room for walls and couplings. Not a maker's dimension. */
const centres = trade => { const a = F()?.RACEWAY?.EMT?.[trade]; return a ? Math.ceil((Math.sqrt(4 * a / Math.PI) * 1.15 + 25) / 5) * 5 / 1000 : .06; };
const levelOf = page => good(page?.floor?.level) || page?.floor?.level === 0 || page?.floor?.level < 0 && Number.isFinite(page.floor.level) ? page.floor.level : null;
const heightOf = (page, set) => page?.wall ? 0 : good(page?.floor?.up) ? page.floor.up : set.up;

/* ---------- One floor ---------- */

function corners(pts) {
  const out = []; for (const p of pts) { const n = out.length; if (n && Math.abs(out[n - 1].x - p.x) < .01 && Math.abs(out[n - 1].y - p.y) < .01) continue; if (n > 1 && (Math.abs(out[n - 2].x - out[n - 1].x) < .01 && Math.abs(out[n - 1].x - p.x) < .01 || Math.abs(out[n - 2].y - out[n - 1].y) < .01 && Math.abs(out[n - 1].y - p.y) < .01)) out[n - 1] = { x: p.x, y: p.y }; else out.push({ x: p.x, y: p.y }); }
  return out;
}
const within = (x, y, r, m = 0) => x > r.x - m + 1e-6 && x < r.x + r.w + m - 1e-6 && y > r.y - m + 1e-6 && y < r.y + r.h + m - 1e-6;
const passOf = z => z.pass || ZONES[z.kind]?.pass || 'no';
/**
 * Cheapest path across, then along, on lines through the points and the edges of everything marked. Those lines hold a shortest path around
 * boxes, so ends stay exactly where they were marked. Returns null when everything marked leaves no way through.
 */
function floorPath({ W, H, zones = [], a, b, clear, one, how, others = [], gap = 0, inWall = false }) {
  if (![a, b].every(p => p && p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H)) throw Error('A point is outside the drawing.'); if (zones.length > 80) throw Error('Up to 80 areas can be marked on one page.');
  const axis = (keep, more, top) => { const all = [...new Set([...keep, ...more.filter(v => v > 0 && v < top).sort((p, q) => p - q)])], out = []; for (const v of all.sort((p, q) => p - q)) { const n = out.length; if (n && v - out[n - 1] < .5) { if (keep.includes(v) && !keep.includes(out[n - 1])) out[n - 1] = v; else if (keep.includes(v) && v !== out[n - 1]) out.push(v); } else out.push(v); } return out; };
  const X = [], Y = []; for (const z of zones) { const m = passOf(z) === 'no' ? clear : 0; X.push(z.x - m, z.x + z.w + m, z.x + z.w / 2); Y.push(z.y - m, z.y + z.h + m, z.y + z.h / 2); if (m) { X.push(z.x, z.x + z.w); Y.push(z.y, z.y + z.h); } }
  for (const s of others) { const v = Math.abs(s.a.x - s.b.x) < .01; if (v) { X.push(s.a.x - (s.gap ?? gap), s.a.x + (s.gap ?? gap)); Y.push(s.a.y, s.b.y); } else { Y.push(s.a.y - (s.gap ?? gap), s.a.y + (s.gap ?? gap)); X.push(s.a.x, s.b.x); } }
  const xs = axis([a.x, b.x], X, W), ys = axis([a.y, b.y], Y, H), nx = xs.length, ny = ys.length; if (nx * ny > 160000) throw Error('Too many areas are marked on this page.');
  const rate = (x, y, flat) => {
    let k = inWall ? 2.2 : 1, easy = false;
    for (const z of zones) { const pass = passOf(z);
      if (pass === 'no') { if (!within(x, y, z, clear)) continue; const core = within(x, y, z), tied = [a, b].some(p => within(p.x, p.y, z, core ? 0 : clear)); if (!tied) return Infinity; k += 5; }
      else if (within(x, y, z)) { if (pass === 'easy') easy = true; else if (z.kind === 'wall' && inWall) k = Math.min(k, .5); else k += (z.kind === 'wall' ? how.wall : how.beam) * one / Math.max(1, Math.min(z.w, z.h)); } }
    if (easy && !inWall) k *= how.hall;
    for (const s of others) { const v = Math.abs(s.a.x - s.b.x) < .01; if (v === flat) continue; const x0 = Math.min(s.a.x, s.b.x), x1 = Math.max(s.a.x, s.b.x), y0 = Math.min(s.a.y, s.b.y), y1 = Math.max(s.a.y, s.b.y); const g = s.gap ?? gap; if (x >= x0 - g + 1e-6 && x <= x1 + g - 1e-6 && y >= y0 - g + 1e-6 && y <= y1 + g - 1e-6) k += s.dear ?? 8; }
    return k;
  };
  const right = new Float64Array(nx * ny).fill(Infinity), down = new Float64Array(nx * ny).fill(Infinity); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i; if (i + 1 < nx) right[o] = (xs[i + 1] - xs[i]) * rate((xs[i] + xs[i + 1]) / 2, ys[j], true); if (j + 1 < ny) down[o] = (ys[j + 1] - ys[j]) * rate(xs[i], (ys[j] + ys[j + 1]) / 2, false); }
  // State: point and whether it was reached along (0) or down (1).
  const best = new Float64Array(nx * ny * 2).fill(Infinity), from = new Int32Array(nx * ny * 2).fill(-1), heap = [], put = (c, s) => { let n = heap.length; heap.push([c, s]); while (n) { const p = n - 1 >> 1; if (heap[p][0] <= c) break; heap[n] = heap[p]; n = p; } heap[n] = [c, s]; }, take = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let n = 0; for (;;) { let k = 2 * n + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[n] = heap[k]; n = k; } heap[n] = last; } return top; };
  const at = p => ys.indexOf(p.y) * nx + xs.indexOf(p.x), start = at(a), goal = at(b), turn = how.turn * one; for (const d of [0, 1]) { best[start * 2 + d] = 0; put(0, start * 2 + d); }
  let end = -1; while (heap.length) { const [c, s] = take(); if (c > best[s]) continue; const o = s >> 1, d = s & 1; if (o === goal) { end = s; break; } const i = o % nx, j = (o / nx) | 0; for (const [t, w, e] of [[o + 1, i + 1 < nx ? right[o] : Infinity, 0], [o - 1, i ? right[o - 1] : Infinity, 0], [o + nx, j + 1 < ny ? down[o] : Infinity, 1], [o - nx, j ? down[o - nx] : Infinity, 1]]) { if (w === Infinity) continue; const n = c + w + (e === d ? 0 : turn), q = t * 2 + e; if (n < best[q] - 1e-9) { best[q] = n; from[q] = s; put(n, q); } } }
  if (end < 0) return null; const pts = []; for (let s = end; s >= 0; s = from[s]) { const o = s >> 1; pts.push({ x: xs[o % nx], y: ys[(o / nx) | 0] }); } return { pts: corners(pts.reverse()), cost: best[end] };
}
const pathPx = pts => pts.reduce((t, p, i) => i ? t + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0, 0);
/** Moves a square-cornered line sideways, for the conduits beside it. */
function beside(pts, d) {
  if (!d || pts.length < 2) return pts.map(p => ({ ...p })); const dir = pts.slice(1).map((p, i) => { const l = Math.hypot(p.x - pts[i].x, p.y - pts[i].y) || 1; return { x: (p.x - pts[i].x) / l, y: (p.y - pts[i].y) / l }; });
  return pts.map((p, i) => { const u = dir[Math.max(0, i - 1)], v = dir[Math.min(dir.length - 1, i)], n1 = { x: -u.y, y: u.x }, n2 = { x: -v.y, y: v.x }, k = 1 + n1.x * n2.x + n1.y * n2.y; return k < .05 ? { x: p.x + n1.x * d, y: p.y + n1.y * d } : { x: p.x + (n1.x + n2.x) * d / k, y: p.y + (n1.y + n2.y) * d / k }; });
}

/* ---------- Routes between floors ---------- */

const WAYS = [['Shortest', { hall: 1, wall: .6, beam: .8, turn: .3 }], ['Fewest bends', { hall: 1, wall: .6, beam: .8, turn: 6 }], ['Along the hallway', { hall: .3, wall: 1.5, beam: 1, turn: .5 }], ['Fewest wall and beam crossings', { hall: .9, wall: 9, beam: 9, turn: .4 }]];
const pageOf = (S, n) => S.pages?.[n] || null, fit = (S, n) => ({ W: S.sizes?.[n]?.W, H: S.sizes?.[n]?.H });
/** About a metre in pixels. Without a scale it is only a share of the page, used to weigh corners, never shown. */
const metre = (S, n) => { const p = pageOf(S, n); return good(p?.scale) ? 1 / p.scale : Math.max(fit(S, n).W || 0, fit(S, n).H || 0) / 45; };
const setOf = S => ({ ...SET, ...(S.routeSet || {}) });
const bank = (route, set) => route.method === 'tray' ? set.trayWide : ((route.count || 1) - 1) * (route.centres || centres(route.size));
/** Straight parts of other routes on this floor. Fire alarm and other wiring are kept apart from each other; routes of one kind only keep clear of each other's space. */
const near = (S, route, n, all) => (S.routes || []).filter(r => r !== route && r.id !== route.id && (all || (r.system === 'fire') !== (route.system === 'fire'))).flatMap(r => (chosen(r)?.legs || []).filter(l => l.page === n).flatMap(l => l.pts.slice(1).map((p, i) => ({ a: l.pts[i], b: p, ...((r.system === 'fire') === (route.system === 'fire') ? { dear: 1, room: (bank(r, setOf(S)) + bank(route, setOf(S))) / 2 + setOf(S).clear } : {}) }))));
const chosen = r => r.options?.[Math.min(r.pick || 0, r.options.length - 1)] || null;
const risersOn = page => (page?.risers || []).filter(r => String(r.name || '').trim());
/** Risers marked with the same name on both floors. One kept for fire alarm carries nothing else, and fire alarm uses it before any other. */
function shared(S, a, b) { return risersOn(pageOf(S, a)).flatMap(r => { const q = risersOn(pageOf(S, b)).find(z => same(z.name, r.name)); return q ? [{ name: r.name, fire: !!(r.fire || q.fire), at: { [a]: r, [b]: q } }] : []; }); }

/** What a route was planned from. When it no longer matches, the route has to be planned again. */
const basisKey = (S, r) => JSON.stringify([r.a, r.b, r.via, r.method, r.place, r.count, r.centres, r.size, r.system, setOf(S).clear, setOf(S).apart, setOf(S).trayWide, [...new Set([r.a?.page, r.b?.page])].map(n => { const p = pageOf(S, n); return [p?.scale, (p?.zones || []).map(z => [z.kind, z.pass, z.x, z.y, z.w, z.h]), risersOn(p).map(q => [q.name, q.x, q.y, !!q.fire])]; })]);
/** Up to `most` different routes. Each says in its name what it favours; none is called best. */
function alternatives(S, r, most = 5) {
  if (!r.a || !r.b) throw Error('Mark where the route starts and ends.'); if (!METHODS[r.method] || !SYSTEMS[r.system]) throw Error('Choose what to run.'); if (!whole(r.count, 24)) throw Error('Use 1 to 24 conduits or cables side by side.');
  const set = setOf(S), A = r.a.page, B = r.b.page, out = [], seen = new Set(), via = r.via || []; let tried = 0;
  const leg = (n, a, b, how, extra = []) => { const one = metre(S, n), page = pageOf(S, n), stops = [a, ...via.filter(v => v.page === n), b], pts = []; let cost = 0; for (let i = 1; i < stops.length; i++) { const q = floorPath({ ...fit(S, n), zones: page?.zones, a: stops[i - 1], b: stops[i], clear: (set.clear + bank(r, set) / 2) * one, one, how, others: [...near(S, r, n, true).map(s => ({ ...s, gap: s.room ? s.room * one : undefined })), ...extra.filter(s => s.page === n)], gap: set.apart * one, inWall: r.place === 'wall' && !page?.wall }); if (!q) return null; pts.push(...q.pts); cost += q.cost / one; } return { page: n, pts: corners(pts), cost }; };
  const add = (name, legs, riser) => { tried++; if (legs.some(l => !l)) return; const key = JSON.stringify(legs.map(l => [l.page, l.pts.map(p => [Math.round(p.x), Math.round(p.y)])])); if (seen.has(key)) return; seen.add(key); out.push({ name, riser: riser || null, legs: legs.map(({ page, pts }) => ({ page, pts })), cost: legs.reduce((t, l) => t + l.cost, 0) }); };
  const zones = [A, B].flatMap(n => pageOf(S, n)?.zones || []), ways = WAYS.filter(([n]) => n !== 'Along the hallway' || zones.some(z => passOf(z) === 'easy')).filter(([n]) => !/crossings/.test(n) || zones.some(z => passOf(z) === 'dear')), order = [...ways.filter(([n]) => n === 'Along the hallway'), ...ways.filter(([n]) => n !== 'Along the hallway')];
  if (A === B) {
    if (Math.hypot(r.a.x - r.b.x, r.a.y - r.b.y) < 2) throw Error('The start and end are at the same place.'); for (const [name, how] of order) add(name, [leg(A, r.a, r.b, how)]);
    // With only one way found, look for one that keeps off it.
    if (out.length === 1) { const l = out[0].legs[0]; add('Another way', [leg(A, r.a, r.b, WAYS[0][1], l.pts.slice(1).map((p, i) => ({ page: A, a: l.pts[i], b: p, dear: 1.5 })))]); }
  } else {
    const marked = shared(S, A, B), own = marked.filter(q => q.fire), all = r.system === 'fire' ? own.length ? own : marked : marked.filter(q => !q.fire); if (!marked.length) throw Error('Mark the riser on both floors, with the same name, before routing between them.'); if (!all.length) throw Error('The only riser these floors share is for fire alarm. Mark another one for this route.');
    const rough = all.map(q => ({ q, legs: [leg(A, r.a, q.at[A], order[0][1]), leg(B, q.at[B], r.b, order[0][1])] })).filter(z => z.legs.every(Boolean)).sort((p, q) => p.legs[0].cost + p.legs[1].cost - q.legs[0].cost - q.legs[1].cost).slice(0, 3);
    for (const { q, legs } of rough) add(order[0][0] + ', riser ' + q.name, legs, q.name); for (const { q } of rough.slice(0, 2)) for (const [name, how] of order.slice(1)) add(name + ', riser ' + q.name, [leg(A, r.a, q.at[A], how), leg(B, q.at[B], r.b, how)], q.name);
  }
  if (!out.length) throw Error('Everything marked leaves no way through. Move an area, or allow a route to cross it.'); return out.slice(0, most);
}
/** What the chosen route runs into now. Hand-drawn routes are checked the same way. */
function clashes(S, r) {
  const o = chosen(r), set = setOf(S), out = []; if (!o) return out;
  for (const l of o.legs) { const page = pageOf(S, l.page), one = metre(S, l.page), m = (set.clear + bank(r, set) / 2) * one, ends = [l.pts[0], l.pts.at(-1)]; let beside = 0;
    for (const z of page?.zones || []) { const pass = passOf(z), touch = k => l.pts.slice(1).some((p, i) => crosses(l.pts[i], p, z, k)), tied = k => ends.some(p => within(p.x, p.y, z, k)); if (pass === 'easy') continue;
      // Equipment can be marked as an obstruction and still be where the route ends.
      if (touch(0) ? pass === 'no' && tied(0) : pass !== 'no' || !touch(m - .5) || tied(m)) continue; out.push({ page: l.page, zone: z.id, kind: z.kind, level: pass === 'no' ? 'bad' : 'note', name: z.name || ZONES[z.kind]?.name || 'Area' }); }
    for (const s of near(S, r, l.page)) l.pts.slice(1).forEach((p, i) => { beside += together(l.pts[i], p, s.a, s.b, set.apart * one * .98); }); if (beside > one * .5) out.push({ page: l.page, kind: 'apart', level: 'warn', name: r.system === 'fire' ? 'other wiring' : 'fire alarm wiring', metres: good(page?.scale) ? beside * page.scale : null }); }
  return out;
}
function crosses(a, b, z, m) { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), e = 1e-6, l = z.x - m, r = z.x + z.w + m, t = z.y - m, d = z.y + z.h + m; if (x1 < l + e || x0 > r - e || y1 < t + e || y0 > d - e) return false; if (x1 - x0 < .01 || y1 - y0 < .01) return true; // a slanted hand-drawn line
  let u = 0, v = 1; for (const [p, q] of [[a.x - b.x, a.x - l], [b.x - a.x, r - a.x], [a.y - b.y, a.y - t], [b.y - a.y, d - a.y]]) { if (Math.abs(p) < 1e-12) { if (q < 0) return false; } else { const k = q / p; if (p < 0) u = Math.max(u, k); else v = Math.min(v, k); } } return v - u > 1e-9; }
/** How far two straight parts run side by side, closer than `gap`. */
function together(a, b, c, d, gap) { const v = Math.abs(a.x - b.x) < .01, w = Math.abs(c.x - d.x) < .01, h = Math.abs(a.y - b.y) < .01, k = Math.abs(c.y - d.y) < .01; if (v && w && Math.abs(a.x - c.x) < gap) return Math.max(0, Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) - Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y))); if (h && k && Math.abs(a.y - c.y) < gap) return Math.max(0, Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) - Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x))); return 0; }

/* ---------- Lengths and parts ---------- */

/**
 * Follows the chosen route from start to end. Lengths are null, never zero, when a page has no scale or a floor has no level.
 * Corners are taken as square, so a bent conduit is a little shorter than shown.
 */
function measure(S, r) {
  const o = chosen(r); if (!o) return null; const set = setOf(S), missing = [], steps = [], n = r.count || 1, wide = r.centres || centres(r.size), first = pageOf(S, o.legs[0].page), last = pageOf(S, o.legs.at(-1).page), many = r.method === 'tray' ? 1 : n, each = Array(many).fill(0); let flat = 0, up = 0, known = true;
  const rise = (len, page, at) => { if (len === null) { known = false; steps.push({ up: true, len: null, page, at }); } else if (len > .05) { up += len; for (let i = 0; i < many; i++) each[i] += len; steps.push({ up: true, len, page, at }); } }, end = p => p?.up === undefined || p.up === null ? null : p.up;
  const dropAt = (p, page) => page?.wall || r.place === 'wall' && end(p) === null ? 0 : Math.abs(heightOf(page, set) - (end(p) ?? heightOf(page, set)));
  rise(dropAt(r.a, first), o.legs[0].page, o.legs[0].pts[0]);
  o.legs.forEach((l, i) => {
    const page = pageOf(S, l.page), k = good(page?.scale) ? page.scale : null; if (!k) { known = false; missing.push('Page ' + (l.page + 1) + ' has no scale'); }
    if (i) { const p = pageOf(S, o.legs[i - 1].page), a = levelOf(p), b = levelOf(page); if (a === null || b === null) { missing.push('Enter the height of ' + (a === null ? 'page ' + (o.legs[i - 1].page + 1) : 'page ' + (l.page + 1))); rise(null, l.page, l.pts[0]); } else rise(Math.abs(b + heightOf(page, set) - a - heightOf(p, set)), l.page, l.pts[0]); }
    l.pts.slice(1).forEach((p, j) => { const beams = (page?.zones || []).filter(z => z.kind === 'beam' && passOf(z) === 'dear' && crosses(l.pts[j], p, z, 0)).length; steps.push({ up: false, len: k ? Math.hypot(p.x - l.pts[j].x, p.y - l.pts[j].y) * k : null, page: l.page, a: l.pts[j], b: p, beams }); });
    if (k) { flat += pathPx(l.pts) * k; for (let c = 0; c < many; c++) each[c] += pathPx(beside(l.pts, (c - (many - 1) / 2) * wide / k)) * k; }
  });
  rise(dropAt(r.b, last), o.legs.at(-1).page, o.legs.at(-1).pts.at(-1));
  // Bends and pull points. An offset under a beam is taken as two 30 degree bends.
  let bends = 0, offsets = 0, sum = 0, run = 0; const pulls = [], stretch = [], limit = (set.quarters || 4) * 90;
  const pull = (s, share) => { pulls.push({ page: s.page, x: s.up ? s.at.x : s.a.x + (s.b.x - s.a.x) * share, y: s.up ? s.at.y : s.a.y + (s.b.y - s.a.y) * share }); stretch.push(run); run = 0; sum = 0; };
  steps.forEach((s, i) => {
    const q = steps[i + 1], corner = !!q && (s.up !== q.up || !s.up), turn = (s.beams || 0) * 60 + (corner ? 90 : 0); let done = 0;
    if (corner) bends++; offsets += s.beams || 0; if (r.method !== 'emt') { run += s.len || 0; return; }
    if (sum && sum + turn > limit + .1) { done = s.up ? 0 : (s.len || 0) / 2; run += done; pull(s, .5); }
    if (good(set.pullMax) && s.len !== null) while (run + s.len - done > set.pullMax + 1e-9) { done += set.pullMax - run; run = set.pullMax; pull(s, done / s.len); }
    run += (s.len || 0) - done; sum += turn;
  }); stretch.push(run);
  const site = good(r.measured) ? r.measured : null, longest = Math.max(...each);
  return { known: known || site !== null, scaled: known, site, basis: site !== null ? 'measured' : known ? 'scaled' : 'sketch', missing: [...new Set(missing)], length: site ?? (known ? longest : null), total: site !== null ? site * many : known ? each.reduce((a, b) => a + b, 0) : null, each: site !== null ? each.map(() => site) : known ? each : null, flat: known ? flat : null, up: known ? up : null, bends, offsets, pulls, stretch: known ? stretch : null, floors: o.legs.length > 1 ? Math.abs(o.legs.at(-1).page - o.legs[0].page) : 0, walls: o.legs.reduce((t, l) => t + (pageOf(S, l.page)?.zones || []).filter(z => z.kind === 'wall' && !(r.place === 'wall') && l.pts.slice(1).some((p, i) => crosses(l.pts[i], p, z, 0))).length, 0), legs: o.legs.length };
}
/** Parts for one route. Without a length only the parts that a sketch can show are listed. */
function material(S, r) {
  const q = measure(S, r); if (!q) return null; const set = setOf(S), n = r.count || 1, more = 1 + (good(set.waste, true) ? set.waste : 0) / 100, rows = [], fire = r.system === 'fire' ? 'Fire alarm: ' : r.system === 'low' ? 'Low voltage: ' : '', add = (desc, qty, unit, basis) => qty > 0 && rows.push({ desc: fire + desc, qty: unit === 'm' ? Math.ceil(qty * 10 - 1e-6) / 10 : Math.ceil(qty - 1e-9), unit, basis }), trade = r.size ? r.size.split(' ')[0] + ' mm ' : '', len = q.basis === 'measured' ? 'measured' : 'scaled', part = q.known ? 'assumed' : 'sketch', pieces = q.pulls.length + 1;
  // A length measured on site keeps the shape of the drawn route.
  const drawn = q.scaled ? q.flat + q.up : 0, k = q.site !== null && drawn > 0 ? q.site / drawn : 1, flat = q.scaled ? q.flat * k : q.site, up = q.scaled ? q.up * k : 0, stretch = q.scaled ? q.stretch.map(v => v * k) : Array(pieces).fill((q.site || 0) / pieces), held = (L, near, gap) => L <= 0 ? 0 : L <= 2 * near ? 1 : Math.ceil((L - 2 * near) / gap - 1e-9) + 1;
  if (r.method === 'emt') {
    const gap = good(r.straps) ? r.straps : spacing(r.size); if (q.known) { add(trade + 'EMT', q.total * more, 'm', len); add(trade + 'EMT, ' + set.stick + ' m lengths', q.total * more / set.stick, 'each', 'assumed'); }
    const elbows = r.elbows ? q.bends * n : 0; add(trade + 'EMT ' + (r.elbows ? 'elbows' : 'bends made on site'), q.bends * n, 'each', part); add(trade + 'EMT offsets under beams', q.offsets * n, 'each', part); if (q.known) add(trade + 'EMT couplings', stretch.reduce((t, L) => t + Math.max(0, Math.ceil(L / set.stick - 1e-9) - 1), 0) * n + elbows * 2, 'each', 'assumed'); add(trade + 'EMT connectors', pieces * 2 * n, 'each', part);
    if (q.known) { const rack = r.hang === 'rack', supports = stretch.reduce((t, L) => t + held(L, set.near, gap), 0); if (!rack) add(trade + 'EMT straps', supports * n, 'each', 'assumed'); else { const wide = (n - 1) * (r.centres || centres(r.size)) + 2 * set.edge, hung = held(flat, set.near, gap), stood = up > .05 ? held(up, set.near, gap) : 0; hang(hung, stood, wide); add(trade + 'EMT strut clamps', (hung + stood) * n, 'each', 'assumed'); } }
    add('Pull boxes' + (q.known ? '' : ' (from bends only)'), q.pulls.length, 'each', part); if (q.known && whole(r.wires, 200)) add('Wire' + (r.wire ? ', ' + r.wire : '') + ', all conductors', q.each.reduce((t, L) => t + L + 2 * set.slack * pieces, 0) * r.wires * more, 'm', len);
  } else if (r.method === 'bx') {
    if (q.known) add((r.name2 || 'BX (AC90) cable'), (q.total + 2 * set.slack * n) * more, 'm', len); add('BX connectors', 2 * n, 'each', part); add('Anti-short bushings', 2 * n, 'each', part); if (q.known) add('Cable straps', held(q.length, set.nearBx, good(r.straps) ? r.straps : set.bxStraps) * n, 'each', 'assumed');
  } else {
    const plan = q.scaled ? Math.max(0, chosen(r).legs.reduce((t, l) => t + l.pts.length - 2, 0)) : q.bends, gap = good(r.straps) ? r.straps : set.traySpan;
    if (q.known) { const hold = Math.min(.3, flat / 4), t = flat > .1 ? T().support({ length: flat, span: gap, stock: set.section, first: hold, last: hold, width: set.trayWide, clearance: set.edge, drop: set.drop }) : null, tall = up > .05 ? Math.ceil(up / set.section - 1e-9) : 0; add('Cable tray, ' + round(set.trayWide * 1000) + ' mm wide', (flat + up) * more, 'm', len); add('Cable tray sections, ' + set.section + ' m', (flat + up) * more / set.section, 'each', 'assumed'); add('Tray splice sets', (t ? t.splices : 0) + tall + q.bends * 2, 'each', 'assumed'); hang(t ? t.count : 0, up > .05 ? held(up, .3, gap) : 0, t ? t.cross : set.trayWide + 2 * set.edge); }
    add('Tray bends, flat', plan, 'each', part); add('Tray bends, up or down', q.bends - plan, 'each', part);
  }
  function hang(hung, stood, wide) { add('Strut, cut to ' + round(wide * 1000, 1) + ' mm', (hung + stood) * wide, 'm', 'assumed'); add('Supports hung on two rods', hung, 'each', 'assumed'); add('Strut supports on the wall at risers and drops', stood, 'each', 'assumed'); add('Threaded rod', hung * 2 * set.drop, 'm', 'assumed'); add('Rod anchors', hung * 2, 'each', 'assumed'); add('Rod nuts and washers', hung * 4, 'each', 'assumed'); }
  return { measure: q, rows };
}
/** Every route added up. Routes without a length are listed apart and never mixed into the metres. */
function takeoff(S) {
  const sum = new Map(), sketch = new Map(), left = []; for (const r of S.routes || []) { const m = material(S, r); if (!m) { left.push(r.name + ' has no route yet.'); continue; } if (!m.measure.known) left.push(r.name + ' is a sketch: ' + (m.measure.missing.join('; ') || 'no scale') + '.'); for (const q of m.rows) { const to = m.measure.known ? sum : sketch, key = q.desc + '|' + q.unit, o = to.get(key), rank = ['assumed', 'scaled', 'measured']; if (!o) to.set(key, { ...q }); else { o.qty = round(o.qty + q.qty, 10); if (rank.indexOf(q.basis) < rank.indexOf(o.basis)) o.basis = q.basis; } } }
  return { rows: [...sum.values()], sketch: [...sketch.values()], left };
}
/** One box for each symbol a person has checked. Which box, and its size, is not decided here. */
function boxes(S) { const E = P(), names = { receptacle: 'receptacles', switch: 'switches', light: 'lights', fire: 'fire alarm devices', data: 'data outlets', box: 'junction boxes' }, n = {}; for (const page of Object.values(S.pages || {})) for (const k of page.marks || []) { const t = (S.types || []).find(q => q.id === k.type); if (t && names[t.kind] && E.markReviewed(k, t)) n[t.kind] = (n[t.kind] || 0) + 1; } return Object.keys(names).filter(k => n[k]).map(k => ({ desc: 'Boxes for ' + names[k], qty: n[k], unit: 'each', basis: 'counted' })); }

/* ---------- Space: used for the 3D view and the Revit file ---------- */

/** Lines the floors up on risers they share. Metres when everything is measured; otherwise made-up units, and it says so. */
function space(S, list = S.routes || []) {
  const set = setOf(S), nums = Object.keys(S.sizes || {}).map(Number).filter(n => S.sizes[n]?.W).sort((a, b) => a - b), real = nums.length > 0 && nums.every(n => good(pageOf(S, n)?.scale)) && (nums.length < 2 || nums.every(n => levelOf(pageOf(S, n)) !== null)), k = n => real ? pageOf(S, n).scale : 40 / Math.max(fit(S, n).W, fit(S, n).H), off = {}, loose = [];
  nums.forEach((n, i) => { if (!i) { off[n] = { x: 0, y: 0 }; return; } for (const m of nums.slice(0, i).reverse()) { const q = off[m] && shared(S, m, n)[0]; if (q) { off[n] = { x: off[m].x + q.at[m].x * k(m) - q.at[n].x * k(n), y: off[m].y + q.at[m].y * k(m) - q.at[n].y * k(n) }; return; } } off[n] = { x: 0, y: 0 }; loose.push(n); });
  const level = n => real ? levelOf(pageOf(S, n)) ?? 0 : nums.indexOf(n) * 5, high = n => real ? heightOf(pageOf(S, n), set) : 3, to = (n, p, z) => [off[n].x + p.x * k(n), off[n].y + p.y * k(n), level(n) + z];
  const floors = nums.map(n => ({ page: n, name: pageOf(S, n)?.floor?.name || 'Page ' + (n + 1), level: level(n), w: fit(S, n).W * k(n), h: fit(S, n).H * k(n), x: off[n].x, y: off[n].y, k: k(n), zones: (pageOf(S, n)?.zones || []).map(z => { const [x, y] = to(n, z, 0); return { kind: z.kind, name: z.name || ZONES[z.kind]?.name, x, y, w: z.w * k(n), h: z.h * k(n), low: z.kind === 'wall' || z.kind === 'keep' || z.kind === 'hall' ? 0 : high(n), high: z.kind === 'hall' ? .02 : high(n) + (z.kind === 'wall' || z.kind === 'keep' ? .3 : .45) }; }) }));
  const lines = list.flatMap(r => { const o = chosen(r); if (!o || o.legs.some(l => !off[l.page])) return []; const many = r.method === 'tray' ? 1 : r.count || 1, wide = r.centres || centres(r.size); return Array.from({ length: many }, (_, c) => { const pts = []; o.legs.forEach((l, i) => { const side = beside(l.pts, (c - (many - 1) / 2) * wide / k(l.page)), z = high(l.page), page = pageOf(S, l.page), drop = p => p?.up === undefined || p.up === null || page?.wall ? null : real ? p.up : 1; if (!i && drop(r.a) !== null) pts.push(to(l.page, side[0], drop(r.a))); for (const p of side) pts.push(to(l.page, p, z)); if (i === o.legs.length - 1 && drop(r.b) !== null) pts.push(to(l.page, side.at(-1), drop(r.b))); }); return { route: r.id, name: r.name, system: r.system, method: r.method, size: r.size, number: c + 1, pts: pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) > 1e-6) }; }); });
  return { real, loose, floors, lines };
}
/** The file for the Workbench add-in in Revit. It is input for Revit, not a Revit model. Only measured drawings are accepted. */
function toRevit(S, now = new Date()) {
  const Q = space(S), routes = (S.routes || []).filter(chosen); if (!routes.length) throw Error('Plan a route first.'); if (!Q.real) throw Error('Set the scale of every page, and the height of every floor, first. Revit needs measured positions.'); if (Q.loose.length) throw Error('Page ' + (Q.loose[0] + 1) + ' shares no riser with the other floors, so they cannot be lined up.');
  const stale = routes.find(r => !r.hand && r.key !== basisKey(S, r)); if (stale) throw Error(stale.name + ' has to be planned again first.'); const bad = routes.find(r => clashes(S, r).some(c => c.level === 'bad')); if (bad) throw Error(bad.name + ' runs through something marked as an obstruction.');
  const runs = []; for (const l of Q.lines) { if (l.method === 'bx') continue; const pts = l.pts.map(p => p.map(v => round(v, 1e4))); for (let i = 1; i < pts.length; i++) { const d = pts[i].map((v, j) => Math.abs(v - pts[i - 1][j])), far = d.indexOf(Math.max(...d)); d.forEach((v, j) => { if (j !== far && v > .05) throw Error(l.name + (far === 2 ? ' does not go straight up: line the riser up on both floors.' : ' has a slanted part. Revit export needs square corners.')); if (j !== far) pts[i][j] = pts[i - 1][j]; }); } runs.push({ route: l.name, number: l.number, system: l.system, kind: l.method === 'tray' ? 'tray' : 'conduit', nominalMm: l.method === 'tray' ? null : inch(l.size), widthMm: l.method === 'tray' ? round(setOf(S).trayWide * 1000) : null, points: pts.filter((p, i) => !i || p.some((v, j) => Math.abs(v - pts[i - 1][j]) > .02)) }); }
  if (!runs.length) throw Error('Only BX is planned. Revit has no cable to lengths here, so there is nothing to send.'); const segments = runs.reduce((t, r) => t + r.points.length - 1, 0); if (runs.length > 200 || segments > 1500) throw Error('That is more than the add-in takes at once: 200 conduits or 1500 straight parts.');
  return { units: 'm', planModel: { schemaVersion: 1, source: 'Electrical Workbench plan routes', created: now.toISOString(), status: 'Planning input. Not a Revit model, not a clash check and not an approved design.', plan: String(S.name || 'Plan').slice(0, 80), levels: Q.floors.map(f => ({ name: String(f.name).slice(0, 60), elevationM: f.level })), runs } };
}
/** Trade size to the inch size Revit lists, in millimetres. */
const inch = size => { const m = /\(([\d/-]+) in\)/.exec(size || ''); if (!m) throw Error('Choose a conduit size.'); const v = m[1].split('-').reduce((t, s) => { const [a, b] = s.split('/').map(Number); return t + (b ? a / b : a); }, 0); return round(v * 25.4, 100); };

/* ---------- Reviewed symbols to circuits ---------- */

const deviceType = (t, name) => t.kind === 'light' ? 'light' : t.kind === 'box' ? 'jbox' : t.kind === 'switch' ? /\b(4|four)[ -]?way/i.test(name) ? 'switch4' : /\b(3|three)[ -]?way/i.test(name) ? 'switch3' : 'switch1' : /gfc?i/i.test(name) ? 'gfci' : /split/i.test(name) ? 'split' : /t[ -]?slot|20 ?a\b/i.test(name) ? 'tslot' : 'recept';
/** The runs of one page as branch circuits. Every symbol on them must have been checked, and the list is made again from the marks each time. */
function circuits(S, n, now = Date.now()) {
  const E = P(), page = pageOf(S, n), out = []; if (!page?.runs?.length) throw Error('Plan the runs first.'); let open = 0;
  page.runs.forEach((run, i) => { const marks = run.stops.map(id => page.marks.find(k => k.id === id)).filter(Boolean), types = marks.map(k => S.types.find(t => t.id === k.type)); if (types.some(t => !['receptacle', 'light', 'switch', 'box'].includes(t?.kind))) throw Error('Run ' + (i + 1) + ' has a symbol that does not belong on a branch circuit here. Fire alarm and data stay on their own systems.'); open += marks.filter((k, j) => !E.markReviewed(k, types[j])).length; if (!marks.length) return;
    let legs = null; if (good(page.scale) && page.panel && S.set) { const s = S.set, up = t => page.wall ? 0 : s.up[t.kind] ?? .4; legs = E.runTakeoff({ panel: { ...page.panel, up: page.wall ? 0 : s.up.panel }, stops: marks.map((k, j) => ({ x: k.x + k.w / 2, y: k.y + k.h / 2, up: up(types[j]) })) }, { ...s, ...(page.wall ? { through: 'wall' } : {}), perPx: page.scale, end: s.method === 'bx' ? s.endBx : s.endEmt }).legs; }
    out.push({ name: String(run.name || (types.some(t => t.kind === 'receptacle') ? 'Receptacles' : 'Lights') + ' ' + (i + 1)).slice(0, 60), kind: types.some(t => t.kind === 'light' || t.kind === 'switch') && !types.some(t => t.kind === 'receptacle') ? 'light' : 'recept', devices: marks.map((k, j) => ({ id: k.id, type: deviceType(types[j], types[j].name), name: types[j].name, lenM: legs ? round(legs[j].length, 100) : null })) }); });
  if (open) throw Error('Check the ' + open + ' unreviewed ' + (open === 1 ? 'symbol' : 'symbols') + ' on these runs first.'); const data = { circuitVersion: 1, made: now, plan: String(S.name || '').trim() || 'Plan', page: n + 1, lengths: good(page.scale) ? 'scaled' : 'none', circuits: out }; if (!validCircuits(data, now)) throw Error('These runs could not be sent.'); return data;
}
const KINDS = ['recept', 'split', 'tslot', 'gfci', 'light', 'switch1', 'switch3', 'switch4', 'jbox'];
/** Checked again where it is received. A list older than ten minutes is refused. */
function validCircuits(q, now = Date.now()) { if (q?.circuitVersion !== 1 || typeof q.plan !== 'string' || !q.plan.trim() || !Number.isFinite(q.made) || q.made > now || now - q.made >= 600000 || !['scaled', 'none'].includes(q.lengths) || !Array.isArray(q.circuits) || !q.circuits.length || q.circuits.length > 84) return false; const ids = new Set(); return q.circuits.every(c => typeof c?.name === 'string' && !!c.name.trim() && ['recept', 'light'].includes(c.kind) && Array.isArray(c.devices) && c.devices.length > 0 && c.devices.length <= 60 && c.devices.every(d => typeof d?.id === 'string' && !!d.id && !ids.has(d.id) && !!ids.add(d.id) && KINDS.includes(d.type) && (d.lenM === null && q.lengths === 'none' || q.lengths === 'scaled' && good(d.lenM, true)))); }

/* ---------- A photo of a wall ---------- */

/**
 * Four corners of something flat with a known width and height give the plane of that wall. Returns the four picture corners to straighten,
 * the size to make, and metres for each pixel. Only things in that same plane are to scale.
 */
function wallPlane(q, W, H, wide, tall, D, most = 9e6) {
  if (!good(wide) || !good(tall) || wide > 100 || tall > 100) throw Error('Enter the real width and height.'); if (!D.convex(q)) throw Error('Tap the corners in order: top left, top right, bottom right, bottom left.');
  const h = D.homography(q, wide, tall), [a, b, c, d, e, f, g, i] = h, to = (x, y) => { const z = g * x + i * y + 1; return { x: (a * x + b * y + c) / z, y: (d * x + e * y + f) / z, z }; }, inv = (u, v) => { const m = [a - g * u, b - i * u, d - g * v, e - i * v], k = m[0] * m[3] - m[1] * m[2]; const p = u - c, r = v - f; return { x: (p * m[3] - m[1] * r) / k, y: (m[0] * r - m[2] * p) / k }; };
  // Follow each edge of the photo outward from the reference, and stop where the wall would run away towards the horizon.
  const box = { l: 0, r: wide, t: 0, b: tall }, far = { x: Math.max(wide, tall) * 8, y: Math.max(wide, tall) * 8 }; for (let n = 0; n <= 40; n++) for (const [u, v] of [[W * n / 40, 0], [W * n / 40, H], [0, H * n / 40], [W, H * n / 40]]) { const p = inv(u, v); if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || to(p.x, p.y).z < .25) continue; box.l = Math.max(-far.x, Math.min(box.l, p.x)); box.r = Math.min(wide + far.x, Math.max(box.r, p.x)); box.t = Math.max(-far.y, Math.min(box.t, p.y)); box.b = Math.min(tall + far.y, Math.max(box.b, p.y)); }
  for (let n = 0; n < 60 && [[box.l, box.t], [box.r, box.t], [box.r, box.b], [box.l, box.b]].some(([x, y]) => to(x, y).z < .25); n++) { box.l *= .9; box.t *= .9; box.r = wide + (box.r - wide) * .9; box.b = tall + (box.b - tall) * .9; }
  const w = box.r - box.l, t = box.b - box.t, px = Math.max(Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) / wide, Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y) / tall), k = Math.min(px, Math.sqrt(most / (w * t)), 6000 / Math.max(w, t)), size = { w: Math.max(60, Math.round(w * k)), h: Math.max(60, Math.round(t * k)) };
  return { corners: [[box.l, box.t], [box.r, box.t], [box.r, box.b], [box.l, box.b]].map(([x, y]) => { const p = to(x, y); return { x: p.x, y: p.y }; }), size, scale: w / size.w, wide: w, tall: t };
}

const api = { ZONES, METHODS, SYSTEMS, BASIS, SET, spacing, centres, setOf, floorPath, pathPx, beside, corners, alternatives, chosen, shared, risersOn, basisKey, clashes, crosses, measure, material, takeoff, boxes, space, toRevit, inch, circuits, validCircuits, wallPlane, passOf, levelOf, heightOf };
if (node) module.exports = api; else root.EWBRoute = api;
})(typeof window !== 'undefined' ? window : globalThis);
