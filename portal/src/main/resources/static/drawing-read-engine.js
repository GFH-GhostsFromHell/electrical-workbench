/*
 * Turns the words and lines of a drawing into a panel schedule or a one-line drawing. No page code here.
 *
 *  - The words come from the PDF itself, or from the text reader (text-reader.js) for a photo.
 *  - Lines are long straight runs of ink. Everything that is not a letter is wiped before the words are read.
 *  - A one-line is followed upward: from each piece of equipment, along its line, to the next equipment or bus above.
 * It is a first draft of the drawing. Every value is shown for checking before it is used.
 */
(function (root) {
'use strict';
const P = typeof module === 'object' && module.exports ? require('./plan-takeoff-engine.js') : root.EWBPlan;
const INK = 1, mid = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, cx = b => b.x + b.w / 2, cy = b => b.y + b.h / 2;

/* ---------- Straightening ---------- */

/** The 8 numbers that take a straight W x H rectangle to four corners (top left, top right, bottom right, bottom left). */
function homography(q, W, H) {
  const to = [[0, 0], [W, 0], [W, H], [0, H]], m = [];
  to.forEach(([x, y], i) => { const { x: u, y: v } = q[i]; m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r; if (Math.abs(m[p][c]) < 1e-9) throw Error('Move the corners farther apart.'); [m[c], m[p]] = [m[p], m[c]]; for (let r = 0; r < 8; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j < 9; j++) m[r][j] -= k * m[c][j]; } }
  return m.map((r, i) => r[8] / r[i]);
}
/** Four corners must go round one way, without crossing. */
const convex = q => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], k = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (!k || s && Math.sign(k) !== s) return false; s = Math.sign(k); } return s > 0; };
/** Size of the straightened picture: the longer of each pair of opposite sides. */
function flatSize(q, max = 9e6) { const d = (a, b) => Math.hypot(q[a].x - q[b].x, q[a].y - q[b].y), w = Math.max(d(0, 1), d(3, 2)), h = Math.max(d(0, 3), d(1, 2)), k = Math.min(1, Math.sqrt(max / (w * h))); return { w: Math.max(8, Math.round(w * k)), h: Math.max(8, Math.round(h * k)) }; }
/** Copies the picture inside the four corners into a straight one. RGBA in, RGBA out. */
function flatten(src, W, H, q, size = flatSize(q)) {
  const { w, h } = size, [a, b, c, d, e, f, g, i] = homography(q, w, h), out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const z = g * x + i * y + 1, u = (a * x + b * y + c) / z, v = (d * x + e * y + f) / z, x0 = Math.floor(u), y0 = Math.floor(v); out[o + 3] = 255;
    if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) { const s = (Math.min(H - 1, Math.max(0, y0)) * W + Math.min(W - 1, Math.max(0, x0))) * 4; out[o] = src[s]; out[o + 1] = src[s + 1]; out[o + 2] = src[s + 2]; continue; }
    const s = (y0 * W + x0) * 4, r = u - x0, t = v - y0, n = s + W * 4; for (let k = 0; k < 3; k++) out[o + k] = (src[s + k] * (1 - r) + src[s + 4 + k] * r) * (1 - t) + (src[n + k] * (1 - r) + src[n + 4 + k] * r) * t;
  }
  return { data: out, w, h };
}

/* ---------- Lines and letters ---------- */

