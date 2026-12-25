'use strict';
// Made-up floor plans with a known answer, for testing "Count symbols on a plan". No real drawing is used.
// Everything is drawn at 150 units to the inch. Each plan returns its SVG and where every symbol was put.
function random(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
const T = (x, y, s, size = 14, more = '') => `<text x="${x}" y="${y}" font-size="${size}" font-family="Liberation Sans, Arial, sans-serif" fill="#000" stroke="none" ${more}>${s}</text>`;
// Drawn about 0,0, with the wall below at y = 0 for the wall-mounted ones.
const SYMBOLS = {
  duplex: { text: 'DUPLEX RECEPTACLE', kind: 'receptacle', wall: true, svg: '<circle cx="0" cy="-15" r="10" fill="#fff"/><path d="M-4 -30V0M4 -30V0"/>' },
  gfi: { text: 'GFCI RECEPTACLE', kind: 'receptacle', wall: true, svg: '<circle cx="0" cy="-15" r="10" fill="#fff"/><path d="M-4 -30V0M4 -30V0M-10 -15H10"/>' },
  quad: { text: 'QUAD RECEPTACLE', kind: 'receptacle', wall: true, svg: '<circle cx="0" cy="-15" r="10" fill="#fff"/><path d="M-4 -30V0M4 -30V0M-15 -19H15M-15 -11H15"/>' },
  light: { text: 'CEILING LIGHT FIXTURE', kind: 'light', svg: '<circle r="13" fill="#fff"/><path d="M-9 -9L9 9M9 -9L-9 9"/>' },
  pot: { text: 'RECESSED POT LIGHT', kind: 'light', svg: '<circle r="9" fill="#fff"/><circle r="4" fill="#000"/>' },
  troffer: { text: '2X4 LED TROFFER', kind: 'light', svg: '<rect x="-30" y="-15" width="60" height="30" fill="#fff"/><path d="M-30 -5H30M-30 5H30"/>' },
  exit: { text: 'EXIT SIGN', kind: 'light', svg: '<circle r="12" fill="#fff"/><path d="M0 -12A12 12 0 0 1 0 12Z" fill="#000"/><path d="M-12 0H-22"/>' },
  data: { text: 'DATA OUTLET', kind: 'data', wall: true, svg: '<path d="M-11 0H11L0 -20Z" fill="#fff"/>' },
  smoke: { text: 'SMOKE DETECTOR', kind: 'fire', svg: '<circle r="12" fill="#fff"/>' + T(-8.5, 5, 'SD', 12) },
  s: { text: 'SINGLE POLE SWITCH', kind: 'switch', letters: 'S', svg: T(-6, 7, 'S', 20) },
  s3: { text: 'THREE WAY SWITCH', kind: 'switch', letters: 'S3', svg: T(-6, 7, 'S', 20) + T(8, 11, '3', 11) }
};
const ROOMS = ['LIVING ROOM', 'KITCHEN', 'BEDROOM 1', 'BEDROOM 2', 'OFFICE', 'CORRIDOR', 'STORAGE', 'MEETING', 'LOBBY', 'SERVICE', 'DINING', 'LAUNDRY'];
function plan({ seed = 1, cols = 4, rows = 3, room = 420, legend = true, each = 1, only = null, shapes = Object.keys(SYMBOLS) } = {}) {
  const rnd = random(seed), pick = a => a[Math.floor(rnd() * a.length)], left = 120, top = 140, W = left + cols * room + (legend ? 620 : 120), H = top + rows * room * .8 + 140, truth = [], body = [], names = [], h = room * .8, use = only || shapes, wallOnes = use.filter(k => SYMBOLS[k].wall), open = use.filter(k => !SYMBOLS[k].wall), arcs = [];
  const put = (k, x, y, turn) => { truth.push({ type: k, x, y: y, turn }); const s = SYMBOLS[k], t = turn * Math.PI / 180, dy = s.wall ? (k === 'data' ? -10 : -15) : 0; truth[truth.length - 1].cx = x - Math.sin(t) * dy; truth[truth.length - 1].cy = y + Math.cos(t) * dy; body.push(`<g transform="translate(${x} ${y}) rotate(${turn})">${s.svg}</g>`); };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = left + c * room, y = top + r * h, spots = []; body.push(`<path d="M${x} ${y}H${x + room}V${y + h}H${x}Z M${x + 6} ${y + 6}H${x + room - 6}V${y + h - 6}H${x + 6}Z"/>`);
    body.push(`<path d="M${x + room / 2 - 40} ${y + h - 6}V${y + h - 86}A80 80 0 0 1 ${x + room / 2 + 40} ${y + h - 6}"/>`); names.push(T(x + room / 2 - 60, y + h / 2 + 52, pick(ROOMS), 16) + T(x + room / 2 - 48, y + h / 2 + 72, (100 + r * 10 + c) + '  ' + (9 + Math.floor(rnd() * 20)) + '.' + Math.floor(rnd() * 9) + ' m2', 12));
    for (let i = 0; i < 6 * each && wallOnes.length; i++) { const side = i % 4, u = 50 + rnd() * (side % 2 ? h - 100 : room - 100); const [px, py, t] = side === 0 ? [x + u, y + 6, 180] : side === 1 ? [x + room - 6, y + u, 270] : side === 2 ? [x + u, y + h - 6, 0] : [x + 6, y + u, 90]; if (side === 2 && Math.abs(px - x - room / 2) < 78 || spots.some(s => Math.hypot(s[0] - px, s[1] - py) < 52)) continue; spots.push([px, py]); put(pick(wallOnes), px, py, t); }
    const from = truth.length; for (let i = 0; i < 4 * each && open.length; i++) { const px = x + 80 + rnd() * (room - 160), py = y + 66 + rnd() * (h * .5 - 80); if (spots.some(s => Math.hypot(s[0] - px, s[1] - py) < 74)) continue; spots.push([px, py]); const k = pick(open); put(k, px, py, k === 'troffer' && rnd() < .4 ? 90 : 0); }
    const lit = truth.slice(from); for (let i = 1; i < lit.length; i++) arcs.push(`<path stroke-dasharray="7 4" d="M${lit[i - 1].x} ${lit[i - 1].y}Q${(lit[i - 1].x + lit[i].x) / 2 + 26} ${(lit[i - 1].y + lit[i].y) / 2 - 26} ${lit[i].x} ${lit[i].y}"/>`);
    // Things that are not electrical: a toilet, a sink and a column.
    body.push(`<ellipse cx="${x + 34}" cy="${y + h - 40}" rx="11" ry="15"/><rect x="${x + room - 60}" y="${y + h - 46}" width="34" height="24" rx="6"/><rect x="${x + room / 2 - 7}" y="${y + h / 2 - 7}" width="14" height="14" fill="#000"/>`);
  }
  for (let c = 0; c <= cols; c++) body.push(`<circle cx="${left + c * room}" cy="60" r="20"/>${T(left + c * room - 6, 66, 'ABCDEFG'[c], 18)}<path stroke-dasharray="14 5 3 5" d="M${left + c * room} 80V${top}"/>`);
  const area = { x: left + cols * room + 60, y: top - 30, w: 500, h: 60 + shapes.length * 52 };
  if (legend) { names.push(T(area.x + 10, area.y + 24, 'ELECTRICAL LEGEND', 20)); shapes.forEach((k, i) => { const y = area.y + 66 + i * 52, s = SYMBOLS[k]; body.push(`<g transform="translate(${area.x + 50} ${y + (s.wall ? 14 : 0)})">${s.svg}</g>`); names.push(T(area.x + 120, y + 6, s.text, 16)); }); body.push(`<rect x="${area.x}" y="${area.y}" width="${area.w}" height="${area.h}"/>`); }
  names.push(T(left, H - 60, 'SECOND FLOOR LIGHTING AND POWER PLAN   SCALE 1:50', 20));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/><g fill="none" stroke="#000" stroke-width="1.6">${arcs.join('')}${body.join('')}</g>${names.join('')}</svg>`;
  return { svg, W, H, truth, area, legend: shapes.map((k, i) => ({ type: k, x: area.x + 50, y: area.y + 66 + i * 52 })) };
}
/** Compares found markers with the answer. */
function score(truth, found, reach = 16) {
  const left = truth.slice(); let right = 0, wrongKind = 0; const extra = [];
  for (const f of found) { const x = f.x + f.w / 2, y = f.y + f.h / 2; let at = -1, d = reach; left.forEach((t, i) => { const n = Math.hypot(t.cx - x, t.cy - y); if (n < d) { d = n; at = i; } }); if (at < 0) extra.push(f); else { if (left[at].type === f.type) right++; else { wrongKind++; f.was = left[at].type; } left.splice(at, 1); } }
  return { total: truth.length, right, wrongKind, extra: extra.length, missed: left.length, left, extras: extra };
}
module.exports = { plan, score, SYMBOLS, random };
