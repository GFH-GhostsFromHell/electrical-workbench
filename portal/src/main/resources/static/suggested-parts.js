/* Suggested parts: matches a worksheet's result to sizes a maker publishes. See docs/SUGGESTED_PARTS.md.
   Sizes only. It gives no price, stock or approval, and never says that a part meets the Code. */
(function (root) {
  'use strict';
  const MAKER = 'Hammond Manufacturing', READ = 'December 30, 2026', READ_BODIES = 'December 31, 2026';
  /* Part numbers and height x width x depth in inches, from the maker's own tables on hammfg.com, read on READ.
     The tables do not say inside or outside, so they are taken as outside and the steel is taken off both sides.
     steel: millimetres for the gauge the maker names; the thicker one where it names two. */
  const LINES = [
    { id: 'dry', place: 'Indoors, dry', type: 'Type 1', name: 'Steel junction box, screw cover, no knockouts', look: 'screw', turn: true, page: 'https://www.hammfg.com/electrical/products/commercial/cs',
      steel: (h, w) => h >= 36 ? w >= 36 ? 2.66 : 1.9 : 1.52,
      rows: 'CS443 4 4 3|CS663 6 6 3|CS863 8 6 3|CS16143 16 14 3|CS18143 18 14 3|CS20143 20 14 3|CS444 4 4 4|CS644 6 4 4|CS664 6 6 4|CS864 8 6 4|CS884 8 8 4|CS1084 10 8 4|CS10104 10 10 4|CS1284 12 8 4|CS12104 12 10 4|CS12124 12 12 4|CS16124 16 12 4|CS18124 18 12 4|CS18184 18 18 4|CS24244 24 24 4|CS666 6 6 6|CS886 8 8 6|CS1086 10 8 6|CS10106 10 10 6|CS12106 12 10 6|CS12126 12 12 6|CS16126 16 12 6|CS16166 16 16 6|CS18126 18 12 6|CS18186 18 18 6|CS24186 24 18 6|CS24246 24 24 6|CS30246 30 24 6|CS36246 36 24 6|CS36366 36 36 6|CS12128 12 12 8|CS16168 16 16 8|CS18188 18 18 8|CS24248 24 24 8|CS36248 36 24 8|CS202010 20 20 10|CS242410 24 24 10|CS302010 30 20 10|CS362410 36 24 10|CS363612 36 36 12' },
    /* The drip shield has to stay at the top, so this one is not turned on its side. */
    { id: 'rain', place: 'Outdoors, rain and snow', type: 'Type 3R', name: 'Galvanized steel junction box, screw cover, no knockouts', look: 'rain', turn: false, page: 'https://www.hammfg.com/electrical/products/commercial/c3rescnk',
      steel: h => h >= 24 ? 1.9 : 1.52,
      rows: 'C3R664ESCNK 6 6 4|C3R884ESCNK 8 8 4|C3R886ESCNK 8 8 6|C3R10104ESCNK 10 10 4|C3R10106ESCNK 10 10 6|C3R12124ESCNK 12 12 4|C3R12126ESCNK 12 12 6|C3R16166ESCNK 16 16 6|C3R18186ESCNK 18 18 6|C3R24246ESCNK 24 24 6' },
    { id: 'wash', place: 'Hosed down, dusty or oily', type: 'Type 4 and 12', name: 'Steel junction box, clamped gasket cover', look: 'clamp', turn: true, page: 'https://www.hammfg.com/electrical/products/industrial/hj',
      steel: () => 1.9,
      rows: 'HJ443LP 4 4 3|HJ643LP 6 4 3|HJ863LP 8 6 3.5|HJ444LP 4 4 4|HJ644LP 6 4 4|HJ664LP 6 6 4|HJ1084LP 10 8 4|HJ12105LP 12 10 5|HJ14126LP 14 12 6|HJ16146LP 16 14 6|HJ14128LP 14 12 8|HJ161410LP 16 14 10' },
    { id: 'corrosive', place: 'Corrosive and wet', type: 'Type 4X', name: '304 stainless steel junction box, clamped gasket cover', look: 'clamp', turn: true, page: 'https://www.hammfg.com/electrical/products/stainless/1414n4ss',
      steel: () => 1.9,
      rows: '1414N4SSA 4 4 3|1414N4SSC4 6 4 4|1414N4SSG 8 6 3.5|1414N4SSE 6 6 4|1414N4SSI 10 8 4|1414N4SSK 12 10 5|1414N4SSM6 14 12 6|1414N4SSO6 16 14 6' }
  ];
  for (const line of LINES) line.boxes = line.rows.split('|').map(r => { const [part, h, w, d] = r.split(' '); return { part, h: +h, w: +w, d: +d }; });

  /** The box as it hangs: W left to right, H top to bottom, D back to cover. Inside sizes in millimetres. */
  function hung(line, box, turned) {
    const t = line.steel(box.h, box.w), [w, h] = turned ? [box.h, box.w] : [box.w, box.h], inside = n => n * 25.4 - 2 * t;
    return { ...box, line, turned, outside: { W: w * 25.4, H: h * 25.4, D: box.d * 25.4 }, inside: { W: inside(w), H: inside(h), D: inside(box.d) } };
  }
  /** Every listed box that holds need ({W,H,D} in millimetres), smallest first. A missing or odd size gives none. */
  function boxes(place, need) {
    const line = LINES.find(l => l.id === place); if (!line || !need || !['W', 'H', 'D'].every(k => Number.isFinite(need[k]) && need[k] > 0)) return [];
    const fits = b => ['W', 'H', 'D'].every(k => b.inside[k] >= need[k]), out = [];
    for (const box of line.boxes) { const way = [false, ...(line.turn && box.h !== box.w ? [true] : [])].map(t => hung(line, box, t)).find(fits); if (way) out.push(way); }
    return out.sort((a, b) => a.h * a.w * a.d - b.h * b.w * b.d || a.d - b.d);
  }
  const inches = b => [b.h, b.w, b.d].map(String).join(' \u00d7 ') + ' in';
  const mm = b => [b.h, b.w, b.d].map(n => Math.round(n * 25.4)).join(' \u00d7 ') + ' mm';
  /** Picture search for this exact part. A search, because the maker's own photos are not copied into the app. */
  const photos = b => 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent((b.maker || MAKER) + ' ' + b.part + (b.shape ? ' conduit body' : ''));
  /** Opens this exact part in Find a Part. After a #, because the Windows app opens a page only with a query it knows, and so the words stay off the server. */
  const find = b => 'part-finder.html#' + new URLSearchParams(b.line ? { maker: MAKER, part: b.part, name: b.line.name, size: inches(b), type: b.line.type, from: 'Pull box sizing' } : { maker: b.maker, part: b.part, name: b.name, size: b.size, from: b.from });

  /** A line drawing of the box, to scale, with the entries on their walls. entries: [{wall, od, at}], at 0 to 1 along the wall. */
  function draw(b, entries) {
    const { W, H, D } = b.outside, lean = .38, s = Math.min(190 / (W + D * lean), 128 / (H + D * lean)), w = W * s, h = H * s, d = D * s * lean, x = (320 - w - d) / 2, y = 34 + d, n = v => v.toFixed(1), out = [];
    const line = (p, c = '') => out.push('<path class="' + c + '" d="' + p + '"/>'), rect = (a, t, ww, hh, c, r = 0) => out.push('<rect class="' + c + '" x="' + n(a) + '" y="' + n(t) + '" width="' + n(ww) + '" height="' + n(hh) + '" rx="' + r + '"/>'), text = (a, t, words) => out.push('<text x="' + n(a) + '" y="' + n(t) + '" text-anchor="middle">' + words + '</text>');
    const stubs = wall => (entries || []).filter(e => e.wall === wall && e.od > 0), size = e => Math.max(5, e.od * s), stub = 16;
    /* Behind the box first, so the box covers where they meet. */
    for (const e of stubs('Right')) rect(x + w + d / 2 - 2, y + h * e.at - size(e) / 2 - d / 2, stub + d / 2, size(e), 'pipe', 1);
    for (const e of stubs('Top')) rect(x + w * e.at - size(e) / 2 + d / 2, y - d / 2 - stub - d / 4, size(e), stub + d / 2, 'pipe', 1);
    line(`M${n(x)} ${n(y)}l${n(d)} ${n(-d)}h${n(w)}l${n(-d)} ${n(d)}z`, 'side'); line(`M${n(x + w)} ${n(y)}l${n(d)} ${n(-d)}v${n(h)}l${n(-d)} ${n(d)}z`, 'side');
    for (const e of stubs('Left')) rect(x - stub, y + h * e.at - size(e) / 2, stub + 1, size(e), 'pipe', 1);
    for (const e of stubs('Bottom')) rect(x + w * e.at - size(e) / 2, y + h - 1, size(e), stub, 'pipe', 1);
    rect(x, y, w, h, 'front', b.line.look === 'clamp' ? 3 : 1);
    if (b.line.look === 'rain') line(`M${n(x - 4)} ${n(y + 5)}v-6l${n(d + 2)} ${n(-d - 2)}h${n(w + 6)}`, 'edge');
    if (b.line.look === 'clamp') { rect(x + 4, y + 4, w - 8, h - 8, 'edge', 2); for (const [cx, cy] of [[x - 3, y + h * .22], [x - 3, y + h * .78], [x + w - 3, y + h * .22], [x + w - 3, y + h * .78]]) rect(cx, cy - 4, 6, 8, 'clamp', 1); }
    else for (const [cx, cy] of [[x + 8, y + 8], [x + w - 8, y + 8], [x + 8, y + h - 8], [x + w - 8, y + h - 8]]) { out.push(`<circle class="edge" cx="${n(cx)}" cy="${n(cy)}" r="2.6"/>`); line(`M${n(cx - 1.6)} ${n(cy)}h3.2`, 'edge'); }
    for (const e of stubs('Back')) out.push(`<circle class="hidden-line" cx="${n(x + w * e.at)}" cy="${n(y + h * (e.up ?? .5))}" r="${n(size(e) / 2)}"/>`);
    const u = v => +(v / 25.4).toFixed(2) + ' in'; text(x + w / 2, Math.min(206, y + h + 30), u(W) + ' wide'); out.push(`<text x="${n(Math.max(34, x - 24))}" y="${n(y - d / 2 - 6)}" text-anchor="middle">${u(D)} deep</text><text x="${n(Math.min(290, x + w + d + 34))}" y="${n(y + h - 4)}" text-anchor="middle">${u(H)} high</text>`);
    return `<svg viewBox="0 0 320 212" role="img" aria-label="${b.line.type} box, ${u(W)} wide, ${u(H)} high and ${u(D)} deep, with ${(entries || []).length} conduit entries">${out.join('')}</svg>`;
  }
  /* ---- Conduit bodies ---- */
  /* How many conductors of one size the maker allows, for the wire sizes in WIRES, in order. A list stops at the largest wire the body takes.
     From Eaton's Industrial Fittings Wire Fill Chart. Only parts that are in both that chart and Eaton's Form 7, Form 8 and Mark 9 catalogue page
     have a list; the others are offered for No. 6 AWG and smaller only. For a T, the smaller of the side and straight-through numbers.
     IPEX prints no such list for its PVC bodies, so those are for No. 6 AWG and smaller only. Read on READ_BODIES. */
  const WIRES = ['4 AWG', '3 AWG', '2 AWG', '1 AWG', '1/0 AWG', '2/0 AWG', '3/0 AWG', '4/0 AWG', '250 kcmil', '300 kcmil', '350 kcmil', '400 kcmil', '500 kcmil'];
  const SMALL = ['14 AWG', '12 AWG', '10 AWG', '8 AWG', '6 AWG'], TRADES = [16, 21, 27, 35, 41, 53, 63, 78, 91, 103], INCHES = ['1/2', '3/4', '1', '1-1/4', '1-1/2', '2', '2-1/2', '3', '3-1/2', '4'];
  const FILL_CHART = 'https://www.eaton.com/content/dam/eaton/products/conduit-cable-and-wire-management/crouse-hinds/other/industrial-fittings-wire-fill-chart.pdf';
  const SHAPES = { LB: 'Out the back', LL: 'Out the left side', LR: 'Out the right side', C: 'Straight through', T: 'Straight through and out one side' };
  /* shape: one entry for each trade size in TRADES. part=counts; "-" where the maker lists none. */
  const EATON = {
    'Form 7': { LB: 'LB17 LB27 LB37=3 LB47=6,3 LB57=8,7,6,3 LB67=15,12,10,7,3 LB777 LB87=34,28,24,17,14,12,3 LB97=46,38,32,24,20,16,13,11,9,3 LB107=59,50,42,31,26,21,17,14,11,3',
      LL: 'LL17 LL27 LL37=3 LL47=6,5,3 LL57=8,7,6,4,3 LL67=15,12,10,7,6,5,3 LL777=21,18,15,11,9,7,6,5,3 LL87=34,28,24,17,14,12,10,8,3 - LL107B', LR: 'LR17 LR27 LR37=3 LR47=6,5,3 LR57=8,7,6,4,3 LR67=15,12,10,7,6,5,3 LR777=21,18,15,11,9,7,6,5,3 LR87=34,28,24,17,14,12,10,8,3 - LR107B',
      C: 'C17 C27 C37=3 C47=6,3 C57=8,7,3 C67=15,12,10,7,3 C77=21,18,15,11,9,3 C87=34,28,24,17,14,3 - -', T: 'T17 T27 T37=3 T47=6,3 T57=8,7,3 T67=15,12,3 T77=21,18,15,11,3 T87=34,28,24,17,3 T97=46,38,32,24,20,16,3 T107=59,50,42,31,26,21,3' },
    'Form 8': { LB: 'LB18 LB28 LB38=3 LB448=6,5,3 LB58=8,7,6,4,3 LB68=15,12,10,7,6,5,4,3 LB78=21,18,15,11,9,7,6,5,3,3 LB888=34,28,24,17,14,12,10,8,6,5,3 LB98=46,38,32,24,20,16,13,11,9,7,6,5,3 LB108=59,50,42,31,26,21,17,14,11,10,8,7,3',
      LL: 'LL18 LL28 LL38=3 LL448=6,5,3 LL58=8,7,6,4,3 LL68=15,12,10,7,6,5,4,3 LL78A LL888=34,28,24,17,14,12,10,8,6,5,3 - -', LR: 'LR18 LR28 LR38=3 LR448=6,5,3 LR58=8,7,6,4,3 LR68=15,12,10,7,6,5,4,3 LR78A LR888=34,28,24,17,14,12,10,8,6,5,3 - -',
      C: 'C18 C28 C38=3 C448=6,5,3 C58=8,7,6,4,3 C68 C78=21,18,15,11,9,7,6,5,3 C88=34,28,24,17,14,12,10,8,3 - -', T: 'T18 T28 T38=3 T448=6,5,3 T58=8,7,6,3 T68=15,12,10,7,6,5,3 T78=21,18,15,11,9,7,6,5,3 T88=34,28,24,17,14,12,10,8,3 - -' },
    'Mark 9': { LB: 'LB19 LB29 LB39=3 LB49=6,3 LB59=8,7,6,4,3 LB69=15,12,10,7,6,5,3 LB789=21,18,15,11,9,7,6,5,3,3 LB889=34,28,24,17,14,12,10,8,6,5,3 - LB1089=59,50,42,31,26,21,17,14,11,10,8,3',
      LL: 'LL19 LL29 LL39=3 LL49=6,5,3 LL59=8,7,6,4,3 LL69=15,12,10,7,6,5,4,3 LL789=21,18,15,11,9,7,6,5,3,3 LL889=34,28,24,17,14,12,10,8,6,5,3 LL989=46,38,32,24,20,16,13,11,9,7,3 LL1089=59,50,42,31,26,21,17,14,11,10,3',
      LR: 'LR19 LR29 LR39=3 LR49=6,5,3 LR59=8,7,6,4,3 LR69=15,12,10,7,6,5,4,3 LR789=21,18,15,11,9,7,6,5,3,3 LR889=34,28,24,17,14,12,10,8,6,5,3 LR989 LR1089=59,50,42,31,26,21,17,14,11,10,3',
      C: 'C19 C29 C39=3 C49=6,5,3 C59=8,7,6,4,3 C69 C789=21,18,15,11,9,7,6,5,3 C889=34,28,24,17,14,12,10,8,3 C989=46,38,32,24,20,16,13,11,9,7,3 C1089=59,50,42,31,26,21,17,14,11,10,3', T: 'T19 T29 T39=3 T49=6,5,3 T59=8,7,3 T69=15,12,10,3 T789=21,18,15,11,9,7,6,5,3 T889=34,28,24,17,14,12,10,8,3 T989=46,38,32,24,20,16,13,11,9,7,3 T1089=59,50,42,31,26,21,17,14,11,10,3' }
  };
  const BODIES = [];
  for (const [series, shapes] of Object.entries(EATON)) for (const [shape, row] of Object.entries(shapes)) row.split(' ').forEach((cell, i) => { if (cell === '-') return; const [part, most] = cell.split('='); BODIES.push({ kind: 'metal', maker: 'Eaton', part, series, shape, trade: TRADES[i], most: most ? most.split(',').map(Number) : [], made: series === 'Mark 9' ? 'Aluminum' : 'Iron', name: `Conduit body, type ${shape}`, size: INCHES[i] + ' in', from: 'Conduit fill' }); });
  for (const shape of Object.keys(SHAPES)) TRADES.forEach((trade, i) => BODIES.push({ kind: 'pvc', maker: 'IPEX', part: `S${shape}${i + 1}0S`, series: 'Scepter', shape, trade, most: [], made: 'PVC', name: `Conduit body, type ${shape}`, size: INCHES[i] + ' in', from: 'Conduit fill' }));

  /** Conduit bodies for the wires in one conduit. wires: [{label, count}]. Gives {list, why}: why says why the list is empty.
      Mixed sizes are all counted as the largest one, which is on the safe side. */
  function bodies({ kind, trade, shape, wires }) {
    const none = why => ({ list: [], why }); if (!SHAPES[shape] || !wires?.length) return none('wires');
    let count = 0, top = -1; for (const w of wires) { const label = w.label === '450 kcmil' ? '500 kcmil' : w.label, at = WIRES.indexOf(label); if (!Number.isInteger(w.count) || w.count < 1 || (at < 0 && !SMALL.includes(label))) return none('custom'); count += w.count; top = Math.max(top, at); }
    const same = BODIES.filter(b => b.kind === kind && b.shape === shape); if (!same.length) return none('conduit');
    if (top < 0) { const list = same.filter(b => b.trade === trade && b.series !== 'Form 8'); return list.length ? { list, count, top: '' } : none('size'); }
    if (kind === 'pvc') return none('pvc');
    const list = same.filter(b => b.trade >= trade && b.most[top] >= count).sort((a, b) => a.trade - b.trade); return list.length ? { list: list.slice(0, 3), count, top: WIRES[top] } : none('big');
  }
  /** A line drawing of the shape, cover facing you and the end opening up. An LB is seen from the side, because its opening is behind. Not to scale. */
  function drawBody(shape) {
    const out = [], rect = (x, y, w, h, c, r = 2) => out.push(`<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`), text = (x, y, t, a = 'middle') => out.push(`<text x="${x}" y="${y}" text-anchor="${a}">${t}</text>`), hub = (x, y, w, h) => rect(x, y, w, h, 'side'), pipe = (x, y, w, h) => rect(x, y, w, h, 'pipe', 1), side = shape === 'LB';
    pipe(148, 6, 24, 26); hub(143, 28, 34, 16);
    if (shape === 'C' || shape === 'T') { pipe(148, 168, 24, 26); hub(143, 156, 34, 16); }
    if (shape === 'LL') { pipe(74, 126, 26, 24); hub(96, 121, 32, 34); }
    if (shape === 'LR' || side) { pipe(220, 126, 26, 24); hub(192, 121, 32, 34); }
    if (shape === 'T') { pipe(220, 88, 26, 24); hub(192, 83, 32, 34); }
    rect(126, 40, 68, 120, 'front', 12);
    if (side) { rect(118, 46, 9, 108, 'clamp', 2); text(110, 98, 'Cover', 'end'); text(110, 113, 'side', 'end'); text(252, 142, 'Back', 'start'); }
    else { rect(136, 52, 48, 96, 'edge', 8); for (const y of [61, 139]) { out.push(`<circle class="edge" cx="160" cy="${y}" r="4"/><path class="edge" d="M157 ${y}h6"/>`); } text(160, 104, 'Cover'); }
    return `<svg viewBox="0 0 320 200" role="img" aria-label="${side ? 'Type LB seen from the side: one opening at the top, one out the back, cover on the front' : 'Type ' + shape + ' with the cover facing you: ' + { LL: 'one opening at the top, one out the left side', LR: 'one opening at the top, one out the right side', C: 'openings at the top and bottom', T: 'openings at the top and bottom, and one out the side' }[shape]}">${out.join('')}</svg>`;
  }
  const api = { WIRES, SHAPES, TRADES, FILL_CHART, BODIES, bodies, drawBody, MAKER, READ, READ_BODIES, LINES, boxes, hung, inches, mm, photos, find, draw };
  if (typeof module === 'object' && module.exports) module.exports = api; root.EWBParts = api;
})(typeof window === 'object' ? window : globalThis);