/** Splits a page into straight lines and a clean black on white picture of the letters alone. */
function split(g, W, H) {
  const p = P.page(g, W, H), f = p.f, all = P.pieces(p, { x: 0, y: 0, w: W, h: H }, 200000), small = all.filter(b => b.h > 7 && b.h < H / 12 && b.w < b.h * 1.8 && b.w > b.h * .15 && b.n > 12), u = Math.max(9, mid(small.map(b => b.h)) || 20), L = Math.round(u * 2.6);
  const hor = new Uint8Array(W * H), ver = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0, s = -1, o = y * W; x <= W; x++) { const on = x < W && f[o + x] & INK; if (on && s < 0) s = x; else if (!on && s >= 0) { if (x - s >= L) hor.fill(INK, o + s, o + x); s = -1; } }
  for (let x = 0; x < W; x++) for (let y = 0, s = -1; y <= H; y++) { const on = y < H && f[y * W + x] & INK; if (on && s < 0) s = y; else if (!on && s >= 0) { if (y - s >= L) for (let k = s; k < y; k++) ver[k * W + x] = INK; s = -1; } }
  const segs = (m, flat) => P.pieces({ f: m, W, H }, { x: 0, y: 0, w: W, h: H }, 50000).filter(b => (flat ? b.w : b.h) >= L && (flat ? b.h : b.w) < u * 2.2).map(({ x, y, w, h }) => ({ x, y, w, h }));
  const H1 = joinUp(segs(hor, true), u, true), V1 = joinUp(segs(ver, false), u, false);
  // Letters: what is left once lines, symbols and specks are gone.
  const rest = new Uint8Array(W * H); for (let i = 0; i < rest.length; i++) if (f[i] & INK && !hor[i] && !ver[i]) rest[i] = INK;
  const out = new Uint8Array(W * H).fill(255), q = { f: rest, W, H }, keep = P.pieces(q, { x: 0, y: 0, w: W, h: H }, 200000).filter(b => b.h <= u * 2.4 && b.w <= u * 12 && (b.w <= u * 3.5 || dense(b)) && b.n > Math.max(3, u * u / 90) && !(Math.min(b.w, b.h) < u * .22 && nearLine(b) || b.h < u * .16 && b.w > u * .5 || b.w < 3 && b.h > u * .5 || b.w < u * .2 && b.h > u * 1.35));
  // Letters that touch each other cross most columns twice or more. A winding or a curve crosses each column once.
  function dense(b) { let runs = 0, cols = 0; for (let x = b.x; x < b.x + b.w; x++) { let c = 0, on = false; for (let y = b.y; y < b.y + b.h; y++) { const i = rest[y * W + x]; if (i && !on) c++; on = !!i; } if (c) { cols++; runs += c; } } return runs / Math.max(1, cols) > 1.3; }
  function nearLine(b) { for (let y = Math.max(0, b.y - 3); y < Math.min(H, b.y + b.h + 3); y++) for (let x = Math.max(0, b.x - 3); x < Math.min(W, b.x + b.w + 3); x++) if (hor[y * W + x] | ver[y * W + x]) return true; return false; }
  // The soft edge left beside a line is not part of a letter.
  const edge = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) if (hor[i] | ver[i]) edge[i] = edge[i - 1] = edge[i + 1] = edge[i - W] = edge[i + W] = 1;
  const paper = p.kind === 'photo' ? evened(g, W, H) : g, from = p.kind === 'dark' ? i => 255 - g[i] : i => paper[i];
  for (const b of keep) { const x0 = Math.max(0, b.x - 2), y0 = Math.max(0, b.y - 2), x1 = Math.min(W, b.x + b.w + 2), y1 = Math.min(H, b.y + b.h + 2); for (let y = y0; y < y1; y++) for (let x = x0, i = y * W + x0; x < x1; x++, i++) if (rest[i] || !edge[i] && !(f[i] & INK)) out[i] = from(i); }
  return { letters: out, unit: u, across: H1, down: V1, kind: p.kind, slant: slant(H1, V1, hor, ver, W, H, u) };
}
/** The corners of the page as its own long lines show them, or null when the picture is already straight or has too few lines. */
function slant(across, down, hor, ver, W, H, u) {
  const end = (m, s, flat, far) => { const n = flat ? s.w : s.h, k = Math.max(3, Math.round(Math.min(n * .1, u))); let t = 0, c = 0; for (let i = 0; i < k; i++) for (let j = 0; j < (flat ? s.h : s.w); j++) { const a = far ? n - 1 - i : i, x = s.x + (flat ? a : j), y = s.y + (flat ? j : a); if (m[y * W + x]) { t += flat ? y : x; c++; } } return c ? t / c : null; };
  const lean = (list, m, flat) => list.filter(s => (flat ? s.w : s.h) > u * 6).map(s => { const a = end(m, s, flat, false), b = end(m, s, flat, true), n = flat ? s.w : s.h; return a === null || b === null ? null : { at: flat ? s.y + s.h / 2 : s.x + s.w / 2, k: (b - a) / n, n }; }).filter(Boolean);
  // Straight-line fit of lean against position, long lines counting more. Bad lines are dropped once.
  const line = (list, size) => { const go = l => { let w = 0, x = 0, y = 0, xx = 0, xy = 0; for (const p of l) { w += p.n; x += p.n * p.at; y += p.n * p.k; xx += p.n * p.at * p.at; xy += p.n * p.at * p.k; } const v = w * xx - x * x, b = l.length > 2 && v > w * w * size * size * .02 ? (w * xy - x * y) / v : 0, a = (y - b * x) / w; return q => a + b * q; }; if (!list.length) return () => 0; const m = mid(list.map(p => p.k)), good = list.filter(p => Math.abs(p.k - m) < .06), f = go(good), off = good.map(p => Math.abs(p.k - f(p.at))), lim = Math.max(.004, mid(off) * 3); return go(good.filter((p, i) => off[i] <= lim)); };
  const a = lean(across, hor, true), b = lean(down, ver, false); if (a.length + b.length < 3) return null; const h = line(a, H), v = line(b, W), top = h(0), low = h(H), left = v(0), right = v(W); if (Math.max(...[top, low, left, right].map(Math.abs)) < .003) return null;
  // Lines through the middle of each edge, met at the corners.
  const meet = (y0, k, x0, q) => { const y = (y0 + k * (x0 - W / 2 - q * H / 2)) / (1 - k * q); return { x: x0 + q * (y - H / 2), y }; }; return [meet(0, top, 0, left), meet(0, top, W, right), meet(H, low, W, right), meet(H, low, 0, left)];
}
/** The same picture with even light: each pixel against the brightness of the paper around it. */
function evened(g, W, H) {
  const B = 32, w = Math.ceil(W / B), h = Math.ceil(H / B), grid = new Float32Array(w * h), out = new Uint8Array(g.length), hist = new Uint16Array(256);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { hist.fill(0); let c = 0; for (let y = j * B; y < Math.min(H, j * B + B); y += 2) for (let x = i * B; x < Math.min(W, i * B + B); x += 2) { hist[g[y * W + x]]++; c++; } let t = 0, v = 255; while (v > 0 && (t += hist[v]) < c * .2) v--; grid[j * w + i] = Math.max(20, v); }
  for (let y = 0; y < H; y++) { const v = Math.max(0, Math.min(h - 1.001, y / B - .5)), j = v | 0, t = v - j, j2 = Math.min(h - 1, j + 1); for (let x = 0, o = y * W; x < W; x++) { const q = Math.max(0, Math.min(w - 1.001, x / B - .5)), i = q | 0, r = q - i, i2 = Math.min(w - 1, i + 1), b = (grid[j * w + i] * (1 - r) + grid[j * w + i2] * r) * (1 - t) + (grid[j2 * w + i] * (1 - r) + grid[j2 * w + i2] * r) * t; out[o + x] = Math.min(255, g[o + x] * 250 / b); } }
  return out;
}
/** A slanted or broken line arrives in several bits. Bits that carry on from each other become one. */
function joinUp(list, u, flat) {
  const a = flat ? 'x' : 'y', n = flat ? 'w' : 'h', b = flat ? 'y' : 'x', m = flat ? 'h' : 'w', out = []; list.sort((p, q) => p[a] - q[a]);
  for (const s of list) { const o = out.find(o => s[a] - (o[a] + o[n]) < u * .8 && s[a] + s[n] > o[a] && Math.abs(s[b] + s[m] / 2 - o.end) < u * .5); if (!o) { out.push({ ...s, end: s[b] + s[m] / 2, gaps: [] }); continue; }
    if (s[a] > o[a] + o[n] + 1) o.gaps.push(s[a]); if (s[a] + s[n] > o[a] + o[n]) o.end = s[b] + s[m] / 2; const x = Math.min(o.x, s.x), y = Math.min(o.y, s.y), r = Math.max(o.x + o.w, s.x + s.w), d = Math.max(o.y + o.h, s.y + s.h); Object.assign(o, { x, y, w: r - x, h: d - y }); }
  return out;
}

/* ---------- Words ---------- */

