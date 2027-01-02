/* One-line drawing screen: drag, drop, connect. Arithmetic is in one-line-engine.js, files in one-line-exchange.js. */
(function () {
'use strict';
const E = window.EWBOneLine, X = window.EWBOneLineExchange, Q = window.EWBStudies, W = window.EWBReports, K = window.EWBTakeoff, Y = window.EWBGeneratorInstall ? window.EWBStandby : null, T = E.TYPES, f = E.fmt, pos = E.pos;
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'ewb.oneLine.v1', svg = $('olCanvas'), pane = $('olPane'), dialog = $('olDialog');
let d, r, sel = null, mode = 'load', tab = 'item', view = { x: 0, y: 0, k: 1 }, past = [], future = [], store = { current: null, drawings: {} }, drag = null, dropWire = null, target = null, toastTimer, study = 'equipment', late;
/** Several items at once: `group` holds them, `picking` means taps add to it, `link` is the item whose + was tapped first. */
const group = new Set(); let picking = false, link = null, mouse = null;
const ui = { caps: null, capBuses: null, rev: -1, bus: null, names: (type, k) => FIELDS[type].find(q => q[0] === k)?.[1] };

// ---- symbols, drawn around 0,0 ----
const H = { splitter: 4, switchgear: 4, mcc: 4, recloser: 18, ats: 20, starter: 18, line: 26, utility: 24, generator: 22, transformer: 28, bus: 4, panel: 4, breaker: 14, fuse: 18, switch: 18, vfd: 20, motor: 22, load: 22, capacitor: 16 };
const S = {
  utility: '<path d="M-20-22H20V22H-20Z" class="s-fill"/><path d="M-20-8H20M-20 7H20M-7-22V22M7-22V22"/>',
  generator: '<circle r="22" class="s-fill"/><path d="M-11 0q5.5-12 11 0t11 0"/>',
  transformer: '<path d="M0-28V-20M0 28V20"/><path d="M-20-20V-12a5 5 0 0 0 10 0a5 5 0 0 0 10 0a5 5 0 0 0 10 0a5 5 0 0 0 10 0V-20M-20 20V12a5 5 0 0 1 10 0a5 5 0 0 1 10 0a5 5 0 0 1 10 0a5 5 0 0 1 10 0V20M-20-20H20M-20 20H20M-22-2.5H22M-22 2.5H22" fill="none"/>',
  breaker: '<rect x="-14" y="-14" width="28" height="28" rx="2" class="s-fill"/><path d="M-7 7L7-7" class="s-closed"/><path d="M-7 7V-8" class="s-open"/>',
  fuse: '<path d="M0-18V18"/><rect x="-6" y="-12" width="12" height="24" rx="2" class="s-fill"/><path d="M0-12V12" class="s-closed"/><path d="M-6-8L6 8" class="s-open"/>',
  switch: '<path d="M0-18V-10M0 18V10"/><path d="M0 10V-10" class="s-closed"/><path d="M0 10L-13-8" class="s-open"/><circle cy="-10" r="2.6" class="s-dot"/><circle cy="10" r="2.6" class="s-dot"/>',
  recloser: '<rect x="-16" y="-18" width="32" height="36" rx="2" class="s-fill"/><text y="7" text-anchor="middle" class="s-letter s-closed">R</text><path d="M-8 10L-2-10M8 10V-10" class="s-open"/>',
  ats: '<path d="M-14-20V-8M14-20V-8M0 20V10"/><path d="M0 10L-13-7" class="s-closed"/><path d="M0 10L13-7" class="s-other"/><circle cx="-14" cy="-8" r="2.6" class="s-dot"/><circle cx="14" cy="-8" r="2.6" class="s-dot"/><circle cy="10" r="2.6" class="s-dot"/>',
  meter: '<path d="M0-18V-15M0 15V18"/><rect x="-16" y="-15" width="32" height="30" rx="3" class="s-fill"/><circle r="11"/><text y="5.5" text-anchor="middle" class="s-letter" style="font-size:15px">M</text>',
  starter: '<path d="M0-18V-6M0 6V18"/><path d="M-10-6H10M-10 6H10"/><path d="M-10 6L10-6" class="s-open"/>',
  line: '<path d="M0-26V-20L-7-17L7-12L-7-7L7-2L0 1V4a4.5 4.5 0 0 1 0 7a4.5 4.5 0 0 1 0 7V26" fill="none"/>',
  switchgear: '<rect x="-23" y="-24" width="46" height="48" rx="2" stroke-dasharray="5 4"/><path d="M-18-12H18" class="s-bar"/><path d="M-10-12V-4M10-12V-4M-10 8V17M10 8V17"/><rect x="-16" y="-4" width="12" height="12"/><rect x="4" y="-4" width="12" height="12"/>',
  splitter: '<rect x="-23" y="-13" width="46" height="22" rx="2" class="s-fill"/><path d="M-16-7H16M-16-2H16M-16 3H16M-12 9V22M0 9V22M12 9V22"/>',
  mcc: '<rect x="-23" y="-25" width="46" height="50" rx="2" class="s-fill"/><path d="M-8-25V25M8-25V25M-23-9H23M-23 8H23"/><path d="M-18-17h5M-3-17h5M13-17h5M-18-1h5M-3-1h5M13-1h5M-18 16h5M-3 16h5M13 16h5"/>',
  vfd: '<rect x="-20" y="-20" width="40" height="40" rx="3" class="s-fill"/><path d="M-20 20L20-20M-14-12h12M2 12q3-7 6 0t6 0"/>',
  motor: '<circle r="22" class="s-fill"/><text y="7" text-anchor="middle" class="s-letter">M</text>',
  load: '<path d="M0-22V6"/><path d="M-10 4H10L0 21Z" class="s-solid"/>',
  lcp: '<rect x="-18" y="-22" width="36" height="44" rx="2" class="s-fill"/><path d="M-11-14V-9M-11 2L-3-9M-11 2V7M4-14V-9M4 2L12-9M4 2V7"/><circle cx="-11" cy="13" r="4.5"/><circle cx="4" cy="13" r="4.5"/>',
  capacitor: '<path d="M0-16V-4M-14-4H14M-14 9q14-10 28 0M0 4V16"/>',
  bus: '<path d="M-22 0H22" class="s-bar"/><path d="M-13 0V14M0 0V14M13 0V14"/>', panel: '<rect x="-15" y="-21" width="30" height="42" rx="2" class="s-fill"/><path d="M0-15V15M-9-9H9M-9 0H9M-9 9H9"/>'
};
const icon = t => '<svg viewBox="-26 -30 52 60" class="ol-sym" aria-hidden="true">' + S[t] + '</svg>';
const CSS = `.ol-sym,.ol-draw{stroke:var(--ewb-text);stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}.ol-draw text,.ol-sym text{stroke:none;fill:var(--ewb-text);font-family:system-ui,sans-serif}
.s-fill{fill:var(--ewb-surface)}.s-solid{fill:currentColor}.s-dot{fill:var(--ewb-surface)}.s-bar{stroke-width:8;stroke-linecap:butt}.s-letter{font-size:21px;font-weight:700}.s-open{display:none}.is-emergency .s-closed,.is-off .s-closed,.s-other{display:none}.is-emergency .s-other{display:inline}.encl{stroke:var(--ewb-muted);stroke-width:1.6;stroke-dasharray:9 6}.t-ckt{font-size:12px}.k-bus{stroke-width:3}.t-kind{font-size:11px;font-weight:700;letter-spacing:.06em}.is-open .s-open{display:inline;stroke:var(--ewb-bad)}.is-open .s-closed{display:none}
.is-dead{stroke:var(--ewb-muted);opacity:.62}.is-dead.w{stroke-dasharray:7 6}.v-hi{stroke:var(--v-hi)}.v-mid{stroke:var(--v-mid)}.v-low{stroke:var(--v-low)}.w{stroke-width:2.6}.w-hit{stroke:transparent;stroke-width:26;cursor:pointer}.is-bad{stroke:var(--ewb-bad)}.is-warn{stroke:var(--ewb-warn)}
.t-tag{font-size:14px;font-weight:700}.t-val{font-size:13px}.t-back{fill:var(--ewb-bg);opacity:.88;stroke:none}.t-sub{fill:var(--ewb-muted)!important}.t-bad{fill:var(--ewb-bad)!important;font-weight:700}.t-letter{font-size:13px;font-weight:700}.w-tag{fill:var(--ewb-surface);stroke-width:1.5}`;
const uiCss = document.createElement('style'); uiCss.textContent = CSS + `.i{cursor:move}.is-sel>.sym{stroke:var(--ewb-accent);stroke-width:3}.w.is-sel{stroke:var(--ewb-accent);stroke-width:5}.sel-box{stroke:var(--ewb-accent);stroke-width:1.5;stroke-dasharray:5 4;fill:var(--ewb-accent);fill-opacity:.07}.is-target>.sel-box{stroke-width:3;stroke:var(--ewb-ok);fill:var(--ewb-ok);fill-opacity:.18}.w.is-target{stroke:var(--ewb-ok);stroke-width:7}.port{fill:var(--ewb-accent);stroke:var(--ewb-surface);stroke-width:2.5;cursor:crosshair}.port-plus{stroke:var(--ewb-accent-text);stroke-width:2.5;pointer-events:none}.rubber{stroke:var(--ewb-ok);stroke-width:3;stroke-dasharray:6 5}.is-idle .port{fill:var(--ewb-surface);stroke:var(--ewb-accent);stroke-width:2}.is-idle .port-plus{stroke:var(--ewb-accent)}.is-open .port{fill:var(--ewb-ok);stroke:var(--ewb-surface)}.is-open .port-plus{stroke:var(--ewb-surface);stroke-width:3}[data-port]{cursor:pointer}[data-port]:focus{outline:none}[data-port]:focus-visible .port{stroke:var(--ewb-focus);stroke-width:4}.pick-box{stroke:var(--ewb-accent);stroke-width:1.5;stroke-dasharray:5 4;fill:var(--ewb-accent);fill-opacity:.1}.i:focus{outline:none}.i:focus-visible>.sel-box{stroke-width:3;stroke:var(--ewb-focus)}`; document.head.append(uiCss);

// ---- saving ----
const memory = {};
function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.drawings && typeof s.drawings === 'object') store = s; } catch (e) { toast('Drawings cannot be read from this device.'); } }
function save(touch = true) { store.drawings[d.id] = { ...d, saved: touch ? Date.now() : store.drawings[d.id]?.saved || Date.now() }; store.current = d.id; try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { toast('This device could not save the drawing. Use File, then Save drawing file.'); } }
const snap = () => JSON.stringify(d);
let last = '';
/** Every change goes through here: undo point, save, new estimate, redraw. */
function changed(keepPane) { E.syncPanelFeeders(d); link = null; const now = snap(); if (now !== last) { past.push(last); if (past.length > 100) past.shift(); future = []; last = now; save(); } render(keepPane); }
/** Undo and redo keep the view where it is. */
function step(from, to) { if (!from.length) return; to.push(last); last = from.pop(); d = JSON.parse(last); link = null; if (!find(sel)) sel = null; save(); render(); }
function use(drawing, fresh) { d = E.syncPanelFeeders(drawing); group.clear(); picking = false; link = null; if (fresh) { past = []; future = []; } last = snap(); sel = null; ui.caps = null; ui.capBuses = null; ui.rev = -1; ui.bus = null; for (const s of Object.values(store.drawings)) if (s.id !== d.id && !s.items?.length && !s.revisions?.length) delete store.drawings[s.id]; save(false); render(); fit(); }
const find = id => d.items.find(i => i.id === id) || d.wires.find(w => w.id === id) || null, isWire = x => !!(x && x.from);
function toast(text) { const t = $('olToast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800); }

// ---- drawing ----
let ties = new Map();
/** Ties between two bars drawn side by side, worked out once per redraw. */
const findTies = () => { ties = new Map(d.items.flatMap(i => { const b = E.tie(d, i); return b ? [[i.id, b]] : []; })); };
function span(i) { const xs = []; for (const w of d.wires) { const o = w.from === i.id ? w.to : w.to === i.id ? w.from : null, q = o && find(o); if (q && !T[q.type].bar && !ties.has(q.id)) xs.push(q.x); } return [Math.min(i.x - 55, ...xs.map(x => x - 26)), Math.max(i.x + 55, ...xs.map(x => x + 26))]; }
/** The cubicle around a switchgear or MCC bar and the devices on it. */
function cubicle(i) { let [l, q] = span(i), a = i.y - 26, b = i.y + 26; for (const w of d.wires) { const o = w.from === i.id ? w.to : w.to === i.id ? w.from : null, k = o && find(o); if (!k || !T[k.type].device || ties.has(k.id) || Math.abs(k.y - i.y) > 130) continue; if (k.y > i.y) { b = Math.max(b, k.y + H[k.type] + 12); q = Math.max(q, k.x + 100); } } const left = leftName(i), name = Math.max(wide(E.tag(i)), wide(barText(i))); return { l: l - 14, r: Math.max(q + 14, (left ? l : span(i)[1] + 9) + name + 4), a: left ? i.y - 50 : a, b }; }
const leftName = i => [...ties.values()].some(b => b[0] === i), barText = i => { const x = r.items[i.id]; return [x.live ? volt(x.v) + (x.p === 1 ? '1Φ' : '3Φ') : '', ...values(i).map(z => z[0])].filter(Boolean).join(' · '); };
function route(w) {
  let a = find(w.from), b = find(w.to); const tie = ties.get(w.from) ? [a, b] : ties.get(w.to) ? [b, a] : null;
  if (tie) { const [i, bar] = tie, [l, q] = span(bar), x1 = bar.x < i.x ? q : l, x2 = i.x + (bar.x < i.x ? -1 : 1) * H[i.type]; return { ax: x1, bx: x2, y1: bar.y, y2: bar.y, my: bar.y, path: `M${x1} ${bar.y}H${x2}`, lx: (x1 + x2) / 2 - 10, ly: bar.y }; }
  if (a.y > b.y) [a, b] = [b, a];
  const inBar = (i, x) => { if (!T[i.type].bar) return false; const [l, q] = span(i); return x >= l && x <= q; };
  // Each supply of a transfer switch lands on its own contact: normal on the left, the second on the right.
  const two = b.type === 'ats' && w.to === b.id ? d.wires.filter(q => q.to === b.id) : [], side = two.length > 1 ? (two[0] === w ? -14 : two[1] === w ? 14 : 0) : 0, to = b.x + side;
  const ax = inBar(a, to) ? to : a.x, bx = inBar(b, a.x) ? a.x : to, y1 = a.y + H[a.type], y2 = b.y - H[b.type], my = (y1 + y2) / 2;
  const own = two.length > 1 && ax !== bx && w !== two[0]; // the second supply keeps its label on its own side, clear of the first
  return { ax, bx, y1, y2, my, path: ax === bx ? `M${ax} ${y1}V${y2}` : `M${ax} ${y1}V${my}H${bx}V${y2}`, lx: own ? ax : bx, ly: own ? (y1 + my) / 2 : ax === bx ? my : (my + y2) / 2 };
}
/** Short raceway names for the drawing, after the trade size in inches. */
const PIPE = { EMT: 'EMT', ENT: 'ENT', 'Rigid metal conduit': 'rigid', 'Flexible metal conduit': 'flex', 'Rigid PVC conduit': 'PVC', 'Metallic liquid-tight flexible conduit': 'liquid-tight', 'Non-metallic liquid-tight flexible conduit': 'liquid-tight', 'HDPE Schedule 40': 'HDPE', 'HDPE Schedule 80': 'HDPE' };
const sizeText = x => x.high ? 'MV cable' : x.size ? (x.sets > 1 ? x.sets + ' × ' : '') + (/AWG/.test(x.size) ? '#' + x.size.replace(' AWG', '') : x.size) : '';
/** A panel drawn with every circuit: one row each, below the symbol, or beside it when it feeds something. */
function circuitBox(i) {
  const x = r.items[i.id]; if (i.type !== 'panel' || i.view !== 'circuits' || !x?.panel) return null; const w = x.panel, rows = Math.ceil(Math.max(2, ...w.rows.flatMap(q => q.slots)) / 2), feeds = d.wires.some(q => q.from === i.id), W = 330, h = rows * 17 + 12; return { x: feeds ? span(i)[1] + 9 - i.x : -W / 2, y: feeds ? 38 : 24, w: W, h, rows, p: w };
}
function circuitList(i) {
  const b = circuitBox(i); if (!b) return ''; const out = [`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" class="s-fill"/><path d="M${b.x + b.w / 2} ${b.y}V${b.y + b.h}" class="k-bus"/>`], cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  for (const q of b.p.rows) { if (!q.slots.length || q.clash) continue; const s = q.slots[0], R = s % 2 === 0, y = b.y + 18 + (Math.ceil(s / 2) - 1) * 17 + (q.c.half === 'b' || q.c.half === 'in' ? 8 : 0); if (q.c.half === 'b' || q.c.half === 'in') continue; out.push(`<text x="${R ? b.x + b.w - 6 : b.x + 6}" y="${y}" text-anchor="${R ? 'end' : 'start'}" class="t-ckt${q.notes.length || b.p.checks.some(z => z.id === q.c.id && z.level === 'bad') ? ' t-bad' : ''}">${esc(R ? cut(q.c.name, 13) + (q.c.half ? ' +' : '') + ' · ' + (q.breaker ? f(q.breaker) + 'A' : '–') + '/' + q.poles + ' ' + s : s + ' ' + (q.breaker ? f(q.breaker) + 'A' : '–') + '/' + q.poles + ' · ' + cut(q.c.name, 13) + (q.c.half ? ' +' : ''))}</text>`); }
  return out.join('');
}
function values(i) {
  const x = r.items[i.id]; if (!x.live) return [['Not live', 't-sub']];
  if (i.type === 'panel' && i.view === 'load' && x.panel) { const s = supply(i), y = s && r.wires[s.id]; return [[f(x.amps) + ' A, ' + f(x.kva) + ' kVA', ''], [(i.mainType === 'breaker' && pos(i.mainA) ? 'Main ' + f(i.mainA) + ' A' : pos(i.rating) ? f(pos(i.rating)) + ' A bus' : '') + (y && sizeText(y) ? ' · ' + sizeText(y) : ''), 't-sub'], [x.panel.used + ' of ' + x.panel.spaces + ' spaces', 't-sub']].filter(q => q[0]); }
  const v = [], push = (t, c) => t && v.push([t, c]), end = T[i.type].end;
  if (mode === 'load') { if (i.type === 'transformer') { push(x.rating ? f(x.rating) + ' kVA' : ''); push(x.loading ? f(x.loading) + '% loaded' : '', x.loading > 100.05 ? 't-bad' : ''); } else { push(f(x.amps) + ' A'); if (T[i.type].source || T[i.type].bar) push(f(x.kva) + ' kVA'); } if (i.type === 'transformer' && Number(i.tap)) push('tap ' + (i.tap > 0 ? '+' : '−') + f(Math.abs(i.tap)) + '%', 't-sub'); }
  if (mode === 'size') { if (i.type === 'transformer') { push(x.rating ? f(x.rating) + ' kVA' + (x.sized ? ' *' : '') : ''); push(f(x.vp) + ' / ' + f(x.outV) + ' V'); } else if (T[i.type].device) push(x.useRating ? f(x.useRating) + ' A' + (x.sized ? ' *' : '') : pos(i.rating) ? f(pos(i.rating)) + ' A' : ''); else if (T[i.type].bar) { push(pos(i.rating) ? f(pos(i.rating)) + ' A' : ''); if (i.circuits?.length) push(i.circuits.length + ' circuits', 't-sub'); } else if (end) push(pos(i.hp) ? f(pos(i.hp)) + ' HP' : f(x.amps) + ' A'); else if (i.type === 'line') { const q = E.lineOhms(i); push(f(q.r) + ' + j' + f(q.x) + ' Ω'); } else push(f(x.v) + ' V'); }
  if (mode === 'fault') { const k = i.type === 'transformer' || i.type === 'line' ? x.outFaultKA : x.faultKA; push(k ? f(k) + ' kA' : T[i.type].source ? 'Unlimited' : '', pos(i.kaic) && k > pos(i.kaic) ? 't-bad' : ''); if (T[i.type].bar && x.lgKA > .005) push('L-G ' + f(x.lgKA) + ' kA', 't-sub'); if (pos(i.kaic)) push('rated ' + f(pos(i.kaic)) + ' kA', 't-sub'); }
  if (mode === 'volt') { const two = i.type === 'transformer' || i.type === 'line', m = two ? x.outMag : x.mag; if (m !== undefined) { const bad = r.alerts?.some(a => a.id === i.id && a.type === 'Bus'); push(Number(m).toFixed(2) + '%', bad ? 't-bad' : ''); const vn = (two ? x.outV : x.v) * m / 100; push(vn > 9999 ? f(vn / 1000) + ' kV' : f(vn) + ' V', 't-sub'); } else { const drop = i.type === 'transformer' ? x.outDrop : x.drop; push(f(100 - drop) + '%'); } }
  if (mode === 'flow' && x.kw !== undefined && !(T[i.type].device && ties.has(i.id) && i.open)) { const big = Math.abs(x.kva) >= 10000, k = big ? 1000 : 1; push(f(Math.abs(x.kw) / k) + (big ? ' MW' : ' kW')); push((x.kvar < -.05 ? '−' : '') + f(Math.abs(x.kvar || 0) / k) + (big ? ' Mvar' : ' kvar'), 't-sub'); if (T[i.type].bar && x.mag) push(x.mag.toFixed(1) + '%', r.alerts?.some(a => a.id === i.id) ? 't-bad' : ''); }
  return v;
}
function level(id) { const x = r.issues.filter(q => q.id === id); return x.some(q => q.level === 'bad') ? ' is-bad' : x.some(q => q.level === 'warn') ? ' is-warn' : ''; }
const volt = v => v >= 10000 ? f(v / 1000) + ' kV ' : f(v) + ' V ';
const zone = v => !v ? '' : v > 750 ? ' v-hi' : v > 250 ? ' v-mid' : ' v-low';
const wide = s => s.length * 7.6 + 8;
/** What is written beside a wire, or null when nothing is. */
function wireText(w) {
  const x = r.wires[w.id], t = [], show = w.tag || pos(w.lenM) || w.size || sel === w.id || find(w.to).type === 'splitter'; if (!show) return null;
    if (x.live && mode === 'load') t.push(f(x.amps) + ' A'); if ((x.live || x.idle) && mode === 'size') { const s = sizeText(x), q = w.raceway && K.fill(w, x); if (s) t.push(s + (x.sized ? ' *' : '')); if (q?.trade) t.push((/\(([^ ]+) in\)/.exec(q.trade)?.[1] || q.trade) + '″ ' + (PIPE[w.raceway] || 'raceway')); } if (x.live && mode === 'volt' && x.drop) t.push('−' + f(x.drop) + '%'); if (x.live && mode === 'flow' && x.kw !== undefined) t.push(Math.abs(x.kw) >= 10000 ? f(Math.abs(x.kw) / 1000) + ' MW' : f(Math.abs(x.kw)) + ' kW'); if (pos(w.lenM) && mode !== 'fault') t.push(length(w.lenM));
  return t.join(' · ');
}
const slim = s => s.length * 6.7 + 8;
function drawing(plain) {
  findTies(); const out = [];
  for (const i of d.items) if (T[i.type].box) { const c = cubicle(i); out.push(`<rect x="${c.l}" y="${c.a}" width="${c.r - c.l}" height="${c.b - c.a}" rx="6" class="encl"/><text x="${c.r - 4}" y="${c.a - 6}" text-anchor="end" class="t-kind t-sub">${i.type === 'mcc' ? 'MCC' : 'SWITCHGEAR'}</text>`); }
  for (const w of d.wires) { const p = route(w), x = r.wires[w.id], cls = (x.live ? zone(x.v) : ' is-dead') + level(w.id) + (!plain && sel === w.id ? ' is-sel' : '') + (!plain && dropWire === w.id ? ' is-target' : '');
    out.push(`<path d="${p.path}" class="w${cls}"/>`); if (!plain) out.push(`<path d="${p.path}" class="w-hit" data-id="${w.id}"/>`); }
  for (const w of d.wires) { const p = route(w), s = wireText(w); if (s === null) continue;
    const lx = p.lx; out.push(`<g transform="translate(${lx} ${p.ly})"${plain ? '' : ` data-id="${w.id}"`}>` + (w.tag ? `<rect x="${-Math.max(10, w.tag.length * 4.5 + 5)}" y="-10" width="${Math.max(20, w.tag.length * 9 + 10)}" height="20" rx="10" class="w-tag"/><text y="4.5" text-anchor="middle" class="t-letter">${esc(w.tag)}</text>` : '') + (s ? `<rect x="${w.tag ? Math.max(13, w.tag.length * 4.5 + 8) : 6}" y="-10" width="${slim(s)}" height="20" rx="4" class="t-back"/><text x="${w.tag ? Math.max(16, w.tag.length * 4.5 + 11) : 10}" y="4.5" class="t-val">${esc(s)}</text>` : '') + '</g>'); }
  for (const i of d.items) {
    const x = r.items[i.id], bar = T[i.type].bar, chosen = !plain && (sel === i.id || group.has(i.id)), [l, q] = bar ? span(i) : [i.x - 28, i.x + 28], h = Math.max(20, H[i.type] + 6), v = values(i), name = E.tag(i);
    const owner = i.type === 'breaker' && d.items.find(p => p.type === 'panel' && p.circuits?.some(c => c.feeder === i.id)), reserved = owner && owner.circuits.find(c => c.feeder === i.id);
    const sub = reserved ? E.tag(owner) + ' · ' + (reserved.slot ? P.slotsOf(reserved.slot,reserved.poles).join('/') : 'unplaced') : T[i.type].source ? volt(pos(i.volts)) + (Number(i.phase) === 1 ? '1Φ' : '3Φ') : bar && x.live ? volt(x.v) + (x.p === 1 ? '1Φ' : '3Φ') : '';
    const box = plain ? '' : `<rect x="${l - i.x - 4}" y="${-h}" width="${q - l + 8}" height="${2 * h}" rx="8" class="sel-box" ${chosen || target === i.id ? '' : 'style="stroke:transparent;fill-opacity:0"'}/>`;
    const sym = bar ? `<path d="M${l - i.x} 0H${q - i.x}" class="s-bar"/>` : S[i.kind === 'lcp' && i.type === 'load' ? 'lcp' : E.meter(i) ? 'meter' : i.type];
    // Bars are labelled above their left end; everything else to the right.
    const left = bar && leftName(i), tied = ties.has(i.id), turn = tied ? ' transform="rotate(90)"' : '';
    const text = tied ? `<text y="${-H[i.type] - 8}" text-anchor="middle" class="t-tag">${esc(name)}</text>` + (v.length ? `<text y="${H[i.type] + 18}" text-anchor="middle" class="t-val ${v[0][1] || ''}">${esc(i.open ? 'Open' : v[0][0])}</text>` : '') : bar ? (() => { const s = [sub, ...v.map(z => z[0])].filter(Boolean).join(' · '), bad = v.some(z => z[1] === 't-bad'); const X0 = left ? l - i.x : q - i.x + 9, Y0 = left ? -26 : -4; return `<rect x="${X0 - 3}" y="${Y0 - 14}" width="${Math.max(wide(name), wide(s))}" height="${left ? 34 : 37}" rx="4" class="t-back"/><text x="${X0}" y="${Y0}" class="t-tag">${esc(name)}</text><text x="${X0}" y="${Y0 + 16}" class="t-val${bad ? ' t-bad' : ''}">${esc(s)}</text>`; })()
      : (() => { const rows = [[name, 't-tag'], ...(sub ? [[sub, 't-sub']] : []), ...v], top = -(rows.length - 1) * 8 + 4; return `<rect x="29" y="${top - 13}" width="${Math.max(...rows.map(z => wide(z[0])))}" height="${rows.length * 16 + 3}" rx="4" class="t-back"/>` + rows.map((z, k) => `<text x="31" y="${top + k * 16}" class="${k ? 't-val ' : ''}${z[1] || ''}">${esc(z[0])}</text>`).join(''); })();
    out.push(`<g transform="translate(${i.x} ${i.y})" class="i${x.live ? zone(x.outV || x.v) : ' is-dead'}${i.open ? ' is-open' : ''}${i.type === 'ats' && i.position !== 'normal' ? ' is-' + i.position : ''}${level(i.id)}${chosen ? ' is-sel' : ''}${!plain && target === i.id ? ' is-target' : ''}"${plain ? '' : ` data-id="${i.id}" tabindex="0" role="button" aria-label="${esc(nameOf(i) + ' ' + name + ', ' + v.map(z => z[0]).join(', '))}"`}>${box}<g class="sym"${turn}>${sym}</g>${text}${circuitList(i)}</g>`);
  }
  if (!plain && (!drag?.moved || drag.link)) { const reach = Math.min(34, Math.max(22, 18 / view.k)); for (const { i, p, look } of ports()) out.push(`<g data-port="${i.id}" class="${look}" tabindex="0" role="button" aria-label="${esc((link && link !== i.id ? 'Connect to ' : 'Connect from ') + E.tag(i))}"><circle cx="${p.x}" cy="${p.y}" r="${reach}" fill="transparent" stroke="none"/><circle cx="${p.x}" cy="${p.y}" r="${look === 'is-idle' ? 9 : 12}" class="port"/><path d="M${p.x - 5} ${p.y}h10M${p.x} ${p.y - 5}v10" class="port-plus"/></g>`); }
  if (!plain && drag?.box) { const { at, to } = drag.box; out.push(`<rect x="${Math.min(at.x, to.x)}" y="${Math.min(at.y, to.y)}" width="${Math.abs(at.x - to.x)}" height="${Math.abs(at.y - to.y)}" class="pick-box"/>`); }
  if (!plain && drag?.link) out.push(`<path d="M${drag.link.x} ${drag.link.y}L${drag.at.x} ${drag.at.y}" class="rubber"/>`);
  return out.join('');
}
const portAt = i => T[i.type].bar ? { x: span(i)[0] - 20, y: i.y } : T[i.type].end && !d.wires.some(w => w.to === i.id || w.from === i.id) ? { x: i.x, y: i.y - H[i.type] - 20 } : T[i.type].end || d.wires.some(w => w.from === i.id) ? { x: i.x - 40, y: i.y + 14 } : { x: i.x, y: i.y + H[i.type] + 20 };
/** The round + handles to show. Loose ends and bars always have one. Once a + is tapped, everything it can join has one. */
function ports() {
  const from = drag?.link ? drag.from : link, src = from && find(from), chosen = find(sel);
  if (src) { const joined = new Set(d.wires.flatMap(w => w.from === from ? [w.to] : w.to === from ? [w.from] : [])); return d.items.filter(i => i === src || (!joined.has(i.id) && !(T[i.type].end && T[src.type].end))).map(i => ({ i, p: portAt(i), look: i === src ? 'is-from' : 'is-open' })); }
  const fed = new Set(d.wires.map(w => w.to)), feeds = new Set(d.wires.map(w => w.from)), quiet = group.size || picking || view.k < .35;
  const loose = i => T[i.type].bar || (T[i.type].end ? !fed.has(i.id) && !feeds.has(i.id) : !feeds.has(i.id) || (!T[i.type].source && !fed.has(i.id))) && !ties.has(i.id);
  return d.items.filter(i => i === chosen || (!quiet && loose(i))).map(i => ({ i, p: portAt(i), look: i === chosen ? 'is-from' : 'is-idle' }));
}
const portNear = (p, skip) => ports().filter(q => q.i.id !== skip).map(q => [Math.hypot(q.p.x - p.x, q.p.y - p.y), q.i]).filter(q => q[0] < 24).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
const length = m => (d.unit === 'm' ? f(m) + ' m' : f(m / E.FT) + ' ft');
/** A redraw replaces every item, so the one with keyboard focus gets it back. */
function paint() { const on = document.activeElement, id = on && svg.contains(on) ? on.dataset?.id : null; svg.innerHTML = `<g class="ol-draw" transform="translate(${view.x} ${view.y}) scale(${view.k})">${drawing()}</g>`; if (id) svg.querySelector(`[data-id="${CSS_ID(id)}"][tabindex]`)?.focus({ preventScroll: true }); }
function bounds() { findTies(); if (!d.items.length) return { x: 0, y: 0, w: 400, h: 300 }; let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const i of d.items) { const [l, q] = T[i.type].bar ? span(i) : [i.x - 30, i.x + 30], text = Math.max(wide(E.tag(i)), T[i.type].bar ? wide([volt(r.items[i.id].v || 0) + '3Φ', ...values(i).map(z => z[0])].join(' · ')) : 95); a = Math.min(a, l - 10); c = Math.max(c, q + text + 8); b = Math.min(b, i.y - 40); e = Math.max(e, i.y + 48); const k = circuitBox(i); if (k) { a = Math.min(a, i.x + k.x - 6); c = Math.max(c, i.x + k.x + k.w + 6); e = Math.max(e, i.y + k.y + k.h + 8); } if (T[i.type].box) { const z = cubicle(i); a = Math.min(a, z.l - 6); b = Math.min(b, z.a - 22); c = Math.max(c, z.r + 6); e = Math.max(e, z.b + 6); } } for (const w of d.wires) { const s = wireText(w); if (s) c = Math.max(c, route(w).lx + (w.tag ? w.tag.length * 4.5 + 11 : 10) + slim(s)); } return { x: a, y: b, w: c - a, h: e - b }; }
function fit() { const b = bounds(), w = svg.clientWidth, top = svg.clientHeight > 380 ? 108 : 60, h = svg.clientHeight - top - 52; if (!w || h < 20) return; view.k = Math.max(.12, Math.min(1.25, (w - 16) / b.w, (h - 12) / b.h)); view.x = (w - b.w * view.k) / 2 - b.x * view.k; view.y = top + Math.max(0, (h - b.h * view.k) / 2) - b.y * view.k; paint(); }
function zoom(k, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) { const n = Math.max(.12, Math.min(3, view.k * k)); view.x = cx - (cx - view.x) * n / view.k; view.y = cy - (cy - view.y) * n / view.k; view.k = n; paint(); }
const world = (x, y) => { const b = svg.getBoundingClientRect(); return { x: (x - b.left - view.x) / view.k, y: (y - b.top - view.y) / view.k }; };
function reveal(i) { const b = { x: i.x * view.k + view.x, y: i.y * view.k + view.y }, w = svg.clientWidth, h = svg.clientHeight; if (b.x < 40 || b.x > w - 90) view.x += w / 2 - b.x; if (b.y < 90 || b.y > h - 60) view.y += h / 2 - b.y; }

// ---- editing ----
const free = (x, y, skip) => !d.items.some(i => i !== skip && Math.abs(i.y - y) < 56 && (T[i.type].bar ? x > span(i)[0] - 30 && x < span(i)[1] + 60 : Math.abs(i.x - x) < 118));
function below(p, extra = 0) {
  // A tie breaker on the right marks the end of this bar: move it and everything past it along to make room.
  findTies(); const t = [...ties].find(([, b]) => b[0] === p), cut = t && find(t[0]).x; if (cut) { const last = Math.max(p.x, ...d.wires.flatMap(w => w.from === p.id ? [w.to] : w.to === p.id ? [w.from] : []).map(find).filter(k => !ties.has(k.id) && k.y > p.y).map(k => k.x)); if (last + 150 + extra > cut - 90) for (const i of d.items) if (i.x >= cut) i.x += 150 + extra; }
  const kids = d.wires.map(w => w.from === p.id ? w.to : w.to === p.id ? w.from : null).map(k => k && find(k)).filter(k => k && k.y > p.y); let x = kids.length ? Math.max(...kids.map(k => k.x)) + 150 : p.x; const y = p.y + 104; while (!free(x, y)) x += 150; return { x, y }; }
/** Adds equipment under what is selected, with a breaker when it is tapped from a bus. */
/** The palette also holds a lighting control panel. On the drawing it is a load whose amps come from its relays. */
const base = type => type === 'lcp' ? 'load' : type === 'meter' ? 'switch' : type, nameOf = i => i.kind === 'lcp' && i.type === 'load' ? 'Lighting control panel' : E.meter(i) ? 'Meter base' : T[i.type].name, LC = E.lighting;
function make(type, x, y) {
  if (type === 'meter') { let n = 1; while (d.items.some(i => (i.tag || '').toUpperCase() === 'METER ' + n)) n++; return E.item(d, 'switch', x, y, { kind: 'meter', tag: 'Meter ' + n }); }
  if (type !== 'lcp') return E.item(d, type, x, y); let n = 1; while (d.items.some(i => (i.tag || '').toUpperCase() === 'LCP' + n)) n++;
  return E.syncLoad(E.item(d, 'load', x, y, { kind: 'lcp', tag: 'LCP' + n, lcp: LC.blank() }));
}
/** A panel with nothing in it yet takes the voltage it is connected to. */
function fitSupply(...items) { for (const i of items) { if (!i || !E.lcp(i) || LC.calculate(i.lcp).used) continue; const x = E.calculate(d).items[i.id], k = x?.live && Object.keys(LC.SUPPLIES).find(q => LC.SUPPLIES[q].p === x.p && near(LC.SUPPLIES[q].v, x.v)); if (k) { i.lcp.supply = k; E.syncLoad(i); } } }
function addTo(type, parent) {
  if (parent && T[base(type)].source) { const y = parent.y - 104, i = make(type, parent.x, y, voltsLike(parent)); while (!free(i.x, y, i)) i.x += 150; if (!E.trace(d).node.has(parent.id)) E.wire(d, i.id, parent.id, { tag: '' }); sel = i.id; changed(); return; }
  let extra = false;
  if (parent && T[parent.type].bar && ['motor', 'load', 'transformer', 'panel', 'mcc', 'line', 'capacitor'].includes(base(type))) { const p = below(parent); parent = E.item(d, parent.type === 'mcc' && type === 'motor' ? 'starter' : parent.type === 'splitter' ? 'fuse' : 'breaker', p.x, p.y); E.wire(d, arguments[1].id, parent.id, { tag: '' }); extra = true; }
  let at; if (parent) at = below(parent); else { const c = world(svg.getBoundingClientRect().left + svg.clientWidth / 2, svg.getBoundingClientRect().top + svg.clientHeight / 2); at = { x: Math.round(c.x), y: Math.round(c.y) }; while (!free(at.x, at.y)) at.x += 150; }
  const i = make(type, at.x, at.y); if (parent) E.wire(d, parent.id, i.id, { tag: '' }); fitSupply(i); sel = i.id; reveal(i); changed();
  toast(extra ? i.tag + ' added with its ' + (parent.type === 'starter' ? 'starter.' : parent.type === 'fuse' ? 'fused switch.' : 'breaker.') : i.tag + ' added.');
}
const voltsLike = p => { const x = r.items[p.id]; return x && x.v ? { volts: x.v } : {}; };
function insert(type, w, x, y) { const a = w.from, b = w.to, keep = { ...w }; d.wires = d.wires.filter(q => q !== w); const i = make(type, x, y); E.wire(d, a, i.id, { tag: '' }); E.wire(d, i.id, b, keep); return i; }
function nearWire(p, skip) { let best = null, dist = 24; for (const w of d.wires) { if (skip && (w.from === skip || w.to === skip)) continue; const q = route(w), seg = (x1, y1, x2, y2) => { const cx = Math.max(Math.min(x1, x2), Math.min(Math.max(x1, x2), p.x)), cy = Math.max(Math.min(y1, y2), Math.min(Math.max(y1, y2), p.y)); return Math.hypot(p.x - cx, p.y - cy); }, m = Math.min(seg(q.ax, q.y1, q.ax, q.ax === q.bx ? q.y2 : q.my), seg(q.ax, q.my, q.bx, q.my), seg(q.bx, q.my, q.bx, q.y2)); if (m < dist) { dist = m; best = w; } } return best; }
function hit(p, skip) { return [...d.items].reverse().find(i => { if (i.id === skip) return false; const [l, q] = T[i.type].bar ? span(i) : [i.x - 34, i.x + 34]; return p.x > l - 6 && p.x < q + 6 && Math.abs(p.y - i.y) < Math.max(26, H[i.type] + 12); }) || null; }
function dropNew(type, p) {
  const x = Math.round(p.x), y = Math.round(p.y), on = hit(p), w = !on && !T[base(type)].source && !T[base(type)].end && nearWire(p);
  if (on && !T[on.type].end) { addTo(type, on); return; }
  if (w) { sel = insert(type, w, x, y).id; changed(); toast('Added into the wire.'); return; }
  const i = make(type, x, y); sel = i.id; changed(); if (d.items.length > 1) toast('Tap the + on ' + i.tag + ', then the + on what it joins.');
}
/** Joins two items whichever way they were tapped: the live or supply side feeds the other. */
function join(a, b, after) {
  let x = find(a), y = find(b); if (!x || !y || a === b) return false;
  if (T[x.type].end && T[y.type].end) { toast('Two loads cannot be joined to each other.'); return false; }
  const live = i => r.items[i.id]?.live; if (T[x.type].end || (T[y.type].source && !T[x.type].source) || (!T[x.type].source && !live(x) && live(y) && !T[y.type].end)) [x, y] = [y, x];
  if (x.type === 'panel' && y.type === 'panel') {
    if (d.wires.some(w => (w.from === x.id && w.to === y.id) || (w.from === y.id && w.to === x.id)) || d.items.some(i => i.type === 'breaker' && d.wires.some(w => w.from === x.id && w.to === i.id) && d.wires.some(w => w.from === i.id && w.to === y.id))) { toast('These panels are already connected.'); return false; }
    const b = E.item(d, 'breaker', (x.x + y.x) / 2, (x.y + y.y) / 2);
    E.wire(d, x.id, b.id, { tag: '' }); E.wire(d, b.id, y.id, { tag: '' }); after?.(); changed(); toast('Connected through a breaker in ' + E.tag(x) + '.'); return true;
  }
  if (!E.wire(d, x.id, y.id)) { toast('These are already connected.'); return false; } fitSupply(x, y); after?.(); changed(); toast(E.tag(x) + ' connected to ' + E.tag(y) + '.'); return true;
}
/** A + was tapped. The first tap starts a connection, a + on another item finishes it, and the same + again adds something new. */
function tapPort(id) {
  if (!link) { link = sel = id; group.clear(); picking = false; render(); return; } if (id === link) { const i = find(id); link = null; render(); choose(i); return; }
  const from = link, to = find(id); link = null; if (!join(from, id, () => { sel = T[to.type].end ? from : id; })) render();
}

// ---- several items: select, copy, paste, duplicate ----
const CLIP = 'ewb.oneLine.clip.v1'; let kept = null, pasted = null;
const picked = () => group.size ? [...group] : find(sel) && !isWire(find(sel)) ? [sel] : [], count = n => n === 1 ? '1 item' : n + ' items';
function select(ids) { const list = [...new Set(ids)].filter(k => d.items.some(i => i.id === k)); group.clear(); sel = null; link = null; if (list.length === 1 && !picking) sel = list[0]; else for (const k of list) group.add(k); }
function toggle(id) { const list = new Set(picked()); if (!list.delete(id)) list.add(id); select(list); }
function clip() {
  let raw = kept; try { raw = JSON.parse(localStorage.getItem(CLIP) || 'null') || kept; } catch (e) {} if (!raw) return null;
  try { const c = E.clean({ schema: 'ewb.one-line.v1', items: raw.items, wires: raw.wires }), ids = new Set(c.items.map(i => i.id)); return c.items.length ? { items: c.items, wires: c.wires, roots: (Array.isArray(raw.roots) ? raw.roots : []).filter(k => ids.has(k)), feeds: (Array.isArray(raw.feeds) ? raw.feeds : []).filter(q => q && ids.has(q.item)) } : null; } catch (e) { return null; }
}
function copy(ids = picked()) { if (!ids.length) return false; kept = E.pick(d, ids); pasted = null; try { localStorage.setItem(CLIP, JSON.stringify(kept)); } catch (e) {} render(true); toast(count(ids.length) + ' copied. Paste onto a bar to feed it from there.'); return true; }
const wideOf = c => { const xs = c.items.map(i => i.x); return { x: Math.min(...xs), w: Math.max(...xs) - Math.min(...xs), y: Math.min(...c.items.map(i => i.y)), h: Math.max(...c.items.map(i => i.y)) - Math.min(...c.items.map(i => i.y)) }; };
/** Moves right until nothing in the copy lands on something already drawn. A bar is checked along its whole length. */
function clearOf(c, dx, dy) {
  const spots = c.items.flatMap(i => { if (!T[i.type].bar) return [[i.x, i.y]]; const xs = [i.x, ...c.wires.flatMap(w => w.from === i.id ? [w.to] : w.to === i.id ? [w.from] : []).map(k => c.items.find(q => q.id === k).x)], out = []; for (let x = Math.min(...xs) - 55; x <= Math.max(...xs) + 55; x += 55) out.push([x, i.y]); return out; });
  findTies(); for (let n = 0; n < 700 && !spots.every(([x, y]) => free(x + dx, y + dy)); n++) dx += 150; return dx;
}
function putCopy(c, dx, dy, feed) { let made; try { made = E.put(d, c, dx, dy); } catch (e) { d = JSON.parse(last); render(); toast(e.message); return null; } feed(made); select([...made.values()].map(i => i.id)); const i = [...made.values()][0]; reveal(i); changed(); return made; }
/** A second set beside the first, fed from the same place with the same wire. */
function duplicate(ids = picked()) {
  if (!ids.length) return; const c = E.pick(d, ids), box = wideOf(c), bar = c.feeds.map(q => find(q.from)).find(q => T[q.type].bar && q.y < box.y), dx = bar ? below(bar, box.w).x - box.x : box.w + 150;
  if (putCopy(c, clearOf(c, dx, 0), 0, made => { for (const q of c.feeds) E.wire(d, q.from, made.get(q.item).id, E.copyWire(q.wire)); })) toast(count(ids.length) + ' duplicated.');
}
/** Pasted onto a chosen bar it is fed from that bar; otherwise it lands at the mouse or in view, not connected. */
function paste(at) {
  const c = clip(); if (!c) { toast('Nothing copied yet. Tap an item, then Copy.'); return; } const box = wideOf(c), x = find(sel), again = pasted && picked().join() === pasted.ids && find(pasted.bar);
  const bar = c.roots.length && (x && !isWire(x) && T[x.type].bar && !c.items.some(i => i.id === x.id) ? x : again) || null; let dx, dy;
  if (bar) { const p = below(bar, box.w); dx = p.x - box.x; dy = p.y - Math.min(...c.items.filter(i => c.roots.includes(i.id)).map(i => i.y)); }
  else { const b = svg.getBoundingClientRect(), p = at || world(b.left + b.width / 2, b.top + b.height / 2); dx = Math.round((p.x - box.x - box.w / 2) / 5) * 5; dy = Math.round((p.y - box.y - box.h / 2) / 5) * 5; }
  const made = putCopy(c, clearOf(c, dx, dy), dy, made => { if (bar) for (const k of c.roots) { const f = c.feeds.find(q => q.item === k)?.wire; E.wire(d, bar.id, made.get(k).id, f ? E.copyWire(f) : { tag: '' }); } });
  if (made) { pasted = bar ? { ids: picked().join(), bar: bar.id } : null; if (!bar && svg.clientWidth) paint(); toast(count(made.size) + (bar ? ' pasted onto ' + E.tag(bar) + '.' : ' pasted. Tap a +, then another +, to connect.')); }
}
function removeAll(ids = picked()) { if (ids.length < 2) { if (ids.length) remove(ids[0]); return; } const gone = new Set(ids); d.items = d.items.filter(i => !gone.has(i.id)); d.wires = d.wires.filter(w => !gone.has(w.from) && !gone.has(w.to)); group.clear(); sel = null; changed(); toast(count(gone.size) + ' deleted. Undo brings them back.'); }
/** On a phone the details make way for the drawing while working with several items. */
const roomy = () => { const side = $('olSide'); if (innerWidth > 760 || side.classList.contains('is-folded')) return; side.classList.add('is-folded'); $('olFold').setAttribute('aria-expanded', 'false'); requestAnimationFrame(fit); };
const clearPick = () => { group.clear(); picking = false; link = null; sel = null; render(); };
const ACTS = { dup: () => duplicate(), copy: () => copy(), paste: () => paste(), circuit: () => { select(E.circuit(d, sel)); render(); toast(count(group.size) + ' selected.'); }, pick: () => { const had = picked(); picking = true; select(had); render(); toast('Tap items, or drag a box around them.'); }, all: () => { select(d.items.map(i => i.id)); render(); }, del: () => removeAll(), done: clearPick, cancel: () => { link = null; render(); }, more: () => { const i = find(link); link = null; render(); choose(i); } };
/** The row of actions under the view buttons, for whatever is chosen now. */
function tools() {
  const b = (k, text, main) => `<button type="button" data-act="${k}"${main ? ' class="ol-main"' : ''}>${text}</button>`, one = picked().length === 1 && !picking, put = clip() ? b('paste', 'Paste') : '', n = group.size;
  const html = link ? `<span>${esc(E.tag(find(link)))}: tap another +</span>` + (T[find(link).type].end ? '' : b('more', 'Add new')) + b('cancel', 'Cancel') : n || picking ? `<span>${n} selected</span>` + (n ? b('dup', 'Duplicate', 1) + b('copy', 'Copy') + b('del', 'Delete') : b('all', 'All')) + b('done', 'Done')
    : one ? b('dup', 'Duplicate', 1) + b('copy', 'Copy') + put + (E.circuit(d, sel).length > 1 ? b('circuit', 'Whole circuit') : '') : put + b('pick', 'Select several');
  const box = $('olTools'); if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; box.scrollLeft = 0; } box.hidden = !d.items.length; $('olPasteNew').hidden = !put;
}
const groupPane = () => { const list = d.items.filter(i => group.has(i.id)); return `<h2>${count(list.length)} selected</h2><p>Drag any of them to move them all.</p><ul class="ol-list">${list.slice(0, 60).map(i => `<li><button type="button" data-go="${i.id}">${esc(E.tag(i))} · ${esc(T[i.type].name.toLowerCase())}</button></li>`).join('')}</ul>${list.length > 60 ? `<p>and ${list.length - 60} more</p>` : ''}`; };
function remove(id) {
  const x = find(id); if (!x) return;
  if (isWire(x)) d.wires = d.wires.filter(w => w !== x); else {
    const mine = d.wires.filter(w => w.from === id || w.to === id), ends = mine.map(w => w.from === id ? w.to : w.from); d.wires = d.wires.filter(w => !mine.includes(w)); d.items = d.items.filter(i => i !== x);
    // Taking a device out of a run leaves the run joined.
    if (ends.length === 2 && x.type !== 'transformer' && x.type !== 'line' && !ties.has(id)) E.wire(d, ends[0], ends[1], { ...mine[1], tag: mine[1].tag || mine[0].tag, lenM: (pos(mine[0].lenM) || 0) + (pos(mine[1].lenM) || 0) || null });
  }
  sel = null; changed(); toast('Deleted. Undo brings it back.');
}

