/*
 * Count symbols on a plan: finding symbols, reading a legend, and wiring runs between them. No page code here.
 * Everything runs on the device. It compares shapes with an example the person or the legend gives. It is not a trained
 * model, it does not know Code, and a person must review every count before it is used.
 */
(function (root) {
'use strict';
const INK = 1, NEAR = 2, WIDE = 4, clamp = (n, a, b) => n < a ? a : n > b ? b : n;
const pause = () => new Promise(r => setTimeout(r, 0));

/* ---------- Reading the page as ink ---------- */

/** Brightness of one RGBA block, written into the whole-page array at x0, y0. */
function gray(rgba, w, h, into, W, x0 = 0, y0 = 0) {
  for (let y = 0, p = 0; y < h; y++) for (let x = 0, q = (y + y0) * W + x0; x < w; x++, p += 4, q++) { const a = rgba[p + 3]; into[q] = a === 255 ? (rgba[p] * 54 + rgba[p + 1] * 183 + rgba[p + 2] * 19) >> 8 : 255 - (((255 - ((rgba[p] * 54 + rgba[p + 1] * 183 + rgba[p + 2] * 19) >> 8)) * a) >> 8); }
}
/** 'clean' for a drawing file or screenshot, 'dark' for light lines on a dark screen, 'photo' for paper in uneven light. */
function kindOf(g) {
  const hist = new Uint32Array(256), step = Math.max(1, Math.floor(g.length / 400000)); let n = 0;
  for (let i = 0; i < g.length; i += step) { hist[g[i]]++; n++; }
  let white = 0, low = 0; for (let i = 0; i < 256; i++) { if (i >= 236) white += hist[i]; if (i < 90) low += hist[i]; }
  return low / n > .6 ? 'dark' : white / n > .55 ? 'clean' : 'photo';
}
/** Ink flags for every pixel: INK, NEAR (within 1 px) and WIDE (within 2 px). */
function page(g, W, H, { kind = kindOf(g), faint = true } = {}) {
  const f = new Uint8Array(W * H);
  if (kind === 'photo') {
    // Compare each pixel with the paper around it, so shadows do not turn into ink. One running row of column sums keeps memory small.
    const r = Math.max(12, Math.round(Math.max(W, H) / 110)), col = new Uint32Array(W); let rows = 0;
    const add = (y, sign) => { const o = y * W; for (let x = 0; x < W; x++) col[x] += sign * g[o + x]; rows += sign; };
    for (let y = 0; y < Math.min(r, H); y++) add(y, 1);
    for (let y = 0; y < H; y++) {
      if (y + r < H) add(y + r, 1); if (y - r - 1 >= 0) add(y - r - 1, -1);
      let sum = 0, wide = 0; for (let x = 0; x < Math.min(r, W); x++) { sum += col[x]; wide++; }
      for (let x = 0, o = y * W; x < W; x++) { if (x + r < W) { sum += col[x + r]; wide++; } if (x - r - 1 >= 0) { sum -= col[x - r - 1]; wide--; } if (g[o + x] * wide * rows < sum * .84) f[o + x] = INK; }
    }
  } else { const flip = kind === 'dark', at = faint ? 178 : 110; for (let i = 0; i < f.length; i++) if ((flip ? 255 - g[i] : g[i]) < at) f[i] = INK; }
  grow(f, W, H, INK, NEAR); grow(f, W, H, NEAR, WIDE);
  const B = 8, bw = Math.ceil(W / B) + 1, bh = Math.ceil(H / B) + 1, sum = new Uint32Array(bw * bh);
  for (let y = 0; y < H; y++) for (let x = 0, o = y * W, b = ((y >> 3) + 1) * bw + 1; x < W; x++) if (f[o + x] & INK) sum[b + (x >> 3)]++;
  for (let y = 1; y < bh; y++) for (let x = 1; x < bw; x++) sum[y * bw + x] += sum[y * bw + x - 1] + sum[(y - 1) * bw + x] - sum[(y - 1) * bw + x - 1];
  if (kind === 'dark') { const v = new Uint8Array(g.length); for (let i = 0; i < v.length; i++) v[i] = 255 - g[i]; g = v; }
  return { f, W, H, sum, bw, bh, kind, soft: soften(g, W, H) };
}
/** Lightly blurred brightness (1 2 1 each way), so lines half a pixel apart still compare as the same. */
function soften(g, W, H) {
  const out = new Uint8Array(g.length); let a = new Uint16Array(W), b = new Uint16Array(W), c = new Uint16Array(W); const row = (y, to) => { const o = clamp(y, 0, H - 1) * W; for (let x = 0; x < W; x++) to[x] = g[o + (x ? x - 1 : 0)] + 2 * g[o + x] + g[o + (x < W - 1 ? x + 1 : x)]; };
  row(-1, a); row(0, b); for (let y = 0; y < H; y++) { row(y + 1, c); for (let x = 0, o = y * W; x < W; x++) out[o + x] = (a[x] + 2 * b[x] + c[x]) >> 4; [a, b, c] = [b, c, a]; } return out;
}
function grow(f, W, H, from, to) {
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (f[i] & from) { const a = x ? -1 : 0, b = x < W - 1 ? 1 : 0; for (let d = y ? -W : 0; d <= (y < H - 1 ? W : 0); d += W) for (let k = a; k <= b; k++) f[i + d + k] |= to; }
}
const inkIn = (p, x, y, w, h) => { const a = clamp(x >> 3, 0, p.bw - 1), b = clamp((x + w + 7) >> 3, 0, p.bw - 1), c = clamp(y >> 3, 0, p.bh - 1), d = clamp((y + h + 7) >> 3, 0, p.bh - 1); return p.sum[d * p.bw + b] - p.sum[c * p.bw + b] - p.sum[d * p.bw + a] + p.sum[c * p.bw + a]; };

/* ---------- Shapes ---------- */

/** Joined ink pieces inside a box. `cut` pieces run out of the box. */
function pieces(p, box, max = 4000) {
  const x0 = clamp(Math.floor(box.x), 0, p.W), y0 = clamp(Math.floor(box.y), 0, p.H), x1 = clamp(Math.ceil(box.x + box.w), 0, p.W), y1 = clamp(Math.ceil(box.y + box.h), 0, p.H), w = x1 - x0, h = y1 - y0, out = [];
  if (w < 1 || h < 1) return out; const seen = new Uint8Array(w * h), stack = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (seen[y * w + x] || !(p.f[(y + y0) * p.W + x + x0] & INK)) continue;
    let a = x, b = x, c = y, d = y, n = 0, cut = false; seen[y * w + x] = 1; stack.push(x, y);
    while (stack.length) {
      const v = stack.pop(), u = stack.pop(); n++; if (u < a) a = u; if (u > b) b = u; if (v < c) c = v; if (v > d) d = v;
      if ((u === 0 && x0 > 0 || v === 0 && y0 > 0 || u === w - 1 && x1 < p.W || v === h - 1 && y1 < p.H)) cut = true;
      for (let j = Math.max(0, v - 1); j <= Math.min(h - 1, v + 1); j++) for (let i = Math.max(0, u - 1); i <= Math.min(w - 1, u + 1); i++) if (!seen[j * w + i] && p.f[(j + y0) * p.W + i + x0] & INK) { seen[j * w + i] = 1; stack.push(i, j); }
    }
    out.push({ x: a + x0, y: c + y0, w: b - a + 1, h: d - c + 1, n, cut }); if (out.length >= max) return out;
  }
  return out;
}
const join = list => { const x = Math.min(...list.map(b => b.x)), y = Math.min(...list.map(b => b.y)); return { x, y, w: Math.max(...list.map(b => b.x + b.w)) - x, h: Math.max(...list.map(b => b.y + b.h)) - y }; };
const touch = (a, b, pad = 0) => a.x - pad < b.x + b.w && b.x < a.x + a.w + pad && a.y - pad < b.y + b.h && b.y < a.y + a.h + pad;
const inside = (x, y, b) => x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h;

/** The symbol under a tap, or null when nothing separate is there (it may be joined to a wall or wire). */
function pick(p, x, y, most = 150) {
  const around = { x: x - most, y: y - most, w: most * 2, h: most * 2 }, all = pieces(p, around).filter(b => !b.cut && b.w <= most && b.h <= most && b.n > 3);
  const near = all.filter(b => inside(x, y, { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 }) && Math.max(b.w, b.h) >= 7).sort((a, b) => b.w * b.h - a.w * a.h); if (!near.length) return null;
  let box = near[0], grew = true; const used = new Set([near[0]]);
  while (grew) { grew = false; for (const b of all) if (!used.has(b) && touch(box, b, 1)) { used.add(b); box = join([box, b]); grew = true; } }
  return box.w <= most && box.h <= most ? { x: box.x, y: box.y, w: box.w, h: box.h } : null;
}
/** Copies a box of ink. Walls and wires that enter from the edge are trimmed back to where they meet the symbol. */
function shape(p, box, { trim = true } = {}) {
  const x0 = clamp(Math.floor(box.x), 0, p.W - 1), y0 = clamp(Math.floor(box.y), 0, p.H - 1), w = clamp(Math.ceil(box.w), 1, p.W - x0), h = clamp(Math.ceil(box.h), 1, p.H - y0), bits = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bits[y * w + x] = p.f[(y + y0) * p.W + x + x0] & INK;
  if (trim) for (const [len, wide, at] of [[w, h, (i, j) => j * w + i], [w, h, (i, j) => j * w + w - 1 - i], [h, w, (i, j) => i * w + j], [h, w, (i, j) => (h - 1 - i) * w + j]]) {
    for (let j = 0; j < wide; j++) {
      if (!bits[at(0, j)]) continue; let a = j, b = j; while (b + 1 < wide && bits[at(0, b + 1)]) b++; const thick = b - a + 1; j = b; if (thick > Math.max(6, wide * .22)) continue;
      const drop = []; let met = false;
      for (let i = 0; i < len; i++) {
        let c = -1, d = -1; for (let k = Math.max(0, a - 1); k <= Math.min(wide - 1, b + 1); k++) if (bits[at(i, k)]) { if (c < 0) c = k; d = k; }
        if (c < 0) break; while (c > 0 && bits[at(i, c - 1)]) c--; while (d + 1 < wide && bits[at(i, d + 1)]) d++;
        if (d - c + 1 > thick + 1) { met = true; break; } for (let k = c; k <= d; k++) drop.push(at(i, k)); a = c; b = d;
      }
      if (met || drop.length > len * .9) for (const k of drop) bits[k] = 0;
    }
  }
  let a = w, b = -1, c = h, d = -1, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bits[y * w + x]) { n++; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; }
  if (n < 8 || Math.max(b - a, d - c) < 6) return null;
  const out = { w: b - a + 1, h: d - c + 1, bits: new Uint8Array((b - a + 1) * (d - c + 1)), n, at: { x: x0 + a, y: y0 + c } };
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) out.bits[y * out.w + x] = bits[(y + c) * w + x + a];
  // The shading of the symbol and a small margin. Anything that is not the symbol's own ink becomes plain paper.
  const P = 3, W = out.w + P * 2, H = out.h + P * 2, soft = new Float32Array(W * H), mine = new Uint8Array(W * H); let paper = 0; for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) if (out.bits[y * out.w + x]) for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) mine[(y + j + P) * W + x + i + P] = 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = p.soft[clamp(out.at.y + y - P, 0, p.H - 1) * p.W + clamp(out.at.x + x - P, 0, p.W - 1)]; soft[y * W + x] = v; if (v > paper) paper = v; }
  for (let i = 0; i < soft.length; i++) if (!mine[i]) soft[i] = paper; out.soft = soft; out.paper = paper; return out;
}
/** Turned by any angle and scaled. Quarter turns are exact. */
function turn(s, deg = 0, k = 1) {
  if (k === 1 && deg % 90 === 0) {
    let r = s; for (let t = ((deg / 90) % 4 + 4) % 4; t > 0; t--) { const b = new Uint8Array(r.bits.length), w = r.h, h = r.w; for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.bits[y * r.w + x]) b[x * w + (r.h - 1 - y)] = 1; let soft; if (r.soft) { const W = r.w + 6, H = r.h + 6; soft = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) soft[x * H + (H - 1 - y)] = r.soft[y * W + x]; } r = { w, h, bits: b, n: r.n, soft, paper: r.paper }; } return r;
  }
  const t = deg * Math.PI / 180, co = Math.cos(t), si = Math.sin(t), w = Math.max(3, Math.ceil((Math.abs(s.w * co) + Math.abs(s.h * si)) * k)), h = Math.max(3, Math.ceil((Math.abs(s.w * si) + Math.abs(s.h * co)) * k)), bits = new Uint8Array(w * h);
  const put = (x, y) => { const u = x - (s.w - 1) / 2, v = y - (s.h - 1) / 2, X = Math.round((u * co - v * si) * k + (w - 1) / 2), Y = Math.round((u * si + v * co) * k + (h - 1) / 2); if (X >= 0 && Y >= 0 && X < w && Y < h) bits[Y * w + X] = 1; };
  const step = k > 1 || deg % 90 ? .5 : 1; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.bits[y * s.w + x]) for (let j = 0; j < 1; j += step) for (let i = 0; i < 1; i += step) put(x + i, y + j);
  let soft; if (s.soft) { const W = w + 6, H = h + 6, sw = s.w + 6, sh = s.h + 6; soft = new Float32Array(W * H).fill(s.paper); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = (x - (W - 1) / 2) / k, Y = (y - (H - 1) / 2) / k, u = X * co + Y * si + (sw - 1) / 2, v = -X * si + Y * co + (sh - 1) / 2, a = Math.floor(u), b = Math.floor(v); if (a < 0 || b < 0 || a >= sw - 1 || b >= sh - 1) continue; const e = u - a, f = v - b, q = b * sw + a; soft[y * W + x] = (s.soft[q] * (1 - e) + s.soft[q + 1] * e) * (1 - f) + (s.soft[q + sw] * (1 - e) + s.soft[q + sw + 1] * e) * f; } }
  return { w, h, bits, soft, paper: s.paper, n: bits.reduce((a, b) => a + b, 0) };
}
/** Points to compare: where ink must be, and where it must not be, inside the outline and around it. */
function pattern(s) {
  const pad = 3, w = s.w + pad * 2, h = s.h + pad * 2, near = new Uint8Array(w * h), far = new Uint8Array(w * h), ink = [], hole = [], rim = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.bits[y * s.w + x]) { ink.push([x, y]); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = (y + j + pad) * w + x + i + pad; far[q] = 1; if (Math.abs(i) < 2 && Math.abs(j) < 2) near[q] = 1; } }
  const out = new Uint8Array(w * h), stack = [0]; out[0] = 1; while (stack.length) { const q = stack.pop(), x = q % w; for (const [d, ok] of [[-1, x > 0], [1, x < w - 1], [-w, q >= w], [w, q < w * (h - 1)]]) if (ok && !out[q + d] && !near[q + d]) { out[q + d] = 1; stack.push(q + d); } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!far[y * w + x]) (out[y * w + x] ? rim : hole).push([x - pad, y - pad]);
  let seed = 7; const some = (list, most) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const j = seed % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, most); };
  // Weights for comparing shading: the symbol and its inside count fully, the space around it less, because wires and walls pass there.
  let look = null; if (s.soft) { const at = [], val = [], wt = []; let sw = 0, sv = 0, svv = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = y * w + x, edge = x < pad - 1 || y < pad - 1 || x > w - pad || y > h - pad, k = edge ? .06 : far[q] || !out[q] ? 1 : .3, v = s.soft[q]; at.push([x - pad, y - pad]); val.push(v); wt.push(k); sw += k; sv += k * v; svv += k * v * v; } look = { at, val: Float32Array.from(val, v => v - sv / sw), wt: Float32Array.from(wt), sw, dev: Math.sqrt(Math.max(1e-6, svv / sw - (sv / sw) ** 2)) }; }
  return { w: s.w, h: s.h, n: s.n, look, ink: some(ink, 170), hole: some(hole, 90), rim: some(rim, 90), holes: hole.length / (s.w * s.h) };
}
const alike = (a, b) => { if (Math.abs(a.w - b.w) > 2 || Math.abs(a.h - b.h) > 2) return 0; const hit = (p, s) => { let k = 0; for (const [x, y] of p.ink) { let f = 0; for (let j = -1; j < 2 && !f; j++) for (let i = -1; i < 2; i++) if (x + i >= 0 && y + j >= 0 && x + i < s.w && y + j < s.h && s.bits[(y + j) * s.w + x + i]) { f = 1; break; } k += f; } return k / p.ink.length; }; return Math.min(hit(pattern(a), b), hit(pattern(b), a)); };

