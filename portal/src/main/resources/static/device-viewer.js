/* The fuse or breaker for a size that a tool has just worked out: its class or type, a picture, and what to check.
   Every tool that sizes one shows this panel beside its answer. It never sizes anything itself.
   Answers come from fuse-math.js. How each tool's result is read: devicesFrom(). Notes: docs/FUSE_BREAKER_TYPE.md */
(function (root, build) {
  const node = typeof module === 'object' && module.exports, api = build(node ? require('./fuse-math.js') : root.EWBFuseMath, root);
  if (node) module.exports = api; else root.EWBDeviceViewer = api;
})(typeof window !== 'undefined' ? window : globalThis, function (F, root) {
  'use strict';
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const svg = (h, body, label) => `<svg viewBox="0 0 360 ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;
  const t = (x, y, s, c = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${esc(s)}</text>`;
  const l = (x1, y1, x2, y2, c = 'line') => `<path d="M${x1},${y1}L${x2},${y2}" class="${c}"/>`;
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
    const poles = Array.from({ length: b.poles }, (_, i) => { const c = x + w * i + w / 2; return box(c - 13, 12, 26, 18, 'stone') + hole(c, 21, 5) + box(c - 13, 200, 26, 18, 'stone') + hole(c, 209, 5) + (i ? (b.poles === 2 ? [[34, 44], [68, 84], [146, 155], [189, 196]] : [[34, 84], [146, 196]]).map(([p, q]) => l(x + w * i, p, x + w * i, q, 'thin')).join('') : ''); }).join('');
    const mid = x + W / 2, side = x + W + 10, note = (y, a, c) => t(side, y, a, 'num', 'start') + t(side, y + 15, c, 'soft', 'start');
    return svg(234, box(x, 28, W, 174, 'body', 6) + poles + box(mid - 24, 88, 48, 54, 'stone', 4) + box(mid - 9, 93, 18, 26, 'mark', 3) + t(mid, 137, 'ON', '') + t(mid, 60, amp(amps), 'num') + t(mid, 168, inst ? 'Magnetic' : 'Thermal +', 'soft') + t(mid, 183, inst ? 'only' : 'magnetic', 'soft') + note(62, b.mark ? b.mark + ' kA' : '? kA', 'or more') + note(116, ['', 'One', 'Two', 'Three'][b.poles] + ' pole' + (b.poles > 1 ? 's' : ''), b.poles > 1 ? 'one handle' : ''), `${['', 'One', 'Two', 'Three'][b.poles]}-pole moulded-case breaker, ${amp(amps)}, ${ka ? b.mark + ' kA or more' : 'interrupting rating not chosen'}`);
  }

  /* ---- answers ---- */
  const CODE = 'Based on Canadian Electrical Code Section 14 and 28 rules as described by published guides, some for older editions. Check the wording in your 2024 Ontario code book.';
  const LOOKUP = 'Fault current is not entered, so the interrupting rating is not checked. Ask the utility or use the fault current tool. Rule 14-012 needs a rating at least that high.';
  const jobNote = {
    cooling: ['The nameplate decides. Use a fuse or breaker only if it lists that kind, no larger than the maximum it gives.'],
    feeder: ['Motors on this feeder draw a surge when they start. Time-delay fuses ride through it.'],
    general: [], service: ['Service equipment is often approved with one fuse class only. Read its label.'],
    transformer: ['Transformers draw a short surge when switched on. Time-delay fuses ride through it.'],
    heat: ['Heaters, dryers and water heaters cycle on and off. Rule 14-610 calls for time-delay (marked D) or low-melting-point (marked P) fuses, or the types Rule 14-212 lists.'],
    drive: ['The drive manual decides. Use the exact class and largest size it lists, or its short-circuit rating does not apply.', 'High-speed fuses that protect the electronics do not replace the branch circuit fuse unless the drive is approved that way.']
  };
  function motorNotes(q, picks, sizedHere) {
    const out = sizedHere && q.sized !== 'fast' ? [] : [q.sized === 'fast' ? 'This size was worked out for a non-time-delay fuse. Do not put a time-delay fuse in at the same size: its Table 29 limit is lower. Size it again first.' : 'This size must come from the time-delay column of Table 29. A fast-acting fuse of the same size can blow when the motor starts.'];
    out.push(q.overload === 'no' ? 'The motor still needs overload protection. Rule 28-300 and the rules after it cover that.' : 'The overload relay protects the motor. The fuse is there for short circuits and ground faults.');
    if (picks.some(r => r.id === 'C')) out.push('Class C needs the overload relay, and its size is held to 85% of the largest fuse allowed (Rule 14-212).');
    return out;
  }
  const table = all => `<details><summary>Every class checked</summary><table><thead><tr><th>Class</th><th>Result</th></tr></thead><tbody>${all.map(r => `<tr><td>${esc(r.c.name)}<small>${esc(r.c.csa)}</small></td><td>${r.status === 'ok' ? 'Suits' : r.status === 'check' ? 'Maybe' : 'No'}<small>${esc(r.status === 'ok' ? r.volts + ' V, ' + r.c.ka + ' kA' : r.why.join('. '))}</small></td></tr>`).join('')}</tbody></table></details>`;
  function runFuse(q, from, sizedHere) {
    const got = F.fuses(q), list = got.picks.length ? got.picks : got.maybe.slice(0, 3), best = list[0], sure = got.picks.length > 0, known = q.ka > 0;
    if (!best) return { head: ['No fuse class suits', q.holder !== 'new' ? 'that holder. Change the fuse block or the choices.' : 'these choices.'], bad: true, html: table(got.all), notes: from, math: [CODE] };
    const tiles = [['Fuse size', amp(q.amps)], ['Voltage mark', best.volts + ' V or more'], ['Interrupting rating', known ? `${best.c.ka} kA for ${q.ka} kA` : best.c.ka + ' kA · not checked', known ? 'ok' : 'warn'], ...(best.caseA ? [['Holder size', amp(best.caseA)]] : []), ['Protects against', best.c.full ? 'Overload and short circuit' : 'Short circuit only', best.c.full ? '' : 'warn'], ...(best.makes ? [['Example fuses', best.makes]] : [])];
    const notes = [...from, ...(known ? [] : [LOOKUP]), ...(sure ? [] : ['Nothing in this holder is certain until the fault current is known.']), ...(q.job === 'motor' ? motorNotes(q, list, sizedHere) : jobNote[q.job])];
    if (list.some(r => r.id === 'H')) notes.push('Class H is only for places with 10 kA or less. Class R fuses fit the same plain clips and are the safer choice.');
    if (list.some(r => r.id === 'plug')) notes.push('Plug fuses must be a type that a bigger fuse cannot replace (Rule 14-204).');
    if (q.holder === 'new') notes.push('Switch, holder and fuse class must match. Read the equipment label before ordering.');
    return { best, list, head: [best.c.name + (best.id === 'C' ? '' : ', ' + SPEED[best.speed]), sure ? (known ? 'is the first choice here' : 'is the first choice. Check fault current.') : 'only if fault current is ' + best.c.ka + ' kA or less'], pic: drawFuses(list, q.amps), tiles, notes, html: table(got.all),
      math: ['A class suits when its amp range, voltage and interrupting rating cover the circuit, it is made in the speed needed, and it fits the holder.', 'The order puts classes that limit fault current and keep wrong fuses out first. That order is this app’s suggestion, not a Code ranking.', 'Rule 14-212: Class H up to 10 kA. Classes CA, CB, CC, G, J, K, L, R, T and HRCI-MISC in its place. Class C and HRCII-MISC only where something else protects against overload.', 'Example fuses are catalogue names from Eaton Bussmann, Littelfuse and Mersen. Any approved maker of the same class works. Confirm the size is made.', CODE] };
  }
  function runBreaker(q, from, sizedHere) {
    const b = F.breaker(q), inst = b.type === 'inst';
    return { breaker: b, head: [inst ? 'Instantaneous-trip breaker' : 'Inverse-time breaker', inst ? 'only inside an approved combination starter' : 'moulded case, thermal-magnetic or electronic trip'], pic: drawBreaker(b, q.amps, b.known),
      tiles: [['Breaker size', amp(q.amps)], ['Interrupting rating', b.known ? b.mark + ' kA or more' : 'Not checked', b.known ? 'ok' : 'warn'], ['Voltage mark', b.slash ? b.slash + ' or ' + b.straight : b.straight + ', no slash'], ['Poles', b.poles + (b.poles > 1 ? ', trip together' : '')]],
      notes: [...from, ...(b.known ? [] : [LOOKUP]), ...(inst ? ['It has no overload trip. Rule 28-210 sets how it is used and adjusted, and the starter needs an overload relay.'] : q.job === 'motor' ? [(sizedHere ? '' : 'This size must come from the inverse-time breaker column of Table 29. ') + 'The overload relay still protects the motor.'] : []), ...(b.slash ? [`A breaker marked ${b.slash} is only for a solidly grounded system.`] : ['A breaker with a slash in its voltage, such as 600Y/347 V, cannot be used here.']), 'Use a breaker the panel label lists. Some circuits also need GFCI or AFCI protection.', ...(q.job === 'drive' ? ['The drive manual decides whether a breaker is allowed and what size.'] : [])],
      math: ['The interrupting rating shown is the next common marked rating at or above the fault current entered.', 'Rule 14-012: a device that interrupts fault current needs a rating for the voltage and the fault current available there.', CODE] };
  }

  /* ---- what each tool sized ---- */
  const KIND = { TIME_DELAY_FUSE: 'td', NON_TIME_DELAY_FUSE: 'fast', INVERSE_TIME_BREAKER: 'inverse', INSTANTANEOUS_TRIP: 'inst' };
  const RATINGS = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000, 5000, 6000];
  const HIGH = 'These pictures cover devices up to 600 V. Use the maker’s data for the higher-voltage one.';
  // [result, title, job, the limit it must stay within, which side's voltage]. The first one a side reports is used.
  const SIZED = [
    ['feederOcpdStandardMaximumA', 'Motor feeder', 'feeder', 'feederOcpdCalculatedMaximumA'], ['feederOcpdStandardA', 'Motor feeder', 'feeder', 'feederOcpdCalculatedA'],
    ['primaryOcpdStandardA', 'Primary', 'transformer', 'primaryOcpdCalculatedA', 'primary'], ['primaryOcpdNotAboveA', 'Primary', 'transformer', 'primaryOcpdCalculatedA', 'primary'], ['primaryMaximumCommonOcpdA', 'Primary', 'transformer', null, 'primary'], ['primaryProtectionCommonA', 'Primary', 'transformer', null, 'primary'],
    ['secondaryOcpdStandardA', 'Secondary', 'transformer', 'secondaryOcpdCalculatedA', 'secondary'], ['secondaryOcpdNotAboveA', 'Secondary', 'transformer', 'secondaryOcpdCalculatedA', 'secondary'], ['secondaryCommonOcpdA', 'Secondary', 'transformer', 'secondary125A', 'secondary'],
    ['capacitorOcpdStandardA', 'Capacitor', 'general', 'capacitorOcpdCalculatedA'], ['maximumCommonOcpdA', 'Capacitor', 'general', 'ocpdCalculatedA'],
    ['startingOutcomeA', 'Welder', 'general', 'subrule1CalculatedA'], ['singleWelderOcpdStandardA', 'Welder', 'general'],
    ['selectedMaximumOcpdA', 'Cooling equipment', 'cooling'], ['normalCommonOcpdA', 'Compressor', 'cooling'], ['ocpdStandardA', 'Compressor', 'cooling']
  ];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), num = v => v === null || v === undefined || v === '' ? NaN : Number(v);
  /** The devices in one worksheet's own result. Nothing is worked out again, and a size over its own limit is left out. */
  function devicesFrom(data, input = {}, { dc = false, single = false, rows = [] } = {}) {
    const devices = [], seen = new Set(); let note = ''; if (!data || typeof data !== 'object') return { devices, note };
    const add = d => { if (RATINGS.includes(d.amps)) devices.push(d); };
    if (dc || input.motors?.some?.(m => m.motorType === 'DC motor')) return { devices, note: has(data, 'branchOcpdStandardA') || has(data, 'feederOcpdStandardMaximumA') ? 'The fuse and breaker pictures are for AC. A DC circuit needs a device with a DC voltage mark.' : '' };
    if (has(data, 'branchOcpdStandardA') && KIND[input.ocpdDeviceType]) add({ title: 'Motor', job: 'motor', amps: num(data.branchOcpdStandardA), sized: KIND[input.ocpdDeviceType], phases: single ? 1 : 3 });
    const phases = num(input.phases) === 1 ? 1 : 3;
    for (const [key, title, job, limit, side] of SIZED) {
      const amps = num(data[key]); if (!has(data, key) || seen.has(title) || !(amps > 0) || (limit && has(data, limit) && amps > num(data[limit]) + 1e-9)) continue; seen.add(title);
      const volts = side ? num(input[side + 'Voltage'] ?? input[side + 'Kv'] * 1000) : num(input.voltage); if (volts > 600) { note = HIGH; continue; }
      const fault = side === 'secondary' ? num(data.secondaryFaultCurrentA) / 1000 : NaN;
      add({ title, job, amps, volts, phases: title === 'Welder' ? 1 : phases, ...(fault > 0 ? { ka: Number(fault.toPrecision(3)), kaFrom: 'The fault current is this tool’s estimate at the transformer.' } : {}) });
    }
    // Then the branch device of each motor or compressor in a group.
    const each = (list, title, job, key) => (Array.isArray(list) ? list : []).forEach((m, i) => { if (job !== 'motor' || KIND[m.deviceType]) add({ title: title + ' ' + (rows[i] || i + 1), job, amps: num(m[key]), phases: /^Single/.test(m.motorType || '') ? 1 : 3, ...(job === 'motor' ? { sized: KIND[m.deviceType] } : {}) }); });
    each(data.motors, 'Motor', 'motor', 'branchOcpdStandardMaxA'); each(data.compressors, 'Compressor', 'cooling', 'branchOcpdStandardMaximumA');
    if (has(data, 'suggestedStandardServiceA')) {
      const full = num(data.suggestedStandardServiceA), most = num(data.suggestedServiceForEightyPercentMainA), volts = num(input.voltage ?? data.voltage), p = num(data.phases ?? input.phases) === 3 ? 3 : 1, two = most > full;
      if (full <= 4000) add({ title: two ? 'Main rated 100%' : 'Service main', job: 'service', amps: full, volts, phases: p }); if (two && most <= 4000) add({ title: 'Main rated 80%', job: 'service', amps: most, volts, phases: p });
    }
    return { devices, note };
  }
  /** Worksheets that check a device a person typed in. val reads a field of that worksheet, text is its answer. A device that did not pass is not drawn. */
  function devicesTyped(id, val, text) {
    const found = r => { const m = r.exec(text); return m ? Number(m[1].replace(/,/g, '')) : NaN; }, list = d => ({ devices: RATINGS.includes(d.amps) ? [d] : [], note: '' });
    if (id === 'o_motor' && val('m_oc') && num(val('m_oc')) <= found(/FEEDER OCPD ARITHMETIC[^]*?\n= ([\d.,]+) A/)) return list({ title: 'Motor feeder', job: 'feeder', amps: num(val('m_oc')), phases: 3 });
    if (id === 'o_xfmr' && val('x_oc') && num(val('x_v')) <= 600) { const ka = found(/\(([\d.,]+) kA\)/); return list({ title: 'Secondary', job: 'transformer', amps: num(val('x_oc')), volts: num(val('x_v')), phases: num(val('x_ph')), ...(ka > 0 ? { ka: Number(ka.toPrecision(3)), kaFrom: 'The fault current is this tool’s estimate at the transformer.' } : {}) }); }
    if (id === 'o_refrig' && val('r_oc') && num(val('r_oc')) <= num(val('r_mocp'))) return list({ title: 'Cooling equipment', job: 'cooling', amps: num(val('r_oc')), phases: 3 });
    if (id === 'o_refrig' && found(/maximum OCPD ([\d.,]+) A/) > 0) return list({ title: 'Cooling equipment', job: 'cooling', amps: found(/maximum OCPD ([\d.,]+) A/), phases: 3 });
    return { devices: [], note: '' };
  }
  /** The supply to show. Where the voltage alone does not say if there is a neutral, the stricter answer is used and the panel says so. */
  function supply(volts, phases) {
    const v = Number(volts), id = s => ({ id: s, note: '' }), strict = s => ({ id: s, note: 'Shown for a supply with no neutral, the stricter case. Change it if yours has a grounded neutral.' });
    if (!(v > 0)) return { id: '600', note: 'This tool does not ask for the voltage, so a 600 V device is shown. It also suits lower voltages. Pick yours to be exact.' };
    if (v <= 120) return id('120'); if (v === 208) return id('120/208'); if (v === 347) return id('347/600'); if (v <= 240) return phases === 1 && v >= 220 ? id('120/240') : strict('240');
    if (v <= 480) return id('480'); return v <= 600 ? strict('600') : null;
  }
  const poleChoices = s => s === '120' ? ['1'] : s === '120/240' ? ['1', '2'] : ['240', '480', '600'].includes(s) ? ['2', '3'] : ['1', '2', '3'];
  const polesFor = d => String(d.poles || (d.phases === 1 ? (d.volts <= 120 || d.volts === 347 ? 1 : 2) : 3));
  function answer(d, s) {
    const known = String(s.ka ?? '').trim(), ka = known === '' ? null : Number(known.replace(/^(\d+),(\d+)$/, '$1.$2')); if (known && !Number.isFinite(ka)) throw Error('Enter the fault current in kA, as a number.');
    const fuse = s.device === 'fuse', q = { amps: d.amps, system: s.system, ka, job: d.job || 'general', sized: d.sized && !(fuse === ['inverse', 'inst'].includes(d.sized)) ? d.sized : fuse ? 'td' : 'inverse', holder: s.holder, overload: 'yes', poles: s.poles };
    return (fuse ? runFuse : runBreaker)(q, [], true);
  }

  /* ---- the panel ---- */
  const STYLE = `.device-panel{border:1px solid var(--ewb-border,#aabfd0);border-radius:12px;padding:10px 12px;margin:14px 0 0;grid-column:1/-1;text-align:left;color:var(--ewb-text,#14283e);background:var(--ewb-surface,#fff);font:15px/1.4 system-ui,sans-serif;min-width:0}.device-panel[hidden]{display:none}.device-panel h3{margin:0 0 6px;font-size:17px}.device-panel .dv-main{font-size:20px;font-weight:750;line-height:1.25}.device-panel .dv-main small{display:block;font-size:14px;font-weight:500}.device-panel p{margin:6px 0;font-size:14px}
.device-panel .dv-seg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}.device-panel .dv-seg button{flex:1 1 auto;font:inherit;font-weight:650;min-height:44px;margin:0;padding:6px 12px;border:1px solid var(--ewb-border,#aabfd0);border-radius:9px;background:var(--ewb-surface,#fff)!important;color:var(--ewb-text,#14283e)!important;cursor:pointer}.device-panel .dv-seg button[aria-pressed=true]{background:var(--ewb-accent,#145a7f)!important;color:var(--ewb-accent-text,#fff)!important;text-decoration:underline;text-underline-offset:4px}.device-panel :is(button,input,select,summary):focus-visible{outline:3px solid var(--ewb-focus,#bd7600);outline-offset:1px}
.device-panel svg{display:block;width:100%;max-width:440px;height:auto;margin:6px 0;color:var(--ewb-text,#14283e)}.device-panel svg text{fill:currentColor;font:600 12px system-ui,sans-serif}.device-panel svg .num{font-weight:750;font-size:13px}.device-panel svg .soft{opacity:.8}.device-panel svg .line{stroke:currentColor;stroke-width:2;fill:none}.device-panel svg .thin{stroke:currentColor;stroke-width:1.4;fill:none;opacity:.8}.device-panel svg .body{fill:var(--ewb-raised,#e8f1f8);stroke:currentColor;stroke-width:1.5}.device-panel svg .metal{fill:color-mix(in srgb,currentColor 24%,var(--ewb-surface,#fff));stroke:currentColor;stroke-width:1.5}.device-panel svg .stone{fill:color-mix(in srgb,currentColor 16%,var(--ewb-surface,#fff))}.device-panel svg .mark{fill:var(--ewb-accent,#145a7f)}.device-panel svg .solid{fill:currentColor}
.device-panel .legend{display:flex;align-items:center;gap:8px;font-size:13px}.device-panel .legend i{flex:none;width:26px;height:5px;border-radius:3px;background:var(--ewb-accent,#145a7f)}.device-panel .dv-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px}.device-panel .dv-tiles div{background:var(--ewb-raised,#e8f1f8);border-radius:8px;padding:6px 8px;border-left:3px solid transparent;min-width:0;overflow-wrap:anywhere}.device-panel .dv-tiles span{display:block;font-size:12px}.device-panel .dv-tiles .ok{border-left-color:var(--ewb-ok,#176534)}.device-panel .dv-tiles .warn{border-left-color:var(--ewb-warn,#854400)}
.device-panel ul{list-style:none;margin:8px 0;padding:0;display:grid;gap:5px;font-size:14px}.device-panel li{border-left:3px solid var(--ewb-warn,#854400);padding-left:8px;margin:0}.device-panel .dv-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}.device-panel label{display:grid;gap:3px;align-content:end;font-size:13px;font-weight:600;margin:0;min-width:0}.device-panel label:first-child{grid-column:1/-1}.device-panel :is(input,select){width:100%;min-width:0;min-height:44px;box-sizing:border-box;font:inherit;font-size:16px;margin:0;padding:7px 9px;border:1px solid var(--ewb-border,#aabfd0);border-radius:8px;background:var(--ewb-surface,#fff);color:var(--ewb-text,#14283e)}@media(min-width:620px){.device-panel .dv-fields{grid-template-columns:repeat(3,minmax(0,1fr))}.device-panel label:first-child{grid-column:auto}}
.device-panel details,.device-panel summary{background:transparent!important;border:0!important;padding:0!important;margin:0}.device-panel summary{list-style:none;box-sizing:border-box;min-height:44px!important;display:flex;align-items:center;font-weight:650;cursor:pointer}.device-panel summary::-webkit-details-marker{display:none}.device-panel summary::before{content:'+';width:18px;font-size:18px}.device-panel details[open]>summary::before{content:'\\2212'}.device-panel table{width:100%;border-collapse:collapse;font-size:14px}.device-panel :is(th,td){text-align:left;padding:6px 4px;border-top:1px solid var(--ewb-border,#aabfd0);vertical-align:top}.device-panel :is(th,td) small{display:block}.device-panel .dv-part{margin:8px 0 0;padding:8px 10px;border:1px solid var(--ewb-border,#aabfd0);border-left:4px solid var(--ewb-accent,#145a7f);border-radius:8px;overflow-wrap:anywhere}.device-panel .dv-part :is(span,small){display:block;font-size:13px}.device-panel .dv-part b{display:block;font-size:18px}.device-panel .dv-part p{display:flex;flex-wrap:wrap;gap:0 18px;margin:2px 0 -6px}.device-panel .dv-part a{display:inline-flex;align-items:center;min-height:44px;font-weight:650;color:var(--ewb-accent,#145a7f)}@media print{.device-panel{break-inside:avoid}.device-panel .dv-part p{display:none}}`;
  const seg = (what, name, list, now) => `<div class="dv-seg" role="group" aria-label="${what}">${list.map(([k, s]) => `<button type="button" data-dv="${name}" data-v="${esc(k)}" aria-pressed="${k === now}">${esc(s)}</button>`).join('')}</div>`;
  const choose = (k, label, list, now) => `<label>${label}<select data-dv="${k}">${list.map(([v, s]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`;
  function begin(d) {
    const s = d.system ? { id: d.system, note: '' } : supply(d.volts, d.phases), device = d.sized ? (['inverse', 'inst'].includes(d.sized) ? 'breaker' : 'fuse') : d.only || (d.volts <= 240 ? 'breaker' : 'fuse');
    const st = { device, system: s ? s.id : '600', guess: s ? s.note : '', ka: d.ka ? String(d.ka) : '', holder: 'new', panel: savedPanel(), protect: F.PROTECT[d.protect] ? d.protect : '' }; st.poles = fit(st.system, polesFor(d)); return st;
  }
  const fit = (system, poles) => { const list = poleChoices(system); return list.includes(poles) ? poles : poles === '1' ? list[0] : list[list.length - 1]; };
  // Words for the page. d: one device from a tool. s: what was picked in the panel.
  function words(d, s) {
    let r; try { r = answer(d, s); } catch (e) { return { top: `<p role="status">${esc(e.message)}</p>`, rest: '' }; }
    const fuse = s.device === 'fuse', rest = fuse && r.best ? r.list.slice(1) : [], pic = r.best ? drawFuses([r.best], d.amps) : r.pic || '';
    const title = r.best ? `${amp(d.amps)} ${r.best.c.name}, ${SPEED[r.best.speed]}` : fuse ? r.head[0] : `${amp(d.amps)} ${r.breaker.type === 'inst' ? 'instantaneous-trip' : 'inverse-time'} breaker`;
    const under = r.best ? (rest.length ? 'First choice. ' + rest.map(x => x.c.name.replace('Class ', '')).join(' and ') + ' also ' + (rest.length > 1 ? 'fit.' : 'fits.') : r.head[1].replace(/^is the first choice here$/, 'Fits this circuit.').replace(/^is /, 'This is ')) : fuse ? r.head[1] : r.head[1][0].toUpperCase() + r.head[1].slice(1);
    const notes = [...(s.guess ? [s.guess] : []), ...(d.kaFrom && s.ka === String(d.ka) ? [d.kaFrom] : []), ...r.notes.map(n => n === LOOKUP ? 'Fault current is not entered, so the interrupting rating is not checked. Rule 14-012 needs one at least that high.' : n), ...(d.notes || [])];
    return { top: `<div class="dv-main">${esc(title)}<small>${esc(under)}</small></div>${pic}<div class="dv-tiles">${(r.tiles || []).filter(x => !/^(Fuse|Breaker) size$/.test(x[0])).map(([k, v, c]) => `<div class="${c || ''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>${partFor(d, s, r)}`, rest: `<ul>${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`
      + (fuse && r.html ? `<details data-dv-more="all"><summary>Other fuse classes</summary>${rest.length ? drawFuses(rest, d.amps) : ''}${r.html.replace(/^<details><summary>.*?<\/summary>|<\/details>$/g, '')}</details>` : '')
      + `<details data-dv-more="how"><summary>How the type is picked</summary>${r.math.map(m => `<p>${esc(m)}</p>`).join('')}<p>Planning and training help. A qualified person confirms the code book, the equipment label and the fault current.</p></details>` };
  }
  /* ---- the part to order ---- */
  const PANEL_KEY = 'ewb.breaker-panel.v1', savedPanel = () => { try { const v = root.localStorage.getItem(PANEL_KEY); return F.PANELS.some(p => p.id === v) ? v : ''; } catch (e) { return ''; } };
  // Inside a phone app's own screen this page has no address, so links could not open. The part number still shows.
  const canLink = () => /^(https?|file):$/.test(root.location?.protocol || '');
  function partBox(p, words) {
    const q = new URLSearchParams({ maker: p.maker, part: p.part, name: p.name, size: p.size, from: 'Fuse or breaker sizing' }), photos = 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(p.brand + ' ' + p.part);
    return `<div class="dv-part"><span>Part number</span><b>${esc(p.brand)} ${esc(p.part)}</b><small>${esc(p.size)}. ${esc(words)}</small>${canLink() ? `<p><a href="${esc(photos)}" target="_blank" rel="noopener noreferrer">See photos</a><a href="part-finder.html#${esc(q)}">Data sheet and order</a></p>` : ''}</div>`;
  }
  function partFor(d, s, r) {
    if (s.device === 'fuse') { const p = r.best && F.fusePart(r.best, d.amps); return p ? partBox(p, 'One for each hot wire. Other makers’ fuses of the same class and size also work.') : ''; }
    const ka = Number(String(s.ka ?? '').replace(',', '.')), got = r.breaker && !d.odd && F.breakerPart(r.breaker, d.amps, ka, s.panel, s.protect); if (!got) return '';
    const limit = ka > 0 ? '' : got.part?.ka ? `Only where the fault current is ${got.part.ka} kA or less. ` : 'The maker’s table does not state its interrupting rating. ', bar = got.part?.bar ? ` For a panel with a plug-on neutral bar: ${got.part.bar}.` : '';
    return got.part ? partBox(got.part, `${limit}Check that the panel label lists it.${bar}`) : `<div class="dv-part"><span>Part number</span><small>${esc(got.why)} Ask your supplier.</small></div>`;
  }
  const askPanel = (d, s) => { try { return !d.odd && s.device === 'breaker' && F.plugIn(answer(d, s).breaker, d.amps); } catch (e) { return false; } };
  let styled = null;
  /** Puts the panel in a host element. show() takes devicesFrom()'s answer; what a person picked stays while the voltage does.
   *  memory: a Map kept by a page that rebuilds its own content. */
  function mount(host, { memory = new Map(), heading = true } = {}) {
    const doc = host.ownerDocument; if (styled !== doc) { const css = doc.createElement('style'); css.textContent = STYLE; doc.head.append(css); styled = doc; }
    host.classList.add('device-panel'); host.setAttribute('aria-label', 'Fuse or breaker'); host.hidden = true; let list = [], note = '', at = memory.get('at') || '';
    const now = () => list.find(d => d.title === at) || list[0], opened = memory.get('open') || new Set(); memory.set('open', opened);
    const state = d => { const sign = [d.volts, d.phases, d.sized, d.only, d.ka, d.poles, d.protect, d.odd].join(), old = memory.get(d.title); if (old && old.sign === sign) return old; const s = { ...begin(d), sign }; memory.set(d.title, s); return s; };
    const out = () => { const d = now(), box = host.querySelector('.dv-rest'), w = words(d, state(d)); host.querySelector('.dv-out').innerHTML = w.top; box.innerHTML = w.rest; box.querySelectorAll('[data-dv-more]').forEach(x => { x.open = opened.has(x.dataset.dvMore); }); };
    function draw() {
      const d = now(); host.hidden = !d && !note; if (!d) { host.innerHTML = note ? `<p>${esc(note)}</p>` : ''; return; } at = d.title;
      const s = state(d), held = doc.activeElement && host.contains(doc.activeElement) ? doc.activeElement.dataset : null, fuse = s.device === 'fuse', locked = d.sized || d.only;
      host.innerHTML = (heading ? `<h3>${locked ? (fuse ? 'Fuse' : 'Breaker') : 'Fuse or breaker'}${list.length > 1 ? '' : d.label ? ' for ' + esc(d.label) : ''}</h3>` : '')
        + (list.length > 1 ? seg('Which one', 'at', list.map(x => [x.title, x.title + ', ' + amp(x.amps)]), d.title) : '') + (locked ? '' : seg('Device', 'device', [['fuse', 'Fuse'], ['breaker', 'Breaker']], s.device))
        + `<div class="dv-out" aria-live="polite"></div><div class="dv-fields">${choose('system', 'Supply', F.SYSTEMS.map(x => [x.id, x.name]), s.system)}${d.kaFixed ? '' : `<label>Fault current (kA)<input data-dv="ka" type="text" inputmode="decimal" autocomplete="off" placeholder="If known" value="${esc(s.ka)}"></label>`}${fuse ? choose('holder', 'Fuse holder', F.HOLDERS.map(h => [h[0], h[1]]), s.holder) : choose('poles', 'Poles', poleChoices(s.system).map(p => [p, ['', 'One', 'Two', 'Three'][p]]), s.poles)}${askPanel(d, s) ? choose('panel', 'Panel make', [['', 'Choose for a part number'], ...F.PANELS.map(p => [p.id, p.name])], s.panel) + choose('protect', 'Protection', [['', 'Standard'], ...Object.entries(F.PROTECT)], s.protect) : ''}</div><div class="dv-rest"></div>${note ? `<p>${esc(note)}</p>` : ''}`;
      out(); if (held?.dv) host.querySelector(`[data-dv="${held.dv}"]${held.v ? `[data-v="${held.v}"]` : ''}`)?.focus();
    }
    // These choices only change the picture, so the page must not take them for an edit to its own inputs.
    const change = e => { e.stopPropagation(); const k = e.target.dataset?.dv; if (!k || e.target.tagName === 'BUTTON') return; const s = state(now()); if (s[k] === e.target.value) return; s[k] = e.target.value; if (k === 'panel') { try { root.localStorage.setItem(PANEL_KEY, s.panel); } catch (e) { /* kept for this visit only */ } } if (['ka', 'panel', 'protect'].includes(k)) { out(); return; } if (k === 'system') { s.guess = ''; s.poles = fit(s.system, s.poles); } draw(); };
    host.addEventListener('input', change); host.addEventListener('change', change); host.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.dv === 'ka') e.preventDefault(); });
    host.addEventListener('click', e => { const b = e.target.closest?.('button[data-dv]'); if (!b) return; e.stopPropagation(); if (b.dataset.dv === 'at') { at = b.dataset.v; memory.set('at', at); } else state(now()).device = b.dataset.v; draw(); });
    host.addEventListener('toggle', e => { const k = e.target.dataset?.dvMore; if (k) opened[e.target.open ? 'add' : 'delete'](k); }, true);
    let last = '';
    return { show(got) { const next = got && got.devices ? got : { devices: [].concat(got || []).filter(Boolean), note: '' }, key = JSON.stringify(next); if (key === last) return; last = key; const odd = next.devices.find(d => d.amps >= 15 && !RATINGS.includes(d.amps)); list = next.devices.filter(d => d !== odd && (d.amps < 15 || RATINGS.includes(d.amps))); note = next.note || (odd ? amp(odd.amps) + ' is not a standard fuse or breaker size, so it is not drawn.' : ''); draw(); }, clear() { last = ''; list = []; note = ''; draw(); } };
  }
  /** The same panel on a page of its own, inside a phone app's own screen. The title carries the height the screen should give it. */
  function page(el, got) { mount(el).show(got); const tell = () => { root.document.title = 'height:' + Math.ceil(el.getBoundingClientRect().height); }; tell(); new root.ResizeObserver(tell).observe(el); }
  return { page, drawFuses, drawBreaker, runFuse, runBreaker, devicesFrom, devicesTyped, supply, polesFor, begin, answer, words, mount, RATINGS, SPEED };
});
