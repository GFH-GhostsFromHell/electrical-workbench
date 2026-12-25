/* Fuse and breaker type: pick the kind of device after the size is known, and draw it.
   Answers come from fuse-math.js. utility-tools.js runs the page, saving and copying. */
window.EWBToolPage = function (page) {
  'use strict';
  const { svg, t, l, esc } = page, F = window.EWBFuseMath;
  const SPEED = { td: 'time-delay', fast: 'fast-acting' }, amp = a => a.toLocaleString('en-CA') + ' A';
  const inch = v => String(Number(v.toFixed(2))), mm = v => Math.round(v * 25.4);

  /* ---- drawing ---- */
  const box = (x, y, w, h, c = 'body', r = 2) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" class="${c}"/>`;
  const hole = (x, y, r) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" class="body"/>`;
  // One fuse on its side: left edge x, middle y, length w, body height h.
  function fuse(r, x, y, w, h) {
    const id = r.id, top = y - h / 2, end = Math.min(w * .22, Math.max(6, h * .7));
    if (id === 'plug') return box(x, y - 13, 26, 26, 'metal', 3) + [0, 1, 2].map(i => l(x + 5 + i * 7, y - 13, x + 9 + i * 7, y + 13)).join('') + box(x + 26, y - 18, 16, 36, 'body', 5) + box(x - 6, y - 5, 6, 10, 'solid', 1);
    if (id === 'CF') return box(x, y - h / 2, w, h, 'body', 5) + box(x + w * .2, y + h / 2, 7, 9, 'solid', 1) + box(x + w * .8 - 7, y + h / 2, 7, 9, 'solid', 1);
    const bolted = id === 'C' || id === 'L' || (id === 'T' && r.caseA > 60), blade = bolted || r.caseA > 60;
    if (!blade) {
      const cap = Math.min(w * .24, Math.max(5, h * .55)), tip = id === 'CC' ? 5 : 0;
      return box(x + cap - 1, top + 1, w - 2 * cap + 2 - tip, h - 2) + box(x, top, cap, h, 'metal') + box(x + w - cap - tip, top, cap, h, 'metal') + (tip ? box(x + w - tip, y - h * .2, tip, h * .4, 'mark', 1) : '') + (/^RK/.test(id) ? box(x + w - cap * .62, top - 1, Math.max(3, cap * .26), h + 2, 'mark', 0) : '');
    }
    const tab = bolted ? h * .55 : h * .42, off = id === 'C' ? h * .22 : 0, at = y - tab / 2 + off;
    return box(x, at, end + 2, tab, 'metal', 1) + box(x + w - end - 2, at, end + 2, tab, 'metal', 1) + box(x + end, top, w - 2 * end, h, 'body', 3) + (bolted || id === 'J' ? hole(x + end * .45, at + tab / 2, Math.max(1.5, tab * .16)) + hole(x + w - end * .45, at + tab / 2, Math.max(1.5, tab * .16)) : '') + (/^RK/.test(id) ? box(x + w - end * .62, at - 1, Math.max(3, end * .26), tab * .5, 'mark', 0) : '');
  }
  // What is printed on the fuse, when there is room for it.
  const printed = (r, amps, x, y, w, h) => w < 130 || h < 26 || r.id === 'plug' ? '' : t(x + w / 2, y - 1, r.c.name.toUpperCase(), 'num') + t(x + w / 2, y + 13, amp(amps) + (r.volts && w > 200 ? ' · ' + r.volts + ' V' : ''), '');
  function drawFuses(list, amps) {
    const rough = { CF: [2.4, 1.1], C: [4, 1.2], plug: [1.4, 1] }, size = r => r.dims || rough[r.id] || [2, .8], long = Math.max(...list.map(r => size(r)[0]));
    // Same scale for all of them, so a small fuse looks small. Never blown up past 60 units an inch, or taller than 100.
    const k = Math.min(64, 330 / long, 100 / Math.max(...list.map(r => size(r)[1]))); let y = 4, out = '', marked = false;
    list.forEach((r, i) => {
      const [L, D] = size(r), h = Math.max(D * k, 12); marked = marked || /^RK|^CC$/.test(r.id);
      out += t(8, y + 14, (i ? 'or ' : '') + r.c.name + ', ' + (r.id === 'C' ? 'short circuit only' : SPEED[r.speed]), 'num', 'start') + t(8, y + 30, r.dims ? `${inch(L)} × ${inch(D)} in · ${mm(L)} × ${mm(D)} mm` : 'Shape only, not to scale', 'soft', 'start');
      { const mid = y + 40 + Math.max(h, r.id === 'plug' ? 36 : 0) / 2; out += fuse(r, 14, mid, L * k, h) + printed(r, amps, 14, mid, L * k, h); } y += 40 + Math.max(h, r.id === 'plug' ? 36 : 0) + (r.id === 'CF' ? 24 : 16);
    });
    const label = 'Recommended for ' + amp(amps) + ': ' + list.map(r => r.c.name + ' ' + SPEED[r.speed] + (r.dims ? ', ' + inch(r.dims[0]) + ' inches long' : '')).join('; ');
    return svg(Math.round(y), out, label) + (marked ? '<p class="legend"><i></i>The tip, groove or notch that makes it fit the right holder</p>' : '');
  }
  function drawBreaker(b, amps, ka) {
    const w = 62, W = w * b.poles, x = (360 - W - 110) / 2, inst = b.type === 'inst'; // 110 leaves room for the labels on the right, even in a wide phone font.
    const poles = Array.from({ length: b.poles }, (_, i) => { const c = x + w * i + w / 2; return box(c - 13, 12, 26, 18, 'stone') + hole(c, 21, 5) + box(c - 13, 200, 26, 18, 'stone') + hole(c, 209, 5) + (i ? l(x + w * i, 34, x + w * i, 84, 'thin') + l(x + w * i, 146, x + w * i, 196, 'thin') : ''); }).join('');
    const mid = x + W / 2, side = x + W + 10, note = (y, a, c) => t(side, y, a, 'num', 'start') + t(side, y + 15, c, 'soft', 'start');
    return svg(234, box(x, 28, W, 174, 'body', 6) + poles + box(mid - 24, 88, 48, 54, 'stone', 4) + box(mid - 9, 93, 18, 26, 'mark', 3) + t(mid, 137, 'ON', '') + t(mid, 60, amp(amps), 'num') + t(mid, 168, inst ? 'Magnetic' : 'Thermal +', 'soft') + t(mid, 183, inst ? 'only' : 'magnetic', 'soft') + note(62, b.mark ? b.mark + ' kA' : '? kA', 'or more') + note(116, ['', 'One', 'Two', 'Three'][b.poles] + ' pole' + (b.poles > 1 ? 's' : ''), b.poles > 1 ? 'one handle' : ''), `${['', 'One', 'Two', 'Three'][b.poles]}-pole moulded-case breaker, ${amp(amps)}, ${ka ? b.mark + ' kA or more' : 'interrupting rating not chosen'}`);
  }

  /* ---- answers ---- */
  const CODE = 'Based on Canadian Electrical Code Section 14 and 28 rules as described by published guides, some for older editions. Check the wording in your 2024 Ontario code book.';
  const LOOKUP = 'Fault current is not entered, so the interrupting rating is not checked. Ask the utility or use the fault current tool. Rule 14-012 needs a rating at least that high.';
  const jobNote = {
    general: [], service: ['Service equipment is often approved with one fuse class only. Read its label.'],
    transformer: ['Transformers draw a short surge when switched on. Time-delay fuses ride through it.'],
    heat: ['Heaters, dryers and water heaters cycle on and off. Rule 14-610 calls for time-delay (marked D) or low-melting-point (marked P) fuses, or the types Rule 14-212 lists.'],
    drive: ['The drive manual decides. Use the exact class and largest size it lists, or its short-circuit rating does not apply.', 'High-speed fuses that protect the electronics do not replace the branch circuit fuse unless the drive is approved that way.']
  };
  function motorNotes(q, picks) {
    const out = [q.sized === 'fast' ? 'This size was worked out for a non-time-delay fuse. Do not put a time-delay fuse in at the same size: its Table 29 limit is lower. Size it again first.' : 'This size must come from the time-delay column of Table 29. A fast-acting fuse of the same size can blow when the motor starts.'];
    out.push(q.overload === 'no' ? 'The motor still needs overload protection. Rule 28-300 and the rules after it cover that.' : 'The overload relay protects the motor. The fuse is there for short circuits and ground faults.');
    if (picks.some(r => r.id === 'C')) out.push('Class C needs the overload relay, and its size is held to 85% of the largest fuse allowed (Rule 14-212).');
    return out;
  }
  const table = all => `<details><summary>Every class checked</summary><table><thead><tr><th>Class</th><th>Result</th></tr></thead><tbody>${all.map(r => `<tr><td>${esc(r.c.name)}<small>${esc(r.c.csa)}</small></td><td>${r.status === 'ok' ? 'Suits' : r.status === 'check' ? 'Maybe' : 'No'}<small>${esc(r.status === 'ok' ? r.volts + ' V, ' + r.c.ka + ' kA' : r.why.join('. '))}</small></td></tr>`).join('')}</tbody></table></details>`;
  function runFuse(q, from) {
    const got = F.fuses(q), list = got.picks.length ? got.picks : got.maybe.slice(0, 3), best = list[0], sure = got.picks.length > 0, known = q.ka > 0;
    if (!best) return { head: ['No fuse class suits', q.holder !== 'new' ? 'that holder. Change the fuse block or the choices.' : 'these choices.'], bad: true, html: table(got.all), notes: from, math: [CODE] };
    const tiles = [['Fuse size', amp(q.amps)], ['Voltage mark', best.volts + ' V or more'], ['Interrupting rating', known ? `${best.c.ka} kA for ${q.ka} kA` : best.c.ka + ' kA · not checked', known ? 'ok' : 'warn'], ...(best.caseA ? [['Holder size', amp(best.caseA)]] : []), ['Protects against', best.c.full ? 'Overload and short circuit' : 'Short circuit only', best.c.full ? '' : 'warn'], ...(best.makes ? [['Example fuses', best.makes]] : [])];
    const notes = [...from, ...(known ? [] : [LOOKUP]), ...(sure ? [] : ['Nothing in this holder is certain until the fault current is known.']), ...(q.job === 'motor' ? motorNotes(q, list) : jobNote[q.job])];
    if (list.some(r => r.id === 'H')) notes.push('Class H is only for places with 10 kA or less. Class R fuses fit the same plain clips and are the safer choice.');
    if (list.some(r => r.id === 'plug')) notes.push('Plug fuses must be a type that a bigger fuse cannot replace (Rule 14-204).');
    if (q.holder === 'new') notes.push('Switch, holder and fuse class must match. Read the equipment label before ordering.');
    return { head: [best.c.name + (best.id === 'C' ? '' : ', ' + SPEED[best.speed]), sure ? (known ? 'is the first choice here' : 'is the first choice. Check fault current.') : 'only if fault current is ' + best.c.ka + ' kA or less'], pic: drawFuses(list, q.amps), tiles, notes, html: table(got.all),
      math: ['A class suits when its amp range, voltage and interrupting rating cover the circuit, it is made in the speed needed, and it fits the holder.', 'The order puts classes that limit fault current and keep wrong fuses out first. That order is this app’s suggestion, not a Code ranking.', 'Rule 14-212: Class H up to 10 kA. Classes CA, CB, CC, G, J, K, L, R, T and HRCI-MISC in its place. Class C and HRCII-MISC only where something else protects against overload.', 'Example fuses are catalogue names from Eaton Bussmann, Littelfuse and Mersen. Any approved maker of the same class works. Confirm the size is made.', CODE] };
  }
  function runBreaker(q, from) {
    const b = F.breaker(q), inst = b.type === 'inst';
    return { head: [inst ? 'Instantaneous-trip breaker' : 'Inverse-time breaker', inst ? 'only inside an approved combination starter' : 'moulded case, thermal-magnetic or electronic trip'], pic: drawBreaker(b, q.amps, b.known),
      tiles: [['Breaker size', amp(q.amps)], ['Interrupting rating', b.known ? b.mark + ' kA or more' : 'Not checked', b.known ? 'ok' : 'warn'], ['Voltage mark', b.slash ? b.slash + ' or ' + b.straight : b.straight + ', no slash'], ['Poles', b.poles + (b.poles > 1 ? ', trip together' : '')]],
      notes: [...from, ...(b.known ? [] : [LOOKUP]), ...(inst ? ['It has no overload trip. Rule 28-210 sets how it is used and adjusted, and the starter needs an overload relay.'] : q.job === 'motor' ? ['This size must come from the inverse-time breaker column of Table 29. The overload relay still protects the motor.'] : []), ...(b.slash ? [`A breaker marked ${b.slash} is only for a solidly grounded system.`] : ['A breaker with a slash in its voltage, such as 600Y/347 V, cannot be used here.']), 'Use a breaker the panel label lists. Some circuits also need GFCI or AFCI protection.', ...(q.job === 'drive' ? ['The drive manual decides whether a breaker is allowed and what size.'] : [])],
      math: ['The interrupting rating shown is the next common marked rating at or above the fault current entered.', 'Rule 14-012: a device that interrupts fault current needs a rating for the voltage and the fault current available there.', CODE] };
  }

  const isFuse = r => r.device === 'fuse', pick = (k, label, options, value, more) => ({ k, label, type: 'select', value, options: () => options, ...more });
  const JOBS = [['general', 'Lighting, outlets or a feeder', 'Circuits'], ['service', 'Main service', 'Circuits'], ['heat', 'Heater, dryer or water heater', 'Circuits'], ['motor', 'Motor', 'Equipment'], ['transformer', 'Transformer', 'Equipment'], ['drive', 'Variable-speed drive or soft starter', 'Equipment']];
  return {
    category: 'calculations', picker: 'What does it protect?', planning: 'Planning and training help. It picks a type, not a size. A qualified person confirms the code book, the equipment label and the fault current.',
    modes: JOBS,
    fields: [
      pick('device', 'Fuse or breaker', [['fuse', 'Fuse'], ['breaker', 'Breaker']], 'fuse'),
      { k: 'amps', label: 'Size already worked out (A)', value: 60 },
      pick('system', 'Voltage', [['', 'Choose'], ...F.SYSTEMS.map(s => [s.id, s.name])], '347/600'),
      { k: 'ka', label: 'Fault current (kA), if known', blank: true },
      pick('sized', 'Size worked out for', [['td', 'Time-delay fuse'], ['fast', 'Non-time-delay fuse']], 'td', { mode: 'motor', when: isFuse }),
      pick('trip', 'Size worked out for', [['inverse', 'Inverse-time breaker'], ['inst', 'Instantaneous-trip breaker']], 'inverse', { mode: 'motor', when: r => !isFuse(r) }),
      pick('overload', 'Overload relay', [['yes', 'Yes'], ['no', 'No']], 'yes', { mode: 'motor', when: isFuse }),
      pick('poles', 'Poles', [['1', 'One'], ['2', 'Two'], ['3', 'Three']], '3', { when: r => !isFuse(r) }),
      pick('holder', 'Fuse holder', F.HOLDERS.map(h => [h[0], h[1]]), 'new', { wide: true, when: isFuse })
    ],
    // From another worksheet: #task=motor&amps=60&system=347/600&sized=td&from=Motor
    fromLink(p) {
      const amps = p.get('amps'), task = p.get('task'); if (!JOBS.some(j => j[0] === task) || !/^\d+(\.\d+)?$/.test(amps || '')) return null;
      const sized = p.get('sized'), system = p.get('system') || '', raw = { amps, ka: '', holder: 'new', device: ['inverse', 'inst'].includes(sized) ? 'breaker' : 'fuse', system: F.SYSTEMS.some(s => s.id === system) ? system : '' };
      if (['td', 'fast'].includes(sized)) raw.sized = sized; if (raw.device === 'breaker') raw.trip = sized;
      return { mode: task, raw };
    },
    run(raw, state) {
      const q = { ...raw, job: state.mode, sized: isFuse(raw) ? raw.sized : raw.trip }, from = state.borrowed ? ['The size came from the worksheet you were on. Change it here if needed.'] : [];
      return isFuse(raw) ? runFuse(q, from) : runBreaker(q, from);
    }
  };
};