/** True when a turned symbol looks exactly as it did before, such as a round light. Shading decides, because a small outlet on its side is nearly the same size. */
function sameTurn(a, b) { if (Math.abs(a.w - b.w) > 1 || Math.abs(a.h - b.h) > 1) return false; const w = Math.min(a.w, b.w) + 6, h = Math.min(a.h, b.h) + 6; let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = a.soft[y * (a.w + 6) + x], v = b.soft[y * (b.w + 6) + x]; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; } const n = w * h; return (ab - sa * sb / n) / Math.sqrt(Math.max(1e-6, (aa - sa * sa / n) * (bb - sb * sb / n))) > .955; }

/* ---------- Finding every copy ---------- */

const HALVES = [[.5, 0], [-.5, 0], [0, .5], [0, -.5], [.5, .5], [-.5, .5], [.5, -.5], [-.5, -.5]];
/** How alike the shading is, 0 to 1, at the best position within 2 px. */
function compare(p, k, off, x, y) {
  const g = p.soft, n = off.length, few = n > 900 ? 7 : n > 400 ? 4 : 2, at = (i, j, by) => { const o = (y + j) * p.W + x + i; let a = 0, b = 0, c = 0, e = 0, f = 0; for (let q = 0; q < n; q += by) { const v = g[o + off[q]], w = k.wt[q], z = w * v; a += z; b += z * v; c += z * k.val[q]; e += w; f += w * k.val[q]; } const m = a / e, d = Math.sqrt(Math.max(1e-6, b / e - m * m)); return d < 6 ? 0 : (c / e - m * f / e) / d / k.dev; };
  // A quick look at a few of the points finds the best position and drops most of the wrong ones. The full comparison runs only there.
  let best = { score: 0, x, y }, u = 0, v = 0, top = -1; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { if (y + j < 3 || x + i < 3) continue; const r = at(i, j, few); if (r > top) { top = r; u = i; v = j; } } if (top < .5) return best;
  for (let j = v - 1; j <= v + 1; j++) for (let i = u - 1; i <= u + 1; i++) { if (y + j < 3 || x + i < 3) continue; const r = at(i, j, 1); if (r > best.score) best = { score: r, x: x + i, y: y + j }; }
  // Lines rarely fall on the same part of a pixel twice, which matters for small symbols, so half-pixel shifts are tried too.
  if (best.score > .55) { const o = best.y * p.W + best.x; for (const [u, v] of HALVES) { const dx = u < 0 ? -1 : 1, dy = (v < 0 ? -1 : 1) * p.W, e = Math.abs(u), f = Math.abs(v), w0 = (1 - e) * (1 - f), w1 = e * (1 - f), w2 = (1 - e) * f, w3 = e * f; let a = 0, b = 0, c = 0; for (let q = 0; q < n; q++) { const z = o + off[q], V = g[z] * w0 + g[z + dx] * w1 + g[z + dy] * w2 + g[z + dx + dy] * w3, w = k.wt[q]; a += w * V; b += w * V * V; c += w * V * k.val[q]; } const d = Math.sqrt(Math.max(1e-6, b / k.sw - (a / k.sw) ** 2)), r = d < 6 ? 0 : c / k.sw / d / k.dev; if (r > best.score) best.score = r; } }
  return best;
}
/** True when separate marks of the same height stand right beside it, as letters in a word do. */
function inWord(p, b) { const tall = b.h, side = pieces(p, { x: b.x - tall, y: b.y - tall * .3, w: b.w + tall * 2, h: tall * 1.6 }).filter(q => !q.cut || q.h < tall * 1.3); return side.some(q => q.h > tall * .4 && q.h < tall * 1.4 && q.w < tall * 1.6 && q.n > 4 && (q.x > b.x + b.w - 2 && q.x - b.x - b.w < tall * .55 || q.x + q.w < b.x + 2 && b.x - q.x - q.w < tall * .55)); }
/** Every place on the page that looks like the shape. score 0 to 1; sure when nothing in or around it differs much. */
async function find(p, s, { turns = [0, 90, 180, 270], sizes = [1], skip = [], area = null, words = [], lettering = false, tick = null, stop = null } = {}) {
  const made = []; for (const k of sizes) { const own = []; for (const d of turns) { const t = turn(s, d, k); if (!own.some(o => sameTurn(o.t, t))) own.push({ t, d }); } for (const o of own) made.push({ ...pattern(o.t), turn: o.d, size: k }); }
  const { f, W, H } = p, found = [], from = area || { x: 0, y: 0, w: W, h: H }, small = Math.min(s.w, s.h) < 15, step = small ? 1 : 2, flag = small ? NEAR : WIDE; let clock = Date.now();
  for (let m = 0; m < made.length; m++) {
    const t = made[m], n = t.ink.length, off = new Int32Array(n), seen = new Set(), look = Int32Array.from(t.look.at, ([i, j]) => j * W + i), miss = Math.floor(n * .2), least = t.n * .45; for (let k = 0; k < n; k++) off[k] = t.ink[k][1] * W + t.ink[k][0];
    const y1 = Math.min(H, from.y + from.h) - t.h - 4, x1 = Math.min(W, from.x + from.w) - t.w - 4;
    for (let y = Math.max(4, Math.floor(from.y)); y < y1; y += step) {
      if (Date.now() - clock > 40) { tick?.((m + y / H) / made.length); await pause(); if (stop?.()) return []; clock = Date.now(); }
      for (let x = Math.max(4, Math.floor(from.x)); x < x1; x += step) {
        if (!(x & 7) || x < 8) { let q = x; while (q < x1 && inkIn(p, q, y, t.w + 8, t.h) < least) q += 8; if (q !== x) { x = q - step; continue; } }
        const o = y * W + x; let bad = 0, k = 0; for (; k < n; k++) if (!(f[o + off[k]] & flag) && ++bad > miss) break; if (bad > miss) continue;
        if (seen.has((y >> 2) * 65536 + (x >> 2))) continue; let best = null; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const b = o + j * W + i; if (y + j < 3 || x + i < 3) continue; let near = 0, on = 0; for (k = 0; k < n; k++) { const v = f[b + off[k]]; if (v & NEAR) near++; if (v & INK) on++; } const r = near + on * .2; if (!best || r > best.r) best = { r, near, x: x + i, y: y + j }; }
        const hit = best.near / n; if (hit < .82) continue; const same = compare(p, t.look, look, best.x, best.y); seen.add((y >> 2) * 65536 + (x >> 2)); if (same.score < .7) continue; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) seen.add(((same.y >> 2) + j) * 65536 + (same.x >> 2) + i); best.x = same.x; best.y = same.y; const score = same.score;
        found.push({ x: best.x, y: best.y, w: t.w, h: t.h, turn: t.turn, size: t.size, score, hit });
      }
    }
  }
  const letter = b => words.some(v => v.s.length > 2 && b.h < v.h * 1.9 && inside(b.x + b.w / 2, b.y + b.h / 2, v)), kept = [];
  for (const b of found.sort((a, c) => c.score - a.score)) {
    const x = b.x + b.w / 2, y = b.y + b.h / 2; if (skip.some(r => inside(x, y, r)) || letter(b) || lettering && inWord(p, b)) continue;
    if (kept.some(k => Math.hypot(k.x + k.w / 2 - x, k.y + k.h / 2 - y) < Math.min(k.w, k.h, b.w, b.h) * .6 || over(k, b) > .35)) continue; b.sure = b.score >= .86; kept.push(b);
  }
  return kept;
}
const over = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h / Math.min(a.w * a.h, b.w * b.h) : 0; };
/** One symbol per place: the closest match wins, and a close call between two kinds is marked for checking. */
function settle(lists) {
  const all = lists.flatMap(l => l.found.map(b => ({ ...b, type: l.type }))).sort((a, b) => b.score - a.score), out = [];
  for (const b of all) { const k = out.find(k => over(k, b) > .3); if (!k) out.push(b); else if (k.type !== b.type && k.score - b.score < .035) k.sure = false; }
  return out;
}

