/* Grounding and bonding arithmetic. No page code here, so the same file runs in every app and in the tests.
   Lengths in metres, currents in amperes, areas in mm². CEC Table 16, 51 and 52 values are not stored: the person enters the size they looked up. */
(function (root) {
  'use strict';
  const need = (v, name, zero) => { if (typeof v !== 'number' || !Number.isFinite(v) || (zero ? v < 0 : v <= 0)) throw new Error(name + (zero ? ' cannot be negative.' : ' must be more than zero.')); return v; };
  const whole = (v, name, least) => { if (!Number.isInteger(v) || v < least || v > 5000) throw new Error(name + ' must be a whole number, ' + least + ' or more.'); return v; };

  // Parts needed so none is longer than `most`. One millimetre of slack absorbs feet-to-metres rounding.
  const parts = (long, most) => Math.max(1, Math.ceil((long - .001) / most - 1e-4));
  const SLACK = .001;

  // Standard conductor areas (ASTM/CSA AWG and kcmil sizes).
  const SIZES = [['14', 2.08], ['12', 3.31], ['10', 5.26], ['8', 8.37], ['6', 13.3], ['4', 21.2], ['3', 26.7], ['2', 33.6], ['1', 42.4], ['1/0', 53.5], ['2/0', 67.4], ['3/0', 85.0], ['4/0', 107], ['250', 127], ['300', 152], ['350', 177], ['400', 203], ['500', 253], ['600', 304], ['750', 380], ['1000', 507]].map(([id, mm2], rank) => ({ id, mm2, rank, name: rank < 13 ? 'No. ' + id + ' AWG' : id + ' kcmil' }));
  const size = id => { const s = SIZES.find(x => x.id === String(id)); if (!s) throw new Error('Choose a conductor size.'); return s; };
  const atLeast = (have, want) => size(have).rank >= size(want).rank;

  /* ---- buildings ---- */
  // Rule 10-616: which current to take to Table 16.
  function bondingBasis(location, ocpd, ampacity, groups) {
    if (!['jumper', 'service', 'downstream', 'upsized'].includes(location)) throw new Error('Choose where the bonding conductor is.');
    whole(groups, 'Number of parallel sets', 1);
    if (groups > 1 && location !== 'downstream') throw new Error('Work out parallel sets one at a time for this location.');
    const usesAmpacity = location === 'service' || location === 'upsized';
    return { amps: usesAmpacity ? need(ampacity, 'Conductor ampacity') : need(ocpd, 'Breaker or fuse') / groups, usesAmpacity };
  }
  const groundingMinimum = material => material === 'al' ? '4' : '6'; // Rule 10-114(1)
  // Driven rods, uniform soil: IEEE 142 / Dwight. Two or more equal rods in a line share the same soil, so each extra one helps less.
  function rodResistance(rho, length, diameter, count = 1, spacing = 0) {
    need(rho, 'Soil resistivity'); need(length, 'Rod length'); need(diameter, 'Rod diameter'); whole(count, 'Number of rods', 1);
    const one = rho / (2 * Math.PI * length) * (Math.log(8 * length / diameter) - 1);
    if (count === 1) return { one, all: one };
    need(spacing, 'Rod spacing');
    // Average potential one rod puts on another, with the rod's image above the surface. Dwight's series is this, expanded.
    const mutual = s => { const x = s / (2 * length); return rho / (2 * Math.PI * length) * (Math.asinh(1 / x) + x - Math.sqrt(1 + x * x)); };
    let sum = 0; for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) sum += i === j ? one : mutual(Math.abs(i - j) * spacing);
    return { one, all: sum / count / count };
  }
  function secondaryAmps(kva, volts, phases) { need(kva, 'Transformer kVA'); need(volts, 'Secondary voltage'); return kva * 1000 / (volts * (phases === 1 ? 1 : Math.sqrt(3))); }

  /* ---- substation: IEEE Std 80 method, uniform soil, rectangular grid ---- */
  function tolerable({ rho, surfaceRho, surfaceDepth, time, weight }) {
    need(rho, 'Soil resistivity'); need(surfaceDepth, 'Stone depth', true); need(time, 'Fault clearing time');
    const covered = surfaceDepth > 0, rs = covered ? need(surfaceRho, 'Stone resistivity') : rho;
    const cs = covered ? 1 - .09 * (1 - rho / rs) / (2 * surfaceDepth + .09) : 1, k = (weight === 70 ? .157 : .116) / Math.sqrt(time);
    return { cs, touch: (1000 + 1.5 * cs * rs) * k, step: (1000 + 6 * cs * rs) * k, metalTouch: 1000 * k };
  }
  function grid({ length, width, spacing, depth, diameter, rods, rodLength, rho, current }) {
    need(length, 'Grid length'); need(width, 'Grid width'); need(spacing, 'Conductor spacing'); need(depth, 'Burial depth'); need(diameter, 'Conductor diameter'); need(rho, 'Soil resistivity'); need(current, 'Current into the ground'); whole(rods, 'Number of rods', 0); if (rods) need(rodLength, 'Rod length');
    if (spacing > Math.min(length, width)) throw new Error('Conductor spacing is wider than the grid.');
    // Whole meshes: the entered spacing is the widest allowed.
    const nx = parts(length, spacing), ny = parts(width, spacing); if (nx > 200 || ny > 200) throw new Error('That is too many grid conductors. Use a wider spacing.');
    const D = Math.sqrt(length / nx * (width / ny)), h = depth, d = diameter, area = length * width, Lp = 2 * (length + width), Lc = length * (ny + 1) + width * (nx + 1), Lr = rods * (rods ? rodLength : 0), Lt = Lc + Lr;
    const resistance = rho * (1 / Lt + 1 / Math.sqrt(20 * area) * (1 + 1 / (1 + h * Math.sqrt(20 / area)))); // Sverak
    const n = 2 * Lc / Lp * Math.sqrt(Lp / (4 * Math.sqrt(area))), Kii = rods ? 1 : 1 / Math.pow(2 * n, 2 / n), Kh = Math.sqrt(1 + h), Ki = .644 + .148 * n;
    const Km = 1 / (2 * Math.PI) * (Math.log(D * D / (16 * h * d) + (D + 2 * h) ** 2 / (8 * D * d) - h / (4 * d)) + Kii / Kh * Math.log(8 / (Math.PI * (2 * n - 1))));
    const Ks = 1 / Math.PI * (1 / (2 * h) + 1 / (D + h) + (1 - Math.pow(.5, n - 2)) / D);
    const Lm = rods ? Lc + (1.55 + 1.22 * rodLength / Math.hypot(length, width)) * Lr : Lc, Ls = .75 * Lc + .85 * Lr;
    const limits = [];
    if (n > 25) limits.push('more than 25 parallel conductors'); if (h < .25 || h > 2.5) limits.push('burial depth outside 0.25 m to 2.5 m'); if (D < 2.5) limits.push('conductors closer than 2.5 m'); if (d >= .25 * h) limits.push('conductor too thick for its depth');
    return { nx, ny, spacing: D, dx: length / nx, dy: width / ny, area, conductor: Lc, rodTotal: Lr, resistance, rise: current * resistance, touch: rho * Km * Ki * current / Lm, step: rho * Ks * Ki * current / Ls, Km, Ks, Ki, n, limits };
  }
  // Rods around a rectangle, seen from above: corners first, then each extra rod halves the longest gap along the edge.
  function perimeterRods(length, width, count) {
    const corners = [[0, 0], [length, width], [length, 0], [0, width]]; if (count <= 4) return corners.slice(0, count);
    const sides = [[0, 0, length, 0], [length, 0, length, width], [length, width, 0, width], [0, width, 0, 0]].map(([a, b, c, d]) => ({ a, b, c, d, long: Math.hypot(c - a, d - b), parts: 1 }));
    for (let i = 4; i < count; i++) sides.reduce((m, x) => x.long / x.parts > m.long / m.parts + 1e-9 ? x : m).parts++;
    return corners.concat(sides.flatMap(s => Array.from({ length: s.parts - 1 }, (_, k) => { const f = (k + 1) / s.parts; return [s.a + (s.c - s.a) * f, s.b + (s.d - s.b) * f]; })));
  }
  // The widest spacing (half-metre steps) that brings touch and step voltage under the limits, if any does.
  function spacingThatWorks(g, limit) {
    for (let s = Math.floor(Math.min(g.spacing, g.length, g.width) * 2) / 2; s >= 2.5; s -= .5) { const r = grid({ ...g, spacing: s }); if (r.touch <= limit.touch && r.step <= limit.step) return { spacing: s, conductor: r.conductor }; }
    return null;
  }
  // Copper heated by a fault with no time to cool: IEEE 80 equation with commercial hard-drawn copper constants.
  const JOINTS = { weld: 1084, braze: 450, bolt: 250 };
  function faultConductor(kiloamps, time, joint, ambient = 40) {
    need(kiloamps, 'Fault current'); need(time, 'Fault clearing time'); const tm = JOINTS[joint]; if (!tm) throw new Error('Choose the type of joint.');
    const mm2 = kiloamps * Math.sqrt(time * .00381 * 1.78 * 1e4 / 3.42 / Math.log((242 + tm) / (242 + ambient)));
    return { mm2, size: SIZES.find(s => s.mm2 >= mm2) || null };
  }

  /* ---- fence: Rule 36-312 ---- */
  function fence({ length, width, gates, interval, strands }) {
    need(length, 'Fence length'); need(width, 'Fence width'); need(interval, 'Bond spacing'); whole(strands, 'Barbed wire strands', 0);
    const sides = [length, width, length, width].map((long, i) => ({ long, gates: gates.filter(g => g.side === i) })), points = []; let between = 0, widest = 0;
    sides.forEach((s, side) => {
      points.push({ side, at: 0, kind: 'corner' });
      const open = s.gates.reduce((a, g) => a + need(g.width, 'Gate width'), 0); if (open >= s.long) throw new Error('The gates are wider than that side of the fence.');
      const gap = (s.long - open) / (s.gates.length + 1); let at = 0;
      const run = () => { const runs = parts(gap, interval); widest = Math.max(widest, gap / runs); for (let k = 1; k < runs; k++) { points.push({ side, at: at + gap * k / runs, kind: 'post' }); between++; } at += gap; };
      s.gates.forEach(g => { run(); points.push({ side, at, kind: 'gate' }); points.push({ side, at: at + g.width, kind: 'gate' }); at += g.width; }); run();
    });
    const leaves = gates.reduce((a, g) => a + (g.leaves === 2 ? 2 : 1), 0), reach = side => Math.max(0, ...gates.filter(g => g.side === side && g.outward).map(g => g.width / (g.leaves === 2 ? 2 : 1)));
    // The electrode must reach 1 m past the fence, and 1 m past any gate that swings out.
    return { points, corners: 4, gatePosts: gates.length * 2, between, taps: points.length, widest, braids: leaves, past: [0, 1, 2, 3].map(side => 1 + reach(side)), joints: 4 + strands, perimeter: 2 * (length + width) };
  }

  /* ---- yard equipment: Rule 36-308 ---- */
  const EQUIPMENT = [
    { id: 'tank', name: 'Transformer, breaker or switchgear', min: '2/0', connect: 'the tank or frame' },
    { id: 'column', name: 'Steel structure', min: '2/0', connect: 'every column', each: 'Columns' },
    { id: 'arrester', name: 'Lightning arrester', min: '2/0', connect: 'the arrester ground end, as short and straight as possible' },
    { id: 'switchbase', name: 'Gang-operated switch base', min: '2/0', connect: 'the metal base. For the handle, choose Switch handle and mat' },
    { id: 'cable', name: 'Cable sheath, pothead or raceway', min: '4', connect: 'sheaths, armour, shields, potheads and raceways' },
    { id: 'meter', name: 'Meter or relay case', min: '10', connect: 'cases mounted on insulated panels' },
    { id: 'building', name: 'Station building metal', min: '2/0', connect: 'the metal frame and siding, at least two places', around: 'Distance around the building', least: 2 },
    { id: 'water', name: 'Metal water main', min: '2/0', connect: 'the pipe, all along the grid area', along: 'Length of main in the grid area' }
  ];
  function equipment(id, run, count) {
    const item = EQUIPMENT.find(e => e.id === id); if (!item) throw new Error('Choose the equipment.');
    const places = item.each ? whole(count, item.each, 1) : item.around ? Math.max(item.least, parts(need(run, item.around), 12)) : item.along ? parts(need(run, item.along), 12) + 1 : 1;
    return { item, places };
  }

  const api = { SLACK, SIZES, size, atLeast, bondingBasis, groundingMinimum, rodResistance, secondaryAmps, tolerable, grid, perimeterRods, spacingThatWorks, faultConductor, JOINTS, fence, EQUIPMENT, equipment };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBGroundingMath = api;
})(typeof window === 'object' ? window : globalThis);