// ---- pointer: one finger moves things, two fingers zoom ----
const touches = new Map(); let pinch = null;
svg.addEventListener('pointerdown', e => {
  if (e.button > 0) return; svg.setPointerCapture(e.pointerId); touches.set(e.pointerId, e);
  if (touches.size === 2) { drag = null; target = dropWire = null; const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; return; }
  const port = e.target.closest('[data-port]'), on = e.target.closest('[data-id]'), at = world(e.clientX, e.clientY); drag = { x0: e.clientX, y0: e.clientY, at, moved: false };
  const add = picking || e.shiftKey || e.ctrlKey || e.metaKey; drag.add = add;
  if (port) { const i = find(port.dataset.port); drag.link = portAt(i); drag.from = i.id; } else if (on) { const x = find(on.dataset.id); drag.id = x.id; if (!isWire(x)) { drag.item = x; drag.dx = x.x - at.x; drag.dy = x.y - at.y; if (group.has(x.id)) drag.set = d.items.filter(i => group.has(i.id)).map(i => ({ i, x: i.x, y: i.y })); } else drag.pan = { ...view }; } else if (add) drag.box = { at, to: at }; else drag.pan = { ...view };
});
svg.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, e);
  if (pinch && touches.size === 2) { const [a, b] = [...touches.values()], box = svg.getBoundingClientRect(), n = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; view.x += n.x - pinch.x; view.y += n.y - pinch.y; zoom(n.d / (pinch.d || 1), n.x - box.left, n.y - box.top); pinch = n; return; }
  if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return; drag.moved = true; drag.at = world(e.clientX, e.clientY);
  if (drag.link) target = (portNear(drag.at, drag.from) || hit(drag.at, drag.from))?.id || null; else if (drag.box) drag.box.to = drag.at;
  else if (drag.set) { const mx = Math.round((drag.at.x + drag.dx - drag.set.find(q => q.i === drag.item).x) / 5) * 5, my = Math.round((drag.at.y + drag.dy - drag.set.find(q => q.i === drag.item).y) / 5) * 5; for (const q of drag.set) { q.i.x = q.x + mx; q.i.y = q.y + my; } }
  else if (drag.item) { drag.item.x = Math.round((drag.at.x + drag.dx) / 5) * 5; drag.item.y = Math.round((drag.at.y + drag.dy) / 5) * 5; for (const o of d.items) if (o !== drag.item && Math.abs(o.x - drag.item.x) < 7) { drag.item.x = o.x; break; } }
  else { view.x = drag.pan.x + e.clientX - drag.x0; view.y = drag.pan.y + e.clientY - drag.y0; }
  paint();
});
function up(e) {
  touches.delete(e.pointerId); if (pinch) { if (touches.size < 2) pinch = null; drag = null; return; } const g = drag; drag = null; if (!g) return; const to = target; target = null;
  if (e.type === 'pointercancel') { d = JSON.parse(last); render(); return; }
  if (!g.moved) { tapped = g; return; }
  if (g.link) { if (to) join(g.from, to); else { const p = g.at; choose(find(g.from), p); } paint(); return; }
  if (g.box) { const { at, to } = g.box, a = Math.min(at.x, to.x), b = Math.max(at.x, to.x), t = Math.min(at.y, to.y), u = Math.max(at.y, to.y); select([...picked(), ...d.items.filter(i => i.x >= a && i.x <= b && i.y >= t && i.y <= u).map(i => i.id)]); render(); return; }
  if (g.set) { changed(); return; } if (g.item) { if (!picking) sel = g.item.id; changed(); } else paint();
}
let tapped = null, before = { id: null, at: 0 };
// A tap is finished on click, after the browser has decided what was tapped. The panel can then move safely.
svg.addEventListener('click', () => { const g = tapped; tapped = null; if (!g) return; if (g.link) { tapPort(g.from); return; } if (link) { if (g.item) tapPort(g.id); else if (g.id) toast('Tap the + on an item, not a wire.'); else { link = null; render(); } return; } if (g.add && (g.item || !g.id)) { if (g.item) { toggle(g.id); render(); } return; } const twice = g.id && before.id === g.id && Date.now() - before.at < 450, i = g.item; before = twice ? { id: null, at: 0 } : { id: g.id, at: Date.now() };
  group.clear(); sel = g.id || null; if (sel) { tab = 'item'; unfold(); }
  if (twice && i?.type === 'panel') { render(); designer.open(i.id); return; }
  if (twice && i && 'open' in i) { i.open = !i.open; changed(); toast(E.tag(i) + (i.open ? ' is open (off).' : ' is closed (on).')); } else render(); });
svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; }); svg.addEventListener('pointerleave', () => { mouse = null; });
$('olTools').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ACTS[b.dataset.act](); if (['dup', 'paste', 'circuit', 'pick'].includes(b.dataset.act)) roomy(); }); $('olPasteNew').onclick = () => paste();
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
svg.addEventListener('wheel', e => { e.preventDefault(); const b = svg.getBoundingClientRect(); if (e.ctrlKey || !e.shiftKey) zoom(Math.exp(-e.deltaY * .0015), e.clientX - b.left, e.clientY - b.top); else { view.x -= e.deltaY; paint(); } }, { passive: false });
document.addEventListener('keydown', e => {
  if (dialog.open || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return; const cmd = e.ctrlKey || e.metaKey, x = find(sel);
  if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); } else if (cmd && e.key.toLowerCase() === 'y') { e.preventDefault(); step(future, past); }
  else if (cmd && e.key.toLowerCase() === 'd' && picked().length) { e.preventDefault(); duplicate(); } else if (cmd && !e.shiftKey && /^[cx]$/i.test(e.key)) { const ids = picked(); if (!ids.length || String(getSelection())) return; e.preventDefault(); copy(ids); if (e.key.toLowerCase() === 'x') removeAll(ids); }
  else if (cmd && !e.shiftKey && e.key.toLowerCase() === 'v') { e.preventDefault(); paste(mouse && world(mouse.x, mouse.y)); } else if (cmd && e.key.toLowerCase() === 'a' && d.items.length) { e.preventDefault(); select(d.items.map(i => i.id)); render(); }
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('[data-port]')) { e.preventDefault(); const id = e.target.closest('[data-port]').dataset.port; tapPort(id); svg.querySelector(`[data-port="${id}"]`)?.focus(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && (x || group.size)) { e.preventDefault(); group.size ? removeAll() : remove(sel); } else if (e.key.startsWith('Arrow') && group.size) { e.preventDefault(); const n = e.shiftKey ? 50 : 10; for (const i of d.items) if (group.has(i.id)) { i.x += e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0; i.y += e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0; } changed(true); }
  else if (e.key.startsWith('Arrow') && x && !isWire(x) && svg.contains(e.target)) { e.preventDefault(); const n = e.shiftKey ? 50 : 10; x.x += e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0; x.y += e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0; changed(true); focusItem(); }
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.i')) { e.preventDefault(); sel = e.target.closest('.i').dataset.id; tab = 'item'; unfold(); render(); focusItem(); } else if (e.key === 'Escape') { if (link) { link = null; render(); } else clearPick(); }
});
const focusItem = () => svg.querySelector('.i[data-id="' + sel + '"]')?.focus();

// ---- palette: drag to place, tap to add under the selection ----
const SHORT = { utility: 'Utility', vfd: 'Drive', fuse: 'Fuse', switch: 'Switch', mcc: 'MCC', ats: 'Transfer', starter: 'Starter', line: 'Line', lcp: 'Lighting control', meter: 'Meter base' }, PARTS = Object.keys(T).flatMap(t => t === 'load' ? ['load', 'lcp'] : t === 'generator' ? [t, 'meter'] : [t]), partName = t => t === 'lcp' ? 'Lighting control panel' : t === 'meter' ? 'Meter base' : T[t].name;
$('olPalette').innerHTML = PARTS.map(t => `<button type="button" data-type="${t}">${icon(t)}${esc(SHORT[t] || T[t].name)}</button>`).join('');
let carry = null, pressed = null;
$('olPalette').addEventListener('pointerdown', e => { const b = e.target.closest('button'); pressed = b; if (!b || e.button > 0) return; carry = { type: b.dataset.type, x: e.clientX, y: e.clientY, id: e.pointerId, button: b, ghost: null }; });
addEventListener('pointermove', e => { if (!carry || e.pointerId !== carry.id) return;
  if (!carry.ghost) { if (Math.hypot(e.clientX - carry.x, e.clientY - carry.y) < 9) return; carry.ghost = document.createElement('div'); carry.ghost.className = 'ol-ghost'; carry.ghost.innerHTML = icon(carry.type); document.body.append(carry.ghost); try { carry.button.setPointerCapture(e.pointerId); } catch (_) {} }
  carry.ghost.style.left = e.clientX + 'px'; carry.ghost.style.top = e.clientY + 'px'; const p = over(e) && world(e.clientX, e.clientY), on = p && hit(p); target = on && !T[on.type].end ? on.id : null; dropWire = p && !on && !T[base(carry.type)].source && !T[base(carry.type)].end ? nearWire(p)?.id || null : null; paint(); });
const over = e => { const b = svg.getBoundingClientRect(); return e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom; };
let carried = false;
function letGo(e) { if (!carry || e.pointerId !== carry.id) return; const c = carry; carry = null; target = dropWire = null; if (c.ghost) { c.ghost.remove(); carried = true; setTimeout(() => { carried = false; }, 60); if (e.type === 'pointerup' && over(e)) dropNew(c.type, world(e.clientX, e.clientY)); else paint(); } }
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
$('olPalette').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || carried || (e.detail && b !== pressed)) return; let x = find(sel); if (isWire(x)) x = find(x.to); if (x && T[x.type].end) { const w = d.wires.find(w => w.to === x.id || w.from === x.id); x = w ? find(w.from === x.id ? w.to : w.from) : null; } addTo(b.dataset.type, host(x, b.dataset.type)); });
/** A device already feeding something is not a tap point: use the bus above it. */
function host(x, type) { if (T[base(type)].source) return x; for (let n = 0; x && T[x.type].device && d.wires.some(w => w.from === x.id) && n < 50; n++) { const u = d.wires.find(w => w.to === x.id); if (!u) break; x = find(u.from); } return x; }
/** What should follow this item? Opened from its round handle. */
function choose(from, at) {
  ask(`<h2>Add after ${esc(E.tag(from))}</h2><div class="ol-grid is-types">${PARTS.filter(t => !T[base(t)].source).map(t => `<button type="button" data-type="${t}">${icon(t)}${esc(partName(t))}</button>`).join('')}</div>` + others(from, 'Or connect to something already drawn'), b => {
    if (b.dataset.type) { if (at && Math.abs(at.x - from.x) + Math.abs(at.y - from.y) > 60) { const i = make(b.dataset.type, Math.round(at.x), Math.round(at.y)); E.wire(d, from.id, i.id, { tag: '' }); fitSupply(i); sel = i.id; changed(); } else addTo(b.dataset.type, host(from, b.dataset.type)); } });
  const s = dialog.querySelector('select'); if (s) s.onchange = () => { dialog.close(); join(from.id, s.value); };
}
function others(from, label) { const joined = new Set(d.wires.flatMap(w => w.from === from.id ? [w.to] : w.to === from.id ? [w.from] : [])), list = d.items.filter(i => i !== from && !joined.has(i.id) && !(T[i.type].end && T[from.type].end)); return list.length ? `<h3>${label}</h3><select aria-label="${label}" style="width:100%"><option value="">Choose equipment</option>${list.map(i => `<option value="${i.id}">${esc(E.tag(i))} (${esc(T[i.type].name.toLowerCase())})</option>`).join('')}</select>` : ''; }
function ask(html, pick) { dialog.innerHTML = html + '<div class="ol-row"><button type="button" data-close>Close</button></div>'; dialog.onclick = e => { const b = e.target.closest('button'); if (e.target === dialog || b?.hasAttribute('data-close')) { dialog.close(); return; } if (b && $('olBig')?.contains(b)) { studyClick(b); return; } if (b && $('olPanel')?.contains(b)) { panelClick(b); return; } if (b && !b.disabled) { if (!b.hasAttribute('data-stay')) dialog.close(); pick(b); } }; if (!dialog.open) dialog.showModal(); }

// ---- details ----
const VOLTS = [120, 208, 240, 347, 416, 480, 600, 2400, 4160, 13800, 16000, 20000, 27600, 44000, 46000, 115000, 230000, 345000], PHASE = [[3, 'Three-phase'], [1, 'Single-phase']], CONNS = [['', 'Not entered (study uses default)'], ['D-YG', 'Delta – wye grounded'], ['D-D', 'Delta – delta'], ['YG-YG', 'Wye grounded – wye grounded'], ['YG-D', 'Wye grounded – delta'], ['Y-YG', 'Wye – wye grounded'], ['D-Y', 'Delta – wye']], RELAYS = [['curve', 'Relay curve', [['', 'None'], ...Object.entries(Q.CURVES).map(([k, v]) => [k, v[0]])], 0, 'relay'], ['pickup', '51 pickup (A)', 0, 0, 'relay'], ['dial', 'Time dial', 0, 0, 'relay'], ['inst', '50A instantaneous (A)', 0, 0, 'relay'], ['instB', '50B low set (A)', 0, 0, 'relay']],
  PAIR = [['', 'Balance for me'], ['AB', 'A–B'], ['BC', 'B–C'], ['CA', 'C–A']];