/* ---------- Words and the legend ---------- */

/** PDF words, joined where a drawing program split them (S and a small 3 become S3). */
function tokens(items) {
  const list = items.filter(t => t.s && t.s.trim() && t.w > 0 && t.h > 0).map(t => ({ s: t.s.trim(), x: t.x, y: t.y, w: t.w, h: t.h })).sort((a, b) => a.x - b.x), out = [];
  for (const t of list) { let q = null; for (let i = out.length - 1; i >= 0 && i > out.length - 400; i--) { const o = out[i], gap = t.x - o.x - o.w; if (gap > -o.h * .3 && gap < o.h * .22 && Math.min(o.y + o.h, t.y + t.h) - Math.max(o.y, t.y) > Math.min(o.h, t.h) * .3) { q = o; break; } } if (q) { const b = join([q, t]); Object.assign(q, b, { s: q.s + t.s }); } else out.push(t); }
  return out;
}
function lines(words) {
  const out = []; for (const t of words.slice().sort((a, b) => a.x - b.x)) { const o = out.find(l => { const gap = t.x - l.x - l.w; return gap > -l.h && gap < l.h * 1.4 && Math.abs(l.y + l.h / 2 - t.y - t.h / 2) < Math.min(l.h, t.h) * .5; }); if (o) Object.assign(o, join([o, t]), { s: o.s + ' ' + t.s }); else out.push({ ...t }); }
  return out;
}
const KINDS = [['fire', /smoke|heat det|fire|pull station|strobe|horn|sprinkler|flow switch|annunciator|co (det|alarm)|carbon mon/i], ['panel', /panel ?board|\bpanel\b|load cent|switchboard|splitter|\bdp\b/i], ['switch', /switch|dimmer|occupancy|vacancy|motion sensor/i], ['receptacle', /recept|outlet|duplex|quad|gfci|gfi|plug|\b(5-15r|5-20r|6-20r|14-50r)\b/i], ['light', /light|lumin|fixture|lamp|sconce|pot ?light|troffer|fluor|\bled\b|down ?light|exit|emergency|chandel|pendant/i], ['data', /data|telephone|phone|\btv\b|television|cable tv|network|cat ?\d|wireless|\bwap\b|camera|cctv|speaker|intercom|card reader|door bell|doorbell/i], ['box', /junction|j[- ]?box|pull box/i], ['equipment', /motor|disconnect|\bfan\b|heater|thermostat|hvac|\bac\b|pump|dryer|range|hood|washer|charger|\bev\b|transformer|starter|\bvfd\b/i]];
/** What kind of thing a legend line describes. 'phone outlet' and 'data outlet' are communication, not power. */
function kindFor(text) { const t = String(text || ''); if (/fused disconnect|disconnect switch|flow switch/i.test(t) && !/fire|flow/i.test(t)) return 'equipment'; if (KINDS[5][1].test(t)) return 'data'; return KINDS.find(k => k[1].test(t))?.[0] || 'other'; }

