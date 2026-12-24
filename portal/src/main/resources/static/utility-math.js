/* Powerline and utility calculation engine. SI units throughout; the page converts for display.
   Arithmetic for planning and training. It does not approve a pole, lift, connection or supply. */
(function (root) {
  'use strict';
  const G = 9.80665;
  function num(value, name, test, rule) {
    if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value))) throw new Error('Enter ' + name + '.');
    const n = Number(value);
    if (!test(n)) throw new Error(name[0].toUpperCase() + name.slice(1) + ' ' + rule + '.');
    return n;
  }
  const positive = (v, name) => num(v, name, n => n > 0, 'must be greater than zero');
  const zeroUp = (v, name) => num(v, name, n => n >= 0, 'cannot be negative');
  const within = (v, name, lo, hi) => num(v, name, n => n >= lo && n <= hi, 'must be from ' + lo + ' to ' + hi);
  const count = (v, name) => num(v, name, n => Number.isInteger(n) && n > 0, 'must be a whole number of at least 1');
  const optional = v => v === null || v === undefined || String(v).trim() === '';
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

  /* ---- conductor weight ---- */
  function supportedWeight({ massKgM, spanA, spanB, conductors = 1 }) {
    const m = positive(massKgM, 'conductor weight'), a = zeroUp(spanA, 'span A'), b = zeroUp(spanB, 'span B'), n = count(conductors, 'number of conductors');
    const share = a / 2 + b / 2;
    if (share <= 0) throw new Error('Enter at least one span longer than zero.');
    const each = m * share * G;
    return { shareM: share, eachN: each, totalN: each * n, massEachKg: m * share, massTotalKg: m * share * n };
  }
  function hoist(loadN, riggingN, ratedN) {
    const load = positive(loadN, 'load') + zeroUp(riggingN, 'rigging weight');
    const rated = positive(ratedN, 'rated capacity');
    return { loadN: load, percent: load / rated * 100, within: load <= rated };
  }
  // Positions are signed distances from the pole centre, one conductor each.
  function crossarm(weightN, positionsM) {
    const w = positive(weightN, 'weight per conductor');
    if (!Array.isArray(positionsM) || !positionsM.length || positionsM.some(x => !Number.isFinite(x))) throw new Error('Enter conductor positions on the crossarm.');
    const left = positionsM.filter(x => x < 0).reduce((s, x) => s - x * w, 0), right = positionsM.filter(x => x > 0).reduce((s, x) => s + x * w, 0);
    return { leftNm: left, rightNm: right, unbalancedNm: Math.abs(left - right), verticalN: w * positionsM.length };
  }

  /* ---- sag and tension, level spans ---- */
  // Radial ice and transverse wind act on the conductor; ice density 900 kg/m3 (glaze) unless stated.
  function loadedWeight({ massKgM, diameterM = 0, iceM = 0, windPa = 0, iceDensity = 900 }) {
    const bare = positive(massKgM, 'conductor weight') * G, t = zeroUp(iceM, 'ice thickness'), p = zeroUp(windPa, 'wind pressure');
    const d = t || p ? positive(diameterM, 'conductor diameter') : 0;
    const ice = Math.PI * t * (d + t) * positive(iceDensity, 'ice density') * G, wind = p * (d + 2 * t);
    return { bareN: bare, iceN: ice, windN: wind, verticalN: bare + ice, resultantN: Math.hypot(bare + ice, wind), swingDeg: deg(Math.atan2(wind, bare + ice)) };
  }
  function parabola(wNm, span, sag) {
    const w = positive(wNm, 'conductor load'), L = positive(span, 'span length'), D = positive(sag, 'sag');
    const h = w * L * L / (8 * D);
    return { horizontalN: h, verticalN: w * L / 2, supportN: Math.hypot(h, w * L / 2), lengthM: L + 8 * D * D / (3 * L) };
  }
  // c(cosh(L/2c)-1)=D solved with u=L/2c: (cosh u - 1)/u = 2D/L rises steadily with u, so bisection is safe.
  function catenary(wNm, span, sag) {
    const w = positive(wNm, 'conductor load'), L = positive(span, 'span length'), D = positive(sag, 'sag');
    if (D > L) throw new Error('Sag is longer than the span. Check the measurements.');
    const goal = 2 * D / L, f = u => 2 * Math.sinh(u / 2) ** 2 / u;
    let lo = 0, hi = 1;
    while (f(hi) < goal) hi *= 2;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(mid) < goal) lo = mid; else hi = mid; }
    const u = (lo + hi) / 2, c = L / (2 * u), h = w * c;
    return { horizontalN: h, verticalN: w * c * Math.sinh(u), supportN: h + w * D, lengthM: 2 * c * Math.sinh(u), endAngleDeg: deg(Math.atan(Math.sinh(u))) };
  }
  function rulingSpan(spans) {
    if (!Array.isArray(spans) || !spans.length) throw new Error('Enter the span lengths.');
    const s = spans.map(x => positive(x, 'span length'));
    return Math.sqrt(s.reduce((t, x) => t + x ** 3, 0) / s.reduce((t, x) => t + x, 0));
  }
  // Change of state for a level dead-ended span (parabolic, elastic, no creep):
  // H2^2 [H2 - H1 + EA w1^2 L^2/(24 H1^2) + EA a (t2 - t1)] = EA w2^2 L^2 / 24
  function changeOfState({ h1N, w1Nm, w2Nm, spanM, areaM2, modulusPa, alphaPerC, t1C, t2C }) {
    const h1 = positive(h1N, 'starting tension'), w1 = positive(w1Nm, 'starting conductor load'), w2 = positive(w2Nm, 'final conductor load'), L = positive(spanM, 'span length');
    const ea = positive(areaM2, 'conductor area') * positive(modulusPa, 'elastic modulus'), a = zeroUp(alphaPerC, 'expansion coefficient');
    const t1 = within(t1C, 'starting temperature', -60, 250), t2 = within(t2C, 'final temperature', -60, 250);
    const k = -h1 + ea * (w1 * L) ** 2 / (24 * h1 * h1) + ea * a * (t2 - t1), q = ea * (w2 * L) ** 2 / 24;
    let lo = 0, hi = Math.max(1, Math.abs(k)) + Math.cbrt(q);
    for (let i = 0; i < 300; i++) { const mid = (lo + hi) / 2; if (mid * mid * (mid + k) < q) lo = mid; else hi = mid; }
    const h = (lo + hi) / 2;
    return { horizontalN: h, sagM: w2 * L * L / (8 * h) };
  }

  /* ---- angle pole, dead end and guy ---- */
  function poleForces({ tensionN, conductors = 1, angleDeg = 0, deadEnd = false, windNm = 0, spanA = 0, spanB = 0 }) {
    const t = positive(tensionN, 'conductor tension'), n = count(conductors, 'number of conductors'), wind = zeroUp(windNm, 'wind load') * (zeroUp(spanA, 'span A') + (deadEnd ? 0 : zeroUp(spanB, 'span B'))) / 2;
    if (deadEnd) return { lineN: t * n, windN: wind * n, totalN: Math.hypot(t * n, wind * n) };
    const angle = within(angleDeg, 'line angle', 0, 180), line = 2 * t * Math.sin(rad(angle / 2)) * n, w = wind * Math.cos(rad(angle / 2)) * n;
    return { lineN: line, windN: w, totalN: line + w };
  }
  // The pole is treated as pinned at the ground, so the guy carries the whole pull.
  function guy({ pullN, pullHeightM, guyHeightM, leadM, strengthN, factor }) {
    const f = zeroUp(pullN, 'horizontal pull'), hp = positive(pullHeightM, 'conductor height'), hg = positive(guyHeightM, 'guy attachment height'), lead = positive(leadM, 'anchor lead');
    const horizontal = f * hp / hg, length = Math.hypot(hg, lead), tension = horizontal * length / lead;
    const out = { horizontalN: horizontal, tensionN: tension, downN: horizontal * hg / lead, lengthM: length, angleDeg: deg(Math.atan2(hg, lead)), groundMomentNm: f * hp };
    if (!optional(strengthN)) {
      const k = num(factor, 'design factor', n => n >= 1, 'must be 1 or more'), allowed = positive(strengthN, 'guy or anchor strength') / k;
      Object.assign(out, { allowedN: allowed, percent: tension / allowed * 100, within: tension <= allowed });
    }
    return out;
  }

  /* ---- transformer taps: taps on the primary winding ---- */
  function taps({ ratedPrimary, ratedSecondary, actualPrimary, measuredSecondary, presentTap, tapPercents, desired }) {
    const vp = positive(ratedPrimary, 'rated primary voltage'), vs = positive(ratedSecondary, 'rated secondary voltage'), want = positive(desired, 'desired secondary voltage');
    if (!Array.isArray(tapPercents) || !tapPercents.length || tapPercents.some(p => !Number.isFinite(p) || p <= -50 || p >= 50)) throw new Error('Enter tap positions between -50 and 50 percent.');
    if (new Set(tapPercents).size !== tapPercents.length) throw new Error('Each tap position must be different.');
    const known = !optional(measuredSecondary), supply = !optional(actualPrimary);
    if (!known && !supply) throw new Error('Enter the measured secondary voltage or the actual primary voltage.');
    const list = [...tapPercents].sort((a, b) => b - a), tapV = p => vp * (1 + p / 100);
    if (known && !list.includes(presentTap)) throw new Error('Select the tap in use now.');
    const measured = known ? positive(measuredSecondary, 'measured secondary voltage') : null, primary = supply ? positive(actualPrimary, 'actual primary voltage') : null;
    // A measurement already includes the drop inside the transformer, so it is the better starting point.
    const rows = list.map(p => {
      const out = known ? measured * tapV(presentTap) / tapV(p) : primary * vs / tapV(p);
      return { percent: p, tapVolts: tapV(p), secondary: out, error: out - want, supplyPercent: primary === null ? null : primary / tapV(p) * 100 };
    });
    const best = rows.reduce((a, b) => Math.abs(b.error) < Math.abs(a.error) - 1e-9 ? b : a);
    const from = list.indexOf(presentTap), noLoad = supply && known ? primary * vs / tapV(presentTap) : null;
    return { rows, best, steps: from < 0 ? null : list.indexOf(best.percent) - from, ratioNow: known ? tapV(presentTap) / vs : null, ratioNeeded: known ? tapV(presentTap) / vs * measured / want : primary / want, basis: known ? 'measured' : 'ratio', noLoad, dropPercent: noLoad === null ? null : (noLoad - measured) / noLoad * 100 };
  }

  /* ---- winding network: every coil is a fixed voltage between two terminals ---- */
  const phasor = (size, angle) => [size * Math.cos(rad(angle)), size * Math.sin(rad(angle))];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], size = a => Math.hypot(a[0], a[1]), angleOf = a => deg(Math.atan2(a[1], a[0]));
  function network(coils, jumpers) {
    const parent = new Map(), offset = new Map(), faults = [], loops = [];
    const touch = n => { if (!parent.has(n)) { parent.set(n, n); offset.set(n, [0, 0]); } };
    const find = n => { touch(n); let v = [0, 0]; while (parent.get(n) !== n) { v = add(v, offset.get(n)); n = parent.get(n); } return [n, v]; };
    const scale = Math.max(...coils.map(c => size(c.volts)));
    // volts = V(a) - V(b)
    const join = (a, b, volts, item) => {
      const [ra, va] = find(a), [rb, vb] = find(b);
      if (ra !== rb) { parent.set(ra, rb); offset.set(ra, sub(add(volts, vb), va)); return; }
      const gap = size(sub(sub(va, vb), volts));
      if (gap > scale * 1e-6) faults.push({ ...item, volts: gap }); else loops.push(item);
    };
    coils.forEach(c => join(c.a, c.b, c.volts, { coil: c.name }));
    jumpers.forEach(([a, b]) => join(a, b, [0, 0], { a, b }));
    return { faults, loops, between(a, b) { const [ra, va] = find(a), [rb, vb] = find(b); return ra === rb ? sub(va, vb) : null; } };
  }
  // Four-bushing secondary: coils X1-X2 and X3-X4, odd terminals the same polarity.
  function singlePhase({ coilVolts, kva, jumpers }) {
    const v = positive(coilVolts, 'secondary coil voltage'), s = positive(kva, 'transformer kVA'), T = ['X1', 'X2', 'X3', 'X4'];
    const pairs = (jumpers || []).map(j => [...j].sort());
    if (pairs.some(([a, b]) => a === b || !T.includes(a) || !T.includes(b))) throw new Error('Connect two different secondary terminals.');
    const net = network([{ name: 'X1-X2', a: 'X1', b: 'X2', volts: [v, 0] }, { name: 'X3-X4', a: 'X3', b: 'X4', volts: [v, 0] }], pairs);
    const readings = []; for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) { const r = net.between(T[i], T[k]); readings.push({ a: T[i], b: T[k], volts: r === null ? null : Math.abs(r[0]) }); }
    const has = (a, b) => pairs.some(p => p[0] === a && p[1] === b);
    let kind = 'custom', output = null, amps = null;
    if (net.faults.length) kind = 'short';
    else if (!pairs.length) kind = 'open';
    else if (pairs.length === 1 && has('X2', 'X3')) { kind = 'series'; output = 2 * v; amps = s * 1000 / (2 * v); }
    else if (pairs.length === 1 && has('X1', 'X4')) { kind = 'series-reversed-order'; output = 2 * v; amps = s * 1000 / (2 * v); }
    else if (pairs.length === 1 && (has('X1', 'X3') || has('X2', 'X4'))) kind = 'opposed';
    else if (pairs.length === 2 && has('X1', 'X3') && has('X2', 'X4')) { kind = 'parallel'; output = v; amps = s * 1000 / v; }
    return { kind, readings, faults: net.faults, output, amps, coilAmps: s * 500 / v };
  }
  // H1 joined to the secondary bushing beside it, meter across the other two.
  function polarityTest(testVolts, ratio) {
    const v = positive(testVolts, 'test voltage'), x = v / positive(ratio, 'turns ratio');
    return { secondary: x, subtractive: Math.abs(v - x), additive: v + x };
  }
  // Line-to-line primary supply, three single-phase units (two for open delta). Unit C can be reversed to show the fault.
  function bank({ connection, lineVolts, coilPrimary, coilSecondary, kvaEach, reversed = false }) {
    const C = { 'delta-delta': 1, 'delta-wye': 1, 'wye-delta': 1, 'wye-wye': 1, 'open-delta': 1 };
    if (!C[connection]) throw new Error('Select a bank connection.');
    const vl = positive(lineVolts, 'primary line voltage'), a = positive(coilPrimary, 'primary coil rating') / positive(coilSecondary, 'secondary coil rating'), s = positive(kvaEach, 'kVA of each unit');
    const [pri, sec] = connection === 'open-delta' ? ['delta', 'delta'] : connection.split('-'), units = connection === 'open-delta' ? 2 : 3;
    const N = [phasor(vl / Math.sqrt(3), 0), phasor(vl / Math.sqrt(3), -120), phasor(vl / Math.sqrt(3), 120)];
    // Delta-wye uses coils A-C, B-A, C-B so the low side lags by 30 degrees; the others follow A-B, B-C, C-A.
    const lead = [0, 1, 2], tail = sec === 'wye' && pri === 'delta' ? [2, 0, 1] : [1, 2, 0], L = ['a', 'b', 'c'];
    const volts = lead.map(i => { const p = pri === 'delta' ? sub(N[lead[i]], N[tail[i]]) : N[i], v = [p[0] / a, p[1] / a]; return reversed && i === units - 1 ? [-v[0], -v[1]] : v; }).slice(0, units);
    const coils = volts.map((v, i) => ({ name: 'Unit ' + 'ABC'[i], a: L[i], b: sec === 'delta' ? L[tail[i]] : 'n', volts: v }));
    const wiring = coils.map((c, i) => { const flip = reversed && i === units - 1; return { name: c.name, h1: 'ABC'[lead[i]], h2: pri === 'delta' ? 'ABC'[tail[i]] : 'N', x1: flip ? c.b : c.a, x2: flip ? c.a : c.b }; });
    const closing = sec === 'delta' && units === 3 ? size(volts.reduce(add, [0, 0])) : null;
    const net = network(coils, []), line = {};
    for (const [p, q] of [['a', 'b'], ['b', 'c'], ['c', 'a']]) line[p + q] = net.between(p, q);
    const coilApplied = pri === 'delta' ? vl : vl / Math.sqrt(3), vab = sub(N[0], N[1]);
    let shift = angleOf(line.ab) - angleOf(vab); shift = ((shift + 540) % 360) - 180; if (Math.abs(shift) < 1e-9) shift = 0;
    const capacity = units === 3 ? 3 * s : Math.sqrt(3) * s, values = Object.values(line).map(size), balanced = Math.max(...values) - Math.min(...values) < 1e-6 * Math.max(...values);
    const secondaryLine = balanced ? values[0] : null, fault = closing !== null && closing > 1e-6 * vl / a;
    return { units, wiring, volts, line, closing, fault, balanced, shiftDeg: shift, coilApplied, coilPercent: coilApplied / coilPrimary * 100, secondaryLine, neutralVolts: sec === 'wye' ? size(volts[0]) : null, capacityKva: capacity, secondaryAmps: balanced && !fault ? capacity * 1000 / (Math.sqrt(3) * secondaryLine) : null };
  }
  // Common per-unit base. Impedance angles are taken as equal, so shares add arithmetically.
  function parallel(units, { samePolarity, samePhaseShift, sameSequence, loadKva }) {
    if (!Array.isArray(units) || units.length < 2) throw new Error('Enter at least two transformers.');
    const u = units.map((x, i) => ({ kva: positive(x.kva, 'kVA of transformer ' + (i + 1)), z: positive(x.z, 'impedance of transformer ' + (i + 1)), primary: positive(x.primary, 'primary voltage of transformer ' + (i + 1)), secondary: positive(x.secondary, 'secondary voltage of transformer ' + (i + 1)) }));
    const strength = u.map(x => x.kva / x.z), sum = strength.reduce((a, b) => a + b, 0), share = strength.map(x => x / sum);
    const usable = Math.min(...u.map((x, i) => x.kva / share[i])), total = u.reduce((t, x) => t + x.kva, 0), stops = [];
    const ratios = u.map(x => x.primary / x.secondary), ratioGap = (Math.max(...ratios) - Math.min(...ratios)) / Math.min(...ratios) * 100;
    if (!samePolarity) stops.push('Polarity is not confirmed the same.');
    if (!samePhaseShift) stops.push('Phase shift is not confirmed the same.');
    if (!sameSequence) stops.push('Phase sequence is not confirmed the same.');
    if (Math.max(...u.map(x => x.primary)) / Math.min(...u.map(x => x.primary)) - 1 > 1e-9) stops.push('Primary voltages are different.');
    // No-load circulating current between the best and worst ratio, as a percent of the smaller unit's rating.
    let circulating = 0;
    if (ratioGap > 1e-9) for (let i = 0; i < u.length; i++) for (let k = i + 1; k < u.length; k++) {
      const gap = Math.abs(1 / ratios[i] - 1 / ratios[k]) / ((1 / ratios[i] + 1 / ratios[k]) / 2) * 100, base = Math.min(u[i].kva, u[k].kva);
      circulating = Math.max(circulating, gap / (u[i].z * base / u[i].kva + u[k].z * base / u[k].kva) * 100);
    }
    const load = optional(loadKva) ? null : zeroUp(loadKva, 'load');
    return { share, usableKva: usable, totalKva: total, ratioGapPercent: ratioGap, circulatingPercent: circulating, stops, loads: load === null ? null : u.map((x, i) => ({ kva: load * share[i], percent: load * share[i] / x.kva * 100 })) };
  }

  /* ---- service voltage ---- */
  // phases 1 is a 120/240 V service loaded line to line. ln is null where the system is entered as three-wire.
  const SERVICE_LEVELS = Object.freeze([
    [240, 120, 1, '120/240 V'], [208, 120, 3, '120/208 V'], [600, 347, 3, '347/600 V'], [2400, null, 3], [4160, null, 3], [4800, null, 3], [7200, null, 3], [8320, null, 3], [12470, null, 3], [13800, null, 3], [22000, null, 3], [24900, null, 3], [27600, null, 3], [34500, null, 3], [44000, null, 3]
  ].map(([ll, ln, phases, name]) => Object.freeze({ ll, ln: ln || ll / Math.sqrt(3), phases, name: name || ll / 1000 + ' kV' })));
  const loadAmps = (kva, ll, phases) => positive(kva, 'load') * 1000 / ((phases === 1 ? 1 : Math.sqrt(3)) * positive(ll, 'voltage'));
  function serviceVoltage(input) {
    const kw = positive(input.kw, 'load in kW'), pf = num(input.pf, 'power factor', n => n > 0 && n <= 1, 'must be more than 0 and no more than 1'), growth = zeroUp(input.growthPercent ?? 0, 'load growth');
    const kva = kw / pf * (1 + growth / 100), km = zeroUp(input.lengthKm, 'feeder length'), r = zeroUp(input.r, 'conductor resistance'), x = zeroUp(input.x, 'conductor reactance');
    const ampacity = positive(input.ampacity, 'feeder ampacity'), limit = positive(input.dropLimit, 'voltage drop limit'), z = r * pf + x * Math.sqrt(1 - pf * pf);
    const existing = optional(input.existingLL) ? null : positive(input.existingLL, 'existing feeder voltage'), used = optional(input.existingAmps) ? 0 : zeroUp(input.existingAmps, 'existing feeder load');
    const levels = [...(input.levels || SERVICE_LEVELS)].sort((a, b) => a.ll - b.ll), motor = optional(input.motorKva) ? null : positive(input.motorKva, 'motor starting kVA'), fault = optional(input.faultMva) ? null : positive(input.faultMva, 'fault level');
    const rows = levels.map(l => {
      const amps = loadAmps(kva, l.ll, l.phases), shared = existing !== null && l.ll === existing, total = amps + (shared ? used : 0);
      const drop = (l.phases === 1 ? 2 : Math.sqrt(3)) * amps * z * km / l.ll * 100, capacity = (l.phases === 1 ? 1 : Math.sqrt(3)) * l.ll * ampacity / 1000;
      return { ...l, amps, shared, totalAmps: total, loadingPercent: total / ampacity * 100, dropPercent: drop, capacityKva: capacity, spareKva: capacity * (1 - total / ampacity), thermalOk: total <= ampacity, dropOk: drop <= limit, ok: total <= ampacity && drop <= limit };
    });
    const lowest = rows.find(row => row.ok) || null, present = rows.find(row => row.shared) || null, flags = [];
    if (existing !== null && !present) throw new Error('The existing feeder voltage is not in the list.');
    if (present && !present.ok) {
      const alone = present.amps <= ampacity && present.dropOk;
      flags.push(alone ? 'dedicated-feeder' : 'higher-voltage');
    }
    let station = null;
    if (!optional(input.stationMva)) {
      const cap = positive(input.stationMva, 'substation capacity'), load = zeroUp(input.stationLoadMva, 'substation load');
      station = { spareMva: cap - load, ok: kva / 1000 <= cap - load }; if (!station.ok) flags.push('substation');
    }
    if (!lowest) flags.push('none-fit');
    // Stiff-source estimate at the point where the fault level was given.
    const dip = motor !== null && fault !== null ? motor / (motor + fault * 1000) * 100 : null;
    return { kva, rows, lowest, present, station, flags, motorDipPercent: dip };
  }

  /* Reference conductor weights. kgM and lbFt are the supplied training values and are kept separate because
     they are rounded and do not always describe the same conductor. See docs/UTILITY_DISTRIBUTION_ROADMAP.md. */
  const CONDUCTORS = Object.freeze([
    { id: 'acsr-1/0', name: '1/0 ACSR', kgM: .217, lbFt: .145, status: 'weight-matched', diameterMm: 10.11, strengthLb: 4380, note: 'Matches Southwire Raven 6/1. Confirm the code word on the reel.' },
    { id: 'acsr-3/0', name: '3/0 ACSR', kgM: .345, lbFt: .230, status: 'weight-matched', diameterMm: 12.75, strengthLb: 6620, note: 'Matches Southwire Pigeon 6/1. Confirm the code word on the reel.' },
    { id: 'al-336', name: '336 kcmil aluminum', kgM: .470, lbFt: .315, status: 'unverified', note: 'Training value. Confirm the stranding and weight with the manufacturer.' },
    { id: 'al-556', name: '556 kcmil aluminum', kgM: .787, lbFt: .519, status: 'conflict', note: 'The metric and imperial training values differ by about 2%. Confirm with the manufacturer.' },
    { id: 'cu-1/0', name: '1/0 copper', kgM: .479, lbFt: .320, status: 'unverified', note: 'Training value. Published 7-strand 1/0 is about 0.326 lb/ft. Confirm the stranding.' },
    { id: 'cu-4/0', name: '4/0 copper', kgM: .972, lbFt: .640, status: 'conflict', note: '0.972 kg/m is stranded 4/0. 0.640 lb/ft is solid 4/0. Stranded is 0.653 lb/ft.' }
  ].map(Object.freeze));

  const api = { G, supportedWeight, hoist, crossarm, loadedWeight, parabola, catenary, rulingSpan, changeOfState, poleForces, guy, taps, network, singlePhase, polarityTest, bank, parallel, loadAmps, serviceVoltage, SERVICE_LEVELS, CONDUCTORS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBUtilityMath = api;
})(typeof window !== 'undefined' ? window : globalThis);