const FIELDS = {
  utility: [['volts', 'Voltage (V)', 'v'], ['phase', 'Phases', PHASE], ['faultKA', 'Fault level (kA)', 0, 'From the utility. Blank means unlimited'], ['xr', 'X/R ratio'], ['vset', 'Held at (% V)', 0, 0, 'more'], ['faultLG', 'Line-ground fault (kA)', 0, 'Blank uses the three-phase value', 'more']],
  generator: [['volts', 'Voltage (V)', 'v'], ['phase', 'Phases', PHASE], ['kva', 'Rating (kVA)'], ['kw', 'Rating (kW)', 0, 'On its fuel, at this site'], ['startKva', 'Motor starting (kVA)', 0, 'From the maker, at the dip you accept'], ['spare', 'Spare (%)', 0, 'Your choice, not a Code number'], ['mark', 'Neutral label on it', [['', 'Not read yet'], ['floating', 'Neutral floating'], ['bonded', 'Neutral bonded to frame']]], ['xd', 'Subtransient reactance Xd″ (%)'], ['mode', 'Control', [['swing', 'Swing: makes up the difference'], ['voltage', 'Holds voltage at a set MW'], ['mvar', 'Fixed MW and Mvar']], 0, 'more'], ['vset', 'Held at (% V)', 0, 0, 'more'], ['mw', 'Output (MW)', 0, 'Not used for swing', 'more'], ['mvar', 'Output (Mvar)', 0, 'Fixed Mvar only', 'more'], ['x2', 'Negative sequence X2 (%)', 0, 'Blank uses Xd″', 'more'], ['x0', 'Zero sequence X0 (%)', 0, 'Blank uses half of Xd″', 'more'], ['ground', 'Neutral', [['YG', 'Solidly grounded'], ['N', 'Not grounded']], 0, 'more']],
  transformer: [['volts', 'Secondary voltage (V)', 'v'], ['phase', 'Secondary phases', PHASE], ['kva', 'Rating (kVA)', 0, 'Blank picks a size'], ['z', 'Impedance (%Z)'], ['xr', 'X/R ratio'], ['spare', 'Room for growth (%)', 0, 'Added before picking a size'], ['ocf', 'Primary protection factor', 0, '1.25 means 125%'], ['tap', 'Primary tap (%)', 0, '+5 lowers the secondary, −5 raises it'], ['tapS', 'Secondary tap (%)', 0, 0, 'more'], ['conn', 'Windings', CONNS, 'Decides ground faults', 'more'], ['vp', 'Rated primary voltage (V)', 'v', 'Blank uses the supply voltage', 'more'], ['pair', 'Supply phases', PAIR, 'For a single-phase secondary', 'more']],
  bus: [['rating', 'Bus rating (A)']], splitter: [['rating', 'Splitter rating (A)', 0, 'Blank picks a size']], switchgear: [['rating', 'Bus rating (A)'], ['kaic', 'Fault rating (kA)']], mcc: [['rating', 'Bus rating (A)'], ['kaic', 'Fault rating (kA)']], line: [['len', 'Length'], ['per', 'Values are', [['km', 'Ohms per km'], ['mile', 'Ohms per mile'], ['total', 'Ohms for the whole line']]], ['r', 'Resistance R (Ω)'], ['xl', 'Reactance X (Ω)'], ['r0', 'Zero sequence R0 (Ω)', 0, 'Blank uses 3 × R', 'more'], ['x0', 'Zero sequence X0 (Ω)', 0, 'Blank uses 3 × X', 'more'], ['b', 'Charging B (µS)', 0, 0, 'more']], ats: [['rating', 'Rating (A)'], ['wcr', 'Withstand and closing (kA)', 0, 'From its label'], ['neut', 'Neutral', [['', 'Not chosen yet'], ['solid', 'Not switched'], ['switched', 'Switched (one more pole)'], ['none', 'No neutral loads']]], ['auto', 'Transfer', [['auto', 'Automatic'], ['manual', 'Manual']]], ['serviceA', 'Service size (A)', 0, 'Only if this switch is the main'], ['life', 'Feeds life safety loads', 'c'], ['position', 'Position', [['normal', 'Normal (first wire in)'], ['emergency', 'Emergency (second wire in)'], ['off', 'Off']]]], starter: [['rating', 'Rating (A)'], ['open', 'Open (off)', 'c'], ['shed', 'Locked out on generator power', 'c']], panel: [['rating', 'Panel rating (A)'], ['amps', 'Its own load (A)', 0, 'Leave out loads you drew below it'], ['pf', 'Power factor'], ['shed', 'Locked out on generator power', 'c']],
  breaker: [['rating', 'Rating (A)', 0, 'Blank picks a size'], ['kaic', 'Interrupting rating (kA)'], ['open', 'Open (off)', 'c'], ['shed', 'Locked out on generator power', 'c'], ...RELAYS], recloser: [['rating', 'Rating (A)'], ['kaic', 'Interrupting rating (kA)'], ['open', 'Open (off)', 'c'], ...RELAYS], fuse: [['rating', 'Fuse rating (A)', 0, 'Blank picks a size'], ['kaic', 'Interrupting rating (kA)'], ['open', 'Open (off)', 'c'], ['shed', 'Locked out on generator power', 'c']], switch: [['rating', 'Rating (A)'], ['open', 'Open (off)', 'c']], vfd: [['rating', 'Rating (A)']],
  motor: [['fla', 'Full load amps'], ['hp', 'Horsepower', 0, 'Used only if amps are blank'], ['pf', 'Power factor'], ['eff', 'Efficiency'], ['duty', 'Conductor factor', 0, '1.25 continuous, or Table 27'], ['ocf', 'Overcurrent factor', 0, 'From Table 29: 1.75, 2.5, 3'], ['sf', 'Service factor', 0, 'From the nameplate. Sets the overload'], ['ambient', 'Room temperature (°C)', 0, 'Where the motor is'], ['wireTemp', 'Wire insulation (°C)', 0, 'From Table 37, before room heat', 'more'], ['start', 'Starting current (× FLA)', 0, 'Locked rotor, 6 is typical', 'more'], ['lrc', 'Fault current (× FLA)', 0, 'Used when motor faults are on', 'more'], ['continuous', 'Continuous duty', 'c'], ['shed', 'Locked out on generator power', 'c']],
  load: [['kind', 'Kind', [['', 'Panel or other load'], ['light', 'Lighting'], ['heat', 'Heater'], ['lcp', 'Lighting control panel'], ['arc', 'Arc welder'], ['resistance', 'Resistance welder']]], ['rated', 'Rated input (A)'], ['cycle', 'Duty cycle', []], ['amps', 'Load (A)'], ['kva', 'Load (kVA)', 0, 'Used if amps are blank'], ['kw', 'Load (kW)', 0, 'Used if amps and kVA are blank'], ['pf', 'Power factor'], ['cp', 'Constant kVA (%)', 0, '100 motor-like, 0 heaters and static loads', 'more'], ['phase', 'Phases', [['', 'Same as supply'], [1, 'Single-phase']]], ['pair', 'Supply phases', PAIR], ['continuous', 'Continuous load (125%)', 'c'], ['shed', 'Locked out on generator power', 'c']], capacitor: [['kvar', 'Rating (kvar)']]
};
function field(o, [k, label, kind, hint], worked) {
  const v = o[k] ?? '', id = 'olf-' + k, at = `id="${id}" data-key="${k}"`; if (kind === 'c') return `<label class="is-check is-wide"><input type="checkbox" ${at}${v === true ? ' checked' : ''}>${label}</label>`;
  if (Array.isArray(kind)) return `<label>${label}<select ${at}>${kind.map(([a, b]) => `<option value="${a}"${String(a) === String(v) ? ' selected' : ''}>${b}</option>`).join('')}</select>${hint ? `<small>${hint}</small>` : ''}</label>`;
  return `<label>${label}<input ${at} inputmode="decimal" autocomplete="off" value="${esc(v)}"${worked ? ` placeholder="${esc(worked)}"` : ''}${kind === 'v' ? ' list="olVolts"' : ''}>${hint ? `<small>${hint}</small>` : ''}</label>`;
}
const facts = list => '<div class="ol-facts">' + list.filter(x => x[0] && x[0] !== '—').map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('') + '</div>', u = (v, unit) => { const s = f(v); return s === '—' ? s : s + ' ' + unit; };
const mine = id => r.issues.filter(q => q.id === id), notes = id => mine(id).length ? '<ul class="ol-list">' + mine(id).map(q => `<li class="is-${q.level}" style="padding:4px 8px">${esc(q.text)}</li>`).join('') + '</ul>' : '';
const more = {}, WELD = ['rated', 'cycle'], PLAIN = ['amps', 'kva', 'kw', 'continuous', 'cp'];
/** A welder is entered by its rated current and duty cycle, any other load by what it draws. */
const shown = i => FIELDS[i.type].filter(q => !E.meter(i) || q[0] === 'rating').filter(q => q[0] !== 'shed' || i.shed || d.items.some(z => z.type === 'ats')).filter(q => !E.lcp(i) || q[0] === 'kind').filter(q => i.type !== 'load' || !(E.welder(i) ? PLAIN : WELD).includes(q[0])).map(q => q[0] === 'cycle' && i.type === 'load' ? ['cycle', q[1], Object.keys(E.splitter.DUTY[i.kind]).sort((a, b) => b - a).map(k => [k, k + '%'])] : q);
const fields = (i, x, group) => shown(i).filter(q => (q[4] || '') === group && !(i.circuits?.length && (q[0] === 'amps' || q[0] === 'pf'))).map(q => field(i, q, q[0] === 'kva' && x.rating ? 'Using ' + f(x.rating) : q[0] === 'rating' && x.suggested ? 'Using ' + f(x.suggested) : '')).join('');
function itemPane(i) {
  const x = r.items[i.id], up = d.wires.filter(w => w.to === i.id), down = d.wires.filter(w => w.from === i.id), three = x.live && x.p === 3 && x.phases && Math.max(...x.phases) - Math.min(...x.phases) > .5; let list = [], why = '';
  if (x.live) { list = i.type === 'transformer' ? [[u(x.rating, 'kVA'), x.sized ? 'Starting size' : 'Rating'], [x.loading ? f(x.loading) + '%' : '', 'Loading'], [u(x.fullPrimary, 'A'), 'Rated primary'], [u(x.fullSecondary, 'A'), 'Rated secondary'], [u(x.outAmps, 'A'), 'Secondary load'], [u(x.outFaultKA, 'kA'), 'Fault at secondary'], [x.outMag ? f(x.outMag) + '%' : '', 'Secondary voltage'], [u(x.lossKW, 'kW'), 'Loss']]
    : [[u(x.amps, 'A'), 'Load current'], [u(x.kva, 'kVA'), 'Load'], [x.kva && x.kw !== undefined ? f(Math.abs(x.kw)) + ' kW' : '', 'Real power, ' + (x.kvar < 0 ? '−' : '') + f(Math.abs(x.kvar || 0)) + ' kvar'], [u(x.faultKA, 'kA'), 'Fault level'], [T[i.type].bar && x.lgKA > .005 ? f(x.lgKA) + ' kA' : '', 'Line-to-ground fault'], [u(x.voltsNow, 'V'), x.drop > .005 ? 'Voltage, down ' + f(x.drop) + '%' : 'Voltage']];
    if ((T[i.type].device || i.type === 'splitter') && x.suggested) { list.unshift([u(x.suggested, 'A'), 'Starting size']); } if (x.frame) list.splice(1, 0, [u(x.frame, 'A'), 'Switch size']); if (x.why) why = x.why + '.'; if (x.overloadA) list.push([u(x.overloadA, 'A'), x.overloadKnown ? 'Overload, at most' : 'Overload, at most (no service factor)']); if (x.wireTempC) list.push([f(x.wireTempC) + ' °C', 'Wire insulation at the motor']); if (x.startDip > .05) list.push([f(x.startDip) + '%', 'Voltage dip starting (' + f(pos(i.start) || 6) + ' × FLA)']); if (x.estimatedFla) why = 'Amps are worked out from horsepower. Use the nameplate or Code table value instead.'; if (three) why += (why ? ' ' : '') + 'Phases A, B, C: ' + x.phases.map(f).join(', ') + ' A.'; }
  const links = (ws, k) => ws.map(w => `<li><button type="button" data-go="${w.id}">${esc(E.tag(find(w[k])))}${w.tag ? ' · wire ' + esc(w.tag) : ''}</button></li>`).join('');
  return `<h2>${esc(nameOf(i))}</h2>${i.notes ? '<p class="ol-why">' + esc(i.notes) + '</p>' : ''}${x.live ? facts(list) : '<p>Not live: no closed path from a supply.</p>'}${why ? `<p class="ol-why">${esc(why)}</p>` : ''}${notes(i.id)}${i.type === 'transformer' ? sizing(i, x) : helpers(i, x)}${x.live && ['motor', 'load'].includes(i.type) && (!Array.isArray(window.EWBPages) || window.EWBPages.includes('/complete-circuit.html')) ? '<div class="ol-row"><button type="button" data-do="complete">Open in Complete Circuit</button></div>' : ''}<h3>Values</h3><div class="ol-fields"><label class="is-wide">Tag<input id="olf-tag" data-key="tag" maxlength="60" value="${esc(i.tag)}"></label>${fields(i, x, '')}</div>${'curve' in i ? `<details class="ol-more" data-more="relay"${i.curve || more.relay ? ' open' : ''}><summary id="olf-z-relay">Relay settings</summary><div class="ol-fields">${fields(i, x, 'relay')}</div><div class="ol-row"><button type="button" data-do="suggest">Suggest relay settings</button></div></details>` : ''}${shown(i).some(q => q[4] === 'more') ? `<details class="ol-more" data-more="more"${more.more ? ' open' : ''}><summary id="olf-z-more">More values</summary><div class="ol-fields">${fields(i, x, 'more')}</div></details>` : ''}
<section data-device hidden></section><h3>Connections</h3>${up.length ? '<p>Fed from</p><ul class="ol-list">' + links(up, 'from') + '</ul>' : T[i.type].source ? '' : '<p>Fed from nothing yet.</p>'}${down.length ? '<p>Feeds</p><ul class="ol-list">' + links(down, 'to') + '</ul>' : ''}${others(i, 'Connect to')}<div class="ol-row"><button type="button" data-do="copy">Duplicate</button><button type="button" data-do="delete" class="ol-danger">Delete</button></div>`;
}
/** The breaker or fuse as it would be bought, from the size, supply and fault level on the drawing. */
const kits = new Map(), kitFor = id => { if (!kits.has(id)) kits.set(id, new Map()); return kits.get(id); }, Kit = window.EWBDeviceViewer;
function deviceOf(i) {
  const x = r.items[i.id], amps = pos(i.rating) || x.suggested; if (!['breaker', 'fuse'].includes(i.type) || !x.live || !amps) return null; if (x.v > 600) return { devices: [], note: 'The picture covers fuses and breakers up to 600 V.' };
  let end = node(i); while (end && T[end.item.type].device) end = end.kids[0]; const e = end?.item, motor = e?.type === 'motor' && node(i).kids.length === 1, fuse = i.type === 'fuse';
  return { devices: [{ title: E.tag(i), job: motor ? 'motor' : e?.type === 'transformer' ? 'transformer' : e?.kind === 'heat' ? 'heat' : 'general', amps, volts: x.v, phases: x.p, ...(motor ? { sized: fuse ? (Number(e.ocf) >= 3 ? 'fast' : 'td') : 'inverse' } : { only: i.type }), ...(x.faultKA ? { ka: Number(x.faultKA.toPrecision(3)), kaFixed: true, kaFrom: 'The fault current comes from this drawing.' } : {}) }], note: '' };
}
/** The branch breaker of the panel circuit being edited. */
function circuitDevice() {
  const i = open && find(open.id), c = i?.circuits?.[open.n]; if (!c) return null; const x = r.items[i.id], [v, p] = panelAt(i), q = P.work({ ...i, circuits: i.circuits }, v, p, E.wireOhms).rows[open.n], ka = x.live ? Math.max(x.faultKA || 0, x.lgKA || 0) : 0; if (!q?.breaker || v > 600) return null;
  return { devices: [{ title: c.name || 'Circuit', only: 'breaker', job: 'general', amps: q.breaker, volts: v, phases: p, poles: q.poles, protect: c.type, odd: ['tandem', 'quad', 'adj'].includes(c.type), ...(q.poles === 1 && v > 480 ? { system: '347/600' } : {}), ...(ka ? { ka: Number(ka.toPrecision(3)), kaFixed: true, kaFrom: 'The fault current comes from this drawing.' } : {}) }], note: '' };
}
const showDevice = (box, id, got) => { const at = box?.querySelector('[data-device]'); if (at && got && Kit) Kit.mount(at, { memory: kitFor(id) }).show(got); };
/** Sizes either side of the one picked, and what each would mean. */
function sizing(i, x) {
  if (!x.live || !x.sizes) return ''; const top = x.outP === 3 ? Math.sqrt(3) : 1, pick = pos(i.kva) || x.suggestedKva, at = x.suggestedKva ? x.sizes.indexOf(x.suggestedKva) : x.sizes.length - 1; if (!x.spareKva) return '<h3>What size?</h3><p>Add a load, a panel rating or branch circuits below it and the app picks the size.</p>';
  const rows = x.sizes.slice(Math.max(0, at - 2), at + 3), spare = Number(i.spare) || 0;
  return `<h3>What size?</h3><p>${x.guessed ? `No load below it yet. 80% of the ${f(x.guessed.amps)} A rating of ${esc(x.guessed.bar)} is <b>${f(x.spareKva)} kVA</b>` : `Load is ${f(x.planKva)} kVA${x.outP === 3 && x.outPhases && Math.max(...x.outPhases) - Math.min(...x.outPhases) > .5 ? ', set by the busiest phase' : ''}${spare ? ` + ${f(spare)}% growth = <b>${f(x.spareKva)} kVA</b>` : ''}`}. Next standard size: <b>${x.suggestedKva ? f(x.suggestedKva) + ' kVA' : 'none listed'}</b>.</p>
<div class="ol-table"><table><thead><tr><th>kVA</th><th>Loaded</th><th>Secondary</th><th>Largest main</th></tr></thead><tbody>${rows.map(k => { const a = k * 1000 / top / x.outV, over = k < x.planKva - .001; return `<tr${over ? ' class="is-bad"' : ''}><td><button type="button" data-kva="${k}" aria-pressed="${k === pick}"${k === pick ? ' class="ol-main"' : ''}>${f(k)}</button></td><td>${f(x.planKva / k * 100)}%</td><td>${f(a)} A</td><td>${x.outV > 750 ? '—' : f(E.under(a * 1.25)) + ' A'}</td></tr>`; }).join('')}</tbody></table></div>${pos(i.kva) ? '<div class="ol-row"><button type="button" data-kva="">Let the app pick</button></div>' : ''}<p class="ol-why">Tap a size to fix it. The largest main is the standard size at or under 125% of rated secondary current.</p>`;
}
/** The conductors that feed a splitter, worked out for everything tapped from it. They come before the taps, which depend on them. */
const supplyWire = i => { const w = d.wires.find(z => z.to === i.id), t = w && r.wires[w.id]; return t?.live && t.size ? { w, t, main: r.items[w.from], from: find(w.from) } : null; };
function supplyOf(i) {
  const s = supplyWire(i), x = r.items[i.id]; if (!s || !x.mix) return ''; const amps = pos(s.from.rating) || s.main?.useRating || s.main?.suggested, main = T[s.from.type].device && amps;
  return `<h3>Supply conductors</h3><p><b>${esc(sizeText(s.t))} ${esc(s.w.material === 'aluminum' ? 'aluminum' : 'copper')}</b> for ${f(s.t.need || x.mix.supply)} A${main ? '. Main: ' + f(amps) + ' A' : ''}. <button type="button" data-go="${s.w.id}">Open this wire</button></p><ul class="ol-list">${x.mix.parts.map(p => `<li>${esc(p[0])}: ${f(p[1])} A</li>`).join('')}</ul>${s.w.size || pos(s.from.rating) ? '<p class="ol-why">A size you entered here stays as it is when loads are added. Checks shows it if it becomes too small.</p>' : ''}`;
}
/** Every tap on a splitter: its wire, its disconnect and the wire after it. */
function tapList(i) {
  if (i.type !== 'splitter') return ''; const rows = d.wires.filter(w => w.from === i.id && T[find(w.to).type].device && r.wires[w.id]?.live).map(w => { const q = find(w.to), x = r.items[q.id], after = d.wires.find(z => z.from === q.id), y = after && r.wires[after.id], t = r.wires[w.id], a = x.useRating || x.suggested; return `<tr><td><button type="button" data-go="${w.id}">${esc(after ? E.tag(find(after.to)) : E.tag(q))}</button></td><td>${esc(sizeText(t)) || '—'}${pos(w.lenM) ? '<br>' + length(w.lenM) : ''}</td><td style="white-space:normal">${x.frame ? f(x.frame) + ' A switch, ' + f(a) + ' A fuses' : a ? f(a) + ' A ' + esc(T[q.type].name.toLowerCase()) : '—'}</td><td>${y ? esc(sizeText(y)) || '—' : '—'}</td></tr>`; });
  return `${supplyOf(i)}<h3>Taps</h3>${rows.length ? `<div class="ol-table"><table><thead><tr><th>Feeds</th><th>Tap wire</th><th>Disconnect</th><th>Wire after</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="ol-why">Tap a name to set its length and protection. Check that the splitter has room and lugs for every wire.</p>` : '<p>Nothing is tapped from it yet. Select it, then add a motor, load or transformer. Each gets its own disconnect.</p>'}`;
}
/** What a generator or transfer switch still needs, and its next steps. */
function standbyBox(i) {
  const s = r.standby, g = s?.gens.find(q => q.id === i.id), a = s?.switches.find(q => q.id === i.id), L = g?.load, rows = s?.rows.filter(q => q.owner === i.id && q.state === 'ok') || [];
  return `<h3>Standby power</h3>${L?.ok ? facts([[f(L.needKw) + ' kW', 'Needed, with ' + f(L.spare) + '% spare'], [u(L.startKva, 'kVA'), 'Hardest start']]) : ''}${a ? facts([[a.poles ? a.poles + '-pole' : '', 'Switch'], [u(a.utility?.amps, 'A'), 'On utility'], [u(a.outage?.amps, 'A'), 'On generator']]) : ''}${rows.length ? '<ul>' + rows.map(q => `<li>${esc(q.name)}: ${esc(q.text)}</li>`).join('') + '</ul>' : ''}<div class="ol-row"><button type="button" class="ol-main" data-do="standby-study">See the standby study</button>${i.type === 'ats' ? '<button type="button" data-do="swap">Swap the two supplies</button>' : ''}</div>`;
}
/** Extra help for a panel, a bar or a transformer. */
function helpers(i, x) {
  if (i.type === 'load' && i.kind === 'lcp') { const w = x.lighting || (E.lcp(i) ? LC.calculate(i.lcp) : null); return `<h3>Lighting control</h3>${w ? facts([[w.system.short, w.supply.name], [w.used + ' of ' + w.panel.size, w.system.part + 's used'], [String(w.circuits.length), 'Circuits'], [String(w.switches.length), 'Switches']]) : ''}<div class="ol-row"><button type="button" class="ol-main" data-do="lcp">${w ? 'Relays and switches' : 'Set up its relays and switches'}</button></div>${w ? `<p class="ol-why">${w.panel.feed === 'through' ? 'Fed through: one breaker on this drawing stands for ' + (w.circuits.length === 1 ? 'the breaker that feeds its circuit' : 'the ' + w.circuits.length + ' breakers that feed its circuits') + '. Do not size branch breakers from it. ' : ''}The busiest phase is used on all of them, so an uneven panel is never understated.</p>` : ''}`; }
  if (Y && (i.type === 'ats' || i.type === 'generator')) return standbyBox(i);
  if (!T[i.type].bar) return ''; const w = x.panel, n = i.circuits?.length || 0, own = above(i);
  const list = i.type !== 'panel' ? '' : `<h3>Branch circuits</h3>${w ? facts([[u(w.topLine, 'A'), 'Demand, busiest phase'], [n + ' in ' + w.spaces, 'Circuits, in spaces'], [u(w.connected / 1000, 'kVA'), 'Connected'], [f(w.unbalance) + '%', 'Busiest above average']]) : `<p>${n ? n + ' circuits.' : 'Lighting, receptacles, range, heat, EV and more. The app picks breakers and wires, balances the phases and adds up the load.'}</p>`}<div class="ol-row"><button type="button" class="ol-main" data-do="designer">${n ? 'Open the panel designer' : 'Design this panel'}</button><button type="button" data-do="circuits">${n ? 'Open the panel schedule' : 'Add branch circuits'}</button></div><div class="ol-fields" style="margin-top:10px"><label class="is-wide">Show on the drawing<select id="olf-view" data-key="view">${[['', 'Symbol'], ['load', 'Symbol with its load and feeder'], ['circuits', 'Every circuit']].map(q => `<option value="${q[0]}"${q[0] === (i.view || '') ? ' selected' : ''}>${q[1]}</option>`).join('')}</select></label></div><div class="ol-row"><button type="button" data-do="borrow">Copy circuits from another panel</button></div>`;
  return tapList(i) + list + `<h3>Transformer</h3><div class="ol-row">${own ? `<button type="button" data-go="${own.id}">Size ${esc(E.tag(own))}, which feeds this</button>` : supply(i) ? '<button type="button" data-do="tx-before">Put one before this</button>' : ''}<button type="button" data-do="tx-after">Feed another panel through one</button></div>${Y && !Y.cannot(d, i.id) ? '<h3>Standby power</h3><div class="ol-row"><button type="button" data-do="standby">Add a generator and transfer switch</button></div>' : ''}`;
}
const node = i => E.trace(d).node.get(i.id), supply = i => node(i)?.wire || null;
/** The transformer right above, past breakers and switches. */
function above(i) { let n = node(i)?.parent; while (n && T[n.item.type].device) n = n.parent; return n && n.item.type === 'transformer' ? n.item : null; }
/** The raceway line under a wire's values. */
function race(w, x) { const q = K.fill(w, x); if (!q || !w.raceway) return ''; return q.why ? `<p><b>${esc(q.why)}</b></p>` : `<p><b>${esc(q.trade)} ${esc(w.raceway)}</b>${q.sets > 1 ? ' for each of ' + q.sets + ' sets' : ''}. ${q.count} conductors fill ${f(q.percent)}% of the ${q.limit}% allowed.${w.bond ? '' : ' Add the bond size to count it.'}</p>`; }
/** How far the raceway grows, and whether it needs a joint. */
function grows(w) { const g = K.expansion(w); if (!g) return ''; if (g.why) return `<p>${esc(g.why)}</p>`; return `<p><b>Grows ${f(g.movementMm)} mm</b> between ${f(w.tMin)} and ${f(w.tMax)} °C. ${g.joints ? g.joints + ' expansion joint' + (g.joints > 1 ? 's' : '') + ' at that travel. ' : ''}${esc(g.note)}</p>`; }
function wirePane(w) {
  const x = r.wires[w.id], L = d.unit === 'm' ? pos(w.lenM) : pos(w.lenM) && w.lenM / E.FT;
  return `<h2>${esc(E.wireName(d, w))}</h2><p>${esc(E.tag(find(w.from)))} → ${esc(E.tag(find(w.to)))}</p>${x.idle ? `<p>${x.live ? 'No load on it now' : 'Off now'}. Sized for ${x.idle} power.</p>` : ''}${x.live || x.idle ? facts([[u(x.idleAmps ?? x.amps, 'A'), 'Load current'], [u(x.need, 'A'), 'Ampacity needed'], [sizeText(x), x.high ? 'Use the cable maker’s data' : x.sized ? 'Starting size, 75 °C column' : 'Your size'], [u(x.ampacity, 'A'), x.ownAmpacity ? 'Your ampacity' : 'Ampacity, 75 °C column'], [x.dropV ? f(x.dropV) + ' V' : '', 'Voltage drop, ' + f(x.drop) + '%']]) : '<p>Not live.</p>'}${x.why ? `<p class="ol-why">Needed: ${esc(x.why)}.</p>` : ''}${notes(w.id)}
<h3>Values</h3><div class="ol-fields"><label>Wire tag<input id="olf-tag" data-key="tag" maxlength="30" value="${esc(w.tag)}"></label><label>Length (${d.unit})<input id="olf-len" data-key="len" inputmode="decimal" value="${L ? esc(+L.toFixed(3)) : ''}"></label>${find(w.from).type === 'splitter' && T[find(w.to).type].device ? `<label class="is-wide">This tap is in<select id="olf-run" data-key="run"><option value="">Not entered</option>${Object.entries(E.RUNS).map(([k, n]) => `<option value="${k}"${k === w.run ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}<label>Size<select id="olf-size" data-key="size"><option value="">Pick for me</option>${E.sizes(w.material).map(s => `<option${s === w.size ? ' selected' : ''}>${s}</option>`).join('')}</select></label><label>Parallel sets<input id="olf-sets" data-key="sets" inputmode="numeric" value="${esc(w.sets ?? '')}" placeholder="${x.sets || 1}"></label><label>Conductor<select id="olf-material" data-key="material"><option value="copper">Copper</option><option value="aluminum"${w.material === 'aluminum' ? ' selected' : ''}>Aluminum</option></select></label><label>Your ampacity (A)<input id="olf-ampacity" data-key="ampacity" inputmode="decimal" value="${esc(w.ampacity ?? '')}"><small>From your Code table, with corrections</small></label><label>Correction factor<input id="olf-factor" data-key="factor" inputmode="decimal" value="${esc(w.factor ?? '')}" placeholder="1"><small>Heat × grouping, from your Code tables</small></label></div><h3>Raceway</h3><div class="ol-fields"><label>Type<select id="olf-raceway" data-key="raceway"><option value="">None or cable</option>${Object.keys(K.RACEWAY).map(k => `<option${k === w.raceway ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label>Bond size<select id="olf-bond" data-key="bond"><option value="">Not entered</option>${E.sizes('copper').map(s => `<option${s === w.bond ? ' selected' : ''}>${s}</option>`).join('')}</select><small>From your Code table</small></label>${w.raceway ? `<label>Wire area (mm²)<input id="olf-wireArea" data-key="wireArea" inputmode="decimal" value="${esc(w.wireArea ?? '')}" placeholder="${K.WIRE[x.size] || ''}"><small>Each wire with its insulation</small></label>` : ''}${/^Rigid/.test(w.raceway || '') ? `<label>Coldest (°C)<input id="olf-tMin" data-key="tMin" inputmode="text" value="${esc(w.tMin ?? '')}"></label><label>Warmest (°C)<input id="olf-tMax" data-key="tMax" inputmode="text" value="${esc(w.tMax ?? '')}"></label><label>Joint travel (mm)<input id="olf-jointMm" data-key="jointMm" inputmode="decimal" value="${esc(w.jointMm ?? '')}"><small>From the joint’s maker</small></label>` : ''}<label class="is-check is-wide"><input type="checkbox" id="olf-neutral" data-key="neutral"${w.neutral ? ' checked' : ''}>Add a full-size neutral</label></div>${race(w, x)}${grows(w)}<p class="ol-why">Starting sizes use the app’s 75 °C copper and aluminum values, times your correction factor.</p>${x.live ? '<h3>Transformer</h3><div class="ol-row"><button type="button" data-do="tx-wire">Put a transformer in this wire</button></div>' : ''}<div class="ol-row"><button type="button" data-do="flip">Swap from and to</button><button type="button" data-do="delete" class="ol-danger">Delete wire</button></div>`;
}
function linksPane() {
  const opts = id => d.items.map(i => `<option value="${i.id}"${i.id === id ? ' selected' : ''}>${esc(E.tag(i))}</option>`).join('');
  return `<h2>From / To list</h2><p class="ol-why">Every wire on the drawing. Change an end here instead of dragging, if you like.</p>${d.wires.map(w => { const x = r.wires[w.id]; return `<div class="ol-link" data-wire="${w.id}"><label>From<select data-end="from">${opts(w.from)}</select></label><label>To<select data-end="to">${opts(w.to)}</select></label><label>Wire tag<input data-w="tag" maxlength="30" value="${esc(w.tag)}"></label><label>Length (${d.unit})<input data-w="len" inputmode="decimal" value="${pos(w.lenM) ? +(d.unit === 'm' ? w.lenM : w.lenM / E.FT).toFixed(3) : ''}"></label><button type="button" data-go="${w.id}">${x.live || x.idle ? esc([u(x.idleAmps ?? x.amps, 'A'), sizeText(x)].filter(Boolean).join(' · ')) : 'Not live'}</button><button type="button" data-cut="${w.id}" class="ol-danger">Remove</button></div>`; }).join('') || '<p>No wires yet.</p>'}${d.items.length > 1 ? `<h3>Add a connection</h3><div class="ol-link" id="olNewLink"><label>From<select data-end="from">${opts()}</select></label><label>To<select data-end="to">${opts(d.items[1].id)}</select></label><button type="button" data-do="link" class="ol-main">Connect</button></div>` : ''}`;
}
function tables() {
  const live = i => r.items[i.id].live, t = (title, head, rows) => rows.length ? `<h3>${title}</h3><div class="ol-table"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(q => `<tr>${q.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '', of = p => d.items.filter(i => live(i) && p(i));
  return t('Buses, panels and supplies', ['Name', 'Volts', 'Now', 'Drop', 'Load A', 'kVA', 'PF', 'Fault kA'], of(i => T[i.type].bar || T[i.type].source).map(i => { const x = r.items[i.id]; return [E.tag(i), f(x.v), f(x.voltsNow), f(x.drop) + '%', f(x.amps), f(x.kva), x.kva ? f(x.pf) : '—', f(x.faultKA)]; }))
    + t('Transformers', ['Name', 'kVA', 'Volts', 'Load', 'Rated primary A', 'Rated secondary A', 'Secondary fault kA'], of(i => i.type === 'transformer').map(i => { const x = r.items[i.id]; return [E.tag(i), f(x.rating) + (x.sized ? ' *' : ''), f(x.vp) + ' / ' + f(x.outV), x.loading ? f(x.loading) + '%' : '—', f(x.fullPrimary), f(x.fullSecondary), f(x.outFaultKA)]; }))
    + t('Breakers, fuses and switches', ['Name', 'Rating A', 'Starting size A', 'Load A', 'Fault kA', 'Rated kA'], of(i => T[i.type].device).map(i => { const x = r.items[i.id]; return [E.tag(i), f(pos(i.rating)), f(x.suggested), f(x.amps), f(x.faultKA), f(pos(i.kaic))]; }))
    + t('Wires', ['Wire', 'Load A', 'Needs A', 'Size', 'Length', 'Drop'], d.wires.filter(w => (r.wires[w.id].live || r.wires[w.id].idle) && (w.tag || pos(w.lenM) || w.size || find(w.to).type === 'splitter')).map(w => { const x = r.wires[w.id]; return [E.wireName(d, w).replace('Wire ', ''), f(x.amps), f(x.need), sizeText(x) + (x.sized && x.size ? ' *' : ''), pos(w.lenM) ? length(w.lenM) : '—', x.drop ? f(x.drop) + '%' : '—']; }))
    + t('Motors and loads', ['Name', 'A', 'kVA', 'Volts now', 'Starting dip'], of(i => T[i.type].end).map(i => { const x = r.items[i.id]; return [E.tag(i), f(x.amps), f(x.kva), f(x.voltsNow), x.startDip ? f(x.startDip) + '%' : '—']; }));
}
const METHOD = '* Starting size worked out by the app because the drawing left it blank. Sizes use nominal voltage and the highest-loaded phase. Load flow is balanced three-phase (Newton-Raphson). Faults are bolted, by symmetrical components, at 100% voltage, with no decay or DC offset. Harmonics and arc flash are left out.';
/** One study, for the side panel, the large view or print. */
function studyBody(k) { return k === 'equipment' ? `<div class="ol-fields"><label>Lengths in<select id="olUnit"><option value="ft">Feet</option><option value="m"${d.unit === 'm' ? ' selected' : ''}>Metres</option></select></label><label class="is-check"><input type="checkbox" id="olMotorFault"${d.motorFault ? ' checked' : ''}>Add motor fault current</label></div>${tables() || '<p>Nothing is live yet.</p>'}` : k === 'fault' ? W.fault(d, r, ui.bus) : W[k](d, r, ui); }
function resultsPane(big) { if (!r.flow) return '<h2>Studies</h2><p>Working it out…</p>'; return `<h2>${big ? esc(W.kinds[study]) : 'Studies'}</h2><div class="ol-pickrow"><select id="olStudy" aria-label="Study">${Object.entries(W.kinds).map(([k, n]) => `<option value="${k}"${k === study ? ' selected' : ''}>${n}</option>`).join('')}</select>${big ? '' : '<button type="button" data-do="large">Larger</button>'}</div>${studyBody(study)}<p class="ol-why">${METHOD}</p>`; }
/** The same study in a full window, with the same controls. */
function large() { ask(`<div id="olBig">${resultsPane(true)}</div>`, () => {}); dialog.classList.add('is-large'); }
dialog.addEventListener('close', () => { dialog.classList.remove('is-large'); open = null; });

// ---- transformers and panels, added in one step ----
/** Asks what is wanted, then adds the transformer with its breakers. `how` is before, after or wire. */
function askTransformer(how, x) {
  const w = how === 'wire' ? x : how === 'before' ? supply(x) : null, from = how === 'after' ? r.items[x.id] : r.wires[w.id], v = from?.outV || from?.v || 600, p = from?.p || 3, guess = v >= 380 && p === 3 ? 208 : v > 300 ? 240 : v < 250 && p === 3 ? 600 : 240;
  ask(`<h2>${how === 'after' ? 'Feed another panel from ' + esc(E.tag(x)) : how === 'before' ? 'Transformer before ' + esc(E.tag(x)) : 'Transformer in this wire'}</h2><p>Supply here is ${f(v)} V, ${p === 1 ? 'single-phase' : 'three-phase'}. Leave the size to the app: it follows the load.</p><div class="ol-fields"><label>Secondary voltage (V)<input id="txVolts" inputmode="decimal" list="olVolts" value="${guess}"></label><label>Secondary phases<select id="txPhase">${p === 3 ? '<option value="3">Three-phase</option>' : ''}<option value="1">Single-phase</option></select></label><label>Room for growth (%)<input id="txSpare" inputmode="decimal" value="25"></label>${how === 'after' ? '<label>New panel rating (A)<input id="txRating" inputmode="decimal" value="100"></label>' : ''}</div><div class="ol-row"><button type="button" class="ol-main" data-stay data-tx>Add it</button></div>`, b => {
    if (!b.hasAttribute('data-tx')) return; const n = id => $(id) ? ($(id).value.trim() === '' ? 0 : typed($(id).value)) : 0, volts = n('txVolts'), spare = n('txSpare'), rating = n('txRating'); if (!(volts > 0) || !(spare >= 0 && spare <= 300) || (how === 'after' && !(rating > 0))) { toast('Enter numbers that fit.'); return; }
    const props = { volts, phase: Number($('txPhase').value), spare, conn: 'D-YG', z: 4 }; dialog.close(); const t = how === 'after' ? addAfter(x, props, rating) : putInto(w, props); sel = t.id; tab = 'item'; unfold(); reveal(t); changed(); toast(E.tag(t) + ' added at ' + f(r.items[t.id].rating) + ' kVA' + (how === 'after' ? ', with a new panel.' : '.')); });
}
function putInto(w, props) {
  const t = E.trace(d); let a = find(w.from), b = find(w.to); if (t.node.get(a.id)?.parent?.item === b) [a, b] = [b, a];
  const kinds = [...(T[a.type].bar ? ['breaker'] : []), 'transformer', ...(T[b.type].device ? [] : ['breaker'])], move = new Set(), walk = n => { if (!n || move.has(n.item.id)) return; move.add(n.item.id); (n.kids || []).forEach(walk); }; walk(t.node.get(b.id)); move.delete(a.id);
  const y = Math.max(a.y + 104, b.y - 20), x = b.x, shift = y + kinds.length * 104 - b.y; for (const i of d.items) if (move.has(i.id)) i.y += shift;
  const keep = { ...w }; d.wires = d.wires.filter(q => q !== w); let last = a, made; kinds.forEach((k, n) => { const i = E.item(d, k, x, y + n * 104, k === 'transformer' ? props : {}); E.wire(d, last.id, i.id, { tag: '' }); last = i; if (k === 'transformer') made = i; }); E.wire(d, last.id, b.id, keep); return made;
}
function addAfter(x, props, rating) {
  const at = below(x); let last = x, made; ['breaker', 'transformer', 'breaker', 'panel'].forEach((k, n) => { const i = E.item(d, k, at.x, at.y + n * 104, k === 'transformer' ? props : k === 'panel' ? { rating } : {}); E.wire(d, last.id, i.id, { tag: '' }); last = i; if (k === 'transformer') made = i; }); return made;
}

// ---- panel schedule ----
const P = E.panels; let hold = false, many = 1, open = null; // { id, n } of the panel and the circuit being edited
const panelAt = i => { const x = r.items[i.id]; return x.live && x.v ? [x.v, x.p] : [208, 3]; };
function panelPage() {
  const i = open && find(open.id); if (!i) return ''; const live = r.items[i.id].live, [v, p] = panelAt(i), list = i.circuits || [], w = E.linkFeeders(r, i, P.work({ ...i, circuits: list }, v, p, E.wireOhms)), n = open.n, c = list[n], q = w.rows[n], len = m => pos(m) ? +(d.unit === 'm' ? m : m / E.FT).toFixed(2) : '';
  const box = (k, label, value, hint, auto) => `<label>${label}<input id="olf-c-${k}" data-ckt-key="${k}" inputmode="${k === 'name' ? 'text' : 'decimal'}" autocomplete="off" value="${esc(value ?? '')}"${auto ? ` placeholder="${esc(auto)}"` : ''}${k === 'name' ? ' maxlength="60"' : ''}>${hint ? `<small>${hint}</small>` : ''}</label>`, pickOne = (k, label, options, value) => `<label>${label}<select id="olf-c-${k}" data-ckt-key="${k}">${options.map(([a, b]) => `<option value="${a}"${String(a) === String(value) ? ' selected' : ''}>${b}</option>`).join('')}</select></label>`;
  const outlets = c && (c.kind === 'light' || c.kind === 'recept'), edit = !c ? '' : c.feeder ? '<p class="ol-why">This feeder breaker is the same one as on the one-line. Change it there, or in the panel designer.</p>' : `<div class="ol-edit"><div class="ol-fields">${box('name', 'Name', c.name)}${pickOne('kind', 'Kind', Object.entries(P.KINDS).map(([k, z]) => [k, z.name]), c.kind)}${box('qty', outlets ? 'Outlets' : 'How many', c.qty, c.kind === 'recept' ? 'Duplex counts 1, quad 2' : '')}${box('each', outlets && c.unit === 'A' ? 'Amps per outlet' : 'Load of each', c.each, outlets && c.unit === 'A' ? 'For planning' : '')}${pickOne('unit', 'Load in', P.UNITS.map(z => [z, { A: 'Amps', W: 'Watts', kW: 'Kilowatts' }[z]]), c.unit)}${pickOne('poles', 'Poles', [[1, '1-pole'], [2, '2-pole'], [3, '3-pole']].slice(0, w.np), q.poles)}${box('lenM', 'One-way length (' + d.unit + ')', len(c.lenM), 'Holds the drop to 3%')}${box('demand', 'Demand (%)', c.demand, i.method === 'dwelling' ? 'Not used by the dwelling method' : '')}${box('breaker', 'Breaker (A)', c.breaker, 'Blank picks a size', q.auto ? 'Using ' + f(q.auto) : '')}${pickOne('size', 'Wire', [['', 'Pick for me'], ...E.sizes(c.material).map(z => [z, z])], c.size)}${pickOne('material', 'Metal', [['copper', 'Copper'], ['aluminum', 'Aluminum']], c.material)}${box('slot', 'Space', c.slot)}${box('factor', 'Correction factor', c.factor, 'Heat × grouping', '1')}<label class="is-check is-wide"><input type="checkbox" id="olf-c-cont" data-ckt-key="cont"${c.cont ? ' checked' : ''}>Continuous load</label></div>${q.why ? `<p class="ol-why">${esc(q.why)}.${q.upsized ? ' The wire was made larger for the length.' : ''}</p>` : ''}${q.notes.length ? '<ul class="ol-list">' + q.notes.map(z => `<li class="is-warn" style="padding:4px 8px">${esc(z)}</li>`).join('') + '</ul>' : ''}<section data-device hidden></section><div class="ol-row"><button type="button" data-ckt-do="copy">Duplicate</button><button type="button" data-ckt-do="delete" class="ol-danger">Delete</button><button type="button" data-ckt-do="done">Done</button></div></div>`;
  const order = w.rows.map((z, k) => [z, k]).sort((a, b) => (a[0].slots[0] || 999) - (b[0].slots[0] || 999));
  return `<h2>${esc(E.tag(i))}</h2><p>${f(v)} V ${p === 1 ? 'single-phase' : 'three-phase'}${live ? '' : '. Not connected to a supply yet, so 208 V three-phase is assumed'}</p>${facts([[u(w.topLine, 'A'), 'Branch demand, busiest phase'], [u(w.va / 1000, 'kVA'), 'Branch demand'], [u(w.connected / 1000, 'kVA'), 'Connected'], [w.np > 1 ? w.names.map((z, k) => z + ' ' + f(w.line[k])).join(' · ') : ''  , 'Amps by ' + (w.np === 3 ? 'phase' : 'leg')], [live && r.items[i.id].faultKA ? 'At least ' + (K.rating(Math.max(r.items[i.id].faultKA, r.items[i.id].lgKA || 0), v) ?? 'over 200') + ' kA' : '', 'Breaker fault rating, for ' + f(Math.max(r.items[i.id].faultKA || 0, r.items[i.id].lgKA || 0)) + ' kA']])}
<div class="ol-addhead"><h3>Add circuits</h3><label>How many <select id="olHowMany">${[1, 2, 3, 4, 6, 8, 12].map(n => `<option${n === many ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div><div class="ol-row" style="margin:0 0 10px"><button type="button" data-ckt-do="picture">Read a schedule from a photo or PDF</button></div><div class="ol-kinds">${Object.entries(P.KINDS).map(([k, z]) => `<button type="button" data-add="${k}">${z.name}</button>`).join('')}</div>${w.notes.length ? '<ul class="ol-list">' + w.notes.map(z => `<li class="is-warn" style="padding:4px 8px">${esc(z)}</li>`).join('') + '</ul>' : ''}
<div class="ol-two"><div><h3>Circuits</h3>${list.length ? '' : '<p>None yet. Tap a kind above.</p>'}<div class="ol-ckts">${order.map(([z, k]) => `<button type="button" data-ckt="${k}" class="${z.notes.length ? 'is-warn' : ''}" aria-expanded="${k === n}"><b>${z.slots.join('·') || '—'}</b><span>${esc(z.c.name)}<small>${z.feed ? f(z.feed.amps) + ' A' : f(z.amps) + ' A'} · ${z.on.map(t => w.names[t]).join('')}${z.drop ? ' · ' + f(z.drop) + '% drop' : ''}</small></span><span>${z.breaker ? f(z.breaker) + ' A / ' + z.poles + 'P' : ''}<small>${P.wire(z)}</small></span></button>${k === n ? edit : ''}`).join('')}</div>
${list.length > 1 ? '<div class="ol-row"><button type="button" data-ckt-do="balance">Balance phases</button></div>' : ''}<h3>Panel demand</h3><div class="ol-fields"><label class="is-wide">Method<select id="olf-c-method" data-panel-key="method"><option value="circuits">Add up the circuits, with their demand %</option><option value="dwelling"${i.method === 'dwelling' ? ' selected' : ''}>Single dwelling (Rule 8-200)</option></select></label>${i.method === 'dwelling' ? `<label>Living area (m²)<input id="olf-c-area" data-panel-key="area" inputmode="decimal" value="${esc(i.area ?? '')}"><small>Count a basement at 75%</small></label>` : ''}<label>Spaces<input id="olf-c-spaces" data-panel-key="spaces" inputmode="numeric" value="${esc(i.spaces ?? '')}" placeholder="Using ${w.spaces}"></label></div>${w.dwelling ? `<p class="ol-why">${f(w.dwelling.calculatedDemandW / 1000)} kW: basic ${f(w.dwelling.basicLoadW / 1000)}, range ${f(w.dwelling.rangeDemandW / 1000)}, heating and cooling ${f(w.dwelling.hvacDemandW / 1000)}, other loads over 1500 W ${f(w.dwelling.otherLoadsDemandW / 1000)}, EV as entered. The minimum is ${f(w.dwelling.minimumRuleLoadW / 1000)} kW. ${esc(w.dwelling.reference)}.</p>` : ''}</div><div>${P.face(w, E.tag(i), pos(i.rating), n)}</div></div>
<p class="ol-why">Starting values to check against your Code book. Wires use the 75 °C column times your correction factor. Continuous circuits get a breaker of at least load ÷ 0.8. Ground-fault, arc-fault and tamper-resistant needs are not decided here.</p>`;
}
function openPanel(i, n = -1) { open = { id: i.id, n }; const keep = open; ask(`<div id="olPanel">${panelPage()}</div>`, () => {}); open = keep; dialog.classList.add('is-large'); showDevice($('olPanel'), open.id + ':' + open.n, circuitDevice()); }
function panelClick(b) {
  const i = find(open?.id); if (!i) return; const [v, p] = panelAt(i), list = i.circuits || [], c = list[open.n], k = b.dataset.cktDo;
  if (b.dataset.add) { if ((i.circuits?.length || 0) + many > P.MAX) { toast('A panel holds ' + P.MAX + ' circuits at most.'); return; } let made; for (let n = 0; n < many; n++) made = P.add(i, b.dataset.add, v, p, E.wireOhms); if (many > 1) { toast(many + ' circuits added.'); many = 1; } open.n = i.circuits.indexOf(made); changed(); document.querySelector('.ol-ckts [aria-expanded=true]')?.scrollIntoView({ block: 'nearest' }); return; }
  if (k === 'picture') { dialog.close(); panelFromPicture(i); return; }
  if (b.dataset.ckt) { const n = Number(b.dataset.ckt); open.n = open.n === n ? -1 : n; render2(true); return; }
  if (k === 'done') { open.n = -1; render2(true); return; } if (k === 'balance') P.balance(i, v, p, E.wireOhms, P.feederLoad(E.linkFeeders(r, i, P.work({ ...i, circuits: list }, v, p, E.wireOhms))));
  if (k === 'copy' && c) { const { slot, name, kind, ...rest } = c; open.n = list.indexOf(P.add(i, kind, v, p, E.wireOhms, { ...rest, name: name.replace(/ \d+$/, '') })); } if (k === 'delete' && c) { P.remove(i, c); open.n = -1; }
  changed(); if (k === 'balance') toast('Circuits moved so the phases are close to even.');
}
function panelChange(t) {
  const i = find(open?.id); if (!i) return; const raw = t.type === 'checkbox' ? t.checked : t.value.trim(), number = () => { const x = typed(raw); return raw === '' ? null : Number.isFinite(x) && x >= 0 ? x : undefined; }, no = () => { toast('Enter a number that fits.'); render2(true); };
  const k = t.dataset.panelKey; if (k) { if (k === 'method') i.method = raw; else { const x = number(); if (x === undefined || (k === 'spaces' && x > P.MAX)) return no(); i[k] = x || null; } settle(); return; }
  const c = i.circuits?.[open.n], q = t.dataset.cktKey, [v, p] = panelAt(i); if (!c || !q) return;
  if (q === 'cont') c.cont = raw; else if (['name', 'unit', 'size', 'material'].includes(q)) { c[q] = raw || (q === 'name' ? P.KINDS[c.kind].name : ''); if (q === 'material' && !E.sizes(c.material).includes(c.size)) c.size = ''; }
  else if (q === 'kind') { const z = P.KINDS[raw], old = P.KINDS[c.kind], named = c.name.replace(/ \d+$/, '') === old.name; Object.assign(c, { kind: raw, poles: z.poles[p === 3 ? 1 : 0], qty: z.qty, each: z.each, unit: z.unit, cont: z.cont, breaker: null, size: '' }); if (named) c.name = z.name; P.replace(i, c, v, p, E.wireOhms); }
  else { const x = number(); if (x === undefined || (q === 'demand' && x > 100) || (q === 'factor' && (x > 1 || x === 0)) || (q === 'slot' && (x === null || x < 1 || x > P.MAX || x % 1))) return no(); if (q === 'lenM') c.lenM = x ? (d.unit === 'm' ? x : x * E.FT) : null; else c[q] = q === 'demand' ? x ?? 100 : x; if (q === 'poles') P.replace(i, c, v, p, E.wireOhms); }
  settle();
}
/** Saves now and redraws a moment later, when the next field has focus. */
function settle() { hold = true; changed(true); hold = false; setTimeout(() => render(), 0); }
dialog.addEventListener('change', e => { if (e.target.id === 'olHowMany') { many = Number(e.target.value); return; } if ($('olPanel')?.contains(e.target)) panelChange(e.target); });
dialog.addEventListener('click', e => { const g = e.target.closest('.ol-face [data-ckt]'); if (g && open) { panelClick(g); document.querySelector('.ol-ckts [aria-expanded=true]')?.scrollIntoView({ block: 'nearest' }); } });
dialog.addEventListener('keydown', e => { const g = e.target.closest?.('.ol-face [data-ckt]'); if (g && open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); panelClick(g); } });
/** Questions about the drawing in ordinary words. The words only pick what to show; every number is the drawing's own. */
function answer(q) {
  if (!ui.asked) return ''; const a = window.EWBAssist?.drawingQuestion?.(ui.asked), li = (list, go) => '<ul class="ol-list">' + list.map(o => `<li>${go && (o.id || o.study) ? `<button type="button" ${o.study ? `data-do="open-study" data-study="${o.study}"` : `data-go="${o.id}"`}>${esc(o.text)}</button>` : `<span style="display:block;padding:6px 0">${esc(o.text)}</span>`}</li>`).join('') + '</ul>', lines = (kinds, types) => q.parts.filter(p => !types || types.includes(p.type)).flatMap(p => p.lines.filter(o => kinds.includes(o.kind)).map(o => ({ id: p.id, text: p.name + ', ' + o.what[0].toLowerCase() + o.what.slice(1) + ': ' + o.value + (o.work ? ' (' + o.work + ')' : '') + (o.ref ? '. ' + o.ref : '') })));
  if (!a) return '<p>I can answer about the next step, what is missing, assumptions, motors, transformers, feeders and wires, phase balance, fault current, voltage drop or problems.</p>';
  const out = { next: () => q.next, missing: () => q.missing, assumptions: () => q.assumptions.map(text => ({ text })), problems: () => r.issues.filter(i => i.level !== 'info').map(i => ({ id: i.id, text: i.text })), motors: () => lines(['load', 'ampacity', 'limit'], ['Motor', 'Motor group']), transformers: () => lines(['load', 'rating', 'ampacity', 'limit', 'note'], ['Transformer']), wires: () => lines(['load', 'ampacity', 'rating', 'limit', 'note'], ['Wire', 'Motor group']), balance: () => q.balance.map(b => ({ id: b.id, text: `${b.name}: ${b.phases.map(f).join(' / ')} A on phases A, B and C. The busiest is ${f(b.percent)}% above average${b.from.length ? ', from ' + b.from.join(', ') : ''}.` })), fault: () => [...lines(['fault']), ...d.items.filter(i => T[i.type].bar && r.items[i.id].faultKA).map(i => ({ id: i.id, text: `${E.tag(i)}: ${f(r.items[i.id].faultKA)} kA here` }))], drop: () => lines(['drop']) }[a]();
  return out.length ? li(out.slice(0, 40), true) : `<p>${{ balance: 'The phases are even.', missing: 'Nothing the report needs is blank.', problems: 'Nothing stands out in the values entered.' }[a] || 'Nothing on the drawing answers that yet.'}</p>`;
}
function helperPane() {
  if (!d.items.length) return ''; const q = K.design(E, d, r);
  return `<h3>What to do next</h3><ul class="ol-list">${q.next.slice(0, 3).map(o => `<li><button type="button" ${o.study ? `data-do="open-study" data-study="${o.study}"` : `data-go="${o.id || ''}"`}><b>${esc(o.text)}</b>${o.why ? ' ' + esc(o.why) : ''}</button></li>`).join('')}</ul><h3>Ask AI Assist about this drawing</h3><div class="ol-fields"><label class="is-wide">Question<input id="olAsk" autocomplete="off" maxlength="200" value="${esc(ui.asked || '')}" placeholder="What is missing?"></label></div><div class="ol-row"><button type="button" data-do="ask">Ask</button><button type="button" data-do="open-study" data-study="design">Calculation report</button></div><div role="status" id="olAnswer">${answer(q)}</div><p class="ol-why">Works on this device and sends nothing. The words pick what to show; the numbers come from the drawing.</p>`;
}
function issuesPane() { return helperPane() + '<h2>Checks</h2>' + (r.issues.length ? '<ul class="ol-list">' + r.issues.map(q => `<li><button type="button" class="is-${q.level}"${q.id ? ` data-go="${q.id}"` : ''}><b>${{ bad: 'Fix', warn: 'Check', info: 'Note' }[q.level]}:</b> ${esc(q.text)}</button></li>`).join('') + '</ul>' : '<p>' + (d.items.length ? 'Nothing stands out in the values you entered. This is not an approval of the design.' : 'Add equipment to begin.') + '</p>'); }
const CSS_ID = s => window.CSS.escape(s);
const unfold = () => { $('olSide').classList.remove('is-folded'); $('olFold').setAttribute('aria-expanded', 'true'); };
/** Studies, then the standby checks. An app that does not carry the standby file yet still opens every drawing. */
const solve = () => { const q = Q.apply(d); return Y ? Y.apply(d, q) : q; };
function render(keepPane) {
  clearTimeout(late); if (sel) group.clear(); for (const k of group) if (!d.items.some(i => i.id === k)) group.delete(k); if (link && !find(link)) link = null;
  if (d.items.length > 220) { r = E.calculate(d); late = setTimeout(() => { r = solve(); paint(); if (!/^olf-/.test(document.activeElement?.id || '')) render2(); }, 350); } else r = solve();
  paint(); render2(keepPane);
}
function render2(keepPane) {
   $('olName').value !== d.name && ($('olName').value = d.name); $('olUndo').disabled = !past.length; $('olRedo').disabled = !future.length; $('olEmpty').hidden = d.items.length > 0; $('olClear').disabled = !d.items.length; $('olReopen').hidden = !Object.values(store.drawings).some(s => s.id !== d.id && s.items?.length);
  const n = r.issues.filter(q => q.level !== 'info').length, c = $('olCount'); c.textContent = n || ''; c.classList.toggle('is-warn', !r.issues.some(q => q.level === 'bad'));
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode)); document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  if ($('olPanel') && dialog.open && open && !hold) { const y = dialog.scrollTop, on = document.activeElement?.id; $('olPanel').innerHTML = panelPage(); showDevice($('olPanel'), open.id + ':' + open.n, circuitDevice()); dialog.scrollTop = y; if (on) dialog.querySelector('#' + CSS_ID(on))?.focus(); }
  tools(); designer.refresh(); if (keepPane) return; const x = find(sel), at = document.activeElement?.id, top = pane.scrollTop, same = pane.dataset.for === tab + sel + study + group.size;
  pane.innerHTML = tab === 'links' ? linksPane() : tab === 'results' ? resultsPane() : tab === 'issues' ? issuesPane() : group.size ? groupPane() : x ? (isWire(x) ? wirePane(x) : itemPane(x)) : '<h2>Details</h2><p>Tap any equipment or wire to see its values and change them.</p><p>Drag from the list, or tap to add under what is selected. To connect, tap one + and then another +. Double-tap a breaker to open or close it.</p>';
  if (tab === 'item' && x && !isWire(x) && !group.size) showDevice(pane, x.id, deviceOf(x));
  if ($('olBig') && dialog.open) { const y = dialog.scrollTop, on = document.activeElement?.id; $('olBig').innerHTML = resultsPane(true); dialog.scrollTop = y; if (on) dialog.querySelector('#' + CSS_ID(on))?.focus(); }
  pane.dataset.for = tab + sel + study + group.size; if (same) pane.scrollTop = top; else pane.scrollTop = 0; if (same && at && at.startsWith('olf-')) { const q = $(at); q?.focus(); q?.select?.(); }
}
/** What was typed as a number. A comma only groups thousands: "12,5" is refused, not read as 125. */
const typed = v => { const s = String(v).trim().replace(/^[\u2212–]/, '-'); return s === '' ? NaN : Number(/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s) ? s.replace(/,/g, '') : s); };
function setValue(o, k, input) {
  const raw = input.type === 'checkbox' ? input.checked : input.value.trim(), text = ['kind', 'cycle', 'run', 'raceway', 'bond', 'tag', 'view', 'maker', 'size', 'material', 'pair', 'conn', 'curve', 'mode', 'ground', 'per', 'position', 'mark', 'neut', 'auto'];
  if (typeof raw === 'boolean' || text.includes(k)) o[k] = raw; else if (raw === '') o[k === 'len' ? 'lenM' : k] = k === 'phase' ? '' : null; else { const v = typed(raw); if (!Number.isFinite(v) || (v < 0 && !['tap', 'tapS', 'mvar', 'mw', 'tMin', 'tMax', 'ambient'].includes(k)) || (k === 'factor' && (v > 1 || !v)) || (/^tap/.test(k) && Math.abs(v) > 25)) { toast('Enter a number.'); render(); return; } if (k === 'len') o.lenM = d.unit === 'm' ? v : v * E.FT; else if (k === 'pf' || k === 'eff') o[k] = v > 1 ? Math.min(1, v / 100) : v; else if (k === 'sets') o[k] = Math.max(1, Math.round(v)); else o[k] = v; }
  if (o.type === 'load') { if (k === 'kind') { if (raw === 'light' || raw === 'heat') o.continuous = true; else if (!raw) o.continuous = false; } E.syncLoad(o); }
  if (k === 'material' && !E.sizes(o.material).includes(o.size)) o.size = ''; changed(true); setTimeout(() => render(), 0); // the next field has focus by then
}
for (const box of [pane, dialog]) box.addEventListener('toggle', e => { if (e.target.dataset?.more) more[e.target.dataset.more] = e.target.open; }, true);
const studyChange = t => {
  if (t.id === 'olStudy') { study = t.value; render2(); } else if (t.id === 'olFaultBus') { ui.bus = t.value; render2(); } else if (t.id === 'olRev') { ui.rev = Number(t.value); render2(); }
  else if (t.dataset.cap) { ui.capBuses = [...t.closest('.ol-checks').querySelectorAll('input:checked')].map(q => q.dataset.cap); }
  else if (t.dataset.study || t.dataset.bank) { const v = typed(t.value), k = t.dataset.study; if (t.value.trim() === '' || !Number.isFinite(v) || v < 0 || (!v && k && k !== 'waste' && !k.startsWith('share')) || (k === 'waste' ? v > 100 : k === 'startMin' || k === 'startBus' ? v > 100 : k === 'loading' || k === 'high' || k === 'low' ? v > 300 : k === 'years' && v > 40)) { toast('Enter a number that fits.'); render2(); return true; } if (k === 'vmin' && v >= d.study.vmax || k === 'vmax' && v <= d.study.vmin) { toast('The low limit must be under the high limit.'); render2(); return true; } if (k) d.study[k] = v; else { const [i, j] = t.dataset.bank.split(',').map(Number); d.study.banks = (d.study.banks || Q.BANKS).map(b => [...b]); d.study.banks[i][j] = v; } ui.caps = null; changed(true); setTimeout(() => render2(), 0); }
  else if (t.id === 'olUnit') { d.unit = t.value; changed(); } else if (t.id === 'olMotorFault') { d.motorFault = t.checked; changed(); } else return false; return true; };
dialog.addEventListener('change', e => studyChange(e.target));
/** Buttons inside a study, in the panel or the large view. */
function studyClick(b) {
  const k = b.dataset.do;
  if (k === 'standby-study') { study = 'standby'; tab = 'results'; render(); return; }
  if (k === 'outage') { const list = d.items.filter(i => i.type === 'ats'), on = list.every(i => i.position === 'emergency'); for (const i of list) i.position = on ? 'normal' : 'emergency'; changed(); toast(on ? 'Back on utility power.' : 'Every transfer switch is on its second supply.'); return; }
  if (k === 'planner') { const job = Y.handoff(d, b.dataset.gen); if (!job) { toast('The installer covers 120/240, 120/208, 277/480 and 347/600 V.'); return; } try { localStorage.setItem(Y.HAND, JSON.stringify(job)); location.href = '/generator-install.html'; } catch (e) { toast('This device could not pass the job on.'); } return; }
  if (k === 'caps') { const ids = [...b.closest('.ol-pane,.ol-dialog').querySelectorAll('[data-cap]:checked')].map(q => q.dataset.cap); b.textContent = 'Working…'; b.disabled = true; setTimeout(() => { ui.caps = Q.placeCapacitors(d, ids); render2(); }, 30); }
  else if (k === 'addcaps') { for (const p of ui.caps.plan) { const bus = find(p.id); if (!bus) continue; const at = below(bus), q = E.item(d, 'breaker', at.x, at.y); E.wire(d, bus.id, q.id, { tag: '' }); const c = E.item(d, 'capacitor', at.x, at.y + 104, { kvar: p.count * p.bank[1] }); E.wire(d, q.id, c.id, { tag: '' }); } const n = ui.caps.plan.length; ui.caps = null; changed(); fit(); toast(n + ' capacitor' + (n > 1 ? 's' : '') + ' added.'); }
  else if (k === 'kaic') { let n = 0; for (const i of d.items) { const x = r.items[i.id]; if (!('kaic' in T[i.type].props) || pos(i.kaic) || !x.live || !x.faultKA) continue; const v = K.rating(Math.max(x.faultKA, x.lgKA || 0), x.v); if (v) { i.kaic = v; n++; } } changed(); toast(n ? n + ' fault ratings filled in.' : 'No standard rating is high enough.'); }
  else if (k === 'csv') give(K.csv(K.materials(E, d, r), d.unit), ' materials.csv', 'text/csv');
  else if (k === 'keep') { d.revisions = [...(d.revisions || []), { name: 'Revision ' + ((d.revisions || []).reduce((n, q) => Math.max(n, Number(/\d+$/.exec(q.name)) || 0), 0) + 1), at: Date.now(), items: JSON.parse(JSON.stringify(d.items)), wires: JSON.parse(JSON.stringify(d.wires)) }].slice(-10); ui.rev = d.revisions.length - 1; changed(); toast(d.revisions.at(-1).name + ' saved.'); }
  else if (k === 'back' || k === 'forget') { const i = d.revisions[ui.rev] ? ui.rev : d.revisions.length - 1, v = d.revisions[i]; if (k === 'back') { d.items = JSON.parse(JSON.stringify(v.items)); d.wires = JSON.parse(JSON.stringify(v.wires)); sel = null; } else { d.revisions = d.revisions.filter(q => q !== v); ui.rev = -1; } changed(); toast(k === 'back' ? 'Back to ' + v.name + '. Undo returns to your last drawing.' : 'Deleted. Undo brings it back.'); }
  else if (k === 'report') print();
  else if (k === 'open-study') { study = b.dataset.study; tab = 'results'; unfold(); render(); }
  else if (k === 'ask') { ui.asked = $('olAsk')?.value || ''; render2(); $('olAnswer')?.scrollIntoView({ block: 'nearest' }); }
  else if (k === 'large') large(); else return false; return true;
}
pane.addEventListener('change', e => {
  if (studyChange(e.target)) return; const t = e.target, w = t.closest('[data-wire]'), x = find(sel);
  if (w && t.dataset.end) { const q = find(w.dataset.wire), other = t.dataset.end === 'from' ? q.to : q.from; if (t.value === other || d.wires.some(z => z !== q && ((z.from === t.value && z.to === other) || (z.to === t.value && z.from === other)))) { toast(t.value === other ? 'A wire needs two different ends.' : 'These are already connected.'); render(); return; } q[t.dataset.end] = t.value; changed(); }
  else if (w && t.dataset.w) setValue(find(w.dataset.wire), t.dataset.w, t); else if (t.dataset.key && x) setValue(x, t.dataset.key, t);
  else if (t.tagName === 'SELECT' && tab === 'item' && x && !isWire(x) && t.value) join(x.id, t.value);
});
pane.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || studyClick(b)) return; const x = find(sel);
  if (b.dataset.go) { sel = b.dataset.go; tab = 'item'; const i = find(sel); if (i) reveal(isWire(i) ? find(i.to) : i); render(); } else if (b.dataset.cut) remove(b.dataset.cut);
  else if ('kva' in b.dataset) { x.kva = b.dataset.kva ? Number(b.dataset.kva) : null; changed(); } else if (b.dataset.do === 'circuits') openPanel(x); else if (b.dataset.do === 'designer') designer.open(x.id); else if (b.dataset.do === 'borrow') savedPanels(x); else if (b.dataset.do?.startsWith('tx-')) askTransformer(b.dataset.do.slice(3), x);
  else if (b.dataset.do === 'standby') { try { const n = Y.insert(d, x.id); sel = n.generator.id; tab = 'item'; unfold(); changed(); fit(); toast('Generator, breaker and transfer switch added. Enter their nameplates.'); } catch (e) { toast(e.message); } } else if (b.dataset.do === 'swap') { if (Y.swap(d, x.id)) { changed(); toast('Supplies swapped.'); } else toast('It needs two supplies first.'); }
  else if (b.dataset.do === 'complete') openCircuit(x); else if (b.dataset.do === 'lcp') openLighting(x); else if (b.dataset.do === 'delete') remove(sel); else if (b.dataset.do === 'copy') duplicate([x.id]); else if (b.dataset.do === 'suggest') { const s = Q.suggestRelay(d, x); if (!s) toast('Draw the line and transformer it protects first.'); else { for (const k of ['curve', 'pickup', 'dial', 'inst', 'instB']) x[k] = s[k]; changed(); toast('Starting settings filled in from rules of thumb. Check each one.'); } } else if (b.dataset.do === 'flip') { [x.from, x.to] = [x.to, x.from]; changed(); } else if (b.dataset.do === 'link') { const n = $('olNewLink'); join(n.querySelector('[data-end=from]').value, n.querySelector('[data-end=to]').value); } });

