/* Which fuse class or breaker type suits a size that is already worked out. No sizing is done here.
   Class limits come from manufacturers' published tables. Sources and open points: docs/FUSE_BREAKER_TYPE.md */
(function (root, build) { const api = build(); if (typeof module === 'object' && module.exports) module.exports = api; root.EWBFuseMath = api; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  // system: highest volts between conductors, volts to ground, and whether a slash-marked breaker can be used.
  const SYSTEMS = [
    { id: '120', name: '120 V', line: 120, ground: 120 },
    { id: '120/240', name: '120/240 V', line: 240, ground: 120, slash: '120/240 V' },
    { id: '120/208', name: '120/208 V', line: 208, ground: 120, slash: '208Y/120 V' },
    { id: '240', name: '240 V, no neutral', line: 240, ground: 240 },
    { id: '480', name: '480 V', line: 480, ground: 480 },
    { id: '347/600', name: '347/600 V', line: 600, ground: 347, slash: '600Y/347 V' },
    { id: '600', name: '600 V, no neutral', line: 600, ground: 600 }
  ];
  const CASES = [30, 60, 100, 200, 400, 600];
  // Overall length and body diameter in inches, by case size.
  const R600 = { 30: [5, .81], 60: [5.5, 1.06], 100: [7.88, 1.31], 200: [9.63, 1.81], 400: [11.63, 2.56], 600: [13.38, 3.13] };
  const R250 = { 30: [2, .56], 60: [3, .81], 100: [5.88, 1.06], 200: [7.13, 1.56], 400: [8.63, 2.06], 600: [10.38, 2.56] };
  const T300 = { 30: [.88, .41], 60: [.88, .56], 100: [2.16, .81], 200: [2.44, 1.06], 400: [2.75, 1.33], 600: [3.06, 1.62], 800: [3.38, 2.08], 1200: [4, 2.52] };
  const T600 = { 30: [1.5, .57], 60: [1.57, .81], 100: [2.95, .82], 200: [3.26, 1.07], 400: [3.62, 1.62], 600: [3.98, 2.06], 800: [4.33, 2.5] };
  const L600 = { 800: [8.63, 2.5], 1200: [10.75, 2.5], 1600: [10.75, 3], 2000: [10.75, 3.5], 2500: [10.75, 4.5], 3000: [10.75, 5], 4000: [10.75, 5.75], 5000: [10.75, 6.25], 6000: [10.75, 7.13] };
  const old = { body: { 250: R250, 600: R600 } };
  // volts: [volts, smallest A, largest A]. ka: interrupting rating. speeds: td time-delay, fast. full: false means short circuit only.
  const CLASSES = [
    { id: 'J', name: 'Class J', csa: 'HRCI-J', volts: [[600, 0, 600]], ka: 200, speeds: ['td', 'fast'], full: true, fits: 'Fits only a Class J holder', body: { 600: { 30: [2.25, .81], 60: [2.38, 1.06], 100: [4.63, 1.06], 200: [5.75, 1.63], 400: [7.13, 2.13], 600: [8, 2.5] } }, makes: { td: 'LPJ, JTD, AJT', fast: 'JKS, JLS, A4J' } },
    { id: 'RK1', name: 'Class RK1', csa: 'HRCI-R', volts: [[250, 0, 600], [600, 0, 600]], ka: 200, speeds: ['td', 'fast'], full: true, fits: 'Groove or notch lets it fit Class R clips', ...old, makes: { td: { 250: 'LPN-RK, A2D', 600: 'LPS-RK, LLSRK, A6D' }, fast: { 250: 'KTN-R, A2K', 600: 'KTS-R, A6K' } } },
    { id: 'RK5', name: 'Class RK5', csa: 'HRCI-R', volts: [[250, 0, 600], [600, 0, 600]], ka: 200, speeds: ['td'], full: true, fits: 'Groove or notch lets it fit Class R clips', ...old, makes: { td: { 250: 'FRN-R, TR', 600: 'FRS-R, TRS' } } },
    { id: 'CC', name: 'Class CC', csa: 'HRCI-MISC', volts: [[600, 0, 30]], ka: 200, speeds: ['td', 'fast'], full: true, fits: 'Tip on one end fits a Class CC holder', body: { 600: { 30: [1.5, .41] } }, makes: { td: 'LP-CC, ATDR', fast: 'KTK-R, ATMR' } },
    { id: 'T', name: 'Class T', csa: 'HRCI-T', volts: [[300, 0, 1200], [600, 0, 800]], ka: 200, speeds: ['fast'], full: true, fits: 'Fits only a Class T holder', body: { 300: T300, 600: T600 }, makes: { fast: { 300: 'JJN, JLLN, A3T', 600: 'JJS, JLLS, A6T' } } },
    { id: 'L', name: 'Class L', csa: 'HRCI-L', volts: [[600, 600, 6000]], ka: 200, speeds: ['td', 'fast'], full: true, fits: 'Bolts in', body: { 600: L600 }, makes: { td: 'KRP-C, KLU, KLPC', fast: 'KTU' } },
    { id: 'CF', name: 'Class CF', csa: 'HRCI-MISC', volts: [[600, 0, 400]], ka: 200, speeds: ['td'], full: true, fits: 'Finger-safe, in its own holder', body: {}, makes: { td: 'TCF' } },
    { id: 'G', name: 'Class G', csa: 'HRCI-MISC', volts: [[480, 0, 60], [600, 0, 20]], ka: 100, speeds: ['td'], full: true, fits: 'Length changes with size', body: { 480: { 30: [1.63, .41], 60: [2.25, .41] }, 600: { 30: [1.41, .41] } }, makes: { td: 'SC, SLC, AG' } },
    { id: 'C', name: 'Class C', csa: 'HRCII-C', volts: [[600, 0, 600]], ka: 200, speeds: ['td'], full: false, fits: 'Bolts in with offset tags', body: {}, makes: { td: 'CGL, FES' } },
    { id: 'K5', name: 'Class K5', csa: 'Class K', volts: [[250, 0, 600], [600, 0, 600]], ka: 50, speeds: ['fast'], full: true, fits: 'Nothing stops a weaker Class H fuse going in', ...old, makes: { fast: { 250: 'OT', 600: 'OTS' } } },
    { id: 'H', name: 'Class H', csa: 'Standard “Code” fuse', volts: [[250, 0, 600], [600, 0, 600]], ka: 10, speeds: ['fast', 'td'], full: true, fits: 'Nothing keeps other fuses out', ...old, makes: { fast: { 250: 'NRN, CRN', 600: 'NRS, CRS' }, td: { 250: 'CDN', 600: 'CDS' } } },
    { id: 'plug', name: 'Plug fuse', csa: 'Screw-in', volts: [[125, 0, 30]], ka: 10, speeds: ['td', 'fast'], full: true, fits: 'Needs a base that refuses a bigger fuse', body: {}, makes: {} }
  ];
  const byId = id => CLASSES.find(c => c.id === id);
  // Best first. A class that is not listed can still pass; it goes after these.
  const ORDER = {
    general: ['J', 'L', 'T', 'RK1', 'RK5', 'CC', 'CF'], service: ['J', 'L', 'T', 'RK1', 'RK5', 'CF'],
    motor: ['J', 'L', 'RK1', 'RK5', 'CC', 'CF', 'C'], transformer: ['J', 'L', 'RK1', 'RK5', 'CC', 'CF'],
    heat: ['RK5', 'J', 'L', 'RK1', 'CF', 'CC'], drive: ['J', 'L', 'T', 'RK1', 'CC'],
    cooling: ['J', 'L', 'RK1', 'RK5', 'CC', 'CF'], feeder: ['J', 'L', 'RK1', 'RK5', 'CF']
  };
  const HOLDERS = [['new', 'New equipment', null], ['old', 'Plain clips (no pin or notch)', ['RK1', 'RK5', 'K5', 'H']], ['R', 'Class R clips', ['RK1', 'RK5']], ['J', 'Class J', ['J']], ['CC', 'Class CC', ['CC']], ['T', 'Class T', ['T']], ['L', 'Class L', ['L']], ['G', 'Class G', ['G']], ['C', 'Class C, bolt-in', ['C']], ['plug', 'Screw-in plug fuse', ['plug']]];
  const BREAKER_KA = [10, 14, 18, 22, 25, 35, 42, 50, 65, 100, 150, 200];

  function need(q) {
    if (!(q.amps > 0)) throw new Error('Enter the size in amps.');
    if (q.amps > 6000) throw new Error('This covers sizes up to 6000 A.');
    if (q.ka !== null && q.ka !== undefined && !(q.ka > 0)) throw new Error('Fault current must be more than zero. Leave it blank if you do not know it.');
    if (q.ka > 1000) throw new Error('Enter fault current in kA, not amps.');
    const system = SYSTEMS.find(s => s.id === q.system); if (!system) throw new Error('Choose the voltage.');
    return system;
  }
  // How fast the fuse has to be: 'td', 'fast', or null when either will do.
  function speedFor(q) { return q.job === 'motor' ? (q.sized === 'fast' ? 'fast' : 'td') : ['transformer', 'heat', 'cooling', 'feeder'].includes(q.job) ? 'td' : null; }

  /** One class against the circuit. status: ok, check (one fact is missing) or no. */
  function judge(c, q) {
    const s = need(q), no = [], check = [], want = speedFor(q), holder = HOLDERS.find(h => h[0] === (q.holder || 'new'));
    if (holder[2] && !holder[2].includes(c.id)) no.push('Does not fit your holder');
    const enough = c.id === 'plug' ? (s.line <= 125 || s.ground <= 150 ? c.volts : []) : c.volts.filter(v => v[0] >= s.line), row = enough.find(v => q.amps <= v[2] && q.amps > v[1]);
    if (!enough.length) no.push('Voltage too low'); else if (!row) no.push(enough.every(v => q.amps <= v[1]) ? 'Starts above ' + c.volts[0][1] + ' A' : 'Stops at ' + Math.max(...enough.map(v => v[2])) + ' A');
    if (q.ka > c.ka) no.push('Only ' + c.ka + ' kA'); else if (!(q.ka > 0) && c.ka < 100) check.push('Only if fault current is ' + c.ka + ' kA or less');
    if (want && !c.speeds.includes(want)) no.push(want === 'td' ? 'No time delay' : 'Made as time-delay only');
    if (!c.full && !(q.job === 'motor' && q.overload !== 'no')) no.push('Short circuit only');
    const speed = want || (c.speeds.includes('td') ? 'td' : 'fast'), volts = row ? row[0] : null, sizes = volts && c.body[volts] ? Object.keys(c.body[volts]).map(Number) : c.id === 'plug' ? [30] : CASES;
    const caseA = row ? sizes.find(x => q.amps <= x) ?? null : null, make = c.makes[speed];
    return { id: c.id, c, status: no.length ? 'no' : check.length ? 'check' : 'ok', why: no.length ? no : check, volts, speed, caseA, dims: volts && c.body[volts]?.[caseA] || null, makes: typeof make === 'object' ? make[volts] : make || null };
  }
  function fuses(q) {
    need(q); const order = ORDER[q.job] || ORDER.general, place = r => { const i = order.indexOf(r.id); return (r.status === 'ok' ? 0 : r.status === 'check' ? 100 : 200) + (i < 0 ? 50 : i); };
    const all = CLASSES.map((c, i) => ({ r: judge(c, q), i })).sort((a, b) => place(a.r) - place(b.r) || a.i - b.i).map(x => x.r);
    // The other classes that pass are allowed, but are recommended only when nothing on the list fits.
    const ok = all.filter(r => r.status === 'ok'), listed = ok.filter(r => order.includes(r.id));
    return { all, picks: (listed.length ? listed : ok).slice(0, 3), maybe: all.filter(r => r.status === 'check'), speed: speedFor(q) };
  }
  function breaker(q) {
    const s = need(q), known = q.ka > 0, mark = known ? BREAKER_KA.find(k => k >= q.ka) ?? null : null, inst = q.job === 'motor' && q.sized === 'inst';
    if (known && !mark) throw new Error('Above the usual breaker ratings. Look at current-limiting fuses or a tested series combination.');
    const poles = Number(q.poles); if (poles === 1 && s.ground === s.line && s.line > 120) throw new Error('With no neutral, use a two-pole or three-pole breaker.');
    if (poles === 3 && ['120', '120/240'].includes(s.id)) throw new Error('This supply is single-phase. Choose one or two poles.');
    if (poles > 1 && s.id === '120') throw new Error('A 120 V circuit uses one pole.');
    return { type: inst ? 'inst' : 'inverse', poles, mark, known, slash: s.slash || null, straight: s.line + ' V', system: s };
  }

  /* ---- Part numbers ----
     Only sizes in the maker's own lists, read December 31, 2026. A size that is not listed gives no part. Sources: docs/FUSE_BREAKER_TYPE.md */
  const UP_TO_600 = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600];
  // class, speed, volts: [before the amps, after the amps, sizes]
  const BUSSMANN = {
    J: { td: { 600: ['LPJ-', 'SP', UP_TO_600] }, fast: { 600: ['JKS-', '', UP_TO_600] } },
    RK1: { td: { 250: ['LPN-RK-', 'SP', UP_TO_600], 600: ['LPS-RK-', 'SP', UP_TO_600] }, fast: { 250: ['KTN-R-', '', UP_TO_600], 600: ['KTS-R-', '', UP_TO_600] } },
    RK5: { td: { 250: ['FRN-R-', '', UP_TO_600], 600: ['FRS-R-', '', UP_TO_600] } },
    CC: { td: { 600: ['LP-CC-', '', [15, 20, 25, 30]] }, fast: { 600: ['KTK-R-', '', [15, 20, 25, 30]] } },
    CF: { td: { 600: ['TCF', '', UP_TO_600.filter(a => a <= 400)] } },
    T: { fast: { 300: ['JJN-', '', [...UP_TO_600, 700, 800, 1000, 1200]], 600: ['JJS-', '', [...UP_TO_600, 800]] } },
    L: { td: { 600: ['KRP-C-', 'SP', [700, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000, 5000, 6000]] } }
  };
  /** The Eaton Bussmann part for one judged class, or null. r comes from judge(). */
  function fusePart(r, amps) {
    const row = r && r.status === 'ok' && BUSSMANN[r.id]?.[r.speed]?.[r.volts]; if (!row || !row[2].includes(amps)) return null;
    return { maker: 'Eaton', brand: 'Eaton Bussmann', part: row[0] + amps + row[1], name: `${r.c.name} fuse, ${r.speed === 'td' ? 'time-delay' : 'fast-acting'}`, size: `${amps} A, ${r.volts} V` };
  }
  // Plug-in panel breakers marked 120/240 V. rows: interrupting rating in kA, what goes after the number, and the sizes made with one, two and three poles.
  const A = s => s.split(' ').map(Number), PANELS = [
    { id: 'BR', name: 'Eaton BR', maker: 'Eaton', rows: [{ ka: 10, start: 'BR', end: '', sizes: ['', '15 20 25 30 35 40 50 60 70', '15 20 25 30 35 40 45 50 60 70 80 90 100 125', '15 20 25 30 35 40 45 50 60 70 80 90 100'] }, { ka: 22, start: 'BRH', end: '', sizes: ['', '15 20 25 30 35 40 45 50 60 70', '15 20 25 30 35 40 45 50 60 70 80 90 100', '15 20 25 30 35 40 45 50 60 70 80 90 100'] }] },
    { id: 'QO', name: 'Schneider QO', maker: 'Schneider Electric', rows: [{ ka: 10, start: 'QO', end: '', sizes: ['', '15 20 25 30 35 40 50 60 70', '15 20 25 30 35 40 45 50 60 70 80 90 100 110 125', '15 20 25 30 35 40 45 50 60 70 80 90 100'] }, { ka: 22, start: 'QO', end: 'VH', sizes: ['', '15 20 30 40 60', '15 20 25 30 40 50 60 70 80 90 100 110 125', '15 20 25 30 40 50 60 70 80 90 100'] }] },
    { id: 'HOM', name: 'Schneider Homeline', maker: 'Schneider Electric', rows: [{ ka: 10, start: 'HOM', end: '', sizes: ['', '15 20 25 30 40 50', '15 20 25 30 35 40 45 50 60 70 80 90 100 110 125', ''] }] },
    { id: 'Q', name: 'Siemens Q', maker: 'Siemens', rows: [[10, ''], [22, 'H'], [65, 'HH']].map(([ka, end]) => ({ ka, start: 'Q', end, sizes: ['', '15 20 25 30 40 45 50 60 70', '15 20 25 30 40 45 50 60 70 80 90 100 110 125', '15 20 25 30 40 45 50 60 70 80 90 100'] })) }
  ];
  /* The same panels' breakers with GFCI (Class A, for people), AFCI (combination type) or both. These are the ones with a neutral wire (pigtail).
     bar: the one for a panel with a plug-on neutral bar, where the maker lists it. No ka: the maker's table does not state it. */
  const PROTECT = { gfci: 'GFCI', afci: 'AFCI', dual: 'AFCI and GFCI' }, guarded = (ka, start, end, one = '', two = '', bar = null, three = '') => ({ ka, start, end, sizes: ['', one, two, three], bar });
  const PROTECTED = {
    BR: {
      gfci: [guarded(10, 'BRN', 'GFC', '15 20 25 30', '', ['BRP', 'GFC', '15 20']), guarded(10, 'BRN', 'GF', '', '15 20 25 30 40 50 60'), guarded(22, 'BRHN', 'GF', '15 20 25 30'), guarded(22, 'GFTCBH', '', '', '15 20 25 30')],
      afci: [guarded(10, 'BRN', 'AFC', '15 20', '', ['BRP', 'AFC', '15 20']), guarded(10, 'BRL', 'CAF', '', '15 20'), guarded(22, 'BRHN', 'AF', '15 20')], dual: [guarded(10, 'BRN', 'DFC', '15 20', '', ['BRP', 'DFC', '15 20'])]
    },
    QO: {
      gfci: [guarded(10, 'QO', 'GFI', '15 20 30', '15 20 25 30 35 40 45 50', ['QO', 'PGFI', '15 20'], '15 20 30 40 50'), guarded(10, 'QO', 'GF', '', '60', ['QO', 'PGF', '', '60']), guarded(22, 'QO', 'VHGFI', '15 20')],
      afci: [guarded(10, 'QO', 'CAFI', '15 20', '15 20', ['QO', 'PAF', '15 20']), guarded(22, 'QO', 'VHCAFI', '15 20', '', ['QO', 'VHPAF', '15 20'])], dual: [guarded(10, 'QO', 'DF', '15 20', '', ['QO', 'PAFGF', '15 20']), guarded(22, 'QO', 'VHDF', '20', '', ['QO', 'VHPAFGF', '20'])]
    },
    HOM: { gfci: [guarded(10, 'HOM', 'GFI', '15 20', '15 20 25 30 35 40 45 50', ['HOM', 'PGFI', '15 20'])], afci: [guarded(null, 'HOM', 'CAFI', '15 20', '15 20', ['HOM', 'PAF', '15 20'])], dual: [guarded(null, 'HOM', 'DF', '15 20', '', ['HOM', 'PAFGF', '15 20'])] },
    Q: {
      gfci: [guarded(10, 'QF', 'A', '15 20 30', '35 40 45 50 60', ['QF', 'AN', '15 20 30']), guarded(10, 'Q', 'GF', '', '15 20 25 30', ['Q', 'GFN', '', '15 20 30']), guarded(22, 'QF', 'AH', '15 20 30', '40 50 60'), guarded(22, 'Q', 'GFH', '', '15 20 30'), guarded(65, 'QF', 'AHH', '15 20 30'), guarded(65, 'Q', 'GFHH', '', '15 20 30')],
      afci: [guarded(10, 'QA', 'AFC', '15 20', '', ['QA', 'AFCN', '15 20']), guarded(10, 'Q', 'AFC', '', '15 20', ['Q', 'AFCN', '', '15 20']), guarded(22, 'QA', 'AFCH', '15 20'), guarded(22, 'Q', 'AFCH', '', '15 20'), guarded(65, 'QA', 'AFCHH', '15 20')],
      dual: [guarded(10, 'Q', 'DF', '15 20', '', ['Q', 'DFN', '15 20']), guarded(22, 'Q', 'DFH', '15 20'), guarded(65, 'Q', 'DFHH', '15 20')]
    }
  };
  /** Can a plug-in panel breaker be named at all? Only on a supply with a grounded neutral and 120 V to it, because these are marked 120/240 V. */
  const plugIn = (b, amps) => b.type === 'inverse' && ['120', '120/240', '120/208'].includes(b.system.id) && amps >= 15 && amps <= 125;
  /** The breaker for one make of panel. b comes from breaker(). protect: '', gfci, afci or dual. Gives {part} or {why}, or null when no panel is chosen. */
  function breakerPart(b, amps, ka, panel, protect = '') {
    const p = PANELS.find(x => x.id === panel); if (!p || !plugIn(b, amps)) return null;
    const kind = PROTECT[protect] || '', pole = ['', 'one', 'two', 'three'][b.poles] + '-pole', two208 = kind && b.poles === 2 && b.system.id === '120/208'; if (protect && !kind) return null;
    if (two208) return { why: `These two-pole ${kind} breakers are marked 120/240 V. On a 120/208 V supply, the maker has to confirm one.` };
    const has = (list, n = b.poles) => Boolean(list[n]) && A(list[n]).includes(amps), made = (kind ? PROTECTED[p.id][protect] : p.rows).filter(r => has(r.sizes)), row = made.find(r => !(ka > 0) || r.ka >= ka), called = kind ? kind + ' breaker' : 'plug-in breaker';
    if (!made.length) return { why: `${p.name} lists no ${pole} ${amps} A ${called}.` };
    if (!row) return { why: made.every(r => !r.ka) ? `${p.name} does not state the interrupting rating of its ${kind} breakers here, so ${ka} kA cannot be checked.` : `No ${p.name} ${pole} ${amps} A ${kind ? kind + ' ' : ''}breaker in this list is rated for ${ka} kA.` };
    const bar = row.bar && has(['', row.bar[2], row.bar[3] || '', '']) ? row.bar[0] + b.poles + amps + row.bar[1] : '', volts = !kind || b.poles === 2 ? '120/240 V' : b.poles === 3 ? '208Y/120 V' : '120 V';
    return { part: { maker: p.maker, brand: p.name.replace(/ (BR|QO|Homeline|Q)$/, ''), part: row.start + b.poles + amps + row.end, name: `${kind ? kind + ' breaker' : 'Plug-in breaker'}, ${pole}`, size: `${amps} A, ${volts}${row.ka ? ', ' + row.ka + ' kA' : ''}`, ka: row.ka, bar } };
  }
  return { PANELS, PROTECT, PROTECTED, plugIn, fusePart, breakerPart, SYSTEMS, CLASSES, HOLDERS, ORDER, BREAKER_KA, byId, judge, fuses, breaker, speedFor };
});