/** Finds a printed legend and returns its rows: the symbol's box, its words, and the whole legend's area. */
function legend(p, words, dpi = 150) {
  const all = lines(words), heads = all.filter(l => l.s.length <= 44 && /\b(legend|symbols?( list| schedule| key)?|symbol description)\b/i.test(l.s)); let best = { rows: [], area: null };
  for (const head of heads) {
    const below = all.filter(l => l !== head && l.y > head.y && l.x > head.x - dpi * 2.5 && l.x < head.x + dpi * 8 && /[a-z]{3}/i.test(l.s) && l.s.length < 90).sort((a, b) => a.y - b.y), rows = []; let last = head.y + head.h, pitch = 0;
    for (const l of below) {
      if (l.y - last > Math.max(dpi * 1.1, pitch * 4.5)) break; const mid = l.y + l.h / 2, reach = Math.min(dpi * 1.25, 9 * l.h + 60), wall = Math.max(0, ...all.filter(o => o !== l && o.s.length > 5 && o.x + o.w < l.x && Math.abs(o.y + o.h / 2 - mid) < l.h * 1.2).map(o => o.x + o.w + 3)), left = Math.max(l.x - reach, wall), tall = Math.max(l.h * 1.9, dpi * .2);
      const got = pieces(p, { x: left, y: mid - tall, w: l.x - 2 - left, h: tall * 2 }).filter(b => !b.cut && b.n > 2 && b.w < dpi && b.h < dpi && !(b.h > 30 * b.w) && !(b.w > 30 * b.h)), main = got.filter(b => Math.abs(b.y + b.h / 2 - mid) < Math.max(b.h * .7, l.h * .9)); if (!main.length) continue;
      let box = join(main); for (const b of got) if (touch(box, b, 2)) box = join([box, b]); if (Math.max(box.w, box.h) < dpi * .045 || box.w > dpi || rows.some(r => over(r.box, box) > .3)) continue;
      if (rows.length) { const gap = l.y - last; if (gap > l.h * .5) pitch = Math.max(pitch, gap); } last = Math.max(last, l.y);
      const pad = 2, key = words.filter(t => t.s.length <= 4 && t !== l && inside(t.x + t.w / 2, t.y + t.h / 2, box)), only = key.length === 1 && key[0].w > box.w * .7 && key[0].h > box.h * .55 && /[a-z]/i.test(key[0].s);
      rows.push({ box: { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }, text: l.s, kind: kindFor(l.s), letters: only ? key[0].s : null, line: l });
    }
    if (rows.length > best.rows.length) { const a = join([head, ...rows.map(r => r.box), ...rows.map(r => r.line)]); best = { rows, area: { x: a.x - 8, y: a.y - 8, w: a.w + 16, h: a.h + 16 }, title: head.s }; }
  }
  return best.rows.length > 1 ? best : { rows: [], area: null };
}
/** Rows inside a legend box drawn by the person, for pictures without words. The first thing on each row is the symbol. */
function legendRows(p, box) {
  const got = pieces(p, box).filter(b => b.n > 3 && !(b.w > box.w * .6) && !(b.h > box.h * .6) && !(b.cut && b.n < b.w * b.h * .1 || b.cut && Math.max(b.w, b.h) > Math.min(b.w, b.h) * 8)).sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2), rows = [];
  for (const b of got) { const r = rows.find(r => Math.min(r.b, b.y + b.h) - Math.max(r.a, b.y) > Math.min(b.h, r.b - r.a) * .25); if (r) { r.a = Math.min(r.a, b.y); r.b = Math.max(r.b, b.y + b.h); r.list.push(b); } else rows.push({ a: b.y, b: b.y + b.h, list: [b] }); }
  return rows.map(r => { r.list.sort((a, b) => a.x - b.x); let on = r.list[0]; const tall = r.b - r.a; for (const b of r.list.slice(1)) if (b.x - on.x - on.w < Math.max(5, tall * .22)) on = join([on, b]); else break; return { x: on.x - 2, y: on.y - 2, w: on.w + 4, h: on.h + 4 }; }).filter(b => Math.max(b.w, b.h) > 11 && b.w < box.w * .6);
}
/** Separate shapes drawn three or more times, most common first. Letters in PDF words and rows of lettering are left out. */
function repeats(p, words = [], dpi = 150, skip = []) {
  const all = pieces(p, { x: 0, y: 0, w: p.W, h: p.H }, 60000), size = b => Math.max(b.w, b.h), ok = all.filter(b => size(b) >= dpi * .07 && size(b) <= dpi * 1.1 && Math.min(b.w, b.h) >= dpi * .035 && b.n < b.w * b.h * .9), cell = 64, grid = new Map(), key = (x, y) => (x / cell | 0) + ',' + (y / cell | 0);
  for (const b of all) if (size(b) < dpi * .3) { const k = key(b.x, b.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
  const text = b => { let n = 0; for (let j = -1; j < 2; j++) for (let i = -2; i < 3; i++) for (const o of grid.get(key(b.x + i * cell, b.y + j * cell)) || []) if (o !== b && Math.abs(o.y + o.h - b.y - b.h) < b.h * .3 && o.h > b.h * .55 && o.h < b.h * 1.6) { const gap = o.x > b.x ? o.x - b.x - b.w : b.x - o.x - o.w; if (gap < b.h * .7) n++; } return n > 0; };
  const groups = [];
  for (const b of ok) {
    const x = b.x + b.w / 2, y = b.y + b.h / 2; if (skip.some(r => inside(x, y, r)) || words.some(v => b.h < v.h * 1.6 && inside(x, y, v)) || text(b)) continue; const s = shape(p, b, { trim: false }); if (!s) continue;
    const g = groups.find(g => Math.abs(g.s.n - s.n) < g.s.n * .3 && g.all.some(t => alike(t, s) > .9)); if (g) g.list.push(b); else if (groups.length < 700) groups.push({ s, all: [0, 90, 180, 270].map(d => turn(s, d)), list: [b] });
  }
  return groups.filter(g => g.list.length > 2).sort((a, b) => b.list.length - a.list.length).slice(0, 14).map(g => ({ box: { x: g.list[0].x - 2, y: g.list[0].y - 2, w: g.list[0].w + 4, h: g.list[0].h + 4 }, count: g.list.length }));
}
/** Letter symbols (S, S3, WP) in a PDF are found as words, which is exact. */
const lettersOn = (words, key, skip = []) => words.filter(t => t.s === key && !skip.some(r => inside(t.x + t.w / 2, t.y + t.h / 2, r))).map(t => ({ x: t.x, y: t.y, w: t.w, h: t.h, turn: 0, size: 1, score: 1, sure: true }));

/* ---------- Wiring runs ---------- */

const flat = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
/** Groups devices, no more than `most` in each, and puts each group in a short order from the panel outwards. */
function chains(devices, panel, most) {
  const left = devices.slice(), out = [];
  while (left.length) {
    left.sort((a, b) => flat(b, panel) - flat(a, panel)); const run = [left.shift()];
    while (run.length < most && left.length) { let at = 0, d = Infinity; left.forEach((v, i) => { const n = Math.min(...run.map(r => flat(r, v))); if (n < d) { d = n; at = i; } }); if (d > flat(left[at], panel) * 1.6 + 1 && run.length > 1) break; run.push(left.splice(at, 1)[0]); }
    out.push(order(run, panel));
  }
  return out.reverse();
}
function order(list, panel) {
  const left = list.slice(), run = []; let at = panel; while (left.length) { let k = 0; left.forEach((v, i) => { if (flat(v, at) < flat(left[k], at)) k = i; }); at = left[k]; run.push(at); left.splice(k, 1); }
  for (let pass = 0, better = true; better && pass < 40; pass++) { better = false; for (let i = 0; i < run.length - 1; i++) for (let j = i + 1; j < run.length; j++) { const a = i ? run[i - 1] : panel, b = run[j + 1], was = flat(a, run[i]) + (b ? flat(run[j], b) : 0), now = flat(a, run[j]) + (b ? flat(run[i], b) : 0); if (now < was - 1e-9) { run.splice(i, j - i + 1, ...run.slice(i, j + 1).reverse()); better = true; } } }
  return run;
}
const good = (n, zero = true) => typeof n === 'number' && Number.isFinite(n) && (zero ? n >= 0 : n > 0);
/**
 * Length and parts of one run, panel to last device. Distances follow the building's walls (across, then along).
 * through 'ceiling': up from each box and down to the next. 'wall': straight across, plus the difference in height.
 */
function runTakeoff(run, set) {
  const { perPx, ceiling, slack, stick, straps, end, method, wires, through } = set, legs = [], stops = [run.panel, ...run.stops];
  if (!good(perPx, false)) throw Error('Set the scale first.'); for (const [n, what] of [[ceiling, 'ceiling height'], [slack, 'slack at each box']]) if (!good(n)) throw Error('Enter the ' + what + '.');
  if (!good(straps, false) || !good(end, false)) throw Error('Enter the strap spacing.'); if (method === 'emt' && !good(stick, false)) throw Error('Enter the conduit length.'); if (method === 'emt' && !(Number.isInteger(wires) && wires > 0)) throw Error('Enter the number of wires.');
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i], across = flat(a, b) * perPx, ha = Math.min(a.up ?? 0, ceiling), hb = Math.min(b.up ?? 0, ceiling), rise = through === 'wall' ? Math.abs(ha - hb) : 2 * ceiling - ha - hb, run = across + rise, length = run + (method === 'bx' ? 2 * slack : 0);
    legs.push({ across, rise, run, length, corner: Math.abs(a.x - b.x) * perPx > .3 && Math.abs(a.y - b.y) * perPx > .3 ? 1 : 0, sticks: method === 'emt' ? Math.max(1, Math.ceil(run / stick - 1e-9)) : 0, straps: run <= 2 * end ? 1 : Math.ceil((run - 2 * end) / straps - 1e-9) + 1 });
  }
  const sum = k => legs.reduce((t, l) => t + l[k], 0);
  return { legs, length: sum('length'), run: sum('run'), connectors: legs.length * 2, straps: sum('straps'), sticks: 0, couplings: legs.reduce((t, l) => t + Math.max(0, l.sticks - 1), 0), wire: method === 'emt' ? legs.reduce((t, l) => t + (l.run + 2 * slack) * wires, 0) : 0 };
}
/** Material for every run. Conduit is bought in whole lengths, so it is rounded up once, over all the runs. */
function materials(runs, set) {
  const each = runs.map(r => runTakeoff(r, set)), sum = k => each.reduce((t, r) => t + r[k], 0), more = 1 + (good(set.waste) ? set.waste : 0) / 100, rows = [], name = String(set.name || '').trim();
  if (set.method === 'bx') rows.push([name || 'BX (AC90) cable', sum('length') * more, 'm'], ['BX connectors', sum('connectors'), 'each'], ['Anti-short bushings', sum('connectors'), 'each'], ['Cable straps', sum('straps'), 'each']);
  else rows.push([name || 'EMT conduit', sum('run') * more, 'm'], ['Conduit lengths, ' + set.stick + ' m', Math.ceil(sum('run') * more / set.stick - 1e-9), 'each'], ['Couplings', sum('couplings'), 'each'], ['EMT connectors', sum('connectors'), 'each'], ['Conduit straps', sum('straps'), 'each'], ['Wire, all conductors', sum('wire') * more, 'm']);
  return { each, rows: rows.map(([desc, qty, unit]) => ({ desc, qty: unit === 'm' ? Math.ceil(qty * 10 - 1e-6) / 10 : qty, unit })) };
}
/** Metres for each pixel from two points a known distance apart. */
function scaleFrom(a, b, metres) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (!(d >= 10)) throw Error('Choose two points farther apart.'); if (!good(metres, false) || metres > 2000) throw Error('Enter the real distance.'); return metres / d; }
/** Matching confidence (sure) is not a human review. Bind an explicit check
 * to the current mark coordinates and symbol identity, including its label. */