// ---- files ----
const safeName = () => (d.name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'one-line').slice(0, 80);
function give(data, ext, mime) {
  const name = safeName() + ext, blob = new Blob([data], { type: mime }), bridge = window.EWBFiles || window.webkit?.messageHandlers?.ewbFiles;
  if (bridge) { const q = new FileReader(); q.onload = () => { const b64 = String(q.result).split(',')[1]; window.EWBFiles ? window.EWBFiles.save(name, mime, b64) : bridge.postMessage({ name, mime, data: b64 }); }; q.readAsDataURL(blob); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Saved ' + name + '.');
}
/** The drawing alone, in fixed print colours. */
function picture() { const b = bounds(), c = { text: '#111', surface: '#fff', bg: '#fff', muted: '#555', bad: '#b3261e', warn: '#8a4b00', accent: '#145a7f', 'v-hi': '#8a2f9e', 'v-mid': '#1f5fae', 'v-low': '#0b7263' }; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 12} ${b.y - 12} ${b.w + 24} ${b.h + 24}" width="${Math.round(b.w + 24)}" height="${Math.round(b.h + 24)}"><style>${CSS.replace(/var\(--(?:ewb-)?([\w-]+)\)/g, (_, k) => c[k] || '#111')}</style><rect x="${b.x - 12}" y="${b.y - 12}" width="100%" height="100%" fill="#fff"/><g class="ol-draw">${drawing(true)}</g></svg>`; }
function png() { const s = picture(), img = new Image(); img.onload = () => { const k = Math.min(3, 6000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => b ? b.arrayBuffer().then(q => give(q, '.png', 'image/png')) : toast('The picture could not be made.'), 'image/png'); }; img.onerror = () => toast('The picture could not be made.'); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); }
function fillPrint() { const p = $('olPrint'), only = designer.printed; if (only) { p.innerHTML = only; p.hidden = false; return; } const extra = r.flow?.ok && d.items.length ? ['design', 'loadflow', 'fault', ...(d.items.some(i => i.curve || pos(i.inst)) ? ['protection'] : []), ...(r.standby?.gens.length ? ['standby'] : []), 'schedules', ...(d.items.some(i => i.circuits?.length) ? ['panels'] : [])].map(k => `<h2 class="is-study">${W.kinds[k]}</h2>` + studyBody(k).replace(/<label class="ol-pick[\s\S]*?<\/label>/g, '').replace(/<div class="ol-(?:fields|row)">[\s\S]*?<\/div>/g, '')).join('') : '';
  p.innerHTML = `<h1>${esc(d.name)}</h1><p>${new Date().toLocaleString('en-CA')} · Planning estimate only. Not a Code approval, stamped study or arc flash study.</p>${d.items.length ? picture() : '<p>Nothing is drawn yet.</p>'}${tables().replace(/h3>/g, 'h2>')}<h2>Checks</h2><ul>${r.issues.map(q => `<li>${esc(q.text)}</li>`).join('') || '<li>None from the entered values.</li>'}</ul>${extra}<p>${METHOD}</p>`; p.hidden = false; }
function print() { fillPrint(); window.print(); $('olPrint').hidden = true; }
// The browser's own Print, and the Print and PDF buttons in the Windows app, do not go through the File menu.
window.addEventListener('beforeprint', fillPrint);
async function openFile(file) {
  if (!file) return; if (/^image\/|pdf$/.test(file.type) || /\.(pdf|png|jpe?g|webp)$/i.test(file.name)) { fromPicture(); window.EWBDrawingRead.load(file); return; } try { const got = await X.open(new Uint8Array(await file.arrayBuffer()), file.name); use(got.drawing, true); const say = [d.items.length + ' items and ' + d.wires.length + ' wires opened. Your earlier drawing is still in Drawings.'];
    ask(`<h2>${esc(d.name)}</h2><p>${say}</p>${got.notes.length ? '<h3>Please check</h3><ul>' + got.notes.slice(0, 30).map(n => `<li>${esc(n)}</li>`).join('') + '</ul>' : ''}`, () => {}); } catch (e) { ask('<h2>That file could not be opened</h2><p>' + esc(e.message) + '</p><p>Your current drawing was not changed.</p>', () => {}); }
}
// ---- from a photo or PDF. The screens are in drawing-read.js, the reading in drawing-read-engine.js ----
function fromPicture() { window.EWBDrawingRead.open({ kind: 'oneline', done: got => { try { const n = window.EWBDrawing.build(got.rows, freeName('One-line from a picture'), E); use(n, true); tab = 'issues'; render(); toast(d.items.length + ' items added. Check them against the drawing.'); } catch (e) { ask('<h2>The drawing could not be made</h2><p>' + esc(e.message) + '</p><p>Your current drawing was not changed.</p>', () => {}); } } }); }
/** Reads a schedule into one panel, or into a new drawing with a supply and that panel. */
function panelFromPicture(i) {
  const [volts, phase] = i ? panelAt(i) : []; window.EWBDrawingRead.open({ kind: 'panel', volts, phase, done: got => {
    const list = P.clean(window.EWBDrawing.circuits({ circuits: got.rows }, P.KINDS)), h = got.head; let t = i && find(i.id);
    if (!t) { const n = E.blank(freeName(h.name ? 'Panel ' + h.name : 'Panel from a picture')), s = E.item(n, 'utility', 0, 0, { volts: h.volts, phase: h.phase }); t = E.item(n, 'panel', 0, 0, {}); E.wire(n, s.id, t.id, { tag: '' }); E.arrange(n); use(n, true); t = find(t.id); }
    t.circuits = list; t.method = 'circuits'; t.spaces = null; if (h.main) t.rating = h.main; if (h.name && !(i && t.tag && !/^PNL\d+$/.test(t.tag))) t.tag = h.name; sel = t.id; changed(); openPanel(t); const [v, p] = panelAt(t); toast(list.length + ' circuits added. Check them against the schedule.' + (v !== h.volts || p !== h.phase ? ' The drawing feeds this panel at ' + f(v) + ' V, not ' + f(h.volts) + ' V.' : ''));
  } });
}
$('olOpen').onchange = e => { const x = e.target.files[0]; e.target.value = ''; openFile(x); };
document.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }); document.addEventListener('drop', e => { if (e.dataTransfer?.files.length) { e.preventDefault(); openFile(e.dataTransfer.files[0]); } });
/** Same project list the Projects tool keeps, so the drawing shows in that project's history. */
function toProject() {
  const K = 'ew.fieldSuite.projects.v1'; let list; try { list = JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) { list = []; } if (!Array.isArray(list) || !list.length) { ask('<h2>No projects yet</h2><p>Create a project in Projects &amp; saved work first. This drawing is already saved on this device.</p>', () => {}); return; }
  ask('<h2>Save to which project?</h2><div class="ol-grid">' + list.map((p, i) => `<button type="button" data-p="${i}">${esc(p.name || p.title || 'Project ' + (i + 1))}</button>`).join('') + '</div>', b => { const p = list[Number(b.dataset.p)]; if (!p) return; const drawn = JSON.parse(snap());
    p.records = [{ id: 'r' + Date.now(), kind: 'SLD', title: d.name, summary: d.items.length + ' items: ' + d.items.map(E.tag).join(', ').slice(0, 300), created: new Date().toISOString(), payload: drawn }, ...(Array.isArray(p.records) ? p.records : [])]; try { localStorage.setItem(K, JSON.stringify(list)); toast('Saved to ' + (p.name || 'the project') + '.'); } catch (e) { toast('This device could not save it.'); } });
}
/** Panels in this drawing and the saved ones. Picking one copies its circuits, wiring and label values, with nothing left joined to the original. */
function savedPanels(into) {
  const all = [d, ...Object.values(store.drawings).filter(s => s.id !== d.id)].flatMap(s => (s.items || []).filter(i => i.type === 'panel' && i.circuits?.length && i !== into).map(i => ({ s, i }))).slice(0, 60);
  ask(`<h2>${into ? 'Copy circuits from which panel?' : 'Add which panel?'}</h2>${into && into.circuits?.length ? '<p>This replaces the ' + into.circuits.length + ' circuits in ' + esc(E.tag(into)) + '. Undo brings them back.</p>' : ''}${all.length ? '<div class="ol-grid">' + all.map((q, n) => `<button type="button" data-n="${n}">${esc(E.tag(q.i))}<br><small>${q.i.circuits.length} circuits · ${esc(q.s.name)}</small></button>`).join('') + '</div>' : '<p>No other panel has circuits yet.</p>'}`, b => {
    const q = all[Number(b.dataset.n)]; if (!q) return; const { id, type, tag, x, y, notes, ...rest } = E.clean({ schema: 'ewb.one-line.v1', items: [q.i], wires: [] }).items[0]; let i = into; if (i) { delete i.points; for (const k of ['circuits', 'points', 'spaces', 'method', 'area', 'maker', 'model', 'accepts', 'tandem', 'busOrder', 'maxCircuits']) if (rest[k] !== undefined) i[k] = rest[k]; } else { addTo('panel', host(isWire(find(sel)) ? null : find(sel), 'panel')); i = find(sel); Object.assign(i, rest); i.tag = E.panels.KINDS[tag] ? i.tag : freeTag(tag, i); }
    sel = i.id; changed(); toast(i.circuits.length + ' circuits copied from ' + tag + '. The two panels are separate from now on.'); });
}
const freeTag = (tag, me) => { let name = tag, n = 2; while (d.items.some(q => q !== me && q.tag === name)) name = tag + ' ' + n++; return name; };
/** Starts a drawing with a supply and one panel, then opens the designer. */
const count2 = (n, t) => n + ' ' + t + (n === 1 ? '' : 's');
function newPanel(tool) {
  const saved = tool ? Object.values(store.drawings).filter(s => s?.items).sort((a, b) => (b.saved || 0) - (a.saved || 0)).flatMap(s => s.items.filter(i => i.type === 'panel').map(i => ({ s, i }))).slice(0, 40) : [];
  const S = window.EWBPanelDesigner.SYSTEMS; ask(`${saved.length ? `<h2>Your panels</h2><div class="ol-grid ol-panels">${saved.map((q, n) => `<button type="button" data-saved="${n}">${esc(q.i.tag || 'Panel')}<br><small>${count2(q.i.circuits?.length || 0, 'circuit')} · ${esc(q.s.name)}</small></button>`).join('')}</div>` : ''}<h2>${saved.length ? 'New panel' : 'Design a panel'}</h2><p>It gets its own one-line. Add a transformer or service ahead of it whenever you like.</p><div class="ol-fields"><label class="is-wide">System<select id="olSys">${S.map((s, n) => `<option value="${n}">${esc(s[2])}</option>`).join('')}</select></label><label>Spaces<select id="olSpaces">${[12, 24, 30, 42, 60, 84].map(n => `<option${n === 42 ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Bus rating (A)<select id="olBus">${[60, 100, 125, 200, 225, 400, 600].map(n => `<option${n === 225 ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div><div class="ol-row"><button type="button" class="ol-main" data-make>Open the designer</button></div>`, b => {
    if (b.dataset.saved) { const q = saved[Number(b.dataset.saved)]; try { if (q.s.id !== d.id) { const n = E.clean(store.drawings[q.s.id]); n.id = q.s.id; use(n, true); } sel = q.i.id; tab = 'item'; render(); designer.open(q.i.id, null, { tool: true }); } catch (e) { toast(e.message); } return; }
    if (!b.hasAttribute('data-make')) return; const [v, p] = S[Number($('olSys').value)], n = E.blank(freeName('Panel')), s = E.item(n, 'utility', 0, 0, { volts: v, phase: p, tag: 'Supply' }), c = E.item(n, 'breaker', 0, 0, {}), t = E.item(n, 'panel', 0, 0, { rating: Number($('olBus').value), spaces: Number($('olSpaces').value), tag: 'Panel A' }); E.wire(n, s.id, c.id, { tag: '' }); E.wire(n, c.id, t.id, { tag: '' }); E.arrange(n); use(n, true); sel = t.id; tab = 'item'; render(); designer.open(t.id, null, { tool: !!tool }); });
}
/** What a report about this drawing carries: the open study, and the numbers and choices on each item. The drawing's name and notes stay here. */
function reported() {
  const page = document.createElement('div'), values = i => Object.entries(i).filter(([k, v]) => !['x', 'y', 'id', 'rot'].includes(k) && (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && /^[\d.,/# ]+( ?[A-Za-z%]{1,6})?$/.test(v)))).map(([k, v]) => k + ' ' + v).join(', ').slice(0, 200);
  page.innerHTML = r.flow ? studyBody(study).replace(/<\/(?:td|th|label|option)>/g, ' $&').replace(/<\/(?:tr|p|li|h\d|div)>|<br>/g, '\n$&') : ''; page.querySelectorAll('select,input,button,svg,style').forEach(e => e.remove());
  return { id: 'one-line', name: 'One-line drawing · ' + W.kinds[study], inputs: d.items.map(i => ({ label: i.tag + ' · ' + nameOf(i), value: values(i) })), results: [...page.textContent.split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean), ...r.issues.map(q => 'Check: ' + q.text)] };
}
function fileMenu() {
  const empty = !d.items.length;
  ask(`<h2>File</h2><div class="ol-grid"><button type="button" data-f="new">New drawing</button><button type="button" data-f="drawings">My drawings</button><button type="button" data-f="open" class="ol-main">Open a file</button><button type="button" data-f="picture">One-line from a photo or PDF</button><button type="button" data-f="schedule">Panel schedule from a photo or PDF</button><button type="button" data-f="etap" class="ol-main"${empty ? ' disabled' : ''}>Export for ETAP (XML)</button><button type="button" data-f="xlsx"${empty ? ' disabled' : ''}>Excel workbook</button><button type="button" data-f="model"${empty ? ' disabled' : ''}>Electrical model (JSON)</button><button type="button" data-f="insert">Insert a saved panel</button><button type="button" data-f="json"${empty ? ' disabled' : ''}>Save drawing file</button><button type="button" data-f="png"${empty ? ' disabled' : ''}>Picture (PNG)</button><button type="button" data-f="svg"${empty ? ' disabled' : ''}>Picture (SVG)</button><button type="button" data-f="print"${empty ? ' disabled' : ''}>Print or PDF</button><button type="button" data-f="project"${empty ? ' disabled' : ''}>Save to a project</button><button type="button" data-f="theme">Colours</button><button type="button" data-f="tidy"${empty ? ' disabled' : ''}>Tidy up</button><button type="button" data-f="flag"${empty ? ' disabled' : ''}>Report a questionable result</button></div>
<p class="ol-why">Open reads ETAP one-line XML, Excel or CSV lists, and drawings saved here.<br><b>Into ETAP:</b> export, start a blank project in ETAP, then DataX, Import XML.<br><b>From ETAP:</b> DataX, Export XML – One-Line, Flat Diagram, then open that file here. Checked with ETAP 19.0.1.</p>`, b => {
    const k = b.dataset.f; if (k === 'new') newMenu(); if (k === 'insert') savedPanels(); if (k === 'model') give(JSON.stringify(window.EWBElectricalModel.build(d, r), null, 1), ' model.json', 'application/json'); if (k === 'drawings') drawingsMenu(); if (k === 'open') $('olOpen').click(); if (k === 'picture') fromPicture(); if (k === 'schedule') panelFromPicture(); if (k === 'json') give(JSON.stringify({ ...d, app: 'Electrical Workbench' }, null, 1), '.json', 'application/json'); if (k === 'etap' || k === 'xlsx') { try { if (k === 'xlsx') give(X.toWorkbook(d), '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); else { const out = window.EWBEtap.toXml(d); give(out.text, '.xml', 'application/xml'); if (out.notes.length) ask('<h2>Check these in ETAP</h2><ul>' + out.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>', () => {}); } } catch (e) { ask('<h2>Not exported</h2><p>' + esc(e.message) + '</p>', () => {}); } }
    if (k === 'svg') give(picture(), '.svg', 'image/svg+xml'); if (k === 'png') png(); if (k === 'print') print(); if (k === 'project') toProject(); if (k === 'tidy') tidy(); if (k === 'flag') window.EWBFlag?.open({ context: reported() }); if (k === 'theme') { document.body.classList.add('show-theme'); $('ewb-theme-button')?.click(); } });
}
/** A name no saved drawing has yet. */
function freeName(base) { const used = new Set(Object.values(store.drawings).filter(s => s.id !== d?.id || d.items.length).map(s => String(s.name).toLowerCase())); let name = base, n = 2; while (used.has(name.toLowerCase())) name = base + ' ' + n++; return name.slice(0, 120); }
function newMenu() {
  const full = d.items.length > 0; ask(`<h2>New drawing</h2>${full ? `<p>“${esc(d.name)}” is already saved. You can open it again from Drawings.</p>` : ''}<div class="ol-grid"><button type="button" data-start="blank" class="ol-main">Blank drawing</button><button type="button" data-start="design">Design a panel</button><button type="button" data-start="picture">One-line from a photo or PDF</button><button type="button" data-start="schedule">Panel schedule from a photo or PDF</button></div><h3>Or start from an example</h3><div class="ol-grid">${starts(true)}</div>`, b => { if (b.dataset.start) start(b.dataset.start); });
}
const when = t => t ? new Date(t).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
/** Every drawing kept on this device. Changes save by themselves. */
function drawingsMenu() {
  const saved = Object.values(store.drawings).filter(s => s && s.id && Array.isArray(s.items) && (s.items.length || s.id === d.id)).sort((a, b) => (b.id === d.id) - (a.id === d.id) || (b.saved || 0) - (a.saved || 0));
  let old = false; try { old = Object.keys(localStorage).some(k => k === 'ewb.splitterPlanner.draft.v1' || (k.startsWith('ewb.records.v1.designReports') && localStorage.getItem(k).includes('splitter-planner'))); } catch (e) { old = false; }
  ask(`<h2>My drawings</h2><p>Drawings save by themselves on this device as you work.</p><div class="ol-row ol-top-row"><button type="button" data-new class="ol-main">New drawing</button><button type="button" data-copy data-stay${d.items.length ? '' : ' disabled'}>Save a copy</button><button type="button" data-file>Open a file</button></div>${saved.map(s => `<div class="ol-saved"><button type="button" data-open="${esc(s.id)}"${s.id === d.id ? ' aria-current="true"' : ''}><b>${esc(s.name)}</b><small>${s.id === d.id ? 'Open now' : 'Saved ' + esc(when(s.saved))} · ${s.items.length} item${s.items.length === 1 ? '' : 's'}</small></button><button type="button" data-drop="${esc(s.id)}" data-stay class="ol-danger" aria-label="Delete ${esc(s.name)}"${s.id === d.id ? ' disabled' : ''}>Delete</button></div>`).join('')}${old ? '<p><a href="/splitter-planner.html">Splitters from the earlier splitter tool</a></p>' : ''}<p class="ol-why">They stay on this device only. To move one to another device or keep a backup, use File, then Save drawing file.</p>`, b => {
    if (b.hasAttribute('data-new')) newMenu(); else if (b.hasAttribute('data-file')) $('olOpen').click();
    else if (b.hasAttribute('data-copy')) { const c = E.clean(JSON.parse(snap())); c.name = freeName(d.name + ' copy'); store.drawings[c.id] = { ...c, saved: Date.now() }; save(false); drawingsMenu(); toast('Copy saved as ' + c.name + '.'); }
    else if (b.dataset.open) { if (b.dataset.open === d.id) return; try { const w = E.clean(store.drawings[b.dataset.open]); w.id = b.dataset.open; use(w, true); toast(d.name + ' opened.'); } catch (e) { toast(e.message); } }
    else if (b.dataset.drop) { if (b.dataset.sure) { delete store.drawings[b.dataset.drop]; save(false); drawingsMenu(); } else { b.dataset.sure = '1'; b.textContent = 'Delete for good?'; } } });
}
/** Empties the page but keeps the drawing, so Undo brings everything back. */
function clearAll() { if (!d.items.length) { toast('This drawing is already empty.'); return; } d.items = []; d.wires = []; sel = null; ui.caps = null; changed(); toast('Drawing cleared. Undo brings it back.'); }
const starts = short => Object.entries(E.templates).filter(([k]) => !short || k !== 'blank').map(([k, t]) => `<button type="button" data-start="${k}">${esc(t.name)}</button>`).join('');
function start(k) { if (k === 'design') return newPanel(); if (k === 'picture') return fromPicture(); if (k === 'schedule') return panelFromPicture(); const n = E.templates[k].make(); n.name = freeName(k === 'blank' ? 'One-line' : n.name); if (k === 'housegen') mode = 'size'; use(n, true); if (k === 'blank') { tab = 'item'; render(); if (innerWidth > 760) { $('olName').focus(); $('olName').select(); } } if (k === 'feeder') study = 'protection'; else if (k === 'plant' || k === 'transmission') study = 'loadflow'; if (k !== 'blank' && k !== 'industrial' && k !== 'shop' && k !== 'standby' && k !== 'mcc' && k !== 'housegen') { tab = 'results'; render(); } }
function tidy() { E.arrange(d); changed(); fit(); }

// ---- panel designer ----
/** What feeds a panel, in words, and what else could. */
function feedOf(i) {
  const n = node(i), w = supply(i), x = w && r.wires[w.id], up = n?.parent, below = new Set(), walk = q => { below.add(q.item.id); q.kids.forEach(walk); }; if (n) walk(n); let v = up; while (v && v.item.type !== 'transformer' && v.parent) v = v.parent; const t = above(i), y = t && r.items[t.id];
  const home = up && d.items.find(q => q.type === 'panel' && q.circuits?.some(c => c.feeder === up.item.id)) || (up?.item.type === 'panel' ? up.item : null);
  return { parent: home?.id || null, parentName: home ? E.tag(home) : '', name: up ? E.tag(up.item) : '', wire: x && sizeText(x) ? sizeText(x) + (w.material === 'aluminum' ? ' aluminum' : ' copper') + (pos(w.lenM) ? ', ' + length(w.lenM) : '') : '', why: x?.why ? 'It needs ' + f(x.need) + ' A: ' + x.why + '.' : '', sets: v ? E.tag(v.item) : '', from: v?.item || null, options: d.items.filter(q => q !== i && !below.has(q.id) && !T[q.type].end && q !== up?.item && r.items[q.id]?.live).map(q => [q.id, E.tag(q) + ' (' + T[q.type].name.toLowerCase() + ')']), transformer: t ? E.tag(t) + ' feeds this panel. ' + (y.needKva ? 'Its load is ' + f(y.needKva) + ' kVA. ' : '') + (y.suggestedKva ? 'The next standard size is ' + f(y.suggestedKva) + ' kVA' + (pos(t.kva) ? '; it is set to ' + f(t.kva) + ' kVA.' : ', which the drawing uses.') : '') : '' };
}
/** Insert only this panel into another saved drawing, keeping the original and its supply intact. */
function insertPanelCopy(i) {
  const choices = Object.values(store.drawings).filter(q => q.id !== d.id && q.items?.length && q.items.length < E.LIMIT).slice(0,60);
  ask(`<h2>Add panel to a saved one-line</h2><p>This creates an independent, unconnected copy of the panel and branch wiring. Its existing external feeders are not copied. Connect it to a compatible supply on the target drawing.</p>${choices.length ? '<div class="ol-grid">' + choices.map((q,n) => `<button type="button" data-target-drawing="${n}">${esc(q.name)}</button>`).join('') + '</div>' : '<p>No other saved drawing yet.</p>'}`, b => {
    if (!b.hasAttribute('data-target-drawing')) return;
    const target = choices[Number(b.dataset.targetDrawing)]; if (!target) return;
    try {
      const copied = E.clean({ schema:'ewb.one-line.v1', items:[i], wires:[] }).items[0], drawing = E.clean(target);
      drawing.id = target.id; designer.close(); use(drawing,true);
      const x = Math.max(0,...d.items.map(q=>q.x)) + 300, y = Math.min(...d.items.map(q=>q.y));
      const {id,type,tag,x:oldX,y:oldY,...props}=copied, panel=E.item(d,'panel',x,y,{...props,tag:freeTag(tag)});
      sel=panel.id;tab='item';changed();fit();toast('Panel copied. Connect it to its supply.');
    } catch(e) { toast(e.message); }
  });
}
const designer = window.EWBPanelDesigner.create({
  get d() { return d; }, get r() { return r; }, panelAt, ask, give, print, printOnly: () => { fillPrint(); window.print(); $('olPrint').hidden = true; }, tools: () => document.querySelector('.ol-back').click(), below: i => { const p = below(i); return { x: p.x, y: p.y }; },
  /** Panels nothing feeds yet, which this one could. */
  loose: i => { const t = E.trace(d); return d.items.filter(q => q.type === 'panel' && q !== i && !t.node.has(q.id) && !d.wires.some(w => w.to === q.id)); },
  /** Takes a feeder breaker out. What it fed stays on the drawing, unconnected. */
  unfeed: id => { d.items = d.items.filter(q => q.id !== id); d.wires = d.wires.filter(w => w.from !== id && w.to !== id); changed(); },
  insertPanel: insertPanelCopy, schedule: i => openPanel(i), feed: feedOf, number: v => typed(v), changed: () => changed(), undo: () => step(past, future), redo: () => step(future, past), can: () => [past.length, future.length], closed: id => { if (find(id)) { sel = id; tab = 'item'; reveal(find(id)); } render(); },
  device: (box, id, q) => { open = { id, n: find(id).circuits.indexOf(q.c) }; const got = circuitDevice(); open = null; showDevice(box, id + ':' + q.c.id, got); },
  /** The voltage comes from whatever feeds the panel, so that is what changes. A panel with no supply gets one. */
  system: (i, v, p) => { const from = feedOf(i).from; if (from) { from.volts = v; from.phase = p; } else { const s = E.item(d, 'utility', i.x, i.y - 104, { volts: v, phase: p }); while (!free(s.x, s.y, s)) s.x += 150; E.wire(d, s.id, i.id, { tag: '' }); } changed(); },
  /** Feeds the panel from somewhere else. Its own breaker comes along; from a bar it gets one. */
  join: (from, id) => { const i = find(id), n = node(i); let end = i, w = n?.wire; if (n?.parent && T[n.parent.item.type].device && n.parent.kids.length === 1 && n.parent.wire) { end = n.parent.item; w = n.parent.wire; } if (from === end.id) return; if (w) d.wires = d.wires.filter(q => q !== w); if (end === i && T[find(from).type].bar) { const b = E.item(d, 'breaker', i.x, i.y - 104); while (!free(b.x, b.y, b)) b.x += 150; E.wire(d, b.id, i.id, w ? { ...w } : { tag: '' }); E.wire(d, from, b.id, { tag: '' }); } else E.wire(d, from, end.id, w ? { ...w } : { tag: '' }); changed(); }
});

// ---- start ----
$('olUndo').onclick = () => step(past, future); $('olRedo').onclick = () => step(future, past); $('olArrange').onclick = tidy; $('olFile').onclick = fileMenu; $('olNew').onclick = newMenu; $('olDrawings').onclick = $('olReopen').onclick = drawingsMenu; $('olClear').onclick = clearAll; $('olIn').onclick = () => zoom(1.25); $('olOut').onclick = () => zoom(.8); $('olFit').onclick = fit;
$('olName').onchange = e => { d.name = e.target.value.trim() || 'New drawing'; changed(true); }; $('olFold').onclick = () => { const f = $('olSide').classList.toggle('is-folded'); $('olFold').setAttribute('aria-expanded', !f); requestAnimationFrame(fit); };
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; render(true); }); document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; unfold(); render(); });
$('olStarts').innerHTML = '<button type="button" data-start="picture" class="ol-main">Take a photo or open a PDF of a one-line</button><button type="button" data-start="design">Design a panel and its circuits</button><button type="button" data-start="schedule">Take a photo or open a PDF of a panel schedule</button>' + starts().replace('Blank drawing', 'Blank drawing with a supply'); $('olStarts').onclick = e => { const k = e.target.closest('button')?.dataset.start; if (!k) return; if (k === 'blank') addTo('utility', null); else start(k); };
const vl = document.createElement('datalist'); vl.id = 'olVolts'; vl.innerHTML = VOLTS.map(v => `<option value="${v}">`).join(''); document.body.append(vl);
load(); if (innerWidth <= 760) $('olSide').classList.add('is-folded');
let first = null; try { if (store.drawings[store.current]) { first = E.clean(store.drawings[store.current]); first.id = store.current; } } catch (e) { first = null; }
use(first || E.blank('My one-line'), true); new ResizeObserver(() => { if (drag || carry) return; const x = find(sel); if (x) reveal(isWire(x) ? find(x.to) : x); paint(); }).observe(svg); requestAnimationFrame(fit);

