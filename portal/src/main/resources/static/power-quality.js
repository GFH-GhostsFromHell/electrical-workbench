/* Helps a technician read harmonic, current and voltage measurements. One file for every app; it makes no network request.
   Screening only: limits, sources and the app's own screening values are listed in docs/POWER_QUALITY_TOOL.md. */
(function (root) {
  'use strict';
  const S3 = Math.sqrt(3), given = v => v !== null && v !== undefined, max = a => Math.max(...a), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const f = (v, d = 3) => { const a = Math.abs(v); return (a >= 1000 ? Math.round(v) : Number(v.toPrecision(d))).toLocaleString('en-CA', { maximumFractionDigits: 6 }).replace('-', '−'); };
  const pc = v => f(Math.abs(v) < .05 ? 0 : v, Math.abs(v) < 1 ? 1 : 3) + '%';

  // IEEE 519-2022 as published by others; the standard itself was not checked. Percent. Single harmonic, then total.
  const V_LIMITS = { low: [5, 8], medium: [3, 5] };
  // 120 V to 69 kV, percent of maximum demand current: [ratio below, 2-10, 11-16, 17-22, 23-34, 35-50, TDD].
  const I_LIMITS = [[20, 4, 2, 1.5, .6, .3, 5], [50, 7, 3.5, 2.5, 1, .5, 8], [100, 10, 4.5, 4, 1.5, .7, 12], [1000, 12, 5.5, 5, 2, 1, 15], [Infinity, 15, 7, 6, 2.5, 1.4, 20]];
  const ORDERS = [2, 3, 5, 7, 9, 11, 13];
  // Line-to-line or line-to-neutral volts at the service entrance: [normal low, normal high, extreme low, extreme high].
  // CAN3-C235-83 as printed by Hydro Ottawa, ECG0008 R5.
  const SYSTEMS = {
    '120-1': { name: '120 V, 1-phase', volts: 120, phases: 1, range: [110, 125, 106, 127] }, '240-1': { name: '240 V, 1-phase', volts: 240, phases: 1, range: [220, 250, 212, 254] },
    '208-1': { name: '208 V, 1-phase', volts: 208, phases: 1, range: [194, 216, 190, 220] }, '347-1': { name: '347 V, 1-phase', volts: 347, phases: 1, range: [318, 360, 306, 367] },
    '208-3': { name: '208 V, 3-phase', volts: 208, phases: 3, range: [194, 216, 190, 220] }, '480-3': { name: '480 V, 3-phase', volts: 480, phases: 3 }, '600-3': { name: '600 V, 3-phase', volts: 600, phases: 3, range: [550, 625, 530, 635] }
  };
  // Wire area in kcmil, with the same ohms per foot as the one-line drawing (75 °C planning values).
  const KCMIL = { '14 AWG': 4.11, '12 AWG': 6.53, '10 AWG': 10.38, '8 AWG': 16.51, '6 AWG': 26.24, '4 AWG': 41.74, '3 AWG': 52.62, '2 AWG': 66.36, '1 AWG': 83.69, '1/0 AWG': 105.6, '2/0 AWG': 133.1, '3/0 AWG': 167.8, '4/0 AWG': 211.6, '250 kcmil': 250, '300 kcmil': 300, '350 kcmil': 350, '400 kcmil': 400, '500 kcmil': 500, '600 kcmil': 600, '750 kcmil': 750 };
  const FT = .3048, runOhms = (feet, size, metal, sets) => Math.hypot((metal === 'aluminum' ? 21.2 : 12.9) / (KCMIL[size] * 1000), .00005) * feet / sets;

  /** Reads 1250, 1,250, 1 250 and .5. Blank is null. Anything unclear is refused rather than guessed. */
  function amount(text, name) {
    let t = String(text ?? '').trim().replace(/[\u00a0\u202f]/g, ' ').replace(/^\u2212/, '-'); if (!t) return null;
    if (/^[+-]?[1-9]\d{0,2}(?:([ ,])\d{3})(?:\1\d{3})*(?:\.\d+)?$/.test(t)) t = t.replace(/[ ,]/g, ''); else if (/^[+-]?0?,\d+$/.test(t)) t = t.replace(',', '.');
    const v = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t) ? Number(t) : NaN;
    if (!Number.isFinite(v)) throw new Error(name + ': enter one number only, such as 12.5.');
    return v;
  }
  const result = () => { const r = { level: 'ok', findings: [], tiles: [], missing: [], math: [], steps: [], bars: [] }; r.say = (level, head, text) => { r.findings.push({ level, head, text }); if (level === 'bad' || (level === 'warn' && r.level === 'ok')) r.level = level; }; return r; };
  const order = r => { const k = { bad: 0, warn: 1, note: 2 }; r.findings.sort((a, b) => k[a.level] - k[b.level]); return r; };
  const unbalance = list => { const m = mean(list); return m > 0 ? max(list.map(v => Math.abs(v - m))) / m * 100 : 0; };

  /* ---- harmonics ---- */
  function harmonics(d) {
    const r = result(), h = d.spectrum || {}, seen = ORDERS.filter(o => given(h[o])), amps = [d.a, d.b, d.c].filter(given), top = amps.length ? max(amps) : null;
    if (!given(d.thdv) && !given(d.thdi)) return { need: 'Enter the voltage THD, the current THD, or both.' };
    if (d.basis === 'R' && given(d.thdi) && d.thdi >= 100) throw new Error('Current THD: a reading in % r is always below 100.');
    const thdi = !given(d.thdi) ? null : d.basis === 'R' ? d.thdi / Math.sqrt(1 - (d.thdi / 100) ** 2) : d.thdi, [one, all] = V_LIMITS[d.level] || V_LIMITS.low, low = d.level !== 'medium';
    if (given(d.vh) && given(d.thdv) && d.vh > d.thdv * 1.02 + .05) throw new Error('Highest single voltage harmonic cannot be more than the voltage THD. Check both readings.');
    if (given(d.thdv)) {
      const lv = d.thdv > all ? 'bad' : low && d.thdv > 5 ? 'warn' : 'ok'; r.tiles.push(['Voltage THD', pc(d.thdv) + ' of ' + all + '%', lv]); r.bars.push(['Voltage THD', d.thdv, all]);
      if (lv === 'bad') r.say('bad', 'Voltage THD is over ' + all + '%', 'The voltage itself is distorted, so every load on this bus sees it. This is the strongest sign that harmonics are a real problem.');
      if (lv === 'warn') r.say('warn', 'Voltage THD is over 5%', 'It is inside the 8% utility guide, but above the 5% commonly used for sensitive equipment.');
    } else r.missing.push('voltage THD, which shows whether other loads are affected');
    if (given(d.vh)) { const over = d.vh > one; r.tiles.push(['Highest voltage harmonic', pc(d.vh) + ' of ' + one + '%', over ? 'bad' : 'ok']); if (over) r.say('bad', 'One voltage harmonic is over ' + one + '%', 'Look at which one it is on the meter. A single tall bar can mean resonance with a capacitor.'); }
    let tdd = null;
    if (thdi !== null) {
      const k = thdi / 100, base = top === null ? null : top / Math.sqrt(1 + k * k), rise = (Math.sqrt(1 + k * k) - 1) * 100;
      if (d.basis === 'R') r.math.push(`Current THD: ${pc(d.thdi)} of RMS is ${pc(thdi)} of the fundamental.`);
      if (base !== null) { r.tiles.push(['Harmonic current', f(base * k) + ' A']); r.math.push(`Fundamental = ${f(top)} A ÷ √(1 + ${f(k)}²) = ${f(base)} A. Harmonic current = ${f(base * k)} A.`); }
      r.tiles.push(['Extra RMS amps from harmonics', pc(rise)]); r.math.push(`Extra RMS current = √(1 + ${f(k)}²) − 1 = ${pc(rise)}. It is small until the THD is high.`);
      if (given(d.il) && base !== null) {
        tdd = base * k / d.il * 100; r.math.push(`TDD = ${f(base * k)} A ÷ ${f(d.il)} A maximum demand = ${pc(tdd)}.`);
        const ratio = given(d.isc) ? d.isc * 1000 / d.il : null, row = ratio === null ? null : I_LIMITS.find((q, n) => n === I_LIMITS.length - 1 || ratio < q[0]);
        if (row) {
          const over = tdd > row[6], bad = seen.filter(o => o % 2 && h[o] / 100 * base / d.il * 100 > row[o < 11 ? 1 : 2]);
          r.math.push(`Fault current ÷ demand current = ${f(ratio)}, so the TDD guide is ${row[6]}%.`); r.tiles.push(['Current TDD', pc(tdd) + ' of ' + row[6] + '%', over ? 'bad' : 'ok']); r.bars.push(['Current TDD', tdd, row[6]]);
          if (over) r.say('bad', 'Current TDD is over the ' + row[6] + '% guide', 'That guide applies where the utility connects to the building. If you measured further in, repeat the reading at the service before calling it over.');
          if (bad.length) r.say('warn', 'Over the single harmonic guide: ' + bad.map(o => nth(o)).join(', '), 'Same guide, checked one harmonic at a time. It also applies at the utility connection.');
        } else { r.tiles.push(['Current TDD', pc(tdd)]); r.bars.push(['Current TDD', tdd]); r.missing.push('available fault current, which sets the TDD guide (5% to 20%)'); }
        if (top < d.il * .5 && thdi > 20) r.say('note', 'This was read at light load', 'THD in percent looks worse at light load. Go by the TDD, and measure again when the load is up.');
      } else {
        r.bars.push(['Current THD', thdi]); r.missing.push('maximum demand current' + (base === null ? ' and measured amps' : '') + ', needed to judge the current THD fairly');
        if (thdi > 20) r.say('warn', 'Current THD is over 20%', 'This load draws distorted current. It only matters if the load is large for the supply, or if the voltage THD, neutral or transformer is suffering. At light load the percent looks worse than it is.');
      }
    } else r.missing.push('current THD');
    if (d.sys === '3w4') {
      if (given(d.neutral) && amps.length === 3 && top > 0) {
        const [a, b, c] = amps, u = Math.sqrt(Math.max(0, a * a + b * b + c * c - a * b - b * c - c * a)), extra = Math.sqrt(Math.max(0, d.neutral ** 2 - u ** 2));
        r.tiles.push(['Neutral', f(d.neutral) + ' A, ' + pc(d.neutral / top * 100) + ' of phase', d.neutral > top ? 'bad' : extra > top * .2 ? 'warn' : 'ok']); r.bars.push(['Neutral, % of phase', d.neutral / top * 100, 100]);
        r.math.push(`Neutral expected from unbalance alone = ${f(u)} A. Measured ${f(d.neutral)} A, so about ${f(extra)} A is likely 3rd, 9th and 15th harmonics. This assumes similar power factor on each phase.`);
        if (d.neutral > top) r.say('bad', 'The neutral carries more than the phases', 'Third harmonics add up in the neutral instead of cancelling, and a neutral has no breaker to protect it. Check the neutral size, lugs and temperature now.');
        else if (extra > top * .2) r.say('warn', 'The neutral carries more than unbalance explains', 'About ' + f(extra) + ' A looks like 3rd harmonics from electronics or LED drivers.');
      } else r.missing.push('all three phase amps and the neutral amps');
    }
    if (seen.length) {
      const sum = Math.sqrt(seen.reduce((s, o) => s + h[o] ** 2, 0)), big = seen.reduce((m, o) => h[o] > h[m] ? o : m, seen[0]), K = (1 + seen.reduce((s, o) => s + (h[o] / 100 * o) ** 2, 0)) / (1 + (sum / 100) ** 2);
      if (thdi !== null && sum > thdi * 1.1 + 1) throw new Error('The single harmonics add up to ' + pc(sum) + ', more than the current THD of ' + pc(thdi) + '. Check that both use the same % setting.');
      const partial = thdi !== null && sum < thdi * .9; r.spectrum = seen.map(o => [o, h[o]]);
      r.tiles.push(['K-factor' + (partial ? ', at least' : ''), f(K), given(d.krate) ? (K > d.krate ? 'warn' : 'ok') : '']); r.math.push(`K-factor = Σ(I² × h²) ÷ ΣI² = ${f(K)}, from the harmonics entered${partial ? '. They do not add up to the THD, so some are missing and the real K is higher' : ''}.`);
      if (given(d.krate) && K > d.krate) r.say('warn', 'K-factor is over the transformer’s K-' + d.krate + ' rating', 'Near full load the transformer can overheat with normal-looking amps. Check its temperature and load, and ask the maker about derating or a higher K rating.');
      if (h[big] > 0) {
        const why = { 2: 'An even harmonic is not normal. Suspect a failed diode or SCR, or a half-wave load.', 3: 'Usual sources: computers, LED drivers, and other single-phase electronics. Look at the neutral and the transformer.', 5: 'Usual sources: 3-phase drives, UPSs, chargers and other 6-pulse rectifiers.', 7: 'Usual sources: 3-phase drives, UPSs and other 6-pulse rectifiers.', 9: 'Usual source: single-phase electronics. It adds up in the neutral like the 3rd.', 11: 'Usual source: 12-pulse equipment. If the 5th and 7th are missing for no reason, suspect resonance.', 13: 'Usual source: 12-pulse equipment. If the 5th and 7th are missing for no reason, suspect resonance.' };
        r.say(big === 2 ? 'warn' : 'note', 'Strongest: ' + nth(big) + ' harmonic (' + 60 * big + ' Hz)', why[big]);
      }
      if (big !== 2 && h[2] >= 2) r.say('warn', 'There is a 2nd harmonic', 'Even harmonics are not normal. Suspect a failed diode or SCR, or a half-wave load.');
    } else r.missing.push('the single harmonics (3rd, 5th, 7th…), which point to the source');
    if (given(d.kvar)) {
      if (given(d.kva) && given(d.z)) {
        const sc = d.kva / (d.z / 100), hr = Math.sqrt(sc / d.kvar), hit = [5, 7, 11, 13].find(o => Math.abs(hr - o) <= o * .1); r.tiles.push(['Resonance near', nth(Math.round(hr)), hit ? 'warn' : 'ok']);
        r.math.push(`Resonance = √(${f(sc)} kVA fault level ÷ ${f(d.kvar)} kvar) = harmonic ${f(hr)}. The utility’s own impedance is left out, so the real value is lower.`);
        if (hit) r.say('warn', 'Capacitors may resonate near the ' + nth(hit) + ' harmonic', 'Drives and rectifiers make this harmonic, and resonance can multiply it. Repeat the reading with the capacitors off, if that is allowed.');
      } else r.missing.push('transformer kVA and %Z, needed for the capacitor check');
    }
    r.head = r.level === 'bad' ? 'Harmonics look like a problem here' : r.level === 'warn' ? 'Harmonics are worth following up' : given(d.thdv) ? 'Harmonics do not look like the problem' : 'Nothing high in what was entered';
    r.sub = r.level === 'ok' && given(d.thdv) ? 'If something still trips or runs hot, try High current or Low voltage above.' : '';
    return order(r);
  }
  const nth = o => o + (o % 100 > 10 && o % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[o % 10] || 'th');

  /* ---- high current ---- */
  function highCurrent(d) {
    const r = result(), three = d.phases !== '1', motor = d.kind === 'motor', I = (three ? [d.a, d.b, d.c] : [d.a]).filter(given), V = (three ? [d.vab, d.vbc, d.vca] : [d.vab]).filter(given);
    if (!given(d.expected) || !I.length) return { need: 'Enter the ' + (motor ? 'nameplate amps' : 'normal amps') + ' and the amps you measured.' };
    if (!(d.expected > 0)) throw new Error((motor ? 'Nameplate' : 'Normal') + ' amps must be more than zero.');
    const hi = max(I), lo = Math.min(...I), over = (hi / d.expected - 1) * 100, iu = I.length === 3 ? unbalance(I) : null, open = three && I.length === 3 && hi > 0 && lo < hi * .1;
    r.unit = ' A'; r.bars = (three ? [['Phase A', d.a], ['Phase B', d.b], ['Phase C', d.c]] : [['Load', d.a]]).filter(q => given(q[1])).map(q => [...q, d.expected]);
    if (three && I.length < 3) r.missing.push('amps on all three phases');
    r.tiles.push([three ? 'Highest phase' : 'Measured', pc(hi / d.expected * 100) + ' of ' + (motor ? 'nameplate' : 'normal'), over > 15 ? 'bad' : over > 0 ? 'warn' : 'ok']); r.math.push(`Highest ${f(hi)} A ÷ ${f(d.expected)} A = ${pc(hi / d.expected * 100)}.`);
    let vu = null, avg = null, lowV = 0;
    if (V.length && given(d.rated)) {
      if (!(d.rated > 0) || V.some(v => v <= 0)) throw new Error('Voltages must be more than zero. If a phase really reads zero, stop and find the open supply first.');
      avg = mean(V); const off = (avg / d.rated - 1) * 100; r.tiles.push([V.length > 1 ? 'Average voltage' : 'Voltage', f(avg, 4) + ' V, ' + pc(avg / d.rated * 100) + ' of rated', Math.abs(off) > 10 ? 'bad' : Math.abs(off) > 5 ? 'warn' : 'ok']);
      if (off < 0) lowV = (d.rated / avg - 1) * 100;
      if (off < -5) { r.say(off < -10 ? 'bad' : 'warn', 'Voltage is ' + pc(-off) + ' below rated', 'A loaded motor, drive or power supply pulls more current to do the same work. That could explain about ' + pc(lowV) + ' extra. Heaters do the opposite and draw less.' + (off < -10 ? ' Motors are normally built for 10% either way.' : '')); r.math.push(`Same power at lower voltage: ${f(d.rated)} ÷ ${f(avg, 4)} − 1 = ${pc(lowV)} more current.`); }
      if (off > 5) r.say(off > 10 ? 'bad' : 'warn', 'Voltage is ' + pc(off) + ' above rated', 'High voltage raises current in heaters, and in motors and transformers that are lightly loaded. Check the transformer taps and the rated voltage.');
      if (V.length === 3) { vu = unbalance(V); r.tiles.push(['Voltage unbalance', pc(vu), vu > 5 ? 'bad' : vu > 1 ? 'warn' : 'ok']); r.math.push(`Voltage unbalance = furthest from average ÷ average = ${pc(vu)}.`); if (vu > 5) r.say('bad', 'Voltage unbalance is over 5%', 'Do not keep a motor running on this. Find the open fuse, bad connection or unbalanced supply first.'); else if (vu > 1) r.say('warn', 'Voltage unbalance is over 1%', 'A small voltage unbalance makes a large current unbalance in a motor, often 6 to 10 times as much. A motor needs derating above 1%.'); }
    } else r.missing.push('supply voltage with the load running, and the rated voltage');
    if (three && V.length > 0 && V.length < 3) r.missing.push('voltage between all three pairs of phases');
    if (iu !== null) {
      r.tiles.push(['Current unbalance', pc(iu), open || (motor && iu > 10) ? 'bad' : iu > 10 ? 'warn' : 'ok']); r.math.push(`Current unbalance = furthest from average ÷ average = ${pc(iu)}.`);
      if (open) r.say('bad', 'One phase has almost no current', motor ? 'The motor may be single-phasing. Shut it down and check fuses, contactor poles and connections.' : 'Check for an open fuse, breaker pole or connection. It can also be normal if only single-phase loads are on.');
      else if (iu > 10 && motor) r.say('warn', 'Motor current is unbalanced', vu === null ? 'Measure all three line-to-line voltages at the motor to see whether the supply or the motor is the cause.' : iu <= vu * 10 ? 'The voltage unbalance is enough to explain it. Fix the supply first.' : 'The voltage unbalance is too small to explain it. Suspect the motor windings, a connection or a contactor pole.');
      else if (iu > 10) r.say('note', 'Phase loading is uneven', 'The highest phase is what trips. Moving single-phase loads to another phase may be enough.');
    }
    if (given(d.thdi)) {
      const rise = (Math.sqrt(1 + (d.thdi / 100) ** 2) - 1) * 100; r.tiles.push(['Extra amps from harmonics', pc(rise)]); r.math.push(`Harmonic part = √(1 + ${f(d.thdi / 100)}²) − 1 = ${pc(rise)}.`);
      if (rise >= 5) r.say('warn', 'Harmonics add about ' + pc(rise) + ' to the amps', 'Open Harmonics above to check whether they are causing trouble.'); else if (over > 0) r.say('note', 'Harmonics are not the main cause', 'They add only ' + pc(rise) + ' here.');
    } else r.missing.push('current THD from the harmonic meter');
    if (motor && d.drive === 'yes') r.say('note', 'This motor is on a drive', 'Amps going into the drive do not match the motor nameplate. Compare the drive’s output amps, from its display or a meter made for drive outputs.');
    if (over > 0) {
      // The average shows the load. The rest of the highest phase is uneven phases, which is reported above.
      const low = given(d.thdi) && avg !== null ? '' : ' Enter the missing readings to be sure.', rest = (mean(I) / d.expected - 1) * 100 - lowV - (given(d.thdi) ? (Math.sqrt(1 + (d.thdi / 100) ** 2) - 1) * 100 : 0), blamed = open || (motor && iu !== null && iu > 10);
      if (rest > 5 && !blamed) { r.say(over > 15 ? 'bad' : 'warn', motor ? 'Suspect too much load on the motor' : 'Most of the rise is real load', (motor ? 'Low voltage and harmonics leave about ' + pc(rest) + ' unexplained. Check the driven load, bearings, belts and process.' : 'Low voltage and harmonics leave about ' + pc(rest) + ' unexplained. Find what was added or is running longer.') + low); r.math.push(`Average ${f(mean(I))} A, less the low-voltage and harmonic parts, leaves ${pc(rest)}.`); }
      if (over > 15) r.level = 'bad'; else if (r.level === 'ok') r.level = 'warn';
    }
    r.head = over > 0 ? 'Current is ' + pc(over) + ' above ' + (motor ? 'nameplate' : 'normal') : r.level === 'ok' ? 'Current is not high' : 'Current is not high, but something is off';
    r.sub = over > 0 && motor ? 'Check the nameplate for a service factor before calling it overloaded.' : ''; return order(r);
  }

  /* ---- voltage drop ---- */
  function lowVoltage(d) {
    const r = result(), s = SYSTEMS[d.system] || SYSTEMS['600-3'], pct = v => v / s.volts * 100;
    if (!given(d.v1) || !given(d.v2)) return { need: 'Enter the volts at the supply end and at the load, both with the load running.' };
    if (!(d.v1 > 0)) throw new Error('Supply volts must be more than zero.');
    const drop = d.v1 - d.v2, dp = pct(drop); r.unit = ' V'; r.path = [given(d.v0) ? ['Supply, load off', d.v0] : null, ['Supply, load on', d.v1], ['At the load', d.v2]].filter(Boolean); r.drop = drop;
    r.math.push(`Drop in the run = ${f(d.v1, 4)} − ${f(d.v2, 4)} = ${f(drop)} V, which is ${pc(dp)} of ${s.volts} V.`);
    if (dp < -.5) { r.say('warn', 'The load reads higher than the supply', 'Check the leads and that both readings were taken with the load running. If they are right, look for capacitors or a second supply at the load end.'); r.tiles.push(['Run', pc(-dp) + ' rise', 'warn']); }
    else { r.tiles.push(['Drop in the run', f(Math.max(0, drop)) + ' V, ' + pc(Math.max(0, dp)), dp > 5 ? 'bad' : dp > 3 ? 'warn' : 'ok']); if (dp > 3) r.say(dp > 5 ? 'bad' : 'warn', 'The run drops ' + pc(dp), 'The usual guide is 3% for one feeder or branch, and 5% from the service to the load. ' + (dp > 5 ? 'This run uses all of it alone.' : 'Add the drop in the other runs feeding this one.')); }
    if (given(d.v0)) { const sag = d.v0 - d.v1, sp = pct(sag); r.tiles.push(['Supply sag under load', f(sag) + ' V, ' + pc(sp), sp > 3 ? 'warn' : 'ok']); r.math.push(`Supply sag = ${f(d.v0, 4)} − ${f(d.v1, 4)} = ${f(sag)} V.`); if (sp > 3) r.say('warn', 'The supply itself sags ' + pc(sp), 'Part of the trouble is ahead of this run: a small or overloaded transformer, an upstream connection, or the utility.'); } else r.missing.push('supply volts with the load off, which shows whether the supply is sagging');
    if (pct(d.v2) < 90) r.say('bad', 'The load gets only ' + pc(pct(d.v2)) + ' of ' + s.volts + ' V', 'Most motors are built for 10% either way. Check the equipment’s own voltage range.');
    if (d.place === 'service' && s.range) for (const [v, what] of [[d.v0, 'with the load off'], [d.v1, 'with the load on']]) if (given(v)) { const [nl, nh, xl, xh] = s.range; if (v < xl || v > xh) r.say('bad', 'Service voltage is outside the utility’s extreme range', f(v, 4) + ' V ' + what + '. The range is ' + xl + ' to ' + xh + ' V. Call the utility.'); else if (v < nl || v > nh) r.say('warn', 'Service voltage is outside the normal range', f(v, 4) + ' V ' + what + '. Normal is ' + nl + ' to ' + nh + ' V. Record it over time and report it to the utility.'); }
    if (given(d.amps) && given(d.metres) && d.size) {
      if (!(d.metres > 0)) throw new Error('Length must be more than zero.'); const sets = given(d.sets) ? d.sets : 1; if (!(sets >= 1 && sets % 1 === 0)) throw new Error('Wires per phase must be 1 or more.');
      const k = s.phases === 3 ? S3 : 2, z = runOhms(d.metres / FT, d.size, d.metal, sets), want = k * d.amps * z, more = drop - want, lost = (s.phases === 3 ? S3 : 1) * more * d.amps; r.tiles.push(['Expected from the wire', f(want) + ' V', more > Math.max(1, want * .3) ? 'bad' : 'ok']);
      r.math.push(`Expected at most = ${s.phases === 3 ? '√3' : '2'} × ${f(d.amps)} A × ${f(z)} Ω = ${f(want)} V, warm wire, ${f(d.metres)} m one way.`);
      if (more > Math.max(1, want * .3)) r.say('bad', 'The run drops ' + f(more) + ' V more than the wire should', 'That points to a bad connection, a damaged wire, or a size or length that is not what was entered. About ' + f(lost) + ' W is being turned into heat, possibly in one spot.'); else if (dp > 3) r.say('note', 'The wire explains the drop', 'Connections look fine. The run is long or small for this load, so the cure is bigger wire, parallel wires, higher voltage or less load.');
    } else r.missing.push('load amps, run length and wire size, which show whether a bad connection is adding to the drop');
    r.head = r.level === 'ok' ? 'Voltage drop looks normal' : dp > 3 ? 'Too much is lost in the run' : 'The run is fine, but something else is off'; if (dp < -.5) r.head = 'Check these readings'; r.sub = ''; return order(r);
  }

  /* ---- what to do next. Each step has a fixed key, so a tick stays with it. ---- */
  function steps(mode, d, r) {
    const out = [], add = (key, head, text) => out.push({ key, head, text }), has = t => r && r.findings && r.findings.some(q => q.head.includes(t));
    if (mode === 'harmonics') {
      add('h-meter', 'Set up the meter', 'Use a true-RMS or power quality meter. Note whether THD reads in % f (of fundamental) or % r (of RMS).');
      add('h-load', 'Measure with the normal load running', 'Record voltage THD, current THD, all phase amps and the neutral. Light load makes THD look worse than it is.');
      if (d.sys === '3w4') add('h-neutral', 'Check the neutral', 'Compare its amps with its size. Look for discoloured lugs and shared neutrals, and scan it with an infrared camera.');
      add('h-source', 'Find the source', 'Measure each large feeder, then switch loads off one at a time if allowed. The THD in volts drops when the source goes off.');
      add('h-transformer', 'Check the transformer', 'Compare temperature, load and K rating with the nameplate. Buzzing and heat at normal amps are signs of harmonics.');
      if (given(d.kvar) || has('resonate') || has('One voltage')) add('h-caps', 'Check the capacitors', 'Look for blown fuses and swollen cans. Repeat the reading with the bank off, if that is allowed. Let it discharge first.');
      if (has('2nd') ) add('h-even', 'Look for a failed rectifier', 'Check diodes and SCRs in drives, chargers and UPSs for one that is open or shorted.');
      add('h-service', 'Repeat at the service', 'The utility guide applies there. Log for a few days, since one reading is only a snapshot.');
      add('h-fix', 'Choose the fix', 'Common cures: line reactors or filters on drives, a larger neutral, a K-rated transformer, tuned capacitor banks, or moving sensitive loads. Have an engineer size filters.');
    } else if (mode === 'current') {
      const motor = d.kind === 'motor'; add('c-true', 'Trust the reading first', 'Use a true-RMS clamp, one wire at a time, centred in the jaw. An averaging meter reads wrong on drives and electronics.');
      if (has('almost no current')) add('c-open', 'Find the open phase', 'Shut down. Check fuses, contactor poles, breaker poles and lugs before running it again.');
      add('c-volts', 'Measure volts with the load running', d.phases === '1' ? 'Measure at the load, not only at the panel. If it is low, open Low voltage above.' : 'Measure all three line-to-line pairs at the load. If they are low or uneven, open Low voltage above.');
      if (motor) {
        add('c-name', 'Read the motor nameplate', 'Match volts and connection (wye or delta, high or low voltage). A wrong connection gives high amps with no load.');
        add('c-uncouple', 'Uncouple the load if you can', 'If the amps fall to normal no-load, the driven equipment is dragging. If they stay high, suspect the motor or supply.');
        if (d.phases !== '1') add('c-roll', 'Roll the three leads', 'Lock out, move each lead over one position and test again. Rotation stays the same. If the high amps stay with the supply line, it is the supply. If they move with the motor lead, it is the motor.');
        add('c-insul', 'Test the windings', 'Locked out and disconnected from any drive: insulation test and winding resistance, compared phase to phase.');
      } else {
        add('c-find', 'Find which circuit went up', 'Clamp each branch and compare with earlier readings or the panel schedule. Look for added or longer-running loads.');
        add('c-balance', 'Compare the phases', 'If one phase is high, moving single-phase loads may be enough.');
      }
      add('c-heat', 'Look for heat', 'Scan lugs, breakers and contactors under load. A hot spot is a bad connection.');
      add('c-harm', 'Check harmonics', 'If the load is mostly drives or electronics, take the THD and open Harmonics above.');
      add('c-log', 'Log it over time', 'Record amps and volts across a full cycle, including starts. Do not raise the breaker or overload setting to stop the trips.');
    } else {
      add('v-same', 'Read both ends with the load running', 'With no current there is no drop to find. Use the same meter and the same pair of wires.');
      add('v-split', 'Work from the source to the load', 'Measure at the service, panel, disconnect and load. The biggest step down is where the trouble is.');
      add('v-joint', 'Test across each connection', 'With the load on, put one lead on each side of a lug, breaker pole, fuse or contactor pole. A good one reads close to zero. Compare it with the other phases.');
      add('v-heat', 'Look for heat', 'Scan the same points. Shut down and lock out before cleaning, tightening to the marked torque, or replacing.');
      add('v-wire', 'Check wire size, length and metal', 'Compare the real run with the entry above. Watch for a smaller piece spliced in the middle.');
      add('v-start', 'Watch a motor start', 'Use min/max or inrush. A dip only during starting points to starting current: look at a soft starter or drive.');
      add('v-neutral', 'Lights bright in one place and dim in another?', 'Suspect an open or loose neutral. Shut it down now, because it can put high voltage on 120 V equipment.');
      add('v-tap', 'Check the transformer', 'If the supply is low even with the load off, look at the taps and primary voltage. If it is low at the service, call the utility.');
    }
    return out;
  }
  const api = { harmonics, highCurrent, lowVoltage, steps, amount, runOhms, unbalance, I_LIMITS, V_LIMITS, SYSTEMS, KCMIL, ORDERS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---- page ---- */
  const host = document.getElementById('utility-tool'), title = host.querySelector('h1').textContent, KEY = 'ewb.power-quality.v1';
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* Private mode: keep working without saved inputs. */ } } };
  const A3 = [['a', 'Phase A (A)'], ['b', 'Phase B (A)'], ['c', 'Phase C (A)']], sizes = [['', 'Choose…'], ...Object.keys(KCMIL).map(k => [k, k])];
  // [key, label, choices or null, show when, goes under More readings]
  const FIELDS = {
    harmonics: [
      ['thdv', 'Voltage THD (%)'], ['thdi', 'Current THD (%)'], ['sys', 'System', [['3w4', '3-phase, 4-wire'], ['3w3', '3-phase, 3-wire'], ['1', 'Single-phase']]], ['a', s => s.sys === '1' ? 'Load current (A)' : 'Phase A (A)'], ['b', 'Phase B (A)', null, s => s.sys !== '1'], ['c', 'Phase C (A)', null, s => s.sys !== '1'], ['neutral', 'Neutral (A)', null, s => s.sys === '3w4'],
      ['vh', 'Highest single voltage harmonic (%)', null, null, 1], ['basis', 'Meter shows current THD as', [['F', '% f, of fundamental'], ['R', '% r, of RMS']], null, 1], ['level', 'Voltage where measured', [['low', '1000 V or less'], ['medium', 'Over 1 kV to 69 kV']], null, 1], ['il', 'Maximum demand current (A)', null, null, 1], ['isc', 'Available fault current (kA)', null, null, 1],
      ...ORDERS.map(o => ['h' + o, nth(o) + ' harmonic current (%)', null, null, 1]), ['krate', 'Transformer K rating', [['', 'Not known'], ['1', 'K-1, ordinary'], ['4', 'K-4'], ['9', 'K-9'], ['13', 'K-13'], ['20', 'K-20']], null, 1], ['kvar', 'Capacitor bank (kvar)', null, null, 1], ['kva', 'Transformer (kVA)', null, null, 1], ['z', 'Transformer impedance (%Z)', null, null, 1]],
    current: [
      ['kind', 'What is running high', [['motor', 'Motor'], ['other', 'Feeder, panel or other']]], ['phases', 'Phase', [['3', 'Three-phase'], ['1', 'Single-phase']]], ['expected', s => s.kind === 'motor' ? 'Nameplate current (A)' : 'Normal current (A)'], ['a', s => s.phases === '1' ? 'Measured current (A)' : 'Phase A (A)'], ['b', 'Phase B (A)', null, s => s.phases !== '1'], ['c', 'Phase C (A)', null, s => s.phases !== '1'],
      ['rated', 'Rated voltage of the load (V)'], ['vab', s => s.phases === '1' ? 'Measured voltage (V)' : 'Volts A to B (V)'], ['vbc', 'Volts B to C (V)', null, s => s.phases !== '1'], ['vca', 'Volts C to A (V)', null, s => s.phases !== '1'], ['thdi', 'Current THD, % f (%)'], ['drive', 'Motor on a drive (VFD)?', [['no', 'No'], ['yes', 'Yes']], s => s.kind === 'motor']],
    voltage: [
      ['system', 'System', Object.entries(SYSTEMS).map(([k, s]) => [k, s.name])], ['place', 'Supply end is', [['panel', 'A panel or disconnect'], ['service', 'The service entrance']]], ['v1', 'Supply end, load on (V)'], ['v2', 'At the load, load on (V)'], ['v0', 'Supply end, load off (V)'], ['amps', 'Load current (A)'],
      ['len', 'One-way length'], ['lenUnit', 'Length unit', [['m', 'm'], ['ft', 'ft']]], ['size', 'Wire size', sizes], ['metal', 'Wire metal', [['copper', 'Copper'], ['aluminum', 'Aluminum']]], ['sets', 'Wires per phase', null, null, 1]]
  };
  const EXAMPLE = {
    harmonics: { thdv: '6.2', thdi: '48', sys: '3w4', a: '112', b: '105', c: '118', neutral: '137', h3: '43', h5: '17', h7: '9', h9: '7', krate: '1' }, current: { kind: 'motor', phases: '3', expected: '27', a: '31', b: '29', c: '33', rated: '575', vab: '548', vbc: '556', vca: '541', thdi: '4' }, voltage: { system: '600-3', v0: '604', v1: '598', v2: '571', amps: '80', len: '60', lenUnit: 'm', size: '3 AWG', metal: 'copper' }
  };
  const blank = mode => Object.fromEntries(FIELDS[mode].map(([k, , pick]) => [k, pick ? pick[0][0] : ''])), MODES = { harmonics: 'Harmonics', current: 'High current', voltage: 'Low voltage' };
  const state = { mode: 'harmonics', harmonics: blank('harmonics'), current: blank('current'), voltage: blank('voltage'), done: {} }, saved = store.get();
  if (saved && typeof saved === 'object') { if (Object.hasOwn(MODES, saved.mode)) state.mode = saved.mode; for (const m of Object.keys(MODES)) for (const [k, , pick] of FIELDS[m]) { const v = saved[m] && saved[m][k]; if (typeof v === 'string' && v.length < 40 && (!pick || pick.some(q => q[0] === v))) state[m][k] = v; } if (saved.done && typeof saved.done === 'object') for (const k of Object.keys(saved.done)) if (saved.done[k] === true) state.done[k] = true; }
  const asked = new URLSearchParams(location.search).get('mode'); if (asked && Object.hasOwn(MODES, asked)) state.mode = asked;

  host.innerHTML = `<div class="unit-bar"><a href="/start.html?category=testing">← Tools</a></div><h1>${esc(title)}</h1><div class="seg modes" role="group" aria-label="What to check">${Object.entries(MODES).map(([k, s]) => `<button type="button" data-mode="${k}">${s}</button>`).join('')}</div><div class="work"><section class="card" id="sayCard" aria-label="Result"><div class="answer" id="answer" role="status" aria-live="polite"></div></section><section class="card" id="inCard" aria-label="Inputs"><div class="fields" id="fields"></div><details id="more"><summary>More readings</summary><div class="fields" id="moreFields"></div></details><details><summary>How this is worked out</summary><div id="math"></div><p class="hint">Screening help only. Harmonic guides are from IEEE 519-2022, service voltage ranges from CSA C235, both as published by others. The 3% and 5% voltage drop guide is Code Rule 8-102. Not a Code review, a utility ruling or a power quality study.</p></details><div class="actions"><button type="button" id="example">Load example</button><button type="button" id="copy">Copy result</button><button type="button" id="reset">Clear</button></div></section><section class="card" id="foundCard" aria-label="What the readings show"><div class="picture" id="picture"></div><div class="tiles" id="tiles"></div><ul class="alerts" id="alerts"></ul><p class="hint" id="missing"></p></section><section class="card" id="stepCard" aria-label="Troubleshooting steps"><h2>Steps to find the cause</h2><p class="safe">Live measurements are for qualified people with the right PPE and a meter rated for the location. Lock out and test for zero before touching anything.</p><div id="extra"></div></section></div>`;
  const $ = id => document.getElementById(id); let last = '';
  function values() {
    const s = state[state.mode], d = { ...s }, on = [];
    for (const [k, label, pick, when] of FIELDS[state.mode]) { if (when && !when(s)) { d[k] = null; continue; } if (pick) continue; const name = (typeof label === 'function' ? label(s) : label).replace(/ \([^)]*\)$/, ''); d[k] = amount(s[k], name); if (d[k] !== null && d[k] < 0) throw new Error(name + ' cannot be negative.'); on.push(k); }
    for (const [k, name] of [['il', 'Maximum demand current'], ['isc', 'Available fault current'], ['kvar', 'Capacitor bank'], ['kva', 'Transformer kVA'], ['z', 'Transformer impedance'], ['rated', 'Rated voltage']]) if (d[k] === 0) throw new Error(name + ' must be more than zero, or blank.');
    if (state.mode === 'harmonics') { d.krate = d.krate ? Number(d.krate) : null; d.spectrum = Object.fromEntries(ORDERS.map(o => [o, d['h' + o]])); }
    if (state.mode === 'voltage') d.metres = d.len === null ? null : d.lenUnit === 'ft' ? d.len * FT : d.len;
    return d;
  }
  const t = (x, y, s, c = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${esc(s)}</text>`;
  function bars(rows, unit) {
    const shared = max(rows.flatMap(q => [q[1], q[2] || 0])) * 1.08 || 1; let s = ''; // phases share one scale; unlike readings do not
    rows.forEach(([name, v, lim], n) => { const y = 8 + n * 46, top = unit === '%' ? (lim ? Math.max(v, lim) * 1.25 : Math.max(v, 100)) : shared, X = q => 8 + 344 * q / top; s += t(8, y + 11, name, '', 'start') + t(352, y + 11, f(v) + unit + (lim ? ' / ' + f(lim) + unit : ''), 'num', 'end') + `<rect x="8" y="${y + 17}" width="344" height="16" rx="3" class="body"/><rect x="8" y="${y + 17}" width="${Math.max(0, X(v) - 8)}" height="16" rx="3" class="bar${lim && v > lim ? ' over' : ''}"/>` + (lim ? `<path d="M${X(lim)},${y + 16}v20" class="limit"/>` : ''); });
    return `<svg viewBox="0 0 360 ${rows.length * 46 + 6}" role="img" aria-label="${esc(rows.map(q => q[0] + ' ' + f(q[1]) + unit + (q[2] ? ', compare with ' + f(q[2]) + unit : '')).join('. '))}">${s}</svg>`;
  }
  function spectrum(list) {
    const top = max(list.map(q => q[1])) || 1, w = 344 / list.length; return `<svg viewBox="0 0 360 132" role="img" aria-label="${esc('Harmonic currents entered, percent of fundamental: ' + list.map(q => nth(q[0]) + ' ' + f(q[1])).join(', '))}"><path d="M8,104H352" class="line"/>` + list.map(([o, v], n) => { const x = 8 + w * (n + .5), hgt = 78 * v / top; return `<rect x="${x - Math.min(17, w * .36)}" y="${104 - hgt}" width="${2 * Math.min(17, w * .36)}" height="${hgt}" class="bar"/>` + t(x, 98 - hgt, f(v) + '%', 'num') + t(x, 121, nth(o)); }).join('') + '</svg>';
  }
  function path(r) {
    const n = r.path.length, w = 340 / n; return `<svg viewBox="0 0 360 96" role="img" aria-label="${esc(r.path.map(q => q[0] + ' ' + f(q[1], 4) + ' V').join('. '))}">` + r.path.map(([name, v], k) => { const x = 10 + w * k; return (k ? `<path d="M${x - 6},38H${x + 6}" class="wire"/>` : '') + `<rect x="${x + 6}" y="12" width="${w - 12}" height="52" rx="8" class="body"/>` + t(x + w / 2, 44, f(v, 4) + ' V', 'num') + t(x + w / 2, 82, name); }).join('') + '</svg>';
  }
  function fields() {
    const held = document.activeElement && document.activeElement.id, s = state[state.mode], draw = more => FIELDS[state.mode].filter(q => !!q[4] === more && (!q[3] || q[3](s))).map(([k, label, pick]) => { const name = typeof label === 'function' ? label(s) : label; return `<label class="field"><span>${esc(name)}</span>` + (pick ? `<select id="f-${k}" data-k="${k}">${pick.map(([v, n]) => `<option value="${esc(v)}"${s[k] === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : `<input id="f-${k}" data-k="${k}" type="text" inputmode="decimal" autocomplete="off" value="${esc(s[k])}">`) + '</label>'; }).join('');
    $('fields').innerHTML = draw(false); $('moreFields').innerHTML = draw(true); $('more').hidden = !$('moreFields').innerHTML; host.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    if (held && held.startsWith('f-') && $(held)) $(held).focus();
  }
  function render() {
    let d = state[state.mode], r; try { d = values(); r = { harmonics, current: highCurrent, voltage: lowVoltage }[state.mode](d); } catch (e) { r = { error: e.message }; }
    const good = !r.error && !r.need, box = $('answer'), head = `<strong>${esc(r.error || r.need || r.head)}</strong>${r.sub ? `<span>${esc(r.sub)}</span>` : ''}`; box.className = 'answer say' + (r.error ? ' error' : ''); box.toggleAttribute('data-no-answer', !good); if (good) box.dataset.level = r.level; else delete box.dataset.level; if (box.innerHTML !== head) box.innerHTML = head;
    $('picture').innerHTML = !good ? '' : r.path ? path(r) : (r.bars.length ? bars(r.bars, r.unit || '%') : '') + (r.spectrum ? spectrum(r.spectrum) : '');
    $('tiles').innerHTML = (r.tiles || []).map(([k, v, c]) => `<div class="${c || ''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    $('alerts').innerHTML = (r.findings || []).map(q => `<li class="${q.level}"><b>${esc(q.head)}</b>${esc(q.text)}</li>`).join('');
    $('foundCard').hidden = !good;
    $('missing').textContent = good && r.missing.length ? 'Not checked, because it was not entered: ' + r.missing.join('; ') + '.' : '';
    $('math').innerHTML = (r.math || []).map(s => `<p>${esc(s)}</p>`).join(''); $('copy').disabled = !good;
    const list = steps(state.mode, d, good ? r : null), html = '<ol class="steps">' + list.map(q => `<li><label><input type="checkbox" id="s-${q.key}" data-step="${q.key}"${state.done[q.key] ? ' checked' : ''}><span><b>${esc(q.head)}</b> ${esc(q.text)}</span></label></li>`).join('') + '</ol>';
    if (render.shown !== html) { $('extra').innerHTML = html; render.shown = html; }
    const s = state[state.mode], entered = FIELDS[state.mode].filter(q => s[q[0]] !== '' && (!q[3] || q[3](s))).map(([k, label, pick]) => (typeof label === 'function' ? label(s) : label) + ': ' + (pick ? pick.find(q => q[0] === s[k])[1] : s[k]));
    last = !good ? '' : [title + ' · ' + MODES[state.mode], r.head, '', ...r.findings.map(q => '- ' + q.head + '. ' + q.text), '', ...r.tiles.map(q => q[0] + ': ' + q[1]), ...($('missing').textContent ? [$('missing').textContent] : []), '', 'Entered:', ...entered, '', 'Steps done: ' + (list.filter(q => state.done[q.key]).map(q => q.head).join('; ') || 'none ticked'), 'Screening help only.'].join('\n');
    store.set(state);
  }
  // Browsers send both events for a list, so each kind of control listens to one.
  function edit(e) {
    const step = e.target.dataset && e.target.dataset.step; if (step) { if (e.type === 'change') { if (e.target.checked) state.done[step] = true; else delete state.done[step]; render.shown = ''; const id = e.target.id; render(); $(id).focus(); } return; }
    const k = e.target.dataset && e.target.dataset.k; if (!k || (e.target.tagName === 'SELECT') !== (e.type === 'change')) return; state[state.mode][k] = e.target.value; if (e.type === 'change') fields(); render();
  }
  host.addEventListener('input', edit); host.addEventListener('change', edit);
  host.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { state.mode = b.dataset.mode; fields(); render(); } });
  $('example').addEventListener('click', () => { state[state.mode] = { ...blank(state.mode), ...EXAMPLE[state.mode] }; fields(); render(); });
  $('reset').addEventListener('click', () => { state[state.mode] = blank(state.mode); for (const q of Object.keys(state.done)) if (q[0] === state.mode[0]) delete state.done[q]; render.shown = ''; fields(); render(); });
  $('copy').addEventListener('click', async () => { const b = $('copy'); try { await navigator.clipboard.writeText(last); b.textContent = 'Copied'; } catch (e) { const a = document.createElement('textarea'); a.value = last; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); b.textContent = ok ? 'Copied' : 'Copy did not work'; } setTimeout(() => { b.textContent = 'Copy result'; }, 1600); });
  fields(); render();
})(globalThis);