function markReviewKey(mark, type) {
  if (!mark || !type || mark.type !== type.id || typeof mark.id !== 'string' || !mark.id ||
      typeof type.name !== 'string' || !type.name.trim() || typeof type.kind !== 'string' ||
      ![mark.x, mark.y, mark.w, mark.h].every(Number.isFinite) || mark.w <= 0 || mark.h <= 0) return null;
  return JSON.stringify([mark.id, mark.type, type.name, type.kind, mark.x, mark.y, mark.w, mark.h]);
}
function markReviewed(mark, type) {
  const key = markReviewKey(mark, type);
  return key !== null && mark.hand === true && mark.reviewKey === key;
}
function confirmMark(mark, type) {
  const key = markReviewKey(mark, type);
  if (!key) throw Error('Invalid symbol or position.');
  return { ...mark, hand: true, sure: true, reviewKey: key };
}
/** Counts are a reviewed subset of the drawing, not proof of completeness. */
function reviewSummary(state, pageCount) {
  if (!Number.isSafeInteger(pageCount) || pageCount < 1 || !Array.isArray(state?.types) || !state?.pages) throw Error('Open a plan first.');
  const types = new Map(), groups = new Map(), seen = new Set(), pagesWithMarks = [];
  for (const t of state.types) {
    if (typeof t?.id !== 'string' || !t.id || types.has(t.id)) throw Error('Invalid or duplicate symbol type.');
    types.set(t.id, t);
  }
  let total = 0, pending = 0;
  for (const [i, page] of Object.entries(state.pages)) {
    const n = Number(i);
    if (!Number.isSafeInteger(n) || String(n) !== i || n < 0 || n >= pageCount || !Array.isArray(page?.marks)) throw Error('Invalid drawing page.');
    if (page.marks.length) pagesWithMarks.push(n + 1);
    for (const mark of page.marks) {
      const t = types.get(mark?.type);
      if (!markReviewKey(mark, t) || seen.has(mark.id)) throw Error('Invalid or duplicate drawing symbol.');
      seen.add(mark.id); total++;
      if (!markReviewed(mark, t)) { pending++; continue; }
      if (!groups.has(t.id)) groups.set(t.id, { desc: t.name, qty: 0, unit: 'each', check: 0, sourceDevices: [] });
      const row = groups.get(t.id);
      row.qty++; row.sourceDevices.push({ id: mark.id, page: n + 1 });
    }
  }
  return { total, pending, reviewed: total - pending, pageCount, pagesWithMarks: pagesWithMarks.sort((a,b) => a-b), counts: [...groups.values()] };
}
/** Shared sender/receiver validation; not an authentication or Code boundary. */
function validReviewedHandoff(data, now = Date.now()) {
  if (data?.reviewVersion !== 1 || !['quote', 'blueprint'].includes(data.to) ||
      typeof data.plan !== 'string' || !data.plan.trim() ||
      !Number.isFinite(now) || !Number.isFinite(data.made) || data.made > now || now - data.made >= 600000 ||
      !Array.isArray(data.counts) || !data.counts.length || !Array.isArray(data.parts)) return false;
  const scope = data.scope, ids = new Set(), pages = new Set();
  if (!Number.isSafeInteger(scope?.pageCount) || scope.pageCount < 1 ||
      !Number.isSafeInteger(scope.reviewed) || scope.reviewed < 1 || !Array.isArray(scope.pagesWithMarks)) return false;
  for (const row of data.counts) {
    if (typeof row?.desc !== 'string' || !row.desc.trim() || row.unit !== 'each' || row.check !== 0 ||
        !Number.isSafeInteger(row.qty) || row.qty < 1 || !Array.isArray(row.sourceDevices) || row.sourceDevices.length !== row.qty) return false;
    for (const d of row.sourceDevices) {
      if (typeof d?.id !== 'string' || !d.id || ids.has(d.id) ||
          !Number.isSafeInteger(d.page) || d.page < 1 || d.page > scope.pageCount) return false;
      ids.add(d.id); pages.add(d.page);
    }
  }
  if (ids.size !== scope.reviewed || pages.size !== scope.pagesWithMarks.length ||
      [...pages].sort((a,b) => a-b).some((p,i) => p !== scope.pagesWithMarks[i])) return false;
  return data.parts.every(r => typeof r?.desc === 'string' && !!r.desc.trim() &&
    ['m','each'].includes(r.unit) && good(r.qty) && (r.unit !== 'each' || Number.isSafeInteger(r.qty)));
}
function reviewedHandoff(state, pageCount, parts, to, now = Date.now()) {
  const { total, pending, reviewed, pagesWithMarks, counts } = reviewSummary(state, pageCount);
  if (pending) throw Error('Check all ' + pending + ' unreviewed symbols before sending quantities.');
  if (!total) throw Error('No reviewed symbols to send.');
  const result = { reviewVersion: 1, made: now, to, plan: state.name, counts, parts,
    scope: { pageCount, pagesWithMarks, reviewed } };
  if (!validReviewedHandoff(result, now)) throw Error('The reviewed list contains invalid quantities.');
  return result;
}