// ---- lighting control panels ----
/** The same editor as the tool page. Everything changed in it is one step for Undo. */
function openLighting(i) {
  const dlg = document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'lcDialog' })), kept = JSON.stringify(i.lcp || null), x = r.items[i.id], start = i.lcp || LC.blank(); if (!i.lcp && x?.live) { const k = Object.keys(LC.SUPPLIES).find(q => LC.SUPPLIES[q].p === x.p && near(LC.SUPPLIES[q].v, x.v)); if (k) start.supply = k; }
  dlg.innerHTML = `<div class="lc-top"><h2>${esc(E.tag(i))}</h2><button type="button" class="ol-main" data-done>Done</button></div><div></div>`; const editor = window.EWBLightingPanel.mount(dlg.lastElementChild, { value: start, metric: d.unit === 'm' }), own = i.id;
  dlg.querySelector('[data-done]').onclick = () => dlg.close();
  dlg.onclose = () => { const at = find(own), v = editor.value(); dlg.remove(); if (!at || JSON.stringify(v) === kept) return; if (kept === 'null' && !editor.result().used) return; at.lcp = v; at.kind = 'lcp'; E.syncLoad(at); changed(); toast(E.tag(at) + ' now draws ' + f(r.items[own].amps) + ' A.'); };
  dlg.setAttribute('aria-label', 'Lighting control panel'); dlg.showModal();
}
/** A panel sent from the lighting control page. */
function receiveLighting(box) {
  const p = LC.clean(box.lcp); if (!p) return false; const s = LC.SUPPLIES[p.supply], w = LC.calculate(p), fits = d.items.filter(i => T[i.type].bar && r.items[i.id].live && r.items[i.id].p === s.p && near(s.v, r.items[i.id].v)).slice(0, 12), title = String(box.name || '').slice(0, 60) || 'Lighting control panel';
  const put = bar => { if (d.items.length > E.LIMIT - 2) { toast('This drawing is full. Nothing was added.'); return; } const near2 = bar ? below(bar) : null; let from = null; if (bar) { from = E.item(d, bar.type === 'splitter' ? 'fuse' : 'breaker', near2.x, near2.y); E.wire(d, bar.id, from.id, { tag: '' }); } const c = bar ? below(from) : world(svg.getBoundingClientRect().left + svg.clientWidth / 2, svg.getBoundingClientRect().top + svg.clientHeight / 2); let px = Math.round(c.x); while (!free(px, Math.round(c.y))) px += 150;
    const i = make('lcp', px, Math.round(c.y)); i.lcp = p; if (box.name) i.tag = title; E.syncLoad(i); if (from) E.wire(d, from.id, i.id, { tag: '' }); sel = i.id; tab = 'item'; unfold(); changed(); reveal(i); paint(); toast(E.tag(i) + (bar ? ' added to ' + E.tag(bar) : ' added. Tap the + on it, then the + on what feeds it') + '. Undo takes it off.'); };
  ask(`<h2>Add ${esc(title)}</h2><p>${f(w.amps)} A at ${esc(s.name)}. ${fits.length ? 'What feeds it?' : 'Nothing in “' + esc(d.name) + '” is live at that voltage, so it goes in unconnected.'}</p><div class="ol-grid">${fits.map((i, n) => `<button type="button" data-lcp="${i.id}"${n ? '' : ' class="ol-main"'}>${esc(E.tag(i))}, ${f(r.items[i.id].v)} V ${esc(T[i.type].name.toLowerCase())}</button>`).join('')}<button type="button" data-lcp=""${fits.length ? '' : ' class="ol-main"'}>Add it unconnected</button></div>`, b => { if ('lcp' in b.dataset) put(find(b.dataset.lcp)); }); return true;
}

