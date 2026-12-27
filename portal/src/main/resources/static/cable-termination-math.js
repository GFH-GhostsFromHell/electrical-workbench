/* Cable termination, shield grounding and gland arithmetic. No page code. Sources and limits: docs/CABLE_TERMINATIONS_TOOL.md. All lengths in metres unless named. */
(function (root) {
  'use strict';
  const MU = 2e-7, EPS = 1e-9, CMIL_PER_MM2 = 1973.525241;
  function need(v, name, min, max, whole) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Enter ' + name + ' as one number.');
    if (v < min || v > max) throw Error('Check ' + name + '. It is outside the range this tool accepts.');
    if (whole && !Number.isInteger(v)) throw Error('Enter ' + name + ' as a whole number.'); return v;
  }

  /** Cut marks measured from the end of the conductor. kitX is the kit's length from the jacket edge to the insulation edge. */
  const GROWTH = { cu: 0, al350: .006, al650: .013, al1000: .019 };
  function marks(i) {
    const barrel = need(i.barrel, 'the lug barrel depth', .005, .5), growth = need(i.growth, 'the lug growth allowance', 0, .1), kitX = need(i.kitX, 'the kit length', .03, 3);
    const semicon = need(i.semicon, 'the semi-con left showing', .001, 1), shield = need(i.shield, 'the metal shield left showing', 0, 1), insulation = kitX - semicon - shield;
    if (insulation < .0005) throw Error('The shield and semi-con left showing use up the whole kit length. Check the kit sheet.');
    const bare = barrel + growth;
    return { bare, insulation, semiconEdge: bare + insulation, shieldEdge: bare + insulation + semicon, jacket: bare + kitX };
  }

  /** Electric stress in the insulation of a shielded cable, line to ground, away from the end. */
  function stress(i) {
    const kv = need(i.kv, 'the system voltage', .1, 50), r = need(i.core, 'the diameter under the insulation', .001, .1) / 2, wall = need(i.wall, 'the insulation thickness', .0005, .05), R = r + wall, v = kv / Math.sqrt(3), k = Math.log(R / r);
    return { toGround: v, inner: v / (r * 1000 * k), outer: v / (R * 1000 * k), average: v / (wall * 1000) };
  }

  /** Half-lapped tape build-up over a round core: straight section plus a cone at one end. Stretching narrows and thins tape by the same factor, so tape used is volume over roll cross-section. */
  function taped(i) {
    const d = need(i.over, 'the diameter being taped', .003, .2), build = need(i.build, 'the thickness to add', .0002, .05), straight = need(i.straight, 'the full-thickness length', 0, 2), slope = need(i.slope, 'the cone length', .001, 1);
    const t = need(i.tape, 'the tape thickness', .00002, .003), w = need(i.width, 'the tape width', .005, .1), pull = need(i.pull, 'the width left after stretching', 40, 100) / 100, thin = t * pull;
    const turns = Math.ceil(build / thin - 1e-6), passes = Math.ceil(build / (2 * thin) - 1e-6);
    const ring = Math.PI * ((d / 2 + build) ** 2 - (d / 2) ** 2) * straight, cone = Math.PI * slope * (d / 2 * build + build * build / 3);
    return { finished: d + 2 * build, turns, passes, volume: ring + cone, tape: (ring + cone) / (t * w), angle: Math.atan(build / slope) * 180 / Math.PI };
  }

  /* ---- complex numbers for the shield circuit ---- */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a, b) => { const q = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / q, (a[1] * b[0] - a[0] * b[1]) / q]; }, mag = a => Math.hypot(...a);
  function solve(A, b) {
    const m = A.map((row, i) => [...row.map(x => [...x]), [...b[i]]]), n = m.length;
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (mag(m[r][c]) > mag(m[p][c])) p = r;
      [m[c], m[p]] = [m[p], m[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = div(m[r][c], m[c][c]); for (let k = c; k <= n; k++) m[r][k] = sub(m[r][k], mul(f, m[c][k])); }
    }
    return m.map((row, i) => div(row[n], row[i]));
  }

  /** Three single shields beside balanced three-phase conductors. Voltage at the open end, and current when both ends are joined. */
  function ends(i) {
    const amps = need(i.amps, 'the load current', .1, 5000), length = need(i.length, 'the cable length', .5, 50000), spacing = need(i.spacing, 'the centre-to-centre spacing', .005, 5), dia = need(i.dia, 'the shield diameter', .003, .3), hz = need(i.hz, 'the frequency', 1, 400);
    if (dia > spacing + 1e-6) throw Error('The shield is wider than the spacing between cable centres. Check both.');
    const flat = !!i.flat, far = flat ? 2 * spacing : spacing, gap = [[dia / 2, spacing, far], [spacing, dia / 2, spacing], [far, spacing, dia / 2]], w = 2 * Math.PI * hz * MU;
    const X = gap.map(row => row.map(s => [0, w * Math.log(1 / s)])), load = [0, -120, 120].map(a => [amps * Math.cos(a * Math.PI / 180), amps * Math.sin(a * Math.PI / 180)]);
    const emf = X.map(row => row.reduce((s, x, k) => add(s, mul(x, load[k])), [0, 0])), perM = emf.map(mag), worst = Math.max(...perM);
    const out = { perM, worst, volts: worst * length, longest: null, current: null, share: null, loss: null };
    if (i.limit !== null && i.limit !== undefined) out.longest = need(i.limit, 'the voltage limit', 1, 1000) / worst;
    if (i.ohms !== null && i.ohms !== undefined) {
      const rs = need(i.ohms, 'the shield resistance', .0001, 1000) / 1000, one = [1, 0], minus = [-1, 0], zero = [0, 0];
      const A = X.map((row, k) => [...row.map((x, j) => k === j ? add(x, [rs, 0]) : x), minus]); A.push([one, one, one, zero]);
      const s = solve(A, [...emf.map(e => mul(e, minus)), zero]).slice(0, 3).map(mag);
      out.currents = s; out.current = Math.max(...s); out.share = out.current / amps * 100; out.loss = s.reduce((q, x) => q + x * x * rs, 0);
    }
    return out;
  }

  /** Copper in a cable shield, mm². Tape: overlapped helical tape as one solid tube, lengthened by the overlap. */
  const AWG_MM2 = n => Math.PI / 4 * (.127 * 92 ** ((36 - n) / 39)) ** 2;
  function shieldArea(i) {
    if (i.kind === 'wire') return need(i.count, 'the number of shield wires', 1, 200, true) * AWG_MM2(need(i.awg, 'the shield wire size', 6, 30, true));
    if (i.kind === 'tape') { const t = need(i.tape, 'the tape thickness', .00002, .001) * 1000, d = need(i.dia, 'the shield diameter', .003, .3) * 1000, lap = need(i.lap, 'the tape overlap', 0, 90); return Math.PI * t * d * Math.sqrt(50 / (100 - lap)); }
    return need(i.area, 'the shield area', .1, 1000);
  }
  /** Most fault current copper can carry for a time with no heat escaping. */
  function fault(i) {
    const area = shieldArea(i), t = need(i.time, 'the fault time', .005, 5), t1 = need(i.t1, 'the starting temperature', -40, 300), t2 = need(i.t2, 'the highest shield temperature', 50, 400);
    if (t2 <= t1) throw Error('The highest shield temperature must be above the starting temperature.');
    const k = Math.sqrt(.0297 * Math.log10((t2 + 234) / (t1 + 234))) * CMIL_PER_MM2, most = k * area / Math.sqrt(t), amps = i.amps === null || i.amps === undefined ? null : need(i.amps, 'the fault current', 1, 200000);
    return { area, most, ok: amps === null ? null : amps <= most * (1 + EPS), needArea: amps === null ? null : amps * Math.sqrt(t) / k, slowest: amps === null ? null : (k * area / amps) ** 2 };
  }

  /** What a window CT sees when a phase conductor faults to its own shield past the CT. */
  function windowCt(i) {
    const f = need(i.fault, 'the ground fault current', .1, 100000), share = need(i.share, 'the share coming back on the shield', 0, 100) / 100, pickup = need(i.pickup, 'the relay pickup', .01, 10000);
    if (!['back', 'above', 'below'].includes(i.route)) throw Error('Pick where the shield is grounded.');
    const seen = i.route === 'above' ? f * (1 - share) : f; return { onShield: f * share, seen, trips: seen >= pickup * (1 - EPS), times: seen / pickup };
  }

  /** Measured cable against one gland's printed ranges. */
  function glandFit(i) {
    const jacket = need(i.jacket, 'the jacket diameter', .002, .2), jMin = need(i.jMin, 'the smallest jacket for the gland', .001, .2), jMax = need(i.jMax, 'the largest jacket for the gland', .001, .2), armoured = !!i.armoured;
    if (jMin > jMax) throw Error('The gland’s smallest jacket is bigger than its largest.');
    const say = (v, lo, hi) => v < lo - 1e-6 ? 'small' : v > hi + 1e-6 ? 'big' : 'fits', out = { jacket: say(jacket, jMin, jMax), armour: null };
    if (armoured) {
      const a = need(i.armour, 'the armour diameter', .002, .2), aMin = need(i.aMin, 'the smallest armour for the gland', .001, .2), aMax = need(i.aMax, 'the largest armour for the gland', .001, .2);
      if (aMin > aMax) throw Error('The gland’s smallest armour is bigger than its largest.'); if (a >= jacket) throw Error('The armour must be smaller than the jacket over it. Measure again.');
      out.armour = say(a, aMin, aMax);
    }
    out.ok = out.jacket === 'fits' && out.armour !== 'small' && out.armour !== 'big';
    out.edge = out.ok && [[jacket, jMin, jMax], ...(armoured ? [[i.armour, i.aMin, i.aMax]] : [])].some(([v, lo, hi]) => hi > lo && Math.min(v - lo, hi - v) < (hi - lo) * .05);
    return out;
  }

  const INDUCTION_A = 200, SHEATH_A = 425, PLATE_M = .006, SHEATH_DERATE = .7;
  /** Single-conductor cables going into a metal box. */
  function plate(i) {
    const amps = need(i.amps, 'the amps in each conductor', .1, 6000), thick = i.thick === null || i.thick === undefined ? null : need(i.thick, 'the plate thickness', .0003, .1), single = i.cable !== 'multi', armoured = i.cable === 'armoured', problems = [];
    if (!['multi', 'armoured', 'plain'].includes(i.cable) || !['steel', 'stainless', 'aluminum', 'insulating'].includes(i.plate) || !['steel', 'nonferrous'].includes(i.hardware)) throw Error('Pick the cable, plate and hardware.');
    const heats = single && amps > INDUCTION_A;
    if (heats) {
      if (i.plate === 'steel') problems.push('plate'); if (i.plate === 'stainless') problems.push('stainless');
      if (i.hardware === 'steel') problems.push('hardware'); if (!i.together) problems.push('together');
      if (['aluminum', 'insulating'].includes(i.plate)) { if (thick === null) problems.push('thickness'); else if (thick < PLATE_M - 1e-7) problems.push('thin'); }
    }
    const sheath = armoured && amps > SHEATH_A; if (sheath && i.sheath === 'none') problems.push('sheath');
    return { heats, sheath, problems, ok: !problems.length, derated: sheath && i.sheath === 'derate' && i.table !== null && i.table !== undefined ? need(i.table, 'the table ampacity', 1, 6000) * SHEATH_DERATE : null, table: i.table };
  }

  /** Glands in straight rows on one plate. */
  function layout(i) {
    const count = need(i.count, 'the number of glands', 1, 200, true), W = need(i.w, 'the plate width', .03, 5), H = need(i.h, 'the plate depth', .03, 5), nut = need(i.nut, 'the widest part of the gland or locknut', .01, .3), gap = need(i.gap, 'the space between glands', 0, .5), edge = need(i.edge, 'the space at the edge', 0, .5), hole = need(i.hole, 'the hole size', .005, .3);
    if (hole >= nut) throw Error('The hole must be smaller than the locknut that covers it.');
    const across = Math.max(0, Math.floor((W - 2 * edge + gap) / (nut + gap) + EPS)), down = Math.max(0, Math.floor((H - 2 * edge + gap) / (nut + gap) + EPS)), room = across * down, cols = Math.min(across, count), rows = cols ? Math.ceil(Math.min(count, room) / cols) : 0;
    return { across, down, room, ok: room >= count, cols, rows, pitch: nut + gap, left: (W - (cols - 1) * (nut + gap)) / 2, top: (H - (rows - 1) * (nut + gap)) / 2, bridge: nut + gap - hole };
  }

  /** Wire, lug and pad metals. Every result still depends on the maker's marking. */
  const LUGS = { cu: ['cu', false], cutin: ['cu', true], altin: ['al', true], al: ['al', false] }, PADS = { cu: ['cu', false], cutin: ['cu', true], cusilver: ['cu', true], al: ['al', false], altin: ['al', true], steel: ['steel', false] };
  function lug(i) {
    const L = LUGS[i.lug], P = PADS[i.pad]; if (!L || !P || !['cu', 'al'].includes(i.wire)) throw Error('Pick the wire, lug and pad.');
    const stop = [], check = [];
    if (i.wire === 'al' && L[0] === 'cu') stop.push('wire-lug'); if (i.wire === 'cu' && i.lug === 'al') stop.push('lug-marking');
    if (P[0] === 'steel') { if (i.duty === 'bond') check.push('steel-bond'); else stop.push('steel'); }
    else if (L[0] !== P[0]) { if (!L[1] && !P[1]) stop.push('bare-mix'); else if ((L[0] === 'al' && !L[1]) || (P[0] === 'al' && !P[1])) check.push('one-bare'); }
    if (i.pad === 'cusilver' && L[0] === 'al') check.push('silver');
    return { stop, check, ok: !stop.length, inhibitor: i.wire === 'al' || L[0] === 'al' || P[0] === 'al', spring: L[0] === 'al' || P[0] === 'al' };
  }
  const api = { GROWTH, marks, stress, taped, ends, shieldArea, awgMm2: AWG_MM2, fault, windowCt, glandFit, plate, layout, lug, INDUCTION_A, SHEATH_A, PLATE_M };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBCableTerminationMath = api;
})(typeof window === 'object' ? window : globalThis);