/** A spreadsheet cell that stays text, so a legend line that starts with = cannot run as a formula. */
const cell = v => { const s = String(v ?? ''); return '"' + (typeof v !== 'number' && /^\s*[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"'; }, csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');

/** Letters such as S or S3 stay upright, and look like letters in words, so they are searched for differently. */
const openShape = s => enclosed(s) < .03 && s.w < s.h * 2.4;
/** Share of the symbol's box that is closed in by its own lines. A letter S has none; an outlet circle has plenty, at any size. */
function enclosed(s) { const w = s.w + 2, h = s.h + 2, out = new Uint8Array(w * h), stack = [0]; let n = 1; out[0] = 1; while (stack.length) { const q = stack.pop(), x = q % w; for (const [d, ok] of [[-1, x > 0], [1, x < w - 1], [-w, q >= w], [w, q < w * (h - 1)]]) { const r = q + d, i = r % w - 1, j = (r / w | 0) - 1; if (ok && !out[r] && !(i >= 0 && j >= 0 && i < s.w && j < s.h && s.bits[j * s.w + i])) { out[r] = 1; n++; stack.push(r); } } } return (w * h - n - s.n) / (s.w * s.h); }

const api = { markReviewed, confirmMark, reviewSummary, reviewedHandoff, validReviewedHandoff, openShape, enclosed, gray, kindOf, page, pieces, pick, shape, turn, pattern, alike, find, settle, tokens, lines, legend, legendRows, repeats, lettersOn, kindFor, chains, order, runTakeoff, materials, scaleFrom, csv, inside, over };
if (typeof module === 'object' && module.exports) module.exports = api; root.EWBPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);

