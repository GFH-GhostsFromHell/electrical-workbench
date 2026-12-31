/* Pages for the powerline and utility tools. All numbers come from utility-math.js. */
(function () {
  'use strict';
  const M = window.EWBUtilityMath, host = document.getElementById('utility-tool'), name = host.dataset.tool, title = host.querySelector('h1').textContent;
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* Private mode: keep working without saved inputs. */ } } };
  const LB = 4.4482216152605, FT = .3048, KG = .45359237;
  // [metric unit, SI per unit, imperial unit, SI per unit]
  const UNITS = { len: ['m', 1, 'ft', FT], mass: ['kg/m', 1, 'lb/ft', KG / FT], force: ['kN', 1000, 'lb', LB], small: ['mm', .001, 'in', .0254], press: ['Pa', 1, 'lb/ft²', LB / FT / FT], area: ['mm²', 1e-6, 'in²', .0254 ** 2], modulus: ['GPa', 1e9, 'Mpsi', 6894757293.168], temp: ['°C', 1, '°F', 5 / 9], alpha: ['×10⁻⁶/°C', 1e-6, '×10⁻⁶/°F', 1.8e-6], dist: ['km', 1, 'mi', 1.609344], perKm: ['Ω/km', 1, 'Ω/mi', 1 / 1.609344] };
  let imperial = store.get('ewb.utility.units') === 'imperial';
  const per = k => UNITS[k][imperial ? 3 : 1], unit = k => UNITS[k] ? UNITS[k][imperial ? 2 : 0] : k;
  const toSi = (k, v) => k === 'temp' && imperial ? (v - 32) * 5 / 9 : v * per(k), fromSi = (k, v) => k === 'temp' && imperial ? v * 9 / 5 + 32 : v / per(k);
  const n = (v, d = 4) => !Number.isFinite(v) ? '—' : (Math.abs(v) < 1e-9 ? 0 : v).toLocaleString('en-CA', { maximumSignificantDigits: Math.abs(v) >= 10 ** d ? Math.ceil(Math.log10(Math.abs(v))) : d });
  const force = v => imperial ? n(v / LB) + ' lb' : v >= 1000 ? n(v / 1000) + ' kN' : n(v) + ' N';
  const weight = v => imperial ? n(v / LB, 5) + ' lb' : n(v / M.G, 5) + ' kg', len = v => n(v / per('len')) + ' ' + unit('len'), volts = v => v >= 1000 ? n(v / 1000, 5) + ' kV' : n(v) + ' V', pct = v => n(v, 3) + '%', amps = v => n(v) + ' A';
  const moment = v => imperial ? n(v / LB / FT) + ' lb·ft' : v >= 1000 ? n(v / 1000) + ' kN·m' : n(v) + ' N·m';

  /* ---- drawing ---- */
  const svg = (h, body, label) => `<svg viewBox="0 0 360 ${h}" role="${/role="button"/.test(body) ? 'group' : 'img'}" aria-label="${esc(label)}">${body}</svg>`;
  const t = (x, y, s, c = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${esc(s)}</text>`;
  const l = (x1, y1, x2, y2, c = 'line') => `<path d="M${x1},${y1}L${x2},${y2}" class="${c}"/>`;
  const arrow = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), p = d => `${x2 - 10 * Math.cos(a + d)},${y2 - 10 * Math.sin(a + d)}`; return l(x1, y1, x2, y2, 'force') + `<path d="M${x2},${y2}L${p(.45)}L${p(-.45)}Z" class="forceHead"/>`; };
  const dims = (x1, x2, y, s) => l(x1, y, x2, y) + l(x1, y - 4, x1, y + 4) + l(x2, y - 4, x2, y + 4) + t((x1 + x2) / 2, y + 16, s, 'num');
  const pole = (x, top, base) => `<rect x="${x - 4}" y="${top}" width="8" height="${base - top}" rx="2" class="body"/>`;
  const list = s => String(s).trim() ? String(s).split(/[,;\s]+/).filter(Boolean).map(Number) : [];

  const conductorField = { k: 'conductor', label: 'Conductor', type: 'select', wide: true, value: 'acsr-3/0', options: () => [...M.CONDUCTORS.map(c => [c.id, c.name]), ['custom', 'Enter my own']] };
  const planning = 'Planning and training arithmetic. A qualified person must confirm the design before work.';

  const tools = {
    'conductor-weight': {
      fields: [conductorField,
        { k: 'mass', label: 'Conductor weight', u: 'mass' }, { k: 'count', label: 'Number of conductors', value: 1 },
        { k: 'a', label: 'Span A', u: 'len', si: 45.72 }, { k: 'b', label: 'Span B', u: 'len', si: 60.96 },
        { k: 'rated', label: 'Hoist rated capacity (optional)', u: 'force', more: true, blank: true }, { k: 'rigging', label: 'Rigging weight', u: 'force', more: true, value: 0 },
        { k: 'arm', label: 'Crossarm positions from pole centre, minus for left (optional)', u: 'lenList', more: true, wide: true, blank: true }],
      run(v) {
        const r = M.supportedWeight({ massKgM: v.mass, spanA: v.a, spanB: v.b, conductors: v.count }), notes = [], tiles = [['Each conductor', weight(r.eachN)], ['Length carried', len(r.shareM)]];
        if (v.rated !== null) { const h = M.hoist(r.totalN, v.rigging ?? 0, v.rated); tiles.push(['Hoist load', pct(h.percent) + (h.within ? ' of rating' : ' · over'), h.within ? 'ok' : 'bad']); if (!h.within) notes.push('The load is more than the hoist rating entered.'); notes.push('This is weight only. Line angle, tension and lifting movement add load.'); }
        const arm = list(v.arm).map(x => x * per('len'));
        if (arm.length) { if (arm.length !== v.count) throw new Error('Enter one crossarm position for each conductor.'); const c = M.crossarm(r.eachN, arm); tiles.push(['Arm moment left', moment(c.leftNm)], ['Arm moment right', moment(c.rightNm)], ['Unbalanced', moment(c.unbalancedNm), c.unbalancedNm > 1e-6 ? 'warn' : 'ok']); }
        const sum = v.a + v.b, A = 180 - 145 * v.a / sum * 1, B = 180 + 145 * v.b / sum, Y = 62;
        const pic = svg(190, (v.a ? pole(A, 52, 150) + `<path d="M${A},${Y}Q${(A + 180) / 2},${Y + 34} 180,${Y}" class="wire"/>` + dims(A, 180, 162, len(v.a)) : '') + (v.b ? pole(B, 52, 150) + `<path d="M180,${Y}Q${(B + 180) / 2},${Y + 34} ${B},${Y}" class="wire"/>` + dims(180, B, 162, len(v.b)) : '') + pole(180, 44, 150) + arrow(180, Y, 180, 118) + t(180, 32, weight(r.totalN), 'num') + t(180, 16, 'Weight on this pole', 'soft'), `Weight on the pole ${weight(r.totalN)}`);
        return { head: [weight(r.totalN), v.count > 1 ? 'total on the pole or hoist' : 'on the pole or hoist'], tiles, pic, notes, math: ['Weight = conductor weight × (span A ÷ 2 + span B ÷ 2) × number of conductors', `${n(v.mass / per('mass'))} ${unit('mass')} × (${len(v.a)} ÷ 2 + ${len(v.b)} ÷ 2) × ${v.count} = ${weight(r.totalN)}`, 'Assumes level spans with the low point at mid-span. Supports at different heights shift weight to the higher pole.'] };
      }
    },
    'sag-tension': {
      fields: [conductorField,
        { k: 'span', label: 'Span', u: 'len', si: 60.96 }, { k: 'sag', label: 'Sag', u: 'len', si: 1.2192 },
        { k: 'mass', label: 'Conductor weight', u: 'mass' }, { k: 'rbs', label: 'Rated strength (optional)', u: 'force', blank: true },
        { k: 'low', label: 'Attachment height (optional)', u: 'len', more: true, blank: true }, { k: 'need', label: 'Required clearance (optional)', u: 'len', more: true, blank: true },
        { k: 'spans', label: 'All spans in the section, for ruling span (optional)', u: 'lenList', more: true, wide: true, blank: true },
        { k: 'dia', label: 'Conductor diameter', u: 'small', more: true, blank: true }, { k: 'ice', label: 'Ice thickness', u: 'small', more: true, value: 0 }, { k: 'wind', label: 'Wind pressure', u: 'press', more: true, value: 0 },
        { k: 't1', label: 'Temperature now', u: 'temp', more: true, si: 20 }, { k: 't2', label: 'Temperature to check', u: 'temp', more: true, si: 20 },
        { k: 'area', label: 'Conductor area', u: 'area', more: true, blank: true }, { k: 'mod', label: 'Elastic modulus', u: 'modulus', more: true, blank: true }, { k: 'alpha', label: 'Expansion coefficient', u: 'alpha', more: true, blank: true }],
      run(v) {
        const w = v.mass * M.G, c = M.catenary(w, v.span, v.sag), p = M.parabola(w, v.span, v.sag), notes = [], math = [], tiles = [['Tension at the pole', force(c.supportN)], ['Conductor length', len(c.lengthM)]];
        let sag = v.sag, tension = c.supportN, changed = false;
        const spans = list(v.spans).map(x => x * per('len')), ruling = spans.length ? M.rulingSpan(spans) : v.span;
        if (spans.length) tiles.push(['Ruling span', len(ruling)]);
        const load = M.loadedWeight({ massKgM: v.mass, diameterM: v.dia ?? 0, iceM: v.ice ?? 0, windPa: v.wind ?? 0 });
        if (load.resultantN > load.bareN * (1 + 1e-9) || Math.abs(v.t2 - v.t1) > 1e-9) {
          if ([v.area, v.mod, v.alpha].some(x => x === null)) throw new Error('Enter the conductor area, elastic modulus and expansion coefficient to check a temperature, ice or wind change.');
          // Sag scales with span squared inside one tension section, so solve on the ruling span.
          const s = M.changeOfState({ h1N: p.horizontalN, w1Nm: w, w2Nm: load.resultantN, spanM: ruling, areaM2: v.area, modulusPa: v.mod, alphaPerC: v.alpha, t1C: v.t1, t2C: v.t2 });
          sag = load.resultantN * v.span ** 2 / (8 * s.horizontalN); tension = Math.hypot(s.horizontalN, load.resultantN * v.span / 2); changed = true;
          tiles.push(['Tension after change', force(tension), 'warn'], ['Sag after change', len(sag), 'warn']);
          if (load.windN) { tiles.push(['Swing in wind', n(load.swingDeg, 3) + '°']); notes.push('With wind, sag is measured along the swung conductor.'); }
          math.push(`Load per ${unit('len')} after change: ${force(load.resultantN * per('len'))}. Elastic change of state, no creep.`);
        }
        if (v.rbs !== null) { const q = Math.max(tension, c.supportN) / v.rbs * 100; tiles.push(['Share of rated strength', pct(q), q > 100 ? 'bad' : '']); if (q > 100) notes.push('Tension is more than the rated strength entered.'); else notes.push('Use your utility’s tension limit, not the rated strength.'); }
        if (v.low !== null) { const drop = Math.max(sag, v.sag), clear = v.low - drop; if (clear <= 0) throw new Error('The sag reaches the ground at this attachment height.'); const ok = v.need === null ? '' : clear >= v.need ? 'ok' : 'bad'; tiles.push(['Lowest point above ground', len(clear), ok]); if (ok === 'bad') notes.push('The lowest point is below the clearance entered.'); }
        if (v.sag / v.span > .1) notes.push('Sag is more than 10% of the span, so the simple formula is out by ' + pct(Math.abs(p.horizontalN / c.horizontalN - 1) * 100) + '. The answer uses the exact curve.');
        const depth = Math.max(22, Math.min(86, v.sag / v.span * 900)), pic = svg(190, pole(40, 40, 168) + pole(320, 40, 168) + l(16, 168, 344, 168) + `<path d="M40,48Q180,${48 + 2 * depth} 320,48" class="wire"/>` + `<path d="M40,48H320" class="line" stroke-dasharray="4 5" opacity=".5"/>` + l(180, 48, 180, 48 + depth) + t(186, 48 + depth / 2 + 4, len(v.sag), 'num', 'start') + arrow(48, 48, 118, 48) + t(83, 38, force(c.horizontalN), 'num') + t(180, 20, 'Sag drawn larger than scale', 'soft') + t(180, 184, len(v.span) + ' span', 'num'), `Span ${len(v.span)}, sag ${len(v.sag)}, horizontal tension ${force(c.horizontalN)}`);
        return { head: [force(c.horizontalN), 'horizontal tension in each conductor'], tiles, pic, notes, math: ['Simple formula: H = w × L² ÷ (8 × sag) = ' + force(p.horizontalN), 'Exact catenary: H = ' + force(c.horizontalN) + ', at the support T = H + w × sag = ' + force(c.supportN), ...math, 'Both supports at the same height.'] };
      }
    },
    'pole-guy': {
      fields: [{ k: 'type', label: 'Pole', type: 'select', value: 'angle', options: () => [['angle', 'Line angle'], ['dead', 'Dead end']] }, { k: 'angle', label: 'Line angle (degrees)', value: 30, when: v => v.type === 'angle' },
        { k: 'tension', label: 'Tension per conductor', u: 'force', si: 1000 * LB }, { k: 'count', label: 'Number of conductors', value: 3 },
        { k: 'hp', label: 'Conductor height', u: 'len', si: 10.668 }, { k: 'hg', label: 'Guy attachment height', u: 'len', si: 10.0584 }, { k: 'lead', label: 'Anchor lead', u: 'len', si: 6.096 },
        { k: 'strength', label: 'Guy or anchor strength (optional)', u: 'force', blank: true }, { k: 'factor', label: 'Design factor', blank: true, when: v => String(v.strength ?? '') !== '' },
        { k: 'wind', label: 'Wind on conductor, per metre or foot', u: 'forceLen', more: true, value: 0 }, { k: 'a', label: 'Span A', u: 'len', more: true, si: 60.96 }, { k: 'b', label: 'Span B', u: 'len', more: true, si: 60.96, when: v => v.type === 'angle' }],
      run(v) {
        const dead = v.type === 'dead', f = M.poleForces({ tensionN: v.tension, conductors: v.count, angleDeg: v.angle, deadEnd: dead, windNm: v.wind ?? 0, spanA: v.a ?? 0, spanB: v.b ?? 0 });
        const g = M.guy({ pullN: f.totalN, pullHeightM: v.hp, guyHeightM: v.hg, leadM: v.lead, strengthN: v.strength, factor: v.factor }), notes = [];
        const tiles = [['Pull on the pole', force(f.totalN)], ['Guy pushes pole down', force(g.downN)], ['Guy angle', n(g.angleDeg, 3) + '°'], ['Guy length', len(g.lengthM)], ['Ground moment, no guy', moment(g.groundMomentNm)]];
        if (g.allowedN) { tiles.push(['Guy load', pct(g.percent) + (g.within ? ' of allowed' : ' · over'), g.within ? 'ok' : 'bad']); if (!g.within) notes.push('Guy tension is more than the allowed load.'); }
        if (v.hg < v.hp * .9) notes.push('The guy is well below the conductors. The pole bends above the guy. Check pole strength there.');
        if (dead && v.wind) notes.push('Wind acts across the line. One guy in line with the conductors does not hold it.');
        const base = 188, k = 132 / Math.max(v.hp, v.hg), X = 215, yp = base - v.hp * k, yg = base - v.hg * k, gx = X - Math.min(180, Math.max(40, v.lead * k));
        const side = pole(X, Math.min(yp, yg) - 8, base) + l(14, base, 346, base) + arrow(X, yp, X + 72, yp) + t(X + 66, yp - 10, force(f.totalN), 'num') + `<path d="M${X},${yg}L${gx},${base}" class="guy"/><circle cx="${gx}" cy="${base}" r="5" class="body"/>` + t((X + gx) / 2 - 10, (yg + base) / 2 - 8, force(g.tensionN), 'num', 'end') + dims(gx, X, base + 10, len(v.lead));
        const a = (v.angle || 0) * Math.PI / 360, plan = dead ? t(300, 128, 'Plan', 'soft') + `<path d="M270,150H334" class="wire"/><circle cx="270" cy="150" r="5" class="body"/>` : t(300, 112, 'Plan', 'soft') + `<path d="M${300 - 34 * Math.cos(a)},${138 + 34 * Math.sin(a)}L300,138L${300 + 34 * Math.cos(a)},${138 + 34 * Math.sin(a)}" class="wire"/><circle cx="300" cy="138" r="5" class="body"/>` + (v.angle ? arrow(300, 142, 300, 170) : '');
        return { head: [force(g.tensionN), 'guy and anchor tension'], tiles, pic: svg(218, side + plan, `Guy tension ${force(g.tensionN)}, pole pull ${force(f.totalN)}`), notes, math: [dead ? 'Dead end pull = tension × conductors' : 'Angle pull = 2 × tension × sin(angle ÷ 2) × conductors', 'Guy tension = pull × conductor height ÷ guy height ÷ cos(guy angle)', 'The pole is treated as hinged at the ground, so the guy carries all the pull.', 'Enter the loaded tension for your utility’s ice and wind case. Pole, soil and anchor strength are separate checks.'] };
      }
    },
    'transformer-taps': {
      fields: [{ k: 'vp', label: 'Rated primary (V)', value: 600 }, { k: 'vs', label: 'Rated secondary (V)', value: 208 }, { k: 'measured', label: 'Measured secondary (V)', value: 198 }, { k: 'want', label: 'Wanted secondary (V)', value: 208 },
        { k: 'now', label: 'Tap in use now', type: 'select', value: '0', options: v => tapList(v).map(p => [String(p), tapName(p) + ' · ' + volts((Number(v.vp) || 0) * (1 + p / 100))]) }, { k: 'actual', label: 'Actual primary (V, optional)', blank: true },
        { k: 'step', label: 'Tap step (%)', value: 2.5, more: true }, { k: 'up', label: 'Taps above rated', value: 2, more: true }, { k: 'down', label: 'Taps below rated', value: 2, more: true },
        { k: 'kind', label: 'Tap changer', type: 'select', value: 'off', more: true, options: () => [['off', 'De-energized only'], ['on', 'On-load']] }],
      run(v, state) {
        const r = M.taps({ ratedPrimary: v.vp, ratedSecondary: v.vs, actualPrimary: v.actual, measuredSecondary: v.measured, presentTap: Number(v.now), tapPercents: tapList(state.raw), desired: v.want });
        const chosen = r.rows.find(x => x.percent === state.compare) || r.best, best = chosen === r.best, notes = [], order = r.rows.map(x => x.percent), moves = order.indexOf(chosen.percent) - order.indexOf(Number(v.now));
        if (v.kind === 'off') notes.push('De-energized tap changer: isolate, lock out, test and ground before moving it. Follow the nameplate and manufacturer’s steps.'); else notes.push('On-load tap changer: operate it only by the utility’s or manufacturer’s procedure.');
        if (Math.abs(r.best.error) / v.want > .05) notes.push('No tap gets within 5% of the wanted voltage. Check the supply, the load and the transformer ratio.');
        const top = r.rows[0], bottom = r.rows.at(-1); if (r.rows.length > 1 && (chosen === top || chosen === bottom)) notes.push('This is the last tap. There is no more adjustment that way.');
        const h = Math.min(30, 230 / r.rows.length), high = Math.max(...r.rows.map(x => x.secondary), v.want), y = i => 24 + i * h;
        const pic = svg(Math.max(120, 34 + r.rows.length * h), t(60, 14, 'Primary tap', 'soft') + t(230, 14, 'Secondary at each tap', 'soft') + r.rows.map((x, i) => { const w = 165 * x.secondary / high, on = x === chosen, now = x.percent === Number(v.now) && v.measured !== null; return `<g role="button" tabindex="0" data-tap="${x.percent}" aria-pressed="${on}" aria-label="${esc(tapName(x.percent) + (now ? ' · now' : '') + ' ' + volts(x.secondary) + (x === r.best ? ' closest' : ''))}"><rect x="2" y="${y(i)}" width="356" height="${h - 3}" rx="5" fill="transparent"/><rect x="112" y="${y(i) + 2}" width="${w}" height="${h - 7}" rx="4" class="${on ? 'on' : 'body'}"/>${t(6, y(i) + h / 2 + 3, tapName(x.percent) + (now ? ' · now' : ''), on ? 'num' : '', 'start')} ${t(118, y(i) + h / 2 + 3, volts(x.secondary), 'num' + (on ? ' onText' : ''), 'start')} ${x === r.best ? t(354, y(i) + h / 2 + 3, 'closest', 'num', 'end') : ''}</g>`; }).join('') + l(112 + 165 * v.want / high, 20, 112 + 165 * v.want / high, y(r.rows.length) - 2, 'guy'), 'Secondary voltage at each tap');
        const tiles = [[v.measured !== null ? 'Now' : 'At rated tap', volts(v.measured ?? v.actual * v.vs / v.vp)], ['After', volts(chosen.secondary)], ['From wanted', (chosen.error > 0 ? '+' : '') + n(chosen.error, 3) + ' V', Math.abs(chosen.error) / v.want > .05 ? 'warn' : 'ok']];
        if (v.measured !== null) tiles.push(['Move', moves === 0 ? 'No change' : Math.abs(moves) + (Math.abs(moves) === 1 ? ' step ' : ' steps ') + (moves > 0 ? 'down' : 'up')]);
        if (chosen.supplyPercent !== null) tiles.push(['Supply vs tap rating', pct(chosen.supplyPercent), chosen.supplyPercent > 105 ? 'warn' : '']);
        if (r.dropPercent !== null) tiles.push(['Drop inside transformer', pct(r.dropPercent), r.dropPercent < 0 ? 'warn' : '']); if (r.dropPercent < 0) notes.push('The measured secondary is higher than the ratio allows. Check the tap in use, the readings and any capacitors.');
        return { head: [tapName(chosen.percent), best ? 'closest tap · about ' + volts(chosen.secondary) : 'about ' + volts(chosen.secondary)], tiles, pic, notes, math: ['Taps are on the primary. A lower primary tap raises the secondary.', v.measured !== null ? 'New secondary = measured secondary × present tap volts ÷ new tap volts' : 'Secondary = actual primary × rated secondary ÷ tap volts, with no load', 'Ratio now ' + (r.ratioNow ? n(r.ratioNow) : '—') + ', ratio needed ' + n(r.ratioNeeded), 'Voltage changes with load. Measure again at light and full load.'] };
      }
    },
    'transformer-connections': {
      modes: [['single', 'One unit'], ['bank', '3-phase bank'], ['parallel', 'In parallel']],
      fields: [{ k: 'coil', label: 'Each secondary coil (V)', value: 120, mode: 'single' }, { k: 'kva', label: 'Transformer kVA', value: 25, mode: 'single' },
        { k: 'hv', label: 'Primary coil (V)', value: 7200, mode: 'single' }, { k: 'polarity', label: 'Polarity', type: 'select', value: 'add', mode: 'single', options: () => [['add', 'Additive'], ['sub', 'Subtractive']] }, { k: 'test', label: 'Polarity test voltage (V)', value: 120, mode: 'single', more: true },
        { k: 'conn', label: 'Bank connection (primary–secondary)', type: 'select', wide: true, value: 'delta-wye', mode: 'bank', options: () => [['delta-wye', 'Delta–wye'], ['delta-delta', 'Delta–delta'], ['wye-delta', 'Wye–delta'], ['wye-wye', 'Wye–wye'], ['open-delta', 'Open delta, two units']] },
        { k: 'line', label: 'Primary line voltage (V)', value: 7200, mode: 'bank' }, { k: 'each', label: 'kVA of each unit', value: 25, mode: 'bank' }, { k: 'cp', label: 'Primary coil rating (V)', value: 7200, mode: 'bank' }, { k: 'cs', label: 'Secondary coil rating (V)', value: 120, mode: 'bank' }, { k: 'rev', label: 'Reverse one unit to see the fault', type: 'check', mode: 'bank' },
        { k: 'k1', label: 'Unit 1 kVA', value: 25, mode: 'parallel' }, { k: 'k2', label: 'Unit 2 kVA', value: 25, mode: 'parallel' }, { k: 'z1', label: 'Unit 1 impedance (%)', value: 2.5, mode: 'parallel' }, { k: 'z2', label: 'Unit 2 impedance (%)', value: 2.5, mode: 'parallel' },
        { k: 'p1', label: 'Unit 1 primary tap (V)', value: 7200, mode: 'parallel' }, { k: 'p2', label: 'Unit 2 primary tap (V)', value: 7200, mode: 'parallel' }, { k: 's1', label: 'Unit 1 secondary (V)', value: 240, mode: 'parallel' }, { k: 's2', label: 'Unit 2 secondary (V)', value: 240, mode: 'parallel' }, { k: 'load', label: 'Load (kVA, optional)', blank: true, mode: 'parallel', wide: true },
        { k: 'okPol', label: 'Polarity confirmed the same', type: 'check', mode: 'parallel' }, { k: 'okShift', label: 'Phase shift confirmed the same', type: 'check', mode: 'parallel' }, { k: 'okSeq', label: 'Phase sequence confirmed the same (or single-phase)', type: 'check', mode: 'parallel' }],
      run(v, state) { return { single, bank, parallel }[state.mode](v, state); }
    },
    'service-voltage': {
      fields: [{ k: 'kw', label: 'New load (kW)', value: 2000 }, { k: 'pf', label: 'Power factor', value: .9 },
        { k: 'existing', label: 'Existing feeder', type: 'select', value: '4160', options: () => [['', 'None or unknown'], ...M.SERVICE_LEVELS.map(x => [String(x.ll), x.name])] }, { k: 'used', label: 'Load on it now (A)', value: 150 },
        { k: 'amp', label: 'Feeder ampacity (A)', value: 400 }, { k: 'km', label: 'Feeder length', u: 'dist', value: 3 }, { k: 'r', label: 'Conductor resistance', u: 'perKm', value: .2 }, { k: 'x', label: 'Conductor reactance', u: 'perKm', value: .35 },
        { k: 'limit', label: 'Voltage drop limit (%)', value: 5, more: true }, { k: 'growth', label: 'Load growth (%)', value: 0, more: true }, { k: 'cap', label: 'Substation capacity (MVA)', blank: true, more: true }, { k: 'load', label: 'Substation load now (MVA)', value: 0, more: true }, { k: 'motor', label: 'Largest motor starting kVA', blank: true, more: true }, { k: 'fault', label: 'Fault level at the service (MVA)', blank: true, more: true }],
      run(v) {
        const r = M.serviceVoltage({ kw: v.kw, pf: v.pf, growthPercent: v.growth ?? 0, lengthKm: v.km, r: v.r, x: v.x, ampacity: v.amp, dropLimit: v.limit, existingLL: v.existing, existingAmps: v.used, stationMva: v.cap, stationLoadMva: v.load ?? 0, motorKva: v.motor, faultMva: v.fault });
        const words = { 'dedicated-feeder': 'The existing feeder is too full, but the load alone would fit. A dedicated feeder at this voltage may work.', 'higher-voltage': 'The load does not fit on the existing feeder voltage with this conductor. Look at a higher voltage.', substation: 'The load is more than the spare substation capacity entered. New substation capacity may be needed.', 'none-fit': 'No listed voltage fits with this conductor and length. Try a larger conductor, more feeders or a dedicated substation.' }, notes = r.flags.map(f => words[f]);
        notes.push('Only the utility can confirm voltage, capacity and connection.');
        const tiles = [['Load', n(r.kva) + ' kVA']]; if (r.present) tiles.push(['Existing feeder after', pct(r.present.loadingPercent), r.present.thermalOk ? 'ok' : 'bad'], ['Existing feeder drop', pct(r.present.dropPercent), r.present.dropOk ? 'ok' : 'bad']);
        if (r.station) tiles.push(['Substation spare', n(r.station.spareMva) + ' MVA', r.station.ok ? 'ok' : 'bad']); if (r.motorDipPercent !== null) tiles.push(['Motor starting dip', pct(r.motorDipPercent)]);
        const near = r.lowest ? r.rows.indexOf(r.lowest) : r.rows.length - 1, show = r.rows.filter((x, i) => x.shared || Math.abs(i - near) <= 2);
        const row = x => `<tr class="${x === r.lowest ? 'pick' : ''}"><th scope="row">${esc(x.name)}</th><td>${amps(x.amps)}</td><td>${pct(x.loadingPercent)}</td><td>${pct(x.dropPercent)}</td><td>${x.ok ? '✓ Fits' : '✕ ' + (!x.thermalOk ? 'Current' : 'Drop')}</td></tr>`;
        const table = rows => `<table><thead><tr><th>Voltage</th><th>Load</th><th>Feeder</th><th>Drop</th><th>Result</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table>`;
        return { head: [r.lowest ? r.lowest.name : 'None fits', r.lowest ? 'lowest voltage that fits · ' + amps(r.lowest.amps) : 'with this feeder'], tiles, notes, html: table(show) + `<details><summary>All ${r.rows.length} voltages</summary>${table(r.rows)}</details>`, math: ['Three-phase amps = kVA × 1000 ÷ (√3 × line-to-line volts). 120/240 V is single-phase.', 'Drop = √3 × amps × (R × pf + X × sin θ) × length ÷ volts', 'Existing load counts only on the existing feeder voltage. Other rows are a new feeder with the same conductor.', 'Drop is for the new load only. Insulation, protection and fault rating are not checked.', 'Line-to-neutral: ' + r.rows.map(x => x.name + ' → ' + volts(x.ln)).slice(3).join(', ')] };
      }
    }
  };
  function tapList(v) { const s = Number(v.step), up = Number(v.up), down = Number(v.down); if (!(s > 0) || !Number.isInteger(up) || !Number.isInteger(down) || up < 0 || down < 0 || up + down > 32) return [0]; return Array.from({ length: up + down + 1 }, (_, i) => Math.round((up - i) * s * 1000) / 1000); }
  const tapName = p => p === 0 ? 'Rated' : (p > 0 ? '+' : '−') + Math.abs(p) + '%';

  /* ---- transformer connection simulator ---- */
  // Install steps cover building transformers only, so a utility voltage gets no link.
  const install = (config, kva, pv, sv) => pv <= 750 && sv <= 750 ? `<p><a href="/transformer-install.html#${new URLSearchParams({ config, kva: Math.round(kva * 100) / 100, pv, sv: Math.round(sv) })}">Install steps for this connection</a></p>` : '';
  function single(v, state) {
    const r = M.singlePhase({ coilVolts: v.coil, kva: v.kva, jumpers: state.jumpers }), test = M.polarityTest(v.test, v.hv / (2 * v.coil)), add = v.polarity === 'add';
    const say = { open: ['No jumpers', 'tap two bushings to join them'], series: [volts(r.output), 'coils in series'], 'series-reversed-order': [volts(r.output), 'coils in series, joined at X1–X4'], parallel: [volts(r.output), 'coils in parallel'], opposed: ['Half joined', 'one more jumper puts the coils in parallel'], short: ['Short circuit', volts(Math.max(...r.faults.map(f => f.volts), 0)) + ' across the last jumper'], custom: ['Check jumpers', 'not a usual connection'] }[r.kind];
    const tiles = [], notes = [];
    if (r.amps) tiles.push(['Full-load current', amps(r.amps)], ['In each coil', amps(r.coilAmps)]);
    if (r.kind === 'series') tiles.push(['X1 to X2–X3', volts(v.coil)], ['X2–X3 to X4', volts(v.coil)], ['X1 to X4', volts(2 * v.coil)]);
    if (r.kind === 'series') notes.push('X2–X3 is the centre tap. It gives ' + volts(v.coil) + ' to each live end and ' + volts(2 * v.coil) + ' between them.');
    if (r.kind === 'short') notes.push('This closes a loop with voltage in it. Current is limited only by the winding impedance.');
    if (r.kind === 'parallel') notes.push('Both coils must have the same voltage and polarity, or current circulates between them.');
    if (r.kind === 'opposed') notes.push('Check for 0 V across the open pair before closing it.');
    notes.push('Backfeed: ' + volts(2 * v.coil) + ' on the secondary can put about ' + volts(v.hv) + ' on the primary. Treat both sides as live until isolated, tested and grounded.');
    // Bushings left to right as X1 X2 X3 X4; coil marks keep the odd terminals the same polarity.
    const x = { X1: 60, X2: 140, X3: 220, X4: 300 }, y = 128, H = add ? ['H2', 'H1'] : ['H1', 'H2'];
    const coil = (a, b, yy) => `<path d="M${a},${yy}${Array.from({ length: 4 }, () => `a${(b - a) / 8},9 0 0 1 ${(b - a) / 4},0`).join('')}" class="line"/>`;
    const jumps = state.jumpers.map(([a, b]) => { const d = 26 + Math.abs(x[a] - x[b]) / 7, bad = r.faults.some(f => f.a === [a, b].sort()[0] && f.b === [a, b].sort()[1]); return `<path d="M${x[a]},${y + 14}C${x[a]},${y + 14 + d} ${x[b]},${y + 14 + d} ${x[b]},${y + 14}" class="${bad ? 'force' : 'wire'}"/>`; }).join('');
    const bush = Object.entries(x).map(([k, px]) => `<g role="button" tabindex="0" data-bush="${k}" aria-pressed="${state.pick === k}" aria-label="Bushing ${k}"><circle cx="${px}" cy="${y}" r="22" fill="transparent"/><circle cx="${px}" cy="${y}" r="15" class="${state.pick === k ? 'on' : 'body'}"/>${t(px, y + 4, k, state.pick === k ? 'onText' : '')}</g>`).join('');
    const mark = Object.entries(x).map(([k, px]) => `<text x="${px + 20}" y="${y - 14}" class="num" data-sign="${k === 'X1' || k === 'X3' ? 1 : -1}">${k === 'X1' || k === 'X3' ? '+' : '−'}</text>`).join('');
    const pic = svg(206, `<rect x="24" y="34" width="312" height="100" rx="14" class="body"/>` + [[60, H[0]], [300, H[1]]].map(([px, k]) => `<circle cx="${px}" cy="30" r="14" class="body"/>` + t(px, 34, k) + `<text x="${px + 18}" y="24" class="num" data-sign="${k === 'H1' ? 1 : -1}">${k === 'H1' ? '+' : '−'}</text>`).join('') + coil(60, 300, 62) + t(180, 52, volts(v.hv), 'num') + coil(60, 140, 100) + coil(220, 300, 100) + t(100, 86, volts(v.coil), 'num') + t(260, 86, volts(v.coil), 'num') + Object.values(x).map(px => l(px, 100, px, y - 15)).join('') + jumps + bush + mark, `Transformer with four secondary bushings. ${say[0]}, ${say[1]}`);
    const volt = r.readings.map(q => `<tr><th scope="row">${q.a} to ${q.b}</th><td>${q.volts === null ? 'Not connected' : volts(q.volts)}</td></tr>`).join('');
    return { head: say, bad: r.kind === 'short', tiles, notes, pic, animate: true, html: `<div class="actions"><button type="button" data-set="series">Series ${n(2 * v.coil)} V</button><button type="button" data-set="parallel">Parallel ${n(v.coil)} V</button><button type="button" data-set="clear">Clear</button></div>${r.kind === 'series' ? install('single-3w', v.kva, v.hv, 2 * v.coil) : r.kind === 'parallel' ? install('single-2w', v.kva, v.hv, v.coil) : ''}<details><summary>Voltage between bushings</summary><table>${volt}</table></details>`,
      math: ['Odd bushings (X1, X3) have the same polarity as H1 at the same instant.', add ? 'Additive: H1 and X1 are diagonally opposite.' : 'Subtractive: H1 and X1 are side by side.', `Polarity test: apply ${volts(v.test)} to H1–H2 and join the primary and secondary bushings on one side. Across the other side a meter reads ${n(test.subtractive, 5)} V if subtractive, ${n(test.additive, 5)} V if additive.`, 'Labels follow common practice. Always confirm the nameplate.'] };
  }
  const waves = (items, w0 = 168) => { const colour = ['var(--ewb-accent)', 'var(--ewb-warn)', 'var(--ewb-ok)'], big = Math.max(...items.map(i => Math.hypot(...i.v))) || 1; return items.map((it, k) => { const a = Math.atan2(it.v[1], it.v[0]), m = Math.hypot(...it.v) / big * 44; return `<path fill="none" stroke="${colour[k]}" stroke-width="2.5" d="${Array.from({ length: 61 }, (_, i) => (i ? 'L' : 'M') + (w0 + i * 3).toFixed(1) + ',' + (78 - m * Math.cos(i / 60 * 2 * Math.PI + a)).toFixed(1)).join('')}"/><path fill="none" stroke="${colour[k]}" stroke-width="3" data-phasor="${m},${a}" d="M78,78L${78 + m * 1.25 * Math.cos(a)},${78 - m * 1.25 * Math.sin(a)}"/>` + t(w0 + 20 + k * 62, 148, it.name, 'num') + `<path d="M${w0 - 8 + k * 62},144h10" stroke="${colour[k]}" stroke-width="4"/>`; }).join('') + `<circle cx="78" cy="78" r="58" class="line" opacity=".3"/>` + l(w0, 78, w0 + 180, 78) + `<path data-cursor="${w0}" d="M${w0},24V132" class="guy"/>`; };
  function bank(v) {
    const r = M.bank({ connection: v.conn, lineVolts: v.line, coilPrimary: v.cp, coilSecondary: v.cs, kvaEach: v.each, reversed: v.rev }), notes = [], size = p => Math.hypot(...p), L = r.line;
    const tiles = [['Bank capacity', n(r.capacityKva) + ' kVA'], ['a–b', volts(size(L.ab))], ['b–c', volts(size(L.bc))], ['c–a', volts(size(L.ca))]];
    if (r.neutralVolts) tiles.push(['Line to neutral', volts(r.neutralVolts)]); if (r.secondaryAmps) tiles.push(['Full-load current', amps(r.secondaryAmps)]);
    if (r.balanced && !r.fault) tiles.push(['Phase shift', r.shiftDeg === 0 ? '0°' : Math.abs(n(r.shiftDeg)) + '° ' + (r.shiftDeg < 0 ? 'lag' : 'lead')]);
    if (r.closing !== null) tiles.push(['Across open corner', volts(r.closing < 1e-6 * v.cs ? 0 : r.closing), r.fault ? 'bad' : 'ok']);
    if (Math.abs(r.coilPercent - 100) > .5) { tiles.push(['Primary coil gets', pct(r.coilPercent) + ' of rating', r.coilPercent > 105 ? 'bad' : 'warn']); notes.push(r.coilPercent > 105 ? 'This connection puts more than rated voltage on the primary coils.' : 'The primary coils get less than rated voltage, so the secondary is low.'); }
    if (r.fault) notes.push('One unit is reversed. Closing this delta puts ' + volts(r.closing) + ' around the loop. That is a short circuit.'); else if (!r.balanced) notes.push('One unit is reversed. The line voltages are uneven and three-phase loads will be damaged.');
    if (r.closing !== null && !r.fault) notes.push('Before closing any delta, measure across the open corner. It should be close to 0 V.');
    if (v.conn === 'open-delta') notes.push('Two units in open delta carry 57.7% of a full three-unit bank, not two thirds.');
    if (v.conn === 'wye-wye' || v.conn === 'wye-delta') notes.push('How the primary neutral is connected matters here. Follow the utility standard. Do not copy it to a building transformer.');
    const pic = svg(156, waves([{ name: 'a–b', v: L.ab }, { name: 'b–c', v: L.bc }, { name: 'c–a', v: L.ca }]), 'Secondary phasors and waveforms');
    const good = r.balanced && !r.fault;
    return { head: [good ? volts(r.secondaryLine) + (r.neutralVolts ? ' / ' + n(r.neutralVolts) + ' V' : '') : r.fault ? 'Short circuit' : 'Uneven voltage', good ? 'secondary line' + (r.neutralVolts ? ' / neutral' : ' to line') : 'one unit reversed'], bad: !good, tiles, notes, pic, animate: true,
      html: `${good && { 'delta-wye': 1, 'delta-delta': 1 }[v.conn] ? install(v.conn === 'delta-wye' ? 'bank-wye' : 'bank-delta', r.capacityKva, v.line, r.secondaryLine) : ''}<details><summary>Connections</summary><table><thead><tr><th></th><th>H1</th><th>H2</th><th>X1</th><th>X2</th></tr></thead>${r.wiring.map(w => `<tr><th scope="row">${w.name}</th><td>${w.h1}</td><td>${w.h2}</td><td>${w.x1}</td><td>${w.x2}</td></tr>`).join('')}</table></details>`, math: ['Capacity: three units 3 × kVA, open delta √3 × kVA', 'Wye line voltage = √3 × coil voltage. Delta line voltage = coil voltage.', 'Ideal units with equal ratings. The phase shift is for the connections listed.'] };
  }
  function parallel(v) {
    const r = M.parallel([{ kva: v.k1, z: v.z1, primary: v.p1, secondary: v.s1 }, { kva: v.k2, z: v.z2, primary: v.p2, secondary: v.s2 }], { samePolarity: v.okPol, samePhaseShift: v.okShift, sameSequence: v.okSeq, loadKva: v.load });
    const ratio = r.ratioGapPercent > 1e-6, stop = r.stops.length > 0, notes = [...r.stops]; if (ratio) notes.push('The ratios differ, so current circulates even with no load.'); if (r.usableKva < r.totalKva * .9999) notes.push('The unit with the lower impedance fills up first, so the full ' + n(r.totalKva) + ' kVA is not usable.');
    notes.push('Matching polarity alone is not enough. Also check X/R ratio, taps, neutral grounding, fault current and protection.');
    const tiles = [['Unit 1 share', pct(r.share[0] * 100)], ['Unit 2 share', pct(r.share[1] * 100)], ['Combined rating', n(r.totalKva) + ' kVA'], ['Circulating current', pct(r.circulatingPercent), ratio ? 'warn' : 'ok']];
    if (r.loads) r.loads.forEach((x, i) => tiles.push([`Unit ${i + 1} at this load`, pct(x.percent), x.percent > 100 ? 'bad' : 'ok']));
    const unitBox = (y, i, k) => `<rect x="120" y="${y}" width="120" height="46" rx="9" class="body"/>` + t(180, y + 20, `Unit ${i} · ${n(k)} kVA`, 'num') + t(180, y + 37, pct(r.share[i - 1] * 100) + ' of load') + `<path d="M60,${y + 23}H120M240,${y + 23}H300" class="wire" style="stroke-width:${2 + 6 * r.share[i - 1]}"/>`;
    return { head: [n(r.usableKva) + ' kVA', stop ? 'possible, once the checks below are confirmed' : ratio ? 'before circulating current is allowed for' : 'usable before one unit is full'], tiles, notes, pic: svg(150, l(60, 20, 60, 134) + l(300, 20, 300, 134) + unitBox(20, 1, v.k1) + unitBox(88, 2, v.k2) + t(30, 80, 'Supply') + t(330, 80, 'Load'), 'Two transformers in parallel'), math: ['Share of load = (kVA ÷ %Z) ÷ sum of (kVA ÷ %Z)', 'Usable kVA = the load where the first unit reaches its rating', 'Circulating current is a percent of the smaller unit’s rated current, with equal impedance angles.'] };
  }

  /* ---- page ---- */
  const tool = tools[name] || window.EWBToolPage({ M, UNITS, n, len, volts, amps, pct, unit, per, svg, t, l, dims, esc, isImperial: () => imperial }), KEY = 'ewb.utility.v1.' + name, state = { raw: {}, mode: tool.modes?.[0][0], jumpers: [['X2', 'X3']], pick: null, compare: null };
  let saved = null; try { saved = JSON.parse(store.get(KEY)); } catch (e) { saved = null; }
  const show = v => String(Number(v.toPrecision(5))), kindOf = f => f.u === 'lenList' ? 'len' : f.u;
  const conductor = () => M.CONDUCTORS.find(c => c.id === state.raw.conductor);
  function useConductor() { const c = conductor(); if (!c) return; state.raw.mass = String(imperial ? c.lbFt : c.kgM); if (name === 'sag-tension') { state.raw.dia = c.diameterMm ? show(fromSi('small', c.diameterMm / 1000)) : ''; state.raw.rbs = c.strengthLb ? show(fromSi('force', c.strengthLb * LB)) : ''; } }
  for (const f of tool.fields) { const start = f.type === 'check' ? false : f.blank ? '' : imperial && f.im !== undefined ? String(f.im) : f.si !== undefined ? show(UNITS[f.u] ? fromSi(f.u, f.si) : f.si) : f.value === undefined ? '' : ['dist', 'perKm'].includes(f.u) ? show(fromSi(f.u, f.value)) : String(f.value); state.raw[f.k] = start; }
  if (conductor()) useConductor();
  if (saved && saved.units === (imperial ? 'imperial' : 'metric') && saved.raw) { for (const f of tool.fields) if (typeof saved.raw[f.k] === typeof state.raw[f.k]) state.raw[f.k] = saved.raw[f.k]; if (tool.modes?.some(m => m[0] === saved.mode)) state.mode = saved.mode; }
  // A link can open one task directly: ?task=fence
  // It does not change the task the plain page remembers.
  let linkedFrom = null;
  if (tool.picker) { const asked = new URLSearchParams(location.search).get('task'); if (tool.modes.some(m => m[0] === asked)) { linkedFrom = state.mode; state.mode = asked; } }
  // A worksheet can hand over its answer in the address: #task=motor&amps=60. Those values are shown, but not remembered for next time.
  const handed = tool.fromLink?.(new URLSearchParams(location.hash.slice(1)));
  if (handed) { Object.assign(state.raw, handed.raw); state.mode = handed.mode; state.borrowed = true; }
  const picker = () => `<label class="field task"><span>${esc(tool.picker)}</span><select id="task">${[...new Set(tool.modes.map(m => m[2]))].map(g => `<optgroup label="${esc(g)}">${tool.modes.filter(m => m[2] === g).map(([k, s]) => `<option value="${k}" ${k === state.mode ? 'selected' : ''}>${esc(s)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;

  host.innerHTML = `<div class="unit-bar"><a href="/start.html?category=${tool.category || 'utility'}">← Tools</a><div class="seg" role="group" aria-label="Units"><button type="button" data-units="metric">Metric</button><button type="button" data-units="imperial">Imperial</button></div></div><h1>${esc(title)}</h1>` + (tool.picker ? picker() : tool.modes ? `<div class="seg modes" role="group" aria-label="Type">${tool.modes.map(([k, s]) => `<button type="button" data-mode="${k}">${s}</button>`).join('')}</div>` : '') + `<div class="work"><section class="card" aria-label="Result"><div class="answer" id="answer" role="status" aria-live="polite"></div><div class="picture" id="picture"></div><div class="tiles" id="tiles"></div><div id="extra"></div><ul class="alerts" id="alerts"></ul></section><section class="card" aria-label="Inputs"><div class="fields" id="fields"></div><details id="more"><summary>More options</summary><div class="fields" id="moreFields"></div></details><details><summary>How this is worked out</summary><div id="math"></div><p class="hint">${esc(tool.planning || planning)}</p></details><div class="actions"><button type="button" id="play" hidden>Pause</button><button type="button" id="copy">Copy result</button><button type="button" id="reset">Reset</button></div></section></div>`;
  const $ = id => document.getElementById(id), hasUnits = tool.fields.some(f => f.u);
  host.querySelector('[aria-label=Units]').hidden = !hasUnits;
  const visible = f => (!f.mode || [].concat(f.mode).includes(state.mode)) && (!f.when || f.when(state.raw, state.mode));
  function fieldHtml(f) {
    const id = 'f-' + f.k, u = f.u === 'lenList' ? unit('len') + ', separate with commas' : f.u === 'forceLen' ? (imperial ? 'lb/ft' : 'N/m') : f.u ? unit(f.u) : '';
    if (f.type === 'check') return `<label class="check"><input type="checkbox" id="${id}" data-k="${f.k}" ${state.raw[f.k] ? 'checked' : ''}>${esc(f.label)}</label>`;
    const label = f.k === 'wind' && f.u === 'forceLen' ? 'Wind on each conductor' : f.label, text = `<span>${esc(label)}${u ? ` (${esc(u)})` : ''}</span>`;
    if (f.type === 'select') return `<label class="field ${f.wide ? 'wide' : ''}">${text}<select id="${id}" data-k="${f.k}">${f.options(state.raw).map(([k, s]) => `<option value="${esc(k)}" ${String(state.raw[f.k]) === k ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` + (f.k === 'conductor' ? `<p class="hint" id="conductorNote"></p>` : '');
    return `<label class="field ${f.wide ? 'wide' : ''}">${text}<input id="${id}" data-k="${f.k}" ${f.u === 'lenList' ? 'type="text" autocomplete="off"' : 'type="text" inputmode="' + (f.u === 'temp' ? 'text' : 'decimal') + '" autocomplete="off"'} value="${esc(state.raw[f.k])}"></label>`;
  }
  function drawFields() {
    const list = tool.fields.filter(visible), open = list.filter(f => !f.more), more = list.filter(f => f.more), held = document.activeElement?.id;
    $('fields').innerHTML = open.map(fieldHtml).join(''); $('moreFields').innerHTML = more.map(fieldHtml).join(''); $('more').hidden = !more.length;
    host.querySelectorAll('[data-units]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.units === 'imperial') === imperial))); host.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    if (held?.startsWith('f-')) $(held)?.focus();
  }
  function values() {
    const out = {};
    for (const f of tool.fields) {
      if (!visible(f)) { out[f.k] = null; continue; }
      const raw = state.raw[f.k];
      if (f.type || f.u === 'lenList') { out[f.k] = raw; continue; }
      const text = String(raw).trim().replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
      if (text === '') { if (f.blank || f.more) { out[f.k] = null; continue; } throw new Error('Enter ' + (f.label[0].toLowerCase() + f.label.slice(1)).replace(' (V)', '') + '.'); }
      const v = Number(text); if (!Number.isFinite(v)) throw new Error(f.label + ' is not a number.');
      out[f.k] = f.u === 'forceLen' ? v * (imperial ? LB / FT : 1) : UNITS[f.u] ? toSi(f.u, v) : v;
    }
    return out;
  }
  let last = '';
  function render() {
    const note = $('conductorNote'); if (note) note.textContent = conductor()?.note || 'Use the manufacturer’s weight.';
    let r; const held = document.activeElement?.closest?.('[data-tap],[data-bush],[data-set],[data-pick]'), again = held && (held.dataset.pick ? `[data-pick="${held.dataset.pick}"]` : held.dataset.tap !== undefined ? `[data-tap="${held.dataset.tap}"]` : held.dataset.bush ? `[data-bush="${held.dataset.bush}"]` : `[data-set="${held.dataset.set}"]`);
    try { r = tool.run(values(), state); } catch (e) { r = { error: e.message }; }
    $('answer').className = 'answer' + (r.error || r.bad ? ' error' : ''); $('answer').toggleAttribute('data-no-answer', !!r.error); const head = r.error ? `<strong>${esc(r.error)}</strong>` : `<strong>${esc(r.head[0])}</strong><span>${esc(r.head[1])}</span>`; if ($('answer').innerHTML !== head) $('answer').innerHTML = head;
    $('picture').innerHTML = r.pic || ''; $('tiles').innerHTML = (r.tiles || []).map(([k, v, c]) => `<div class="${c || ''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    const open = [...$('extra').querySelectorAll('details')].map(d => d.open); $('extra').innerHTML = r.html || ''; [...$('extra').querySelectorAll('details')].forEach((d, i) => { d.open = !!open[i]; });
    $('alerts').innerHTML = (r.notes || []).map(s => `<li>${esc(s)}</li>`).join(''); $('math').innerHTML = (r.math || []).map(s => `<p>${esc(s)}</p>`).join('');
    $('play').hidden = !r.animate; $('copy').disabled = !!r.error;
    last = r.error ? '' : [title + (tool.picker ? ': ' + tool.modes.find(m => m[0] === state.mode)[1] : ''), r.head.join(' '), ...(r.tiles || []).map(x => x[0] + ': ' + x[1]), ...(r.notes || []), tool.planning || planning].join('\n');
    if (again) host.querySelector(again)?.focus();
    if (!state.borrowed) store.set(KEY, JSON.stringify({ units: imperial ? 'imperial' : 'metric', raw: state.raw, mode: linkedFrom || state.mode }));
  }
  function setUnits(next) {
    if (next === imperial) return;
    const si = {}; for (const f of tool.fields) { const text = String(state.raw[f.k]).trim(), k = kindOf(f); if (!f.u || !text) continue; if (f.u === 'lenList') { const parts = list(text); if (parts.every(Number.isFinite)) si[f.k] = parts.map(x => toSi('len', x)); } else if (Number.isFinite(Number(text))) si[f.k] = f.u === 'forceLen' ? Number(text) * (imperial ? LB / FT : 1) : toSi(k, Number(text)); }
    imperial = next; store.set('ewb.utility.units', imperial ? 'imperial' : 'metric');
    for (const f of tool.fields) if (f.k in si) state.raw[f.k] = f.u === 'lenList' ? si[f.k].map(x => show(fromSi('len', x))).join(', ') : f.u === 'forceLen' ? show(si[f.k] / (imperial ? LB / FT : 1)) : show(fromSi(f.u, si[f.k]));
    if (conductor()) state.raw.mass = String(imperial ? conductor().lbFt : conductor().kgM);
    drawFields(); render();
  }
  const edit = e => {
    const el = e.target, k = el.dataset?.k; if (el.id === 'task') { state.mode = el.value; $('more').open = false; drawFields(); render(); return; } if (!k) return; state.raw[k] = el.type === 'checkbox' ? el.checked : el.value; state.compare = null;
    const f = tool.fields.find(x => x.k === k);
    if (k === 'conductor') { useConductor(); drawFields(); }
    else if (k === 'mass' && conductor()) { state.raw.conductor = 'custom'; $('f-conductor').value = 'custom'; }
    else if (f.type === 'select') { drawFields(); }
    else if (k === 'strength') { const had = !!$('f-factor'); if (had !== (el.value !== '')) { const at = el.selectionStart; drawFields(); $('f-strength').setSelectionRange?.(at, at); } }
    else if (['step', 'up', 'down', 'vp'].includes(k)) { const taps = tapList(state.raw).map(String); if (!taps.includes(state.raw.now)) state.raw.now = '0'; const sel = $('f-now'); if (sel) sel.innerHTML = tool.fields.find(x => x.k === 'now').options(state.raw).map(([v, s]) => `<option value="${esc(v)}" ${v === state.raw.now ? 'selected' : ''}>${esc(s)}</option>`).join(''); }
    render();
  };
  host.addEventListener('input', edit);
  function press(e) {
    const el = e.target.closest?.('[data-units],[data-mode],[data-tap],[data-bush],[data-set],[data-pick]'); if (!el) return false; const d = el.dataset;
    if (d.units) setUnits(d.units === 'imperial');
    else if (d.mode) { state.mode = d.mode; drawFields(); render(); }
    else if (d.tap !== undefined) { state.compare = Number(d.tap); render(); }
    else if (d.pick) { const [k, value] = d.pick.split('='); state.raw[k] = value; state.compare = null; drawFields(); render(); } // A picture can choose a list field.
    else if (d.set) { state.jumpers = d.set === 'series' ? [['X2', 'X3']] : d.set === 'parallel' ? [['X1', 'X3'], ['X2', 'X4']] : []; state.pick = null; render(); }
    else if (d.bush) {
      if (!state.pick) state.pick = d.bush; else if (state.pick === d.bush) state.pick = null;
      else { const pair = [state.pick, d.bush].sort(), at = state.jumpers.findIndex(j => [...j].sort().join() === pair.join()); if (at >= 0) state.jumpers.splice(at, 1); else state.jumpers.push(pair); state.pick = null; }
      render();
    }
    return true;
  }
  host.addEventListener('click', press);
  host.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('g[role=button]') && press(e)) e.preventDefault(); });
  $('copy').addEventListener('click', async () => { const b = $('copy'); try { await navigator.clipboard.writeText(last); b.textContent = 'Copied'; } catch (e) { const a = document.createElement('textarea'); a.value = last; document.body.append(a); a.select(); b.textContent = document.execCommand('copy') ? 'Copied' : 'Copy failed'; a.remove(); } setTimeout(() => { b.textContent = 'Copy result'; }, 1500); });
  $('reset').addEventListener('click', () => { store.set(KEY, ''); if (state.borrowed) history.replaceState(null, '', location.pathname + location.search); location.reload(); });
  // One slow cycle every six seconds. Signs, phasors and the time marker move together.
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, phase = 0, then = 0;
  $('play').textContent = playing ? 'Pause' : 'Play'; $('play').addEventListener('click', () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; });
  requestAnimationFrame(function tick(now) {
    if (playing && !document.hidden) {
      phase = (phase + Math.min(100, now - then) / 6000) % 1; const a = phase * 2 * Math.PI;
      host.querySelectorAll('[data-sign]').forEach(e => { const s = Math.cos(a) >= 0 ? 1 : -1, c = s * e.dataset.sign > 0 ? '+' : '−'; if (e.textContent !== c) e.textContent = c; });
      host.querySelectorAll('[data-phasor]').forEach(e => { const [m, b] = e.dataset.phasor.split(',').map(Number); e.setAttribute('d', `M78,78L${78 + m * 1.25 * Math.cos(a + b)},${78 - m * 1.25 * Math.sin(a + b)}`); });
      const c = host.querySelector('[data-cursor]'); if (c) { const x = Number(c.dataset.cursor) + phase * 180; c.setAttribute('d', `M${x},24V132`); }
    }
    then = now; requestAnimationFrame(tick);
  });
  drawFields(); render();
})();