// ---- loads sent from the motor, welder, heater, lighting and transformer pages ----
const INBOX = 'ewb.oneLine.add.v1', near = (a, b) => Math.abs(a - b) <= .1 * Math.max(a, b);
/** Adds the loads to one bar as a single step, so one Undo takes them all off. */
function receive(box, bar) {
  if (bar) { const made = E.addTaps(d, bar, box.taps, below, box.metal); mode = 'size'; sel = bar.id; tab = 'item'; changed(); fit(); const s = bar.type === 'splitter' && supplyWire(bar); toast(made.map(E.tag).join(', ') + ' added to ' + E.tag(bar) + '. ' + (s ? 'Its supply is now ' + sizeText(s.t) + ' for ' + f(s.t.need) + ' A. ' : '') + 'Undo takes it off.'); }
  else { const n = E.splitterDrawing(box); n.name = freeName('Splitter'); use(n, true); mode = 'size'; sel = d.items.find(i => i.type === 'splitter').id; tab = 'item'; render(); fit(); toast('Started a new drawing with ' + box.taps.length + (box.taps.length === 1 ? ' load.' : ' loads.')); }
}
function intake() {
  let box = null; try { box = JSON.parse(localStorage.getItem(INBOX) || 'null'); localStorage.removeItem(INBOX); } catch (e) { box = null; }
  if (box?.lcp && receiveLighting(box)) return;
  const taps = Array.isArray(box?.taps) ? box.taps.filter(t => t && ['motor', 'welder', 'transformer', 'load'].includes(t.type) && pos(t.type === 'transformer' ? t.kva : t.amps)).slice(0, 24) : []; if (!taps.length) return; box = { ...box, taps };
  const v = pos(box.volts), live = box.fresh ? [] : d.items.filter(i => ['splitter', 'bus', 'switchgear', 'mcc'].includes(i.type) && r.items[i.id].live && r.items[i.id].v <= 750), fits = live.filter(i => !v || near(v, r.items[i.id].v)).sort((a, b) => (b.type === 'splitter') - (a.type === 'splitter')).slice(0, 12), names = taps.map(t => t.name || t.type).slice(0, 4).join(', ') + (taps.length > 4 ? ' and ' + (taps.length - 4) + ' more' : '');
  if (!fits.length && !live.length) { receive(box); return; }
  ask(`<h2>Add ${esc(names)}</h2><p>${fits.length ? 'Where is it fed from? “' + esc(d.name) + '” is open. Its supply conductors are worked out again with this load added.' : 'Nothing in “' + esc(d.name) + '” is at ' + f(v) + ' V, so it needs its own drawing.'}</p><div class="ol-grid">${fits.map((i, n) => `<button type="button" data-bar="${i.id}"${n ? '' : ' class="ol-main"'}>${esc(E.tag(i))}, ${f(r.items[i.id].v)} V ${esc(T[i.type].name.toLowerCase())}</button>`).join('')}<button type="button" data-bar=""${fits.length ? '' : ' class="ol-main"'}>New drawing with a splitter</button></div>`, b => { if ('bar' in b.dataset) receive(box, find(b.dataset.bar)); });
}
/** Review a typed same-tab draft before touching the current drawing. This
 * path deliberately does not use addTaps, which generates a feeder path and
 * a protective device. The existing drawing, save and Undo stay authoritative. */