const fixed = s => s.replace(/[|\\\[\]{}“”"«»_]/g, ' ').replace(/[—–]/g, '-').replace(/\s+/g, ' ').trim();
/** Words side by side become lines of text. */
function lines(words) {
  // Transformer windings and fuse curves come back as made-up words such as VWV or ANA.
  words = words.filter(w => !(/^[VWANM\\/|\]\[]{2,}$/i.test(w.s) && (w.sure ?? 100) < 88) && !(/^[A-Z]{1,3}$/i.test(w.s) && (w.sure ?? 100) < 50));
  const out = []; for (const w of words.map(w => ({ ...w, s: fixed(digits(w.s)) })).filter(w => /[A-Za-z0-9]/.test(w.s)).sort((a, b) => a.x - b.x)) {
    const l = out.filter(l => Math.abs(cy(l.last) - cy(w)) < Math.max(l.last.h, w.h) * .55 && w.x - (l.x + l.w) < Math.max(l.last.h, w.h) * 1.5 && w.x - (l.x + l.w) > -w.h * .6 && Math.min(l.last.h, w.h) > Math.max(l.last.h, w.h) * .45).sort((a, b) => b.x + b.w - a.x - a.w)[0];
    if (!l) { out.push({ s: w.s, x: w.x, y: w.y, w: w.w, h: w.h, sure: w.sure ?? 100, last: w }); continue; }
    const x = Math.min(l.x, w.x), y = Math.min(l.y, w.y); l.s += ' ' + w.s; l.w = Math.max(l.x + l.w, w.x + w.w) - x; l.h = Math.max(l.y + l.h, w.y + w.h) - y; l.x = x; l.y = y; l.sure = Math.min(l.sure, w.sure ?? 100); l.last = w;
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x).map(({ last, ...l }) => l);
}
const n = s => { const v = Number(String(s).replace(/,/g, '')); return Number.isFinite(v) ? v : null; };
/** Letters the reader mixes up with digits, only where a number is expected. */
const digits = s => s.replace(/(?<=\d)[oO](?=\d|\b|[Aa]\b)/g, '0').replace(/(?<=\d)[lI](?=\d)/g, '1').replace(/(?<=\d)S(?=\d)/g, '5').replace(/\bS[0O](?=A\b|KA|\/)/g, '50').replace(/\b(PANEL)([A-RT-Z]\d?|\d[A-Z]?)\b/g, '$1 $2');
/** 13.8 kV, 600/347 V, 208Y/120 V: the voltage between phases. */
function voltsIn(s) {
  const out = [], used = [], hit = (m, v) => { if (used.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return; used.push([m.index, m.index + m[0].length]); if (v >= 100 && v <= 500000) out.push([m.index, nominal(v)]); };
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*KV\b(?!A)/gi)) hit(m, n(m[1]) * 1000);
  for (const m of s.matchAll(/\b(\d{3,5})\s*(?:Y\s*)?\/\s*(\d{3,4})\s*Y?\s*V?/gi)) { const a = n(m[1]), b = n(m[2]), r = a / b; if (r > 1.6 && r < 2.1 || r < .63 && r > .47) hit(m, Math.max(a, b)); }
  for (const m of s.matchAll(/\b(\d{3,5})\s*V(?:OLTS?)?\b/gi)) hit(m, n(m[1]));
  for (const m of s.matchAll(/\b(120|208|240|347|416|480|600|2400|4160|13800|27600)(?=\s*[-–:]\s*\d{3})/g)) hit(m, n(m[1]));
  return out.sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}
/** A reading within 3 % of a usual voltage is that voltage with a digit misread. */
const nominal = v => [120, 208, 240, 277, 347, 416, 480, 600, 2400, 4160, 13800, 25000, 27600, 44000].find(k => Math.abs(k - v) / k < .03) || v;

/* ---------- Panel schedule ---------- */

const STANDARD = new Set([15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200]);
const HEADS = [['cct', /^(C[CEGK0][TRI1]|CKT|CIR|CIRC|CIRCUIT|CRT|NO|CCT\.?NO|CKT\.?NO|#|CCT#|CKT#)\.?$/i], ['name', /^(DESCRIPTION|DESC|LOAD\s?SERVED|SERVED|SERVES|SERVING|DESIGNATION|NAME|LOCATION)\.?$/i], ['amps', /^(BKR|BRKR|BREAKER|TRIP|AMPS?|C\.?B\.?|OCP|OCPD|RATING|SIZE)\.?$/i], ['poles', /^(POLES?|P|NO\.?POLES)\.?$/i], ['load', /^(VA|\(VA\)|W|\(W\)|WATTS|KW|\(KW\)|KVA|\(KVA\)|LOAD|LOAD\(\w+\))\.?$/i], ['phase', /^(PH|PHASE|PHS|0|Ø)\.?$/i]];
function kindOf(name) {
  const t = ' ' + name.toUpperCase() + ' ';
  if (/\bSPARE\b/.test(t)) return 'spare'; if (/\bEV\b|EVSE|CAR CHARG|VEHICLE/.test(t)) return 'ev'; if (/LIGHT|\bLTG|LTS\b|LUMIN|POT ?L|EXIT|LAMP/.test(t)) return 'light'; if (/WATER HEAT|HOT WATER|\bDHW|\bHWT|\bWH\b|\bHW TANK/.test(t)) return 'water'; if (/DRYER/.test(t) && !/HAND/.test(t)) return 'dryer'; if (/\bRANGE\b|\bSTOVE|\bOVEN|COOKTOP/.test(t)) return 'range'; if (/\bRTU|ROOF ?TOP|\bA\/?C\b|AIR COND|CONDENS|HEAT PUMP|\bAHU|MINI ?SPLIT|COOLING/.test(t)) return 'ac'; if (/HEAT|BASEBOARD|FORCE ?FLOW|\bUH-?\d|\bBB\b/.test(t)) return 'heat'; if (/\bFAN|PUMP|MOTOR|COMPRESSOR|\bEF-?\d|ELEVATOR|OPENER|\bDOOR OP/.test(t)) return 'motor'; if (/RECEP|\bREC\b|\bRCPT|\bPLUGS?\b|OUTLET|GFI|GFCI|\bCONV/.test(t)) return 'recept'; return 'other';
}
/** Circuits, and the panel's own values, from the words of one panel schedule. */
/** `down` are the table's own upright lines, when it has them. */
function schedule(raw, down = []) {
  const words = raw.map(w => ({ ...w, s: fixed(digits(w.s)) })).filter(w => w.s && !((w.sure ?? 100) < 35 && w.s.length < 3) && !/^[-.,'=~:;]+$/.test(w.s)), u = mid(words.map(w => w.h)) || 12, what = s => HEADS.find(([, r]) => r.test(s.replace(/[:.]$/, '')))?.[0];
  // The heading row is the one with the most column names on it.
  const rowOf = (w, tall = .7) => words.filter(q => Math.abs(cy(q) - cy(w)) < u * tall); let best = [], at = null;
  for (const w of words) { const k = what(w.s); if (!k) continue; const row = rowOf(w, 1.1).filter(q => what(q.s)), sorts = new Set(row.map(q => what(q.s))).size; if (sorts >= 2 && sorts * 10 + row.length > best.length * 1 + new Set(best.map(q => what(q.s))).size * 10) { best = row; at = w; } }
  if (!at || !(best.some(q => what(q.s) === 'cct') || best.some(q => what(q.s) === 'amps'))) throw Error('No panel schedule was found. Include the heading row, such as CCT, DESCRIPTION and BREAKER, and take the picture straight on.');
  const top = mid(best.map(cy)), cols = []; for (const q of best.sort((a, b) => a.x - b.x)) { const k = what(q.s), was = cols.at(-1); if (was && was.k === k && q.x - was.end < u * 1.6) { was.x = (was.from + q.x + q.w) / 2; was.end = q.x + q.w; was.text += ' ' + q.s; } else cols.push({ k, x: cx(q), from: q.x, end: q.x + q.w, text: q.s }); }
  const unitText = words.filter(q => cy(q) < top + u * 2.4 && cy(q) > top - u * 2.4).map(q => q.s).join(' '), unit = /KVA/i.test(unitText) ? ['VA', 1000] : /\bKW|\(KW/i.test(unitText) ? ['W', 1000] : /\bWATTS|\(W\)/i.test(unitText) ? ['W', 1] : ['VA', 1];
  const by = k => cols.filter(c => c.k === k), names = by('name'), ccts = by('cct'), left = Math.min(...words.map(w => w.x)), right = Math.max(...words.map(w => w.x + w.w));
  // Most schedules mirror the right side; some repeat the left side instead.
  const two = ccts.length > 1 || names.length > 1 || by('amps').length > 1, ph = by('phase'), order = cols.map(c => c.k).filter(k => k !== 'cct' && k !== 'phase'), mirrored = order.join() === [...order].reverse().join() || ccts.length > 1 && names.length > 1 && ccts[0].x < names[0].x && ccts.at(-1).x > names.at(-1).x;
  const cut = !two ? Infinity : mirrored ? (() => { const m = (cols[0].x + cols.at(-1).x) / 2, a = cols.filter(c => c.x < m && c.k !== 'phase').at(-1), b = cols.find(c => c.x >= m && c.k !== 'phase'); return ph.length === 1 && a && b && ph[0].x > a.x && ph[0].x < b.x ? ph[0].x : a && b ? (a.end + b.from) / 2 : m; })() : (() => { const i = cols.findIndex((c, i) => i && c.k === cols[0].k); return i > 0 ? cols[0].k === 'cct' ? (cols[i - 1].end + cols[i].from) / 2 : cols[i - 1].end + u * 1.2 : (left + right) / 2; })();
  // Which column a word is in: the printed grid when there is one, otherwise halfway between the headings.
  const grid = down.filter(v => v.h > u * 5 && v.y < top + u * 2).map(cx).sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > u * .8), drawn = grid.length > 3 && cols.every((c, i) => cols.slice(i + 1).every(o => grid.some(x => x > Math.min(c.x, o.x) && x < Math.max(c.x, o.x))));
  const edges = drawn ? grid : cols.slice(1).map((c, i) => (cols[i].end + c.from) / 2), cell = x => edges.filter(e => e < x).length, kinds = new Map(cols.map(c => [cell(c.x), c.k])); if (drawn && two) { const a = cell(names[0]?.x ?? 0), b = cell(names.at(-1)?.x ?? 0); if (names.length > 1) { if (!by('cct').some(c => c.x < cut)) for (let i = 1; i < a; i++) if (!kinds.has(i)) kinds.set(i, 'cct'); if (!by('cct').some(c => c.x > cut)) for (let i = b + 1; i < grid.length; i++) if (!kinds.has(i)) kinds.set(i, 'cct'); } }
  const column = w => kinds.get(cell(cx(w)));
  // A total or note line ends the table.
  const body = words.filter(w => cy(w) > top + u * 1.2), end = Math.min(Infinity, ...body.filter(w => /^(TOTALS?|SUB-?TOTAL|CONNECTED|DEMAND|NOTES?:?|REMARKS)$/i.test(w.s)).map(w => cy(w) - u * .6)), table = body.filter(w => cy(w) < end), sides = [];
  for (const s of two ? [0, 1] : [0]) {
    const mine = table.filter(w => two ? (s ? cx(w) > cut : cx(w) <= cut) : true), rows = []; for (const w of mine.sort((a, b) => cy(a) - cy(b))) { const r = rows.at(-1); if (r && cy(w) - r.y < u * .75) { r.list.push(w); r.y = mid(r.list.map(cy)); } else rows.push({ y: cy(w), list: [w] }); }
    sides.push(rows.map(r => {
      const o = { y: r.y, cct: null, amps: null, poles: null, load: null, name: [], sure: 100 }, put = (k, v, w) => { if (o[k] === null || (w.sure ?? 100) > (o[k + 'Sure'] ?? 0)) { o[k] = v; o[k + 'Sure'] = w.sure ?? 100; } }; r.list.sort((a, b) => a.x - b.x);
      for (const w of r.list) {
        const t = w.s.replace(/^[^\w(#.]+|[,;:.'’]+$/g, ''), k = column(w), v = /^[\d,.]+$/.test(t) ? n(t) : null; let m; if (!t) continue;
        if (k === 'name') { o.name.push(w); if (w.sure !== undefined && t.length > 1) o.sure = Math.min(o.sure, w.sure); }
        else if ((m = /^(\d{2,4})\s?A?[TF]?[\/\-x]([123])P?$/i.exec(t)) && STANDARD.has(+m[1])) { put('amps', +m[1], w); put('poles', +m[2], w); }
        else if ((m = /^([123])P?[\/\-x](\d{2,4})A?$/i.exec(t)) && STANDARD.has(+m[2])) { put('poles', +m[1], w); put('amps', +m[2], w); }
        else if ((m = /^([123lI])P$/i.exec(t))) put('poles', +m[1] || 1, w);
        else if (k === 'amps') { const d = +t.replace(/\D/g, ''), e = Math.floor(d / 10); if (STANDARD.has(d)) put('amps', d, w); else if (/4$/.test(t) && STANDARD.has(e)) { put('amps', e, w); o.sure = 0; } else if (d) o.sure = 0; }
        else if ((m = /^(\d{2,4})A[TF]?$/i.exec(t)) && STANDARD.has(+m[1]) && k !== 'load') put('amps', +m[1], w);
        else if (k === 'cct' && v >= 1 && v <= 84 && v % 1 === 0) put('cct', v, w);
        else if (k === 'poles' && v >= 1 && v <= 3) put('poles', v, w);
        else if (k === 'load') { const q = n(t.replace(/(?:K?VA|K?W)$/i, '')); if (q !== null) { put('load', q, w); if (o.load === q) o.dot = /\./.test(t); } else if (/\d/.test(t)) o.sure = 0; }
        else if (/^[A-Za-z]{3,}/.test(t) && !drawn) o.name.push(w);
      }
      o.name = o.name.map(w => w.s).join(' ').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9)]+$/g, ''); return o;
    }));
  }
  // Rows are evenly spaced, so a circuit number that could not be read follows from the ones that could.
  const ys = sides.flat().map(r => r.y).sort((a, b) => a - b), gaps = ys.slice(1).map((y, i) => y - ys[i]).filter(g => g > u * .8), pitch = gaps.length ? mid(gaps.filter(g => g < Math.min(...gaps) * 1.5)) : u * 2, votes = new Map();
  const odd = s => two ? s : 0, step = two || sides[0].filter(r => r.cct).every((r, i, a) => !i || (r.cct - a[i - 1].cct) % 2 === 0) && sides[0].filter(r => r.cct).length > 2 ? 2 : 1;
  const readNos = sides.flatMap((rows, s) => rows.filter(r => r.cct).map(r => ({ r, s }))), slope = (() => { const k = []; for (const a of readNos) for (const b of readNos) if (a.s === b.s && b.r.cct > a.r.cct) k.push((b.r.y - a.r.y) / ((b.r.cct - a.r.cct) / step)); return k.length ? mid(k) : pitch; })();
  const zero = sides.map((rows, s) => { const v = rows.filter(r => r.cct).map(r => r.y - (r.cct - 1 - odd(s)) / step * slope); return v.length ? mid(v) : null; }), first = zero.find(z => z !== null) ?? ys[0];
  // A small decimal point is easily lost: 1.5 kVA must not become 15. Where the column has decimals, or the breaker could never carry it, the reading is a tenth and is marked.
  if (unit[1] === 1000) { const all = sides.flat().filter(r => r.load), dotted = all.filter(r => r.dot).length > all.length * .3; for (const r of all) if (!r.dot) { const heavy = r.amps && r.load > r.amps * .36 * Math.max(1, r.poles || 1); if (heavy || dotted && r.load >= 10) r.load /= 10; if (heavy || dotted) r.loadSure = 0; } }
  const list = []; sides.forEach((rows, s) => { let open = null; for (const r of rows) {
    const line = Math.round((r.y - (zero[s] ?? first)) / slope), slot = line * step + 1 + odd(s); if (slot < 1 || slot > 84) continue; const own = r.cct === null && /^(\d{1,2})\s+(?=[A-Za-z])/.exec(r.name), blank = !r.name || /^[-"'.]+$/.test(r.name);
    if (own && +own[1] === slot) r.name = r.name.slice(own[0].length);
    if (open && open.left > 0 && blank && slot === open.next) { if (r.load) { open.c.load = (open.c.load || 0) + r.load * unit[1]; if (r.loadSure < 45) open.c.guess = true; } open.left--; open.next += 2; continue; }
    if (blank && !r.amps || /^(SPACE|BLANK|PROVISION)\b/i.test(r.name)) { open = null; continue; }
    const c = { slot, name: blank ? '' : r.name.slice(0, 60), amps: r.amps, poles: r.poles || 1, load: r.load, unit: unit[0], guess: !!(r.cct && r.cct !== slot || readNos.length < 3 || r.sure < 60 || blank || !r.amps || !r.poles && by('poles').length || r.amps && r.ampsSure < 45 || r.poles && r.polesSure < 45 || r.load && r.loadSure < 45) }; if (r.load) c.load = r.load * unit[1]; list.push(c); open = { c, left: c.poles - 1, next: slot + 2 };
  } });
  // A one-pole breaker beside an empty row may really be a two or three-pole breaker.
  for (const c of list) { const s = two ? (c.slot + 1) % 2 : 0, next = sides[s].find(r => Math.round((r.y - (zero[s] ?? first)) / slope) * step + 1 + odd(s) === c.slot + step); if (c.poles === 1 && step === 2 && next && !next.name && !next.amps && !/^SPA/i.test(c.name)) c.guess = true; }
  // Small numbers read badly on their own. These cells are worth a second, closer look.
  const doubt = []; if (drawn) sides.forEach((rows, s) => { for (const r of rows) if (r.name) for (const [i, k] of kinds) { if (!['amps', 'poles', 'load'].includes(k) || !i || i >= grid.length) continue; const x = grid[i - 1], w = grid[i] - x; if (two && (x + w / 2 > cut) !== !!s) continue; if (r[k] !== null && r[k + 'Sure'] >= 90) continue; doubt.push({ x: x + 2, y: r.y - slope * .46, w: w - 4, h: slope * .92, k }); } });
  const above = lines(words.filter(w => cy(w) < top - u * .9)).map(l => l.s), foot = lines(words.filter(w => cy(w) > end)).map(l => l.s), head = above.join(' '), v = voltsIn(head)[0] || null;
  const name = /\b(?:PANEL(?:BOARD)?|PNL)\b\s*(?:SCHEDULE|NAME|DESIGNATION|NO\.?|ID)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9.\/-]*(?:\s?-\s?[A-Z0-9]+)?)/i.exec(head)?.[1] || '', amps = /(\d{2,4})\s*A(?:MPS?)?\b/i.exec(digits(head));
  if (!list.length) throw Error('The heading row was found, but no circuits below it. Try a closer, sharper picture.');
  return { name: /^(SCHEDULE|VOLT|MAIN|NAME)/i.test(name) ? '' : name, volts: v, phase: /\b(3\s*(PH|PHASE|Ø|P\b)|THREE)|Y\/|4\s*W/i.test(head) ? 3 : /\b(1\s*(PH|PHASE|Ø)|SINGLE)|120\/240/i.test(head) ? 1 : null, main: amps ? +amps[1] : null, circuits: list.sort((a, b) => a.slot - b.slot), foot, doubt };
}
/** Circuits in the form the panel editor keeps. */
function circuits(s, KINDS) {
  return s.circuits.map(c => { const kind = c.kind || kindOf(c.name), k = KINDS[kind], load = c.load || 0; return { kind, name: c.name || 'Circuit ' + c.slot, poles: c.poles, qty: load ? 1 : 0, each: load ? Math.round((c.unit === 'VA' ? load * k.pf : load) * 100) / 100 : 0, unit: 'W', cont: k.cont, demand: 100, breaker: c.amps, size: '', material: 'copper', lenM: null, factor: null, slot: c.slot }; });
}

/* ---------- One-line ---------- */

const SOURCE = ['utility', 'generator'], BARS = ['bus', 'splitter', 'panel', 'switchgear', 'mcc'], DEVICE = ['breaker', 'fuse', 'switch', 'ats', 'starter', 'vfd', 'recloser'];
/** What a line of text says it is. `strong` names the equipment; a bare rating such as 200A/3P is weak. */
function typeOf(s) {
  const t = ' ' + s.toUpperCase() + ' ', yes = (type, strong = true) => ({ type, strong });
  if (/\b(ATS|MTS|TRANSFER)\b/.test(t)) return yes('ats'); if (/\bGEN(ERATOR|SET)?\b|\bGEN-?\d|\bDG-?\d/.test(t)) return yes('generator'); if (/\bMCC\b|MCC-?\w|MOTOR CONTROL/.test(t)) return yes('mcc'); if (/SWITCHGEAR|SWITCHBOARD|\bSWGR|\bSWBD|\bMSB\b|MAIN DIST/.test(t)) return yes('switchgear');
  if (/\bSPLITTER\b/.test(t)) return yes('splitter'); if (/\b(PANEL|PNL|MDP|CDP|SDP|PDP|LOAD ?CENTRE|LOAD ?CENTER)\b|\b(LP|RP|PP|DP|MDP|CDP|PNL|EP)-?\s?\w{1,4}\b/.test(t)) return yes('panel'); if (/\bXFMR|TRANSFORMER|\bT(X|R)-?\s?\d|\bXF-?\d/.test(t)) return yes('transformer');
  if (/\bVFD|\bVSD|\bDRIVE\b/.test(t)) return yes('vfd'); if (/STARTER|\bFVNR|\bFVR\b|CONTACTOR/.test(t)) return yes('starter'); if (/KVAR|CAPACITOR/.test(t)) return yes('capacitor'); if (/UTILITY|\bHYDRO\b|INCOMING|\bGRID\b|SERVICE ENTR|SUPPLY AUTH|FROM POLE/.test(t)) return yes('utility');
  if (/\bBUS\b|BUSBAR/.test(t)) return yes('bus'); if (/\d\s*HP\b/.test(t) || /\b(MOTOR|PUMP|FAN|COMPRESSOR|CONVEYOR|BLOWER|CHILLER|ELEVATOR)\b|\b(EF|SF|RF|P)-\d/.test(t)) return yes('motor'); if (/\bFUSED?\b|\bFUSES\b|\bFU-?\d|\d\s*AF?\s*FU|\bCLASS\s?[JRTLC]\b|\bHRCI?/.test(t)) return yes('fuse'); if (/\bDISC(ONNECT)?\b|\bDS-?\d|\bSWITCH\b|\bSW-?\d/.test(t)) return yes('switch');
  if (/\bBREAKER|\bC\.?B\.?-?\d*\b|\bACB|\bMCCB|\bVCB/.test(t)) return yes('breaker'); if (/\d\s*KVA\b/.test(t) && /\d{3}\S*\s*[-–:]\s*\d{3}|KV\s*[-–:\/]/.test(t)) return yes('transformer'); if (/\d\s*KVA\b/.test(t)) return { type: 'transformer', strong: false };
  if (/^\s*\d{2,4}\s*A?\s*[TF]?[\/,\s-]+\s*[1-4]\s*P\b|\b[1-4]\s*P[\/,\s-]+\d{2,4}\s*A?[TF]?\b|\d\s*A[TF]\b/.test(t)) return { type: 'breaker', strong: false }; if (/\b(RTU|AHU|HEATER|HEATING|LIGHTING|LOADS?|CHARGER|EVSE?|UPS|RECEPT\w*|OVEN|WELDER)\b/.test(t)) return yes('load'); if (/\d\s*KW\b/.test(t)) return { type: 'load', strong: false }; return null;
}
const WIRE = /#\s*\d|\bAWG|\bKCMIL|\bMCM|\bCU\b|\bAL\b.*\d|\bEMT\b|\bRW90|\bTECK/i;
/** Ratings printed in a label. Only what is there: a value that was not read stays empty. */
function valuesOf(type, text) {
  const s = digits(text.toUpperCase()), out = {}, one = r => { const m = r.exec(s); return m ? n(m[1]) : null; }, amps = one(/(\d{2,5})\s*A(?:MPS?|T)?\b(?!F)/) ?? one(/(\d{2,4})\s*AF\b/), kva = one(/(\d+(?:\.\d+)?)\s*KVA\b/), ka = one(/(\d+(?:\.\d+)?)\s*KA(?:IC)?\b/), v = voltsIn(s), kw = one(/(\d+(?:\.\d+)?)\s*KW\b/);
  if (type === 'utility') Object.assign(out, { volts: v[0] ?? null, faultKA: ka }); else if (type === 'generator') Object.assign(out, { volts: v[0] ?? null, kva: kva ?? (kw ? Math.round(kw / .8 * 10) / 10 : null) });
  else if (type === 'transformer') { const z = /(?:Z\s*=?\s*|%\s*Z\s*=?\s*)(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*%/.exec(s); Object.assign(out, { kva, vp: v.length > 1 ? v[0] : null, volts: v.length > 1 ? v.at(-1) : v[0] ?? null, z: z ? n(z[1] ?? z[2]) : null }); }
  else if (['switchgear', 'mcc'].includes(type) || DEVICE.includes(type)) { out.rating = (type === 'fuse' ? one(/(\d{1,4})\s*A?F?\s*(?:CLASS|HRC|FUSES?\b)/) : null) ?? amps ?? one(/^\D{0,6}(\d{2,4})\s*[\/-]\s*[123]\s*P/); if (ka && 'kaic' in { kaic: 1 } && !['switch', 'ats', 'starter', 'vfd'].includes(type)) out.kaic = ka; }
  else if (type === 'panel' || type === 'bus' || type === 'splitter') out.rating = amps; else if (type === 'motor') { const f = /(\d+)\s*[-\s]\s*(\d)\/(\d)\s*HP/.exec(s) || /()(\d)\/(\d)\s*HP/.exec(s); out.hp = f ? (n(f[1]) || 0) + f[2] / f[3] : one(/(\d+(?:\.\d+)?)\s*HP\b/); if (/FLA/.test(s)) out.fla = one(/(\d+(?:\.\d+)?)\s*(?:A\s*)?FLA/) ?? one(/FLA\s*=?\s*(\d+(?:\.\d+)?)/); } else if (type === 'load') Object.assign(out, { kw, kva, amps }); else if (type === 'capacitor') out.kvar = one(/(\d+(?:\.\d+)?)\s*KVAR/);
  return out;
}
/** The equipment's own name: its label without the ratings. */
function tagOf(type, list) {
  const clean = list.map(s => digits(s).replace(/\b\d{3,5}\s*Y?\s*[\/-]\s*\d{3}\S*/g, ' ').replace(/\b\d+(?:\.\d+)?\s*(?:KVA|KVAR|KW|KV|KA(?:IC)?|HP|A[TF]?|AMPS?|V|FLA)\b/gi, ' ').replace(/\b[1-4]\s*(?:PH|PHASE|P|W|Ø)\b/gi, ' ').replace(/\bZ\s*=?\s*[\d.]+\s*%?|[\d.]+\s*%\s*Z?/gi, ' ').replace(/[\/,;:=%]+(?=\s|$)|(?:^|\s)[\/,;:=%-]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(s => /[A-Za-z]{2}|[A-Za-z]-?\d/.test(s)), t = clean.join(' ').replace(/^(PANEL(BOARD)?|PNL|TRANSFORMER|XFMR|BREAKER)\s+(?=\S*\d|[A-Z]{1,4}\b)/i, ''); return (DEVICE.includes(type) ? t.replace(/\b(FUSED?|FUSES|DISC(ONNECT)?|CLASS\s?\w|SWITCH|BREAKER|TYPE|C\.?B\.?(?!\w))\b\.?/gi, ' ').replace(/\s+/g, ' ').trim() : t).replace(/^[A-Z]\s+(?=[A-Z]{4,})/, '').slice(0, 40);
}
/** Labels, what feeds each one, and the text that was not used. */
function oneLine(words, art) {
  const u = art.unit, all = lines(words).filter(l => l.sure === undefined || l.sure > 20 || typeOf(l.s)?.strong), groups = [], unused = [];
  const rects = boxes(art, u), boxOf = l => rects.filter(r => cx(l) > r.x && cx(l) < r.x + r.w && cy(l) > r.y && cy(l) < r.y + r.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  for (const l of all) {
    if (/^[A-Z]$/i.test(l.s) && !/^[MG]$/i.test(l.s)) continue; if (WIRE.test(l.s)) { unused.push(l.s); continue; } const t = typeOf(l.s), r = boxOf(l);
    const g = groups.filter(g => { const last = g.list.at(-1), gap = l.y - (last.y + last.h), size = Math.max(l.h, last.h); if (g.rect !== r) return false; if (t?.strong && g.type?.strong && t.type !== g.type.type) return false; if (r) return gap < size * 3; return gap < size * 1.25 && gap > -size * .5 && (Math.abs(l.x - last.x) < size * 1.6 || Math.abs(cx(l) - cx(last)) < size * 1.6 || Math.abs(l.x + l.w - last.x - last.w) < size); }).at(-1);
    if (g) { g.list.push(l); if (t && (!g.type || t.strong && !g.type.strong)) g.type = t; } else groups.push({ list: [l], type: t, rect: r });
  }
  const items = []; for (const g of groups) { const x = Math.min(...g.list.map(l => l.x)), y = Math.min(...g.list.map(l => l.y)), box = { x, y, w: Math.max(...g.list.map(l => l.x + l.w)) - x, h: Math.max(...g.list.map(l => l.y + l.h)) - y }, text = g.list.map(l => l.s).join(' ');
    if (/^[MG]$/i.test(text)) { g.lone = true; items.push({ type: /M/i.test(text) ? 'motor' : 'generator', tag: '', text, box, rect: g.rect, lone: true, props: {} }); continue; } if (!g.type) { unused.push(text); continue; }
    // A voltage and an amount of kA with nothing else is a note on the bus, not equipment.
    items.push({ type: g.type.type, tag: tagOf(g.type.type, g.list.map(l => l.s)), text, box, rect: g.rect, props: valuesOf(g.type.type, text), sure: Math.min(...g.list.map(l => l.sure ?? 100)) }); }
  // An M in a circle belongs to the motor named beside it.
  for (const m of items.filter(i => i.lone)) if (items.some(i => i !== m && !i.lone && (i.type === m.type || m.type === 'motor' && i.type === 'load') && Math.abs(cy(i.box) - cy(m.box)) < u * 5 && Math.abs(cx(i.box) - cx(m.box)) - (i.box.w + m.box.w) / 2 < u * 6)) items.splice(items.indexOf(m), 1);
  link(items, art, rects, u); return { items, unused };
}
/** Closed rectangles made of straight lines, such as a panel drawn as a box. */
function boxes(art, u) {
  const out = []; for (const a of art.across) for (const b of art.across) { if (b.y - a.y < u * 1.8 || b.y - a.y > u * 30 || Math.abs(a.x - b.x) > u || Math.abs(a.x + a.w - b.x - b.w) > u || a.w > u * 60) continue; const side = x => art.down.some(v => Math.abs(cx(v) - x) < u && v.y < a.y + u * 1.2 && v.y + v.h > b.y - u * .8); if (side(a.x) && side(a.x + a.w)) out.push({ x: a.x, y: a.y, w: a.w, h: b.y + b.h - a.y }); } return out;
}
function link(items, art, rects, u) {
  const edge = s => rects.some(r => s.x > r.x - u && s.x + s.w < r.x + r.w + u && (Math.abs(s.y - r.y) < u || Math.abs(s.y + s.h - r.y - r.h) < u)), bars = art.across.filter(s => s.w > u * 4 && !edge(s)).map(s => ({ ...s, item: null })), down = art.down, taken = new Set();
  const reach = (v, x) => Math.abs(cx(v) - x) < u * 1.3;
  for (const i of items.filter(i => BARS.includes(i.type) && !i.rect)) { const near = bars.filter(b => !b.item && i.box.x + i.box.w > b.x - u * 5 && i.box.x < b.x + b.w + u * 5 && Math.min(Math.abs(i.box.y - b.y - b.h), Math.abs(b.y - i.box.y - i.box.h), Math.abs(cy(i.box) - b.y)) < u * 3.2 && down.filter(v => cx(v) > b.x - u && cx(v) < b.x + b.w + u && Math.min(Math.abs(v.y - b.y), Math.abs(v.y + v.h - b.y)) < u * 1.5).length).sort((p, q) => Math.abs(cy(i.box) - p.y) - Math.abs(cy(i.box) - q.y) || q.w - p.w)[0]; if (near) { near.item = i; i.bar = near; } }
  for (const i of items) {
    if (i.bar) { i.at = { x: null, y: i.bar.y }; continue; } if (i.rect) { i.at = { x: i.rect.x + i.rect.w / 2, y: i.rect.y, box: i.rect }; continue; }
    const far = v => Math.max(0, v.x - (i.box.x + i.box.w), i.box.x - (v.x + v.w)), v = down.filter(v => v.y - u * 6 < cy(i.box) && v.y + v.h + u * 6 > cy(i.box) && far(v) < u * 9).sort((a, b) => far(a) + off(a) - far(b) - off(b))[0]; // A device breaks the line it sits on. A line that runs straight past the label belongs to something else.
    function off(v) { const y = cy(i.box); return Math.max(0, v.y - y, y - v.y - v.h) * .5 + (!BARS.includes(i.type) && v.y < y - u * 2 && v.y + v.h > y + u * 2 && !twin(v) && !(v.gaps || []).some(g => Math.abs(g - y) < u * 2.5) ? u * 7 : 0); }
    // The side of a breaker drawn as a box is not the line it sits on.
    const on = v && twin(v) && down.filter(c => Math.abs(cx(c) - cx(v)) > u * .4 && Math.abs(cx(c) - cx(v)) < u * 3.5 && (Math.abs(c.y + c.h - v.y) < u * 1.2 || Math.abs(c.y - v.y - v.h) < u * 1.2)).sort((a, b) => b.h - a.h)[0];
    i.at = v ? { x: cx(on || v), y: cy(i.box) } : null;
  }
  function twin(v) { return down.some(c => Math.abs(cx(c) - cx(v)) > u * .8 && Math.abs(cx(c) - cx(v)) < u * 5 && Math.abs(c.y - v.y) < u * .7 && Math.abs(c.h - v.h) < u); }
  const extra = []; const feeder = (x, y, me, deep = 0) => {
    if (deep > 30) return null; let best = null; const offer = (yy, what) => { if (yy < y - u * .3 && (!best || yy > best.y)) best = { y: yy, what }; };
    for (const i of items) if (i !== me && i.at && !i.bar) { if (i.at.box) { if (x > i.at.box.x - u * .6 && x < i.at.box.x + i.at.box.w + u * .6) offer(i.at.box.y + i.at.box.h * .9, i); } else if (Math.abs(i.at.x - x) < u * 1.3) offer(i.at.y, i); }
    for (const b of bars) if (b !== me?.bar && b !== me && x > b.x - u && x < b.x + b.w + u) offer(b.y, b); if (!best) return null;
    // The line has to be drawn: a long empty gap means these two are not joined.
    const parts = down.filter(v => reach(v, x) && v.y < y && v.y + v.h > best.y).sort((a, b) => a.y - b.y); let at = best.y; for (const v of parts) { if (v.y - at > u * 9) return null; at = Math.max(at, v.y + v.h); } if (!parts.length || y - at > u * 9) return null;
    if (!('across' in best.what) && !bars.includes(best.what)) return best.what; const b = best.what; if (b.item) return b.item;
    const ups = down.filter(v => cx(v) > b.x - u && cx(v) < b.x + b.w + u && v.y < b.y - u * 1.5 && Math.abs(v.y + v.h - b.y) < u * 1.6), downs = down.filter(v => cx(v) > b.x - u && cx(v) < b.x + b.w + u && v.y + v.h > b.y + u * 1.5 && Math.abs(v.y - b.y) < u * 1.6 || cx(v) > b.x - u && cx(v) < b.x + b.w + u && v.y < b.y - u && v.y + v.h > b.y + u * 1.5);
    if (downs.length > 1) { const i = { type: 'bus', tag: '', text: '', box: { x: b.x, y: b.y, w: b.w, h: Math.max(4, b.h) }, props: { rating: null }, bar: b, at: { x: null, y: b.y }, made: true }; b.item = i; extra.push(i); items.push(i); return i; }
    return ups.length ? feeder(cx(ups[0]), b.y, b, deep + 1) : null;
  };
  const feed = i => { if (SOURCE.includes(i.type) || !i.at) return null; if (i.bar) { const b = i.bar, ups = down.filter(v => cx(v) > b.x - u && cx(v) < b.x + b.w + u && v.y < b.y - u * 1.5 && v.y + v.h > b.y - u * 1.6); for (const v of ups) { const f = feeder(cx(v), b.y, i); if (f) return f; } return null; } if (i.at.box) { const all = new Set(); for (const v of down.filter(v => cx(v) > i.at.box.x && cx(v) < i.at.box.x + i.at.box.w && Math.abs(v.y + v.h - i.at.box.y) < u * 1.6)) { const f = feeder(cx(v), i.at.box.y, i); if (f) all.add(f); } if (all.size) { const [f, g] = all; if (g && i.type === 'ats') i.also = g; return f; } return feeder(i.at.x, i.at.box.y, i); } return feeder(i.at.x, i.at.y, i); };
  for (let k = 0; k < items.length; k++) items[k].from = feed(items[k]);
  items.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x); items.forEach((i, k) => { i.id = 'r' + k; }); for (const i of items) { i.from = i.from ? i.from.id : null; i.also = i.also ? i.also.id : null; }
  // Nothing may feed itself, even through others.
  const by = new Map(items.map(i => [i.id, i])); for (const i of items) { const seen = new Set([i.id]); let q = i; while (q.from) { if (seen.has(q.from)) { i.from = null; break; } seen.add(q.from); q = by.get(q.from); if (!q) break; } }
  for (const i of items) { delete i.at; delete i.bar; delete i.rect; } return items;
}
/** The checked list as a drawing. `E` is the one-line engine. */
function build(list, name, E) {
  const d = E.blank(name || 'One-line from a photo'), ids = new Map();
  for (const i of list) { const props = { ...i.props }; for (const [k, v] of Object.entries(props)) if (v === null || v === undefined || !(k in E.TYPES[i.type].props)) { if (['volts', 'z', 'kva', 'kvar', 'faultKA'].includes(k) || !(k in E.TYPES[i.type].props)) delete props[k]; } if ('rating' in E.TYPES[i.type].props && !E.num(props.rating)) props.rating = null; const made = E.item(d, i.type, 0, 0, { ...props, ...(i.tag ? { tag: i.tag.slice(0, 60) } : {}), notes: (i.text ? 'Read from the picture: ' + i.text : 'Added while checking the picture.').slice(0, 500), ...(i.circuits ? { circuits: i.circuits } : {}) }); ids.set(i.id, made.id); }
  for (const i of list) for (const f of [i.from, i.also]) if (f && ids.has(f)) E.wire(d, ids.get(f), ids.get(i.id), { tag: '' }); return E.clean(E.arrange(d));
}
/** Two readings of the same page as one list. Where they overlap the surer word is kept. */
function merge(a, b) { const out = [...a]; for (const w of b) { const same = out.filter(q => shared(q, w) > .4); if (!same.length) { if (w.sure > 45) out.push(w); } else if (same.length === 1 && w.sure > same[0].sure + 8) out[out.indexOf(same[0])] = w; } return single(out); }
/** How much of the smaller word the two have in common, side to side, when they are on one line. */
const shared = (p, q) => Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > Math.min(p.h, q.h) * .4 ? (Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)) / Math.min(p.w, q.w) : 0;
/** The same spot may be read as one word and as two. The surer, longer reading stays. */
function single(list) { const out = []; for (const w of [...list].sort((p, q) => (q.sure ?? 100) + q.s.length * 3 - (p.sure ?? 100) - p.s.length * 3)) if (!out.some(q => shared(q, w) > .5)) out.push(w); return out; }
/** One small area of the letters, trimmed to its ink and enlarged for a closer reading. Null when it is empty. */
function enlarge(art, W, H, d, tall = 44) {
  const x0 = Math.max(0, Math.round(d.x)), y0 = Math.max(0, Math.round(d.y)), w = Math.min(W - x0, Math.round(d.w)), h = Math.min(H - y0, Math.round(d.h)), L = art.letters; let a = w, b = 0, c = h, e = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (L[(y + y0) * W + x + x0] < 140) { n++; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > e) e = y; } if (n < 8 || e - c < art.unit * .5) return null;
  const S = Math.max(1, Math.round(tall / (e - c + 1))), pad = 14, iw = (b - a + 1) * S + pad * 2, ih = (e - c + 1) * S + pad * 2, g = new Uint8Array(iw * ih).fill(255);
  for (let y = 0; y < (e - c + 1) * S; y++) for (let x = 0; x < (b - a + 1) * S; x++) { const u = Math.min(b - a, x / S), v = Math.min(e - c, y / S), i = u | 0, j = v | 0, p = u - i, q = v - j, at = (y0 + c + j) * W + x0 + a + i, r = i < b - a ? 1 : 0, s = j < e - c ? W : 0; g[(y + pad) * iw + x + pad] = (L[at] * (1 - p) + L[at + r] * p) * (1 - q) + (L[at + s] * (1 - p) + L[at + s + r] * p) * q; }
  return { g, w: iw, h: ih, box: { x: x0 + a, y: y0 + c, w: b - a + 1, h: e - c + 1 }, back: q => ({ ...q, x: x0 + a + (q.x - pad) / S, y: y0 + c + (q.y - pad) / S, w: q.w / S, h: q.h / S }) };
}
/** Reads the doubtful cells again, one at a time and larger. `read` takes a grey picture and gives its words. */
async function closer(words, doubt, art, W, H, read, tick) {
  let out = words, k = 0; for (const d of doubt.slice(0, 260)) {
    tick?.(k++ / Math.min(260, doubt.length)); const z = enlarge(art, W, H, d); if (!z) continue;
    const got = (await read(z.g, z.w, z.h, 7)).filter(q => /\d/.test(q.s)); if (!got.length) continue; const text = got.map(q => q.s).join(''), sure = Math.min(...got.map(q => q.sure)), old = out.filter(q => cx(q) > d.x && cx(q) < d.x + d.w && cy(q) > d.y && cy(q) < d.y + d.h), best = Math.max(0, ...old.map(q => q.sure ?? 100));
    if (sure >= best - 5) out = [...out.filter(q => !old.includes(q)), { ...z.box, s: text, sure }];
  } return out;
}
/** Lines of lettering on the page, whether or not they were read. */
function strips(art, W, H) {
  const u = art.unit, f = new Uint8Array(W * H); for (let i = 0; i < f.length; i++) if (art.letters[i] < 140) f[i] = INK;
  const all = P.pieces({ f, W, H }, { x: 0, y: 0, w: W, h: H }, 100000).filter(b => b.h > u * .45 && b.h < u * 2 && b.w < u * 4).sort((a, b) => a.x - b.x), out = [];
  for (const b of all) { const l = out.filter(l => b.x - (l.x + l.w) < u * 1.1 && b.x - (l.x + l.w) > -u * .8 && Math.abs(cy(l.last) - cy(b)) < u * .6).sort((p, q) => q.x + q.w - p.x - p.w)[0]; if (!l) { out.push({ x: b.x, y: b.y, w: b.w, h: b.h, first: b, last: b, n: 1, parts: [b] }); continue; } const y = Math.min(l.y, b.y); l.w = Math.max(l.x + l.w, b.x + b.w) - l.x; l.h = Math.max(l.y + l.h, b.y + b.h) - y; l.y = y; l.last = b; l.n++; l.parts.push(b); }
  return out;
}
/** Sparse labels are sometimes skipped or half read. Every strip of lettering without a sure reading is read again on its own. */
async function missed(words, art, W, H, read, tick) {
  const u = art.unit, over = (q, l) => Math.min(q.x + q.w, l.x + l.w) - Math.max(q.x, l.x) > q.w * .5 && Math.abs(cy(q) - cy(l)) < Math.max(q.h, l.h) * .6; let out = words, k = 0;
  // A piece of lettering outside every sure word means something was skipped.
  const todo = strips(art, W, H).filter(l => l.n > 1 && l.h < u * 2.6 || l.w > u * 2 && l.h < u * 2).map(l => { const on = words.filter(q => over(q, l)), sure = on.filter(q => q.sure >= 70 && /[A-Za-z0-9]/.test(q.s)); return { l, on, left: l.parts.filter(b => b.h > u * .6 && !sure.some(q => cx(b) > q.x - 2 && cx(b) < q.x + q.w + 2)).length }; }).filter(t => t.left).slice(0, 220);
  for (const { l, on, left } of todo) {
    tick?.(k++ / todo.length); const z = enlarge(art, W, H, { x: l.x - 1, y: l.y - 1, w: l.w + 2, h: l.h + 2 }, 40); if (!z) continue; const got = (await read(z.g, z.w, z.h, 7)).filter(q => /[A-Za-z0-9]/.test(q.s)); if (!got.length) continue;
    const mean = a => a.reduce((t, q) => t + q.sure * q.s.length, 0) / Math.max(1, a.reduce((t, q) => t + q.s.length, 0)), now = mean(got), was = on.length ? mean(on) * (1 - left / l.parts.length) : 0;
    if (now > 40 && now > was) out = [...out.filter(q => !on.includes(q)), ...got.map(z.back)];
  } return single(out);
}
/** A page with no long lines is turned level by its lines of lettering. */
function tilted(list, W, H, u) {
  const k = list.filter(l => l.n > 6 && l.w > u * 6).map(l => (cy(l.last) - cy(l.first)) / (cx(l.last) - cx(l.first))); if (k.length < 3) return null; const t = mid(k); if (Math.abs(t) < .004 || Math.abs(t) > .2) return null;
  const c = W / 2, m = H / 2, at = (x, y) => ({ x: x - (y - m) * t, y: y + (x - c) * t }); return [at(0, 0), at(W, 0), at(W, H), at(0, H)];
}
/** Straightens a grey picture by its own lines, then splits it. `corners` tells where the straight page sits in the picture. */
function prepare(g, W, H) {
  let a = split(g, W, H), corners = null, k = 1; const tilt = () => a.slant || tilted(strips(a, W, H), W, H, a.unit);
  // Small lettering reads much better at twice the size.
  if (a.unit < 19 && W * H < 8e6) { k = Math.min(2, 28 / a.unit, Math.sqrt(16e6 / (W * H))); const w = Math.round(W * k), h = Math.round(H * k), big = new Uint8Array(w * h); for (let y = 0, o = 0; y < h; y++) { const v = Math.min(H - 1.001, y / k), j = v | 0, t = v - j; for (let x = 0; x < w; x++, o++) { const u = Math.min(W - 1.001, x / k), i = u | 0, q = u - i, z = j * W + i; big[o] = (g[z] * (1 - q) + g[z + 1] * q) * (1 - t) + (g[z + W] * (1 - q) + g[z + W + 1] * q) * t; } } g = big; W = w; H = h; a = split(g, W, H); } const lean = tilt(); if (lean && convex(lean)) { const [p, q, r, s, t, v, m, n] = homography(lean, W, H), out = new Uint8Array(W * H); for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o++) { const z = m * x + n * y + 1, u = Math.min(W - 1.001, Math.max(0, (p * x + q * y + r) / z)), w = Math.min(H - 1.001, Math.max(0, (s * x + t * y + v) / z)), i = u | 0, j = w | 0, b = u - i, c = w - j, k = j * W + i; out[o] = (g[k] * (1 - b) + g[k + 1] * b) * (1 - c) + (g[k + W] * (1 - b) + g[k + W + 1] * b) * c; } corners = lean; a = split(out, W, H); }
  return { ...a, corners, W, H, k };
}
const api = { missed, closer, prepare, merge, homography, convex, flatSize, flatten, split, lines, voltsIn, schedule, circuits, kindOf, typeOf, valuesOf, tagOf, oneLine, build, digits };
if (typeof module === 'object' && module.exports) module.exports = api; root.EWBDrawing = api;
})(typeof window !== 'undefined' ? window : globalThis);