function intakeReviewedTransformer() {
  const A=window.EWBAssist,cfg=A?.ONE_LINE_TRANSFORMER_HANDOFF;
  if(!cfg)return false;
  let raw;try{raw=sessionStorage.getItem(cfg.key);if(!raw)return false;sessionStorage.removeItem(cfg.key);}catch(e){return false;}
  let draft;try{if(raw.length>2048)return true;draft=JSON.parse(raw);}catch(e){return true;}
  const route='/'+location.pathname.split('/').pop()+location.search+location.hash;
  if(!A.validOneLineTransformerHandoff(draft,route)){toast('The AI Assist transformer draft expired or could not be read. Nothing was added.');return true;}
  const before=snap(), v=draft.data; let saved;
  try{saved=localStorage.getItem(KEY);}catch(e){toast('Cannot review the saved drawing on this device. Nothing was added.');return true;}
  ask(`<h2>Review transformer from AI Assist</h2><p>Current drawing: <b>${esc(d.name)}</b> · ${d.items.length} equipment items.</p>`+
    facts([[v.kva+' kVA','Proposed rating'],[v.primaryV+' V','Primary'],[v.secondaryV+' V','Secondary'],[v.phases+'-phase','Phases']])+
    '<p>Planning estimate, not a verified nameplate. Add one unconnected transformer. Nothing else will be added or changed. Verify actual connections, impedance, X/R and protection before energizing or using drawing studies. Blank model parameters may use estimates in studies.</p>'+
    (v.mixedDemand?'<p class="ol-why">Source combines finished service demand and equipment loads. Check for double counting.</p>':'')+
    '<div class="ol-row"><button type="button" class="ol-main" data-assist-add="transformer">Add unconnected transformer</button></div>',b=>{
    if(b.dataset.assistAdd!=='transformer')return;
    const props=A.oneLineTransformerProps(draft,route);
    let unchanged=false;try{unchanged=localStorage.getItem(KEY)===saved;}catch(e){}
    if(!props||before!==snap()||!unchanged){toast('Draft expired or the drawing changed. Nothing was added. Review again from the calculator.');return;}
    if(d.items.length>=E.LIMIT){toast('This drawing is full. Nothing was added.');return;}
    const at=world(svg.getBoundingClientRect().left+svg.clientWidth/2,svg.getBoundingClientRect().top+svg.clientHeight/2);
    const x0=Number.isFinite(at.x)?Math.round(at.x):0,y=Number.isFinite(at.y)?Math.round(at.y):0;
    let x=x0;while(!free(x,y))x+=150;
    const i=E.item(d,'transformer',x,y,props);
    sel=i.id;tab='item';unfold();changed();reveal(i);paint();
    toast(E.tag(i)+' added unconnected. Undo removes it.');
  });
  return true;
}
/** One motor, load, panel or transformer from a calculator, after the person checked it there. Same rules as above: one item, no wires. */
function intakeReviewedItem() {
  const W = window.EWBFlow; let raw; try { raw = sessionStorage.getItem(W?.DRAW.key); if (!raw) return false; sessionStorage.removeItem(W.DRAW.key); } catch (e) { return false; }
  let x; try { x = raw.length > 1024 ? null : JSON.parse(raw); } catch (e) { x = null; } if (!W.validDrawing(x)) { toast('The values from the calculator expired. Nothing was added.'); return true; }
  const before = snap(), name = T[x.type].name.toLowerCase(); let saved; try { saved = localStorage.getItem(KEY); } catch (e) { toast('The saved drawing cannot be read. Nothing was added.'); return true; }
  ask(`<h2>Add ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${esc(name)}</h2><p>To “${esc(d.name)}”, ${count(d.items.length)}.</p>` + facts(W.drawingRows(x).map(([k, v]) => [v, k])) + '<p>One item, with no wires. Other values, such as power factor or impedance, are the drawing’s estimates until you enter them.</p><div class="ol-row"><button type="button" class="ol-main" data-assist-add="item">Add it</button></div>', b => {
    if (b.dataset.assistAdd !== 'item') return; let unchanged = false; try { unchanged = localStorage.getItem(KEY) === saved; } catch (e) {}
    if (!W.validDrawing(x) || before !== snap() || !unchanged) { toast('The drawing changed or the values expired. Nothing was added. Start again from the calculator.'); return; } if (d.items.length >= E.LIMIT) { toast('This drawing is full. Nothing was added.'); return; }
    const box = svg.getBoundingClientRect(), at = world(box.left + svg.clientWidth / 2, box.top + svg.clientHeight / 2), y = Number.isFinite(at.y) ? Math.round(at.y) : 0; let px = Number.isFinite(at.x) ? Math.round(at.x) : 0; while (!free(px, y)) px += 150;
    // Only what the calculator gave is set. A drawing default that would look like a nameplate value is cleared.
    const i = E.item(d, x.type, px, y, { ...(x.type === 'transformer' ? { z: null, xr: null, ocf: null, conn: '' } : {}), ...x.props, notes: 'From AI Assist: planning values, not a verified nameplate.' }); sel = i.id; tab = 'item'; unfold(); changed(); reveal(i); paint(); toast(E.tag(i) + ' added with no wires. Undo removes it.');
  });
  return true;
}
/** The calculation engine, loaded the first time a circuit goes to or comes from Complete Circuit. */
async function circuits() {
  const beside = String(document.querySelector('script[src*="one-line-engine.js"]')?.src || '').replace(/[^/]*$/, '') || '/', load = name => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: beside + name, onload: ok, onerror: no })));
  if (!window.EWBCalcEngine?.drawing) for (const name of ['transformer-loads.js', 'circuit-review-math.js', 'calc-engine.js', 'calc-modules.js']) await load(name); return window.EWBCalcEngine.drawing;
}
/** Opens the circuit that ends at this motor or load in Complete Circuit. The drawing is only read. */
async function openCircuit(i) {
  let D; try { D = await circuits(); } catch (e) { toast('Complete Circuit could not be opened. Reload and try again.'); return; } let got; try { got = D.read(d, i.id); } catch (e) { toast(e.message); return; } save();
  try { sessionStorage.setItem(D.openKey, JSON.stringify({ v: 1, mode: got.mode, values: got.values, gaps: got.gaps, unit: d.unit === 'm' ? 'm' : 'ft', from: { drawing: d.id, item: i.id, tag: E.tag(i), name: d.name }, until: Date.now() + 300000 })); } catch (e) { toast('This device could not carry it over.'); return; } const a = Object.assign(document.createElement('a'), { href: '/complete-circuit.html', hidden: true }); document.body.append(a); a.click(); a.remove();
}
/** A circuit that was opened from a drawing comes back: every change is listed first, and only that circuit is touched. */
function updateCircuit(D, j) {
  const other = j.target.drawing !== d.id, was = snap(); let home = d; if (other) try { home = E.clean(store.drawings[j.target.drawing]); home.id = j.target.drawing; } catch (e) { home = null; } if (!home || !home.items.some(i => i.id === j.target.item)) { toast('That motor or load is no longer on the drawing. Nothing was changed.'); return; }
  const start = JSON.stringify(home), trial = JSON.parse(start); let u; try { u = D.update(j, trial, j.target.item); E.syncPanelFeeders(trial); const p = E.trace(trial).node.get(u.device.id)?.parent?.item, c = p?.type === 'panel' && trial.items.find(i => i.id === p.id).circuits?.find(z => z.feeder === u.device.id); if (p?.type === 'panel' && (!c?.slot || (pos(p.spaces) && E.panels.slotsOf(c.slot, c.poles).some(s => s > p.spaces)))) throw Error(E.tag(p) + ' has no room for this breaker.'); } catch (e) { ask('<h2>Not changed</h2><p>' + esc(e.message) + '</p>', () => {}); return; }
  if (!u.changes.length) { toast('The drawing already has these values.'); return; } const now = E.calculate(trial).items[u.device.id]?.faultKA, used = j.steps.fault.outputs?.panelKA, apart = now && used && Math.abs(now - used) > used * .05;
  ask(`<h2>Update ${esc(E.tag(u.end))}</h2><p>On “${esc(home.name)}”. Nothing else changes.</p><table class="ol-table is-changes"><thead><tr><th>Value</th><th>Now</th><th>New</th></tr></thead><tbody>${u.changes.map(row => '<tr>' + row.map(t => '<td>' + esc(t) + '</td>').join('') + '</tr>').join('')}</tbody></table>${apart ? `<p class="ol-why">The drawing puts ${f(now)} kA at ${esc(E.tag(u.device))}. The circuit used ${f(used)} kA. Check the interrupting rating.</p>` : ''}<p>Planning values, not verified.</p><div class="ol-row"><button type="button" class="ol-main" data-circuit-update>Update the drawing</button></div>`, b => {
    if (!('circuitUpdate' in b.dataset)) return; if (was !== snap()) { toast('The drawing changed. Nothing was updated. Send it again from Complete Circuit.'); return; } if (other) use(JSON.parse(start), true); d = trial; mode = 'size'; sel = u.end.id; tab = 'item'; changed(); fit(); toast(E.tag(u.end) + ' updated. Undo puts it back.');
  });
}
/** A finished circuit from Complete Circuit. The engine files load only when one arrives; the job is worked out again here, and nothing is added before a choice. */
async function intakeCircuit() {
  const KEYED = 'ewb.circuit.drawing.v1'; let raw; try { raw = sessionStorage.getItem(KEYED); if (!raw) return; sessionStorage.removeItem(KEYED); } catch (e) { return; }
  let D; try { D = await circuits(); } catch (e) { toast('The circuit could not be opened here. Nothing was added. Reload and send it again.'); return; }
  const j = D.unpack(raw); if (!j) { toast('The circuit expired or could not be read. Nothing was added. Send it again from Complete Circuit.'); return; } if (j.target) { updateCircuit(D, j); return; }
  const before = snap(), v = j.entered, motor = j.job === 'motor-circuit', tx = v.supply === 'transformer', o = id => j.steps[id].outputs, b = o('branch'), bars = d.items.filter(i => T[i.type].bar && r.items[i.id]?.live && D.fits(j, i, r.items[i.id].v, r.items[i.id].p)).slice(0, 12); let saved; try { saved = localStorage.getItem(KEY); } catch (e) { toast('The saved drawing cannot be read. Nothing was added.'); return; }
  const same = () => { try { return before === snap() && localStorage.getItem(KEY) === saved; } catch (e) { return false; } };
  ask(`<h2>${motor ? tx ? 'Motor and transformer' : 'Motor circuit' : 'Load circuit'}</h2>` + facts([[f(motor ? v.flcA : v.loadA) + ' A', motor ? 'Motor' : 'Load'], [f(v.volts) + ' V, ' + v.phases + '-phase', 'Circuit'], [f(o(motor ? 'motor' : 'load').deviceA) + ' A', 'Fuse or breaker'], [b.size + ' ' + v.metal, 'Wire'], ...(tx ? [[f(o('transformer').kva) + ' kVA', 'Transformer']] : [])]) +
    `<p>${bars.length ? 'Where is it fed from? “' + esc(d.name) + '” is open.' : d.items.length ? 'Nothing in “' + esc(d.name) + '” fits this voltage and phase, so it needs its own drawing.' : 'This starts a drawing with its supply.'} Planning values, not verified.</p><div class="ol-grid">${bars.map((i, n) => `<button type="button" data-circuit-bar="${i.id}"${n ? '' : ' class="ol-main"'}>${esc(E.tag(i))}, ${f(r.items[i.id].v)} V ${esc(T[i.type].name.toLowerCase())}</button>`).join('')}<button type="button" data-circuit-bar=""${bars.length ? '' : ' class="ol-main"'}>New drawing</button></div>`, q => {
    if (!('circuitBar' in q.dataset)) return; if (!same()) { toast('The drawing changed. Nothing was added. Send it again from Complete Circuit.'); return; } const bar = q.dataset.circuitBar && find(q.dataset.circuitBar);
    if (!bar) { const n = D.draw(j); n.d.name = freeName(n.d.name); use(n.d, true); mode = 'size'; sel = n.end.id; tab = 'item'; render(); fit(); toast('Started a new drawing with the ' + (motor ? 'motor' : 'load') + ' circuit.'); return; }
    const trial = JSON.parse(before), on = trial.items.find(i => i.id === bar.id), n = D.draw(j, trial, on, () => below(bar)); if (trial.items.length > E.LIMIT) { toast('This drawing is full. Nothing was added.'); return; } E.syncPanelFeeders(trial);
    if (bar.type === 'panel') { const c = on.circuits?.find(z => z.feeder === n.device.id); if (!c?.slot || (pos(on.spaces) && E.panels.slotsOf(c.slot, c.poles).some(s => s > on.spaces))) { toast(E.tag(bar) + ' has no room for this breaker. Nothing was added.'); return; } }
    d = trial; mode = 'size'; sel = n.end.id; tab = 'item'; changed(); fit(); const here = r.items[n.device.id]?.faultKA, was = o('fault')?.panelKA;
    toast(E.tag(n.end) + ' added to ' + E.tag(bar) + '. Undo takes it off.');
    if (here && was && !tx && Math.abs(here - was) > was * .05) ask(`<h2>Check the interrupting rating</h2><p>This drawing puts <b>${f(here)} kA</b> at ${esc(E.tag(n.device))}. The circuit was worked out with ${f(was)} kA. Correct whichever is wrong, then choose a fuse or breaker rated for the higher value until you know.</p>`, () => {});
  });
}
if(!intakeReviewedTransformer()&&!intakeReviewedItem())intake();
intakeCircuit();
{ const read = new URLSearchParams(location.search).get('read'); if (read === 'one-line') fromPicture(); else if (read === 'panel') panelFromPicture(); }
if (new URLSearchParams(location.search).get('panel') === 'new') newPanel(true);
if (new URLSearchParams(location.search).get('from') === 'plan') window.EWBPlanCircuits.take({ get d() { return d; }, E, P, ask, esc, toast, panelAt, freeName, use, ohms: E.wireOhms, done: i => { sel = i.id; tab = 'item'; changed(); designer.open(i.id); } });
if (new URLSearchParams(location.search).get('from') === 'lighting') window.EWBPlanCircuits.takeLighting({ get d() { return d; }, E, P, ask, esc, toast, supplyAt: i => { const z=r.items[i.id]; return z?.live&&z.v&&z.p?[z.v,z.p]:null; }, freeName, use, ohms: E.wireOhms, done: i => { sel=i.id; tab='item'; changed(); designer.open(i.id); } });
window.__ewbOneLine = { get drawing() { return d; }, get results() { return r; }, open: openFile, designer };
})();
