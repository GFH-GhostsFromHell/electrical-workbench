/* The lighting control panel editor. lighting-control.html shows it as a tool; the one-line drawing opens the same editor for a panel on the drawing.
   Numbers and checks come from lighting-control-math.js. */
(function (root) {
  'use strict';
  const L = root.EWBLightingControl, f = L.fmt, doc = root.document, esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const typed = s => { const t = String(s).trim().replace(/^\u2212/, '-'), n = Number(/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) ? t.replace(/,/g, '') : t); return t === '' ? null : Number.isFinite(n) && n > 0 ? n : NaN; };
  const LENGTHS = ['lenM', 'runM', 'linkM'], WHOLE = ['circuit', 'dali'];

  /* ---- wiring pictures: how the parts join, not any maker's product ---- */
  const t = (x, y, s, c = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${esc(s)}</text>`, box = (x, y, w, h, c = 'body', r = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${c}"/>`, path = (d, c = 'line') => `<path d="${d}" class="${c}"/>`, dot = (x, y, c = 'solid', r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>`;
  /** A name typed by the person, squeezed to fit its box in any font. */
  const named = (x, y, s, c, w = 66) => { const v = s.length > 12 ? s.slice(0, 11) + '…' : s; return `<text x="${x}" y="${y}" text-anchor="middle" class="${c}"${v.length > 9 ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(v)}</text>`; };
  const svg = (h, body, label) => `<svg viewBox="0 0 360 ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;
  const lamp = (x, y, on) => `<circle cx="${x}" cy="${y}" r="11" class="${on ? 'lit' : 'body'}"/>` + path(`M${x - 6},${y - 6}L${x + 6},${y + 6}M${x + 6},${y - 6}L${x - 6},${y + 6}`, 'thin');
  const contact = (x, y, on) => dot(x, y - 10) + dot(x, y + 10) + path(on ? `M${x},${y - 10}V${y + 10}` : `M${x},${y + 10}L${x - 10},${y - 7}`, 'line');
  /** A level wire that hops over the upright wires it does not join. */
  const level = (x1, x2, y, lanes, c) => path(`M${x1},${y}` + lanes.filter(q => q.x > x1 + 5 && q.x < x2 - 5 && q.a < y - 1 && q.b > y + 1).sort((a, b) => a.x - b.x).map(q => `H${q.x - 5}a5,5 0 0 1 10,0`).join('') + `H${x2}`, c);
  function wiring(r, q, on) {
    const back = n => r.rows[n - 1]?.poles === 2 ? 'L2' : 'N', note2 = ns => ns.some(n => back(n) === 'L2') ? ' <b>L2 marks a two-pole load.</b> The second line is live even when a light looks off, so it is switched by the second pole too.' : '';
    const s = r.system, list = q ? q.on : [], shown = list.length ? list.slice(0, 2) : [1], more = list.length > 2 ? `+ ${list.length - 2} more ${s.part}s, wired the same way` : '', name = q ? 'Switch ' + q.name : 'Switch', V = r.supply.ln + ' V', cct = n => { const c = r.rows[n - 1]?.circuit; return c ? 'Circuit ' + c : 'Breaker'; };
    if (s.wires) {
      const three = s.wires === 3, Y = shown.map((_, k) => 62 + k * 92), last = Y[Y.length - 1], H = Math.max(196, last + 60), out = [], lanes = {}, d = three ? 16 : 11;
      const end = { R: last - (three ? d : d), BU: last + (three ? 0 : d), BK: last + d }, sw = three ? { R: 128, W: 146, BK: 164 } : { W: 134, R: 156 };
      lanes.W = { x: 88, a: 56, b: sw.W }; lanes.R = { x: 106, a: Math.min(Y[0] - d, sw.R), b: Math.max(end.R, sw.R) }; if (three) lanes.BK = { x: 124, a: Math.min(Y[0] + d, sw.BK), b: Math.max(end.BK, sw.BK) }; lanes.BU = { x: 142, a: 34, b: end.BU };
      const all = Object.values(lanes), other = k => all.filter(z => z !== lanes[k]);
      out.push(box(10, 20, 64, 52), t(42, 42, '24 V', 'num'), t(42, 58, 'supply', 'soft'), t(42, 13, V + ' in', 'soft'), box(10, 114, 64, 64), named(42, 194, name, ''));
      out.push(path(`M74,56H88V${sw.W}H74`, 'w-w'), path(`M74,34H142V${end.BU}`, 'w-b'), level(74, 106, sw.R, other('R'), 'w-r'), path(`M106,${lanes.R.a}V${lanes.R.b}`, 'w-r')); if (three) out.push(level(74, 124, sw.BK, other('BK'), 'w-k'), path(`M124,${lanes.BK.a}V${lanes.BK.b}`, 'w-k'));
      out.push(t(82, 50, 'W', 'tag'), t(108, 28, 'BU', 'tag'), t(80, sw.R + (three ? -4 : 14), 'R', 'tag')); if (three) out.push(t(84, sw.BK + 14, 'BK', 'tag'), t(28, 132, 'ON', 'soft'), t(30, 168, 'OFF', 'soft'), dot(66, sw.R), dot(66, sw.W), dot(66, sw.BK), path(`M66,${sw.W}L52,${sw.W}`)); else out.push(t(34, 142, 'ON', 'soft'), t(34, 162, 'OFF', 'soft'), dot(66, sw.W), dot(66, sw.R));
      shown.forEach((n, k) => { const y = Y[k], lit = on.includes(n); out.push(level(106, 168, y - d, other('R'), 'w-r'), level(142, 168, y + (three ? 0 : d), other('BU'), 'w-b')); if (three) out.push(level(124, 168, y + d, other('BK'), 'w-k')); for (const l of [['R', 106, y - d], ['BU', 142, y + (three ? 0 : d)], ...(three ? [['BK', 124, y + d]] : [])]) if (lanes[l[0]].a < l[2] - 1 && lanes[l[0]].b > l[2] + 1) out.push(dot(l[1], l[2]));
        out.push(box(168, y - 28, 70, 56), t(203, y - 33, 'Relay ' + n, 'num'), t(173, y - d + 4, 'R', 'tag', 'start'), t(173, y + (three ? 4 : d + 4), 'BU', 'tag', 'start')); if (three) out.push(t(173, y + d + 4, 'BK', 'tag', 'start'));
        out.push(contact(222, y, lit), path(`M222,${y - 10}V${y - 18}H262`, 'wire'), path(`M222,${y + 10}V${y + 18}H292`, 'wire'), t(266, y - 14, cct(n), 'soft', 'start'), lamp(303, y + 18, lit), path(`M314,${y + 18}H340`, 'w-w'), t(348, y + 22, back(n), 'tag')); });
      if (more) out.push(t(238, H - 8, more, 'soft'));
      return svg(H, out.join(''), `${name} with ${s.wires} wires to relay ${shown.join(' and ')}`) + `<p class="lc-note">${three ? 'White feeds the switch. Red pulses the relay on, black pulses it off, and blue goes back to the 24 V supply.' : 'One wire from the switch does both jobs. The switch and the relay each hold diodes, so one half of the AC wave turns it on and the other turns it off.'} A pulse is enough: the relay stays where it was put.${note2(shown)}</p>`;
    }
    const n = shown[0], lit = on.includes(n);
    if (s.link === 'coil') return svg(190, t(20, 30, 'L', 'tag') + path('M28,26H70', 'wire') + dot(74, 26) + path(on.length ? 'M74,26H104' : 'M74,26L102,12') + dot(106, 26) + named(90, 52, q ? q.name : 'Selector', '') + path('M110,26H176', 'wire') + `<circle cx="196" cy="26" r="18" class="body"/>` + t(196, 31, 'Coil', 'num') + path('M214,26H330', 'w-w') + t(342, 30, 'N', 'tag') + path('M196,46V72M196,72H118', 'dash') + [0, 1, 2].map(k => { const y = 92 + k * 32, a = r.rows[k]; return a ? t(84, y + 4, cct(a.n), 'soft', 'end') + path(`M90,${y}H114`, 'wire') + dot(118, y) + path(on.length ? `M118,${y}H146` : `M118,${y}L144,${y - 12}`) + dot(150, y) + path(`M154,${y}H250`, 'wire') + t(202, y - 6, 'Pole ' + a.n, 'num') + lamp(262, y, !!on.length) + path(`M273,${y}H330`, 'w-w') + t(342, y + 4, back(a.n), 'tag') : ''; }).join(''), 'A selector switch feeds the contactor coil. The coil closes every pole.') + '<p class="lc-note">The switch stays in position and holds the coil in. The coil has its own voltage on its label, often 120 V, and it need not match the lights. Turn off both supplies before you work inside.' + note2([1, 2, 3]) + '</p>';
    if (s.driver) return svg(176, box(8, 26, 78, 52) + t(47, 48, r.driver.watts + ' W', 'num') + t(47, 64, 'driver', 'soft') + t(47, 18, V + ' in', 'soft') + path('M86,42H142', 'w-r') + path('M86,62H142', 'w-k') + t(114, 36, '+', 'tag') + t(114, 78, '−', 'tag') + box(142, 26, 78, 52) + t(181, 48, 'DALI', 'num') + t(181, 64, 'dimmer', 'soft') + path('M220,42H270', 'w-r') + path('M220,62H270', 'w-k') + box(270, 36, 82, 32, lit ? 'lit' : 'body', 8) + [0, 1, 2, 3].map(k => dot(284 + k * 18, 52, 'solid', 3)).join('') + t(311, 88, r.driver.volts + ' V LED', 'soft') + path('M168,78V136H86', 'w-b') + path('M194,78V150H86', 'w-b') + box(8, 118, 78, 44) + named(47, 138, q ? q.name : 'Control', 'num') + t(47, 154, 'on DALI', 'soft') + t(206, 126, 'DALI pair', 'soft', 'start'), 'A driver feeds a DALI dimmer, which feeds the LED strip') + `<p class="lc-note">The driver makes ${r.driver.volts} V DC. The dimmer takes its orders from the DALI pair. Watch plus and minus on the DC side. Either DALI wire can go on either terminal.</p>`;
    return svg(150, box(8, 40, 74, 62) + named(45, 66, q ? q.name : 'Keypad', 'num') + t(45, 84, 'on the link', 'soft') + path('M82,60H140', 'w-b') + path('M82,82H140', 'w-k') + t(111, 52, 'link', 'soft') + box(140, 20, 98, 104) + t(189, 14, s.short, 'soft') + t(172, 76, 'Control', 'soft') + (s.part === 'dimmer' ? path('M222,50L212,66H230L220,86', 'line') : contact(222, 72, lit)) + path('M222,62V38H262', 'wire') + path('M222,82V104H290', 'wire') + t(266, 42, cct(n), 'soft', 'start') + lamp(302, 104, lit) + path('M313,104H338', 'w-w') + t(348, 108, 'N', 'tag') + t(222, 140, s.part[0].toUpperCase() + s.part.slice(1) + ' ' + n, 'num'), `A keypad tells the panel over its control link to switch ${s.part} ${n}`) + `<p class="lc-note">The keypad sends a message, not lighting power. What each button does is set in the panel’s programming.${more ? ' This one also works ' + s.part + 's ' + esc(list.slice(1).join(', ')) + '.' : ''}</p>`;
  }

  /** o.value: a panel. o.metric: show metres. o.change(panel, result) runs after each edit. */
  function mount(host, o) {
    let p = L.clean(o.value) || L.blank(), metric = !!o.metric, tab = 'relays', at = 1, sw = 0, on = [], r = null; const bad = new Map(), per = () => metric ? 1 : L.FT, U = () => metric ? 'm' : 'ft', id = 'lc' + Math.random().toString(36).slice(2, 7);
    host.classList.add('lc'); host.innerHTML = `<section class="lc-card lc-set" aria-label="Panel"></section><section class="lc-card" aria-label="Result"><div class="lc-answer" role="status" aria-live="polite"></div><div class="lc-tiles"></div><ul class="lc-list"></ul><details class="lc-notes"></details></section>
<section class="lc-card lc-work"><div class="lc-tabs" role="tablist" aria-label="Parts of the panel"></div><div class="lc-pane" role="tabpanel"></div></section>`;
    const $ = c => host.querySelector('.lc-' + c), sys = () => L.SYSTEMS[p.system], part = n => sys().part + (n === 1 ? '' : 's'), cap = s => s[0].toUpperCase() + s.slice(1), digital = () => !['douglas', 'ge', 'coil'].includes(sys().link), CTL = () => sys().link === 'coil' ? 'Selector' : digital() ? 'Button' : 'Switch';
    const pick = (k, label, v, list, wide) => `<label class="${wide ? 'wide' : ''}">${label}<select data-k="${k}">${list.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v ?? '') ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
    const field = (k, label, v, hint, wide, words) => { const raw = bad.get(k), len = LENGTHS.includes(k.split('.').pop()), show = raw ?? (v === null || v === undefined ? '' : len ? +(v / per()).toFixed(2) : v); return `<label class="${wide ? 'wide' : ''}">${label}${len ? ` (${U()})` : ''}<input data-k="${k}" ${words ? `maxlength="${words}"` : 'inputmode="decimal"'} autocomplete="off" value="${esc(show)}"${raw !== undefined ? ' aria-invalid="true"' : ''}${hint ? ` placeholder="${esc(hint)}"` : ''}></label>`; };
    const tick = (k, label, v) => `<label class="check wide"><input type="checkbox" data-k="${k}"${v ? ' checked' : ''}>${label}</label>`;

    function setup() {
      const s = sys(), sizes = [...new Set([...s.sizes, p.size])].sort((a, b) => a - b), g = L.GAUGES[s.link], open = $('set').querySelector('details')?.open;
      $('set').innerHTML = `<div class="lc-fields">${pick('system', 'System', p.system, Object.entries(L.SYSTEMS).map(([k, q]) => [k, q.name]), true)}${pick('supply', 'Supply', p.supply, Object.entries(L.SUPPLIES).map(([k, q]) => [k, q.name]))}${pick('size', cap(part(2)), p.size, sizes.map(n => [n, n]))}</div>
<details${open ? ' open' : ''}><summary>More about this panel</summary><div class="lc-fields">${pick('feed', 'How it is fed', p.feed, [['through', 'Each circuit from a breaker in another panel'], ['main', 'One feeder, with breakers inside this panel']], true)}${s.driver ? field('drvW', 'Driver rating (W)', p.drvW, L.DRIVER.watts) + field('drvA', 'Input amps on its label', p.drvA, L.DRIVER.amps[L.SUPPLIES[p.supply].ln] || '') + field('drvV', 'Driver output (V DC)', p.drvV, L.DRIVER.volts) + field('dali', 'DALI addresses per driver', p.dali) : field('relayA', `${cap(s.part)} limit on the label (A)`, p.relayA, 'From the maker’s sheet')}${g.length > 1 ? pick('gauge', 'Control wire', p.gauge, g.map(x => [x, 'No. ' + x])) : ''}${['lutron', 'qs', 'dali'].includes(s.link) ? field('linkM', 'Length of control wire', p.linkM) : ''}${s.link === 'douglas' ? field('steady', 'Other steady 24 V load (mA)', p.steady || null, '0') : ''}${field('sccr', 'Short-circuit rating (kA)', p.sccr, 'From the label')}${field('pf', 'Power factor', p.pf)}${tick('continuous', 'Lights stay on for hours (continuous load)', p.continuous)}</div>${s.driver ? '<p class="lc-note">Grey values are for the Mean Well HLG-100H-24A. Type your driver’s label over them.</p>' : ''}</details>`;
    }
    function board() {
      return `<div class="lc-board" style="grid-template-rows:repeat(${Math.ceil(p.size / 2)},auto)" role="group" aria-label="${cap(part(2))} in the panel">${r.rows.map(q => { const lit = on.includes(q.n), wrong = r.checks.some(c => c.relay === q.n && c.level === 'bad'), amps = q.used ? (r.driver ? (q.w ? f(q.w, 0) + ' W' : '—') : q.va ? f(q.amps) + ' A' : '—') : ''; return `<button type="button" data-r="${q.n}" class="${lit ? 'is-on' : ''}${wrong ? ' is-bad' : ''}${q.used ? '' : ' is-spare'}" aria-pressed="${q.n === at}" aria-label="${esc(`${cap(s1())} ${q.n}, ${q.name || (q.used ? 'no name' : 'spare')}, ${lit ? 'on' : 'off'}${amps ? ', ' + amps : ''}${wrong ? ', needs fixing' : ''}`)}"><b>${q.n}</b><span>${esc(q.name || (q.used ? 'No name' : 'Spare'))}${amps || wrong ? `<small>${wrong ? 'Fix · ' : ''}${amps}</small>` : ''}</span><i>${lit ? 'ON' : 'OFF'}</i></button>`; }).join('')}</div>`;
    }
    const s1 = () => sys().part;
    function form() {
      const q = p.relays[at - 1], k = n => `r.${at - 1}.${n}`, np = L.SUPPLIES[p.supply].np;
      return `<h3>${cap(s1())} ${at}</h3><div class="lc-fields">${field(k('name'), 'Feeds', q.name, 'Lobby, canopy, signs', true, 40)}${sys().driver ? field(k('w'), 'LED load (W)', q.w) + field(k('runM'), 'Wire to the lights', q.runM) + pick(k('awg'), 'Size of that wire', q.awg, [18, 16, 14, 12].map(x => [x, 'No. ' + x])) : field(k('va'), 'Load (VA)', q.va, 'Watts ÷ power factor') + pick(k('load'), 'Kind of light', q.load, Object.entries(L.LOADS))}${field(k('circuit'), 'Circuit number', q.circuit)}${field(k('breaker'), 'Its breaker (A)', q.breaker)}${np > 1 ? pick(k('phase'), q.poles === 2 ? 'First phase' : 'Phase', q.phase, [['', 'From the circuit number'], ...'ABC'.slice(0, np).split('').map(x => [x, x])]) : ''}${np > 1 && sys().two ? pick(k('poles'), 'Lights connect to', q.poles, [[1, `One phase and neutral, ${L.SUPPLIES[p.supply].ln} V`], [2, `Two phases, ${L.SUPPLIES[p.supply].v} V`]]) : ''}</div>
<div class="lc-row"><button type="button" data-do="prev"${at < 2 ? ' disabled' : ''}>‹ Back</button><button type="button" data-do="next"${at >= p.size ? ' disabled' : ''}>Next ›</button><button type="button" data-do="copy"${at >= p.size ? ' disabled' : ''}>Copy to ${at + 1}</button>${sys().link === 'coil' ? '' : `<button type="button" data-do="hand">Turn ${on.includes(at) ? 'off' : 'on'} by hand</button>`}</div><p class="lc-note">Several ${part(2)} can share a circuit number. Their loads are added on that breaker.</p>`;
    }
    const press = q => `<div class="lc-row"><button type="button" class="lc-main" data-do="on"${q.on.length ? '' : ' disabled'}>${esc(q.name)} ON</button><button type="button" data-do="off"${q.on.length ? '' : ' disabled'}>${esc(q.name)} OFF</button></div>`;
    const chooser = () => `<div class="lc-pick" role="group" aria-label="Switches">${p.switches.map((q, k) => `<button type="button" data-s="${k}" aria-pressed="${k === sw}">${esc(q.name)}${r.switches[k].ok ? '' : ' !'}</button>`).join('')}${p.switches.length < L.MAX ? '<button type="button" data-do="add">+ Add</button>' : ''}</div>`;
    function switches() {
      if (!p.switches.length) return `<p>No ${CTL().toLowerCase()} yet. Add one to see what it turns on and check its wire.</p><div class="lc-row"><button type="button" class="lc-main" data-do="add">Add a ${CTL().toLowerCase()}</button></div>`;
      sw = Math.min(sw, p.switches.length - 1); const q = p.switches[sw], x = r.switches[sw], k = n => `s.${sw}.${n}`, link = sys().link, wired = ['douglas', 'ge'].includes(link);
      return chooser() + `<div class="lc-fields">${field(k('name'), CTL() + ' name', q.name, '', false, 30)}${link === 'coil' ? '' : field(k('relays'), `Controls ${part(2)}`, q.relays, '1-4, 6', false, 80)}${wired ? field(k('lenM'), 'Wire length', q.lenM) : ''}${link === 'douglas' ? tick(k('rocker'), 'WR-8001 rocker (pulses up to 8 relays)', q.rocker) : ''}${wired ? tick(k('master'), link === 'ge' ? 'Master, through a sequencer (RMS)' : 'Master, through a relay scanner', q.master) : ''}</div>${press(x)}<p class="lc-note" data-now></p>${x.limitM ? `<p class="lc-note">Longest wire here: ${f(x.limitM / per(), 0)} ${U()} of No. ${p.gauge}.</p>` : ''}${board()}<div class="lc-row"><button type="button" class="lc-danger" data-do="drop">Delete ${esc(q.name)}</button></div>`;
    }
    function pane() {
      $('tabs').innerHTML = [['relays', cap(part(2))], ['switches', CTL() === 'Switch' ? 'Switches' : CTL() + 's'], ['wiring', 'Wiring']].map(([k, n]) => `<button type="button" role="tab" id="${id}-${k}" data-tab="${k}" aria-selected="${k === tab}">${n}</button>`).join(''); $('pane').setAttribute('aria-labelledby', id + '-' + tab);
      $('pane').innerHTML = tab === 'relays' ? board() + form() : tab === 'switches' ? switches() : (p.switches.length ? chooser() + press(r.switches[Math.min(sw, p.switches.length - 1)]) : '') + `<div class="lc-picture">${wiring(r, r.switches[Math.min(sw, p.switches.length - 1)], on)}</div>`; now();
    }
    function now() { const n = $('pane').querySelector('[data-now]'); if (n) { const lit = r.rows.filter(q => on.includes(q.n)); n.textContent = lit.length ? `On now: ${lit.map(q => q.n).join(', ')}. ${f(lit.reduce((a, q) => a + (q.va || 0), 0) / 1000, 2)} kVA.` : 'Everything is off.'; } }
    function result() {
      r = L.calculate(p); on = on.filter(n => n <= p.size); const wrong = [...bad.keys()], U1 = r.supply, a = $('answer');
      a.toggleAttribute('data-no-answer', !!wrong.length || !r.va); a.innerHTML = wrong.length ? '<strong class="is-bad">Enter one number</strong><span>in the marked box</span>' : !r.va ? `<strong>No lights entered yet</strong><span>Tap a ${s1()} and enter what it feeds.</span>` : `<strong>${f(r.amps)} A</strong><span>${U1.np > 1 ? 'on the busiest phase, ' : ''}${f(r.kva, 2)} kVA${p.feed === 'main' ? r.main ? ` · ${r.main} A feeder breaker` : ' · feeder is over the listed sizes' : ''}</span>`;
      $('tiles').innerHTML = [[U1.np > 1 ? 'Phase ' + r.names.join(' / ') : 'Amps', r.phases.map(x => f(x)).join(' / ')], [cap(part(2)) + ' used', `${r.used} of ${p.size}`], ['Circuits', String(r.circuits.length)], ...(p.feed === 'main' && r.va ? [['Feeder needs', f(r.need) + ' A']] : []), ...(r.transformer ? [['Relays at once', String(r.transformer.together)]] : []), ...(r.dali ? [['DALI', r.dali.addresses + ' of 64']] : [])].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
      const word = { bad: 'Fix', warn: 'Check', info: 'Note' }; const line = (c, k) => `<li class="is-${c.level}"><span><b>${word[c.level]}:</b> ${esc(c.text)}</span>${c.relay || c.sw !== undefined ? `<button type="button" data-show="${k}">Show</button>` : ''}</li>`, notes = r.checks.filter(c => c.level === 'info').length, open = $('notes').open; $('list').innerHTML = r.checks.map((c, k) => c.level === 'info' ? '' : line(c, k)).join('');
      $('notes').hidden = !notes; $('notes').innerHTML = `<summary>${notes === 1 ? '1 note' : notes + ' notes'}</summary><ul class="lc-list">${r.checks.map((c, k) => c.level === 'info' ? line(c, k) : '').join('')}</ul>`; $('notes').open = open;
    }
    function refresh(all) { result(); if (all) { const k = doc.activeElement?.dataset?.k, inside = host.contains(doc.activeElement); setup(); pane(); if (k && inside) host.querySelector(`[data-k="${k}"]`)?.focus(); } else { const b = $('pane').querySelector('.lc-board'); if (b) { const top = b.scrollTop; b.outerHTML = board(); $('pane').querySelector('.lc-board').scrollTop = top; } now(); } o.change?.(L.clean(p), r, !bad.size); }

    host.addEventListener('input', e => {
      const k = e.target.dataset?.k; if (!k) return; const way = k.split('.'), key = way.pop(), to = way[0] === 'r' ? p.relays[way[1]] : way[0] === 's' ? p.switches[way[1]] : p; if (!to) return; const el = e.target; let v;
      if (el.type === 'checkbox') v = el.checked; else if (el.tagName === 'SELECT') v = ['size', 'gauge', 'awg', 'poles'].includes(key) ? Number(el.value) : el.value; else if (['name', 'relays'].includes(key)) v = el.value;
      else { v = typed(el.value); if (key === 'steady' && el.value.trim() === '0') v = null; if (Number.isNaN(v) || (WHOLE.includes(key) && v !== null && !Number.isInteger(v)) || (key === 'pf' && v > 1)) { bad.set(k, el.value); el.setAttribute('aria-invalid', 'true'); result(); o.change?.(L.clean(p), r, false); return; } bad.delete(k); el.removeAttribute('aria-invalid'); if (LENGTHS.includes(key) && v !== null) v *= per(); if (key === 'steady') v = v || 0; if (key === 'pf') v = v || .95; if (key === 'dali') v = v || 1; }
      if (key === 'size') { p = L.resize(p, v); at = Math.min(at, p.size); bad.clear(); }
      else if (key === 'system') { const s = L.SYSTEMS[v], used = Math.max(0, ...r.rows.filter(q => q.used).map(q => q.n)), size = s.sizes.includes(p.size) ? p.size : s.sizes.find(n => n >= Math.max(used, Math.min(p.size, 12))) || s.sizes[s.sizes.length - 1]; bad.clear(); p = { ...p, system: v, relayA: null, gauge: L.GAUGES[s.link][0] || null, supply: s.volts.includes(L.SUPPLIES[p.supply].ln) ? p.supply : '208Y' }; p = L.resize(p, Math.max(size, used)); at = Math.min(at, p.size); }
      else to[key] = v;
      if (key === 'supply') p = L.clean(p);
      refresh(['system', 'supply', 'size', 'feed', 'gauge', 'rocker', 'master', 'poles'].includes(key));
    });
    host.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !host.contains(b)) return; const D = b.dataset;
      if (D.r) { at = Number(D.r); if (tab !== 'relays') tab = 'relays'; const top = $('pane').querySelector('.lc-board')?.scrollTop; pane(); const n = $('pane').querySelector('.lc-board'); n.scrollTop = top || 0; n.querySelector(`[data-r="${at}"]`).focus({ preventScroll: true }); }
      else if (D.tab) { tab = D.tab; pane(); $('tabs').querySelector(`[data-tab="${tab}"]`).focus(); }
      else if (D.s) { sw = Number(D.s); pane(); }
      else if (D.show) { const c = r.checks[D.show]; if (c.relay) { tab = 'relays'; at = c.relay; } else { tab = 'switches'; sw = c.sw; } pane(); $('pane').querySelector('.lc-fields input')?.focus(); }
      else if (D.do === 'prev' || D.do === 'next') { at += D.do === 'next' ? 1 : -1; pane(); $('pane').querySelector('.lc-fields input').focus(); }
      else if (D.do === 'copy') { const q = p.relays[at - 1], was = p.relays[at]; p.relays[at] = { ...q, circuit: was.circuit ?? at + 1, phase: '' }; at += 1; refresh(true); }
      else if (D.do === 'hand') { on = L.press(on, [at], !on.includes(at)); pane(); }
      else if (D.do === 'on' || D.do === 'off') { on = L.press(on, r.switches[sw].on, D.do === 'on'); pane(); $('pane').querySelector(`[data-do="${D.do}"]`).focus(); }
      else if (D.do === 'add') { const names = new Set(p.switches.map(q => q.name)); let n = 0; while (names.has(L.letter(n))) n++; p.switches.push({ name: L.letter(n), relays: String(Math.min(p.switches.length + 1, p.size)), lenM: null, rocker: false, master: false }); sw = p.switches.length - 1; tab = 'switches'; refresh(true); }
      else if (D.do === 'drop') { p.switches.splice(sw, 1); for (const k of [...bad.keys()]) if (k.startsWith('s.')) bad.delete(k); sw = Math.max(0, sw - 1); refresh(true); }
    });
    host.addEventListener('keydown', e => { if (!e.target.matches?.('[role=tab]') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; const list = ['relays', 'switches', 'wiring']; tab = list[(list.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]; pane(); $('tabs').querySelector(`[data-tab="${tab}"]`).focus(); });
    result(); setup(); pane();
    return { value: () => L.clean(p), result: () => r, ready: () => !bad.size, set(v) { p = L.clean(v) || L.blank(); bad.clear(); at = 1; sw = 0; on = []; refresh(true); }, units(m) { metric = m; bad.clear(); setup(); pane(); } };
  }
  root.EWBLightingPanel = { mount, wiring };

  /* ---- the tool page ---- */
  const page = doc.getElementById('lighting-control'); if (!page) return;
  const R = root.EWBSaved, $ = id => doc.getElementById(id), DRAFT = 'ewb.lightingControl.draft.v1', TOOL = 'lighting-control';
  const example = () => { const p = L.blank('douglas2', '208Y'); [['Lobby', 960, 1], ['Corridor', 480, 1], ['Offices', 1200, 3], ['Parking', 1100, 5]].forEach(([name, va, circuit], k) => Object.assign(p.relays[k], { name, va, circuit })); p.relays.forEach((q, k) => { if (k > 3) q.circuit = k * 2 - 1; }); p.switches = [{ name: 'A', relays: '1-2', lenM: 30, rocker: false, master: false }, { name: 'B', relays: '3-4', lenM: 45, rocker: false, master: false }]; return p; };
  const say = (s, no) => { $('message').textContent = s; $('message').className = 'hint' + (no ? ' badText' : ''); };
  let first = null, metric = true; try { first = L.clean(JSON.parse(root.localStorage.getItem(DRAFT))); metric = root.localStorage.getItem('ewb.utility.units') !== 'imperial'; } catch (e) { /* start from the example */ }
  const after = (p, r, ok) => { $('math').textContent = ok ? L.report(r) : ''; for (const id of ['save', 'copy', 'draw']) $(id).disabled = !ok || !r.va; try { root.localStorage.setItem(DRAFT, JSON.stringify(p)); } catch (e) { /* the answer still shows */ } };
  const editor = mount($('panel'), { value: first || example(), metric, change: after }); after(editor.value(), editor.result(), true); $('draw').hidden = Array.isArray(root.EWBPages) && !root.EWBPages.includes('/one-line.html');
  const units = () => { $('m').setAttribute('aria-pressed', metric); $('ft').setAttribute('aria-pressed', !metric); }; units();
  const shelf = R.open('designReports', saved, m => { $('where').textContent = m; });
  function saved() { const rows = shelf.list().filter(r => r.tool === TOOL).sort((a, b) => String(b.saved).localeCompare(String(a.saved))); $('designs').innerHTML = rows.length ? rows.map(r => { const id = esc(r._syncId || r.id); return `<details><summary>${esc(String(r.saved || '').slice(0, 10))} ${esc(r.title || 'Panel')}</summary><pre>${esc(r.result || '')}</pre><div class="actions"><button type="button" data-open="${id}">Open</button><button type="button" data-delete="${id}">Delete</button></div></details>`; }).join('') : '<p class="hint">Nothing saved yet.</p>'; }
  const act = fn => { try { fn(); saved(); } catch (e) { say(R.storageError(e), true); } };
  page.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || $('panel').contains(b)) return; const D = b.dataset;
    if (b.id === 'm' || b.id === 'ft') { metric = b.id === 'm'; try { root.localStorage.setItem('ewb.utility.units', metric ? 'metric' : 'imperial'); } catch (x) { /* kept for this visit */ } units(); editor.units(metric); }
    else if (b.id === 'save') act(() => { const r = editor.result(); shelf.add({ saved: R.stamp(), tool: TOOL, title: $('name').value.trim().slice(0, 120) || L.label(r), result: L.report(r), inputs: JSON.stringify(editor.value()) }); say('Saved. It can go in the calculation report.'); });
    else if (b.id === 'copy') { const done = ok => say(ok ? 'Copied.' : 'Copy is not available here. Open “How this was worked out” and select the text.'); if (root.navigator.clipboard) root.navigator.clipboard.writeText(L.report(editor.result())).then(() => done(true), () => done(false)); else done(false); }
    else if (b.id === 'draw') { if (editor.value().layoutSource && !root.confirm('Add this planning panel as a load only if the same lighting circuits are not already present on the one-line. Otherwise they would be counted twice. Continue?')) return; try { root.localStorage.setItem('ewb.oneLine.add.v1', JSON.stringify({ lcp: editor.value(), name: $('name').value.trim().slice(0, 60) })); root.location.href = '/one-line.html'; } catch (x) { say(R.storageError(x), true); } }
    else if (b.id === 'reset') { editor.set(L.blank(editor.value().system, editor.value().supply)); $('name').value = ''; say('Started an empty panel.'); }
    else if (D.open) { const q = shelf.list().find(x => (x._syncId || x.id) === D.open); let v = null; try { v = L.clean(JSON.parse(q.inputs)); } catch (x) { v = null; } if (v) { editor.set(v); $('name').value = q.title || ''; say(''); root.scrollTo(0, 0); } else say('That one cannot be opened for editing. Its result is still shown.', true); }
    else if (D.delete && root.confirm('Delete this saved panel? If it is in your account, it is removed there too.')) act(() => shelf.remove(D.delete));
  });
  saved();

  // A ceiling layout is a separate planning view, not a relay panel or photometric calculation.
  const branch = $('branch-design');
  if (branch) {
    const q = selector => branch.querySelector(selector), number = (id, label, value, extra = '') =>
      '<label>' + label + '<input id="lb-' + id + '" type="number" inputmode="decimal" value="' + value + '" ' + extra + '></label>';
    const opt = (values) => values.map(([v, name]) => '<option value="' + v + '">' + name + '</option>').join('');
    branch.innerHTML = '<section class="lc-card"><h2>Fixture layout &amp; circuit loading</h2>' +
      '<p class="lc-note">Identical non-dwelling AC LED luminaires. Use the shop example or the illustrative office grid, then enter job data.</p>' +
      '<section id="lb-plan-import" hidden><p class="lc-note" id="lb-import-note"></p><div class="lc-fields"><button type="button" id="lb-import-accept">Use checked count</button><button type="button" id="lb-import-ignore">Dismiss</button></div></section>' +
      '<div class="lc-fields">' +
      '<label class="wide">Fixture<select id="lb-fixture">' + opt([['rab','Example: RAB 100 W UFO high bay'],['manual','My fixture (enter label data)']]) + '</select></label>' +
      '<label>Fixture supply<select id="lb-voltage">' + opt([120,208,240,277,347].map(v=>[v,v+' V'])) + '</select></label>' +
      '<label>Branch breaker<select id="lb-breaker">' + opt([[15,'15 A'],[20,'20 A']]) + '</select></label>' +
      number('rows','Rows',3,'min="1" max="20" step="1"') + number('columns','Fixtures per row',8,'min="1" max="40" step="1"') +
      '<label class="wide">Grouping<select id="lb-mode">' + opt([['single','All lights on one breaker'],['rows','One circuit per row'],['auto','Fewest by entered limits (balanced groups)'],['backbone','Office: EMT backbone & junction boxes']]) + '</select></label>' +
      '<button type="button" class="wide" id="lb-office">Load office example (6 rows, 4 JBs)</button>' +
      '<div class="wide" id="lb-backbone" hidden><div class="lc-fields">' +
      number('sideLimit','Max fixtures per side of JB',3,'min="1" max="10" step="1"') +
      number('boxLimit','Max JBs per circuit (optional)','','min="1" max="800" step="1" placeholder="By load"') +
      '<label class="wide">Fixture cable method<select id="lb-wiring">' + opt([['chain','Daisy-chain on each side'],['home','Individual cables from JB']]) + '</select></label></div>' +
      '<p class="lc-note">Six lights per box is a layout preference. Each box stays on one branch circuit; several boxes can share it. More rows create separate backbones; smaller groups are used if the load limit requires them.</p></div>' +
      '<div class="wide" id="lb-manual" hidden><div class="lc-fields">' + number('watts','Input watts per fixture',100,'min=".1" step="any"') + number('amps','Max input A (label)', '', 'min=".001" step="any" placeholder="Enter label A"') + number('pf','PF if label A is absent',.95,'min=".01" max="1" step="any"') + '</div></div>' +
      '</div><details><summary>Room size, mounting &amp; driver limit</summary><div class="lc-fields">' +
      number('length','Room length (<span data-unit>m</span>)',30,'min=".5" step="any"') + number('width','Room width (<span data-unit>m</span>)',10,'min=".5" step="any"') +
      '<label class="wide">Mounting concept<select id="lb-mount">' + opt([['hook','Hook / suspension'],['pendant','Rigid pendant (approved adapter)'],['yoke','Yoke / bracket']]) + '</select></label>' +
      '<label class="wide">Manufacturer maximum fixtures on this breaker (optional)<input id="lb-driverLimit" type="number" min="1" max="800" step="1" placeholder="From driver / breaker data"></label></div>' +
      '<p class="lc-note">The limit must apply to the exact breaker, voltage and driver. Leave blank if unknown.</p></details></section>' +
      '<section class="lc-card lb-out"><div id="lb-answer" class="lb-answer" aria-live="polite"></div><div id="lb-tiles" class="lb-tiles"></div><ul id="lb-warnings" class="lb-list"></ul><button type="button" id="lb-panel" hidden>Send this office layout to Panel Designer</button><p id="lb-panel-note" class="lc-note" hidden></p></section>' +
      '<section class="lc-card"><h3>Lighting controls</h3><div class="lc-fields">' +
      '<label class="wide">Control system<select id="lb-control">' + opt(Object.entries(L.CONTROL_MODES)) + '</select></label>' +
      '<label class="wide">Control zones<select id="lb-zone">' + opt([['circuit','One zone per branch circuit'],['box','One zone per distribution JB']]) + '</select></label>' +
      '<label class="wide" id="lb-control-supply-label" hidden>Actual upstream supply<select id="lb-control-supply">' + opt([['','Select actual supply'],...Object.entries(L.SUPPLIES).map(([k,v])=>[k,v.name])]) + '</select></label></div>' +
      '<div id="lb-control-result" aria-live="polite"></div><button type="button" id="lb-control-open" hidden>Open relay schedule in Lighting Control Panels</button></section>' +
      '<section class="lc-card lb-plan"><h3>Ceiling plan</h3><div id="lb-picture"></div><p class="lc-note" id="lb-spacing"></p><details><summary>Breaker schedule</summary><div id="lb-schedule"></div></details><div id="lb-route"></div></section>' +
      '<section class="lc-card"><h3>Mounting &amp; wiring concept</h3><div id="lb-mounting"></div><p id="lb-mount-note" class="lc-note"></p>' +
      '<details><summary>Why parallel? CEC 2024 planning theory</summary><div id="lb-theory"></div><p>Rule 8-304: known connected loads may permit more than the general outlet count; this does not override permitted circuit loading. Rule 8-104: this view conservatively assumes continuous duty and 80%-rated equipment. Rule 30-104: the general non-dwelling lighting branch limit at up to 347 V is 20 A; exceptions and other installations need separate review. Rule 8-102: check actual voltage drop.</p><p>A shared circuit saves breakers but may leave the entire area dark after a fault. Split circuits and lighting controls to suit operations. Check emergency illumination separately under Section 46; never depend on this schematic for emergency lighting.</p><p>Verify the applicable edition and Ontario amendments, exact luminaire marking, wire ampacity and derating, voltage drop, equipment and switch ratings, driver inrush, grounding/bonding, support strength, clearances and enclosure/environment requirements.</p></details>' +
      '<p class="lc-note">Concept only, not a permit drawing, photometric design or a safe-work procedure. Example fixture: <a href="' + L.HIGH_BAY.source + '">manufacturer data sheet</a> (100 W setting; confirm current label and listed accessories).</p></section>';
    const val = id => q('#lb-' + id).value;
    q('#lb-voltage').value = '347';
    let metricBranch = metric;
    const displayUnits = () => { branch.querySelectorAll('[data-unit]').forEach(e => e.textContent = metricBranch ? 'm' : 'ft'); };
    if (!metricBranch) for (const id of ['length','width']) q('#lb-' + id).value = +(Number(val(id)) / L.FT).toFixed(3);
    displayUnits();
    const color = n => ['#0072b2','#d55e00','#009e73','#b55391','#7263b6','#8f7200'][(n-1)%6];
    const dim = m => f(m / (metricBranch ? 1 : L.FT), 2) + ' ' + (metricBranch ? 'm' : 'ft');
    function backbonePicture(r) {
      const b = r.backbone, W = Math.max(360, r.columns*86+64), H = Math.max(240,r.rows*58+72);
      const x = v => 44 + v/r.length*(W-76), y = v => 36 + v/r.width*(H-72);
      const path = (a, z) => 'M'+x(a.x)+' '+y(a.y)+'L'+x(z.x)+' '+y(z.y);
      const emt = b.backbones.flatMap(bank => bank.segments.map(s =>
        '<path class="lb-emt" d="'+path(s.from,s.to)+'"><title>EMT spine '+bank.n+'; circuits '+s.circuits.join(', ')+'</title></path>')).join('');
      const cables = b.cableRuns.map(run => '<path d="'+path(run.from,run.to)+'" fill="none" stroke="'+color(run.circuit)+'" stroke-width="2" stroke-dasharray="5 3"/>').join('');
      const jbs = b.boxes.map(j => '<g><title>JB'+j.n+', circuit '+j.circuit+', '+j.fixtures.length+' lights</title><rect data-jb="'+j.n+'" x="'+(x(j.x)-9)+'" y="'+(y(j.y)-9)+'" width="18" height="18" class="body" rx="2"/>'+t(x(j.x)+13,y(j.y)-3,'JB'+j.n,'tag','start')+t(x(j.x)+13,y(j.y)+10,'C'+j.circuit,'soft','start')+'</g>').join('');
      const lights = r.circuits.flatMap(c => c.fixtures.map(p => '<g><title>Fixture '+p.n+', circuit '+c.n+'</title><rect data-fixture="'+p.n+'" x="'+(x(p.x)-16)+'" y="'+(y(p.y)-7)+'" width="32" height="14" rx="2" class="lit" style="stroke:'+color(c.n)+'"/>'+t(x(p.x),y(p.y)+19,'L'+p.n,'tag')+'</g>')).join('');
      const feeds = b.backbones.map(bank=>t(17,y(bank.y)-13,'Feed '+bank.n,'soft','start')).join('');
      return '<div class="lb-scroll"><svg role="img" aria-label="'+r.count+' rectangular luminaires, '+b.boxes.length+' junction boxes, '+b.backbones.length+' shared EMT routes; schematic, not measured" viewBox="0 0 '+W+' '+H+'" style="min-width:'+Math.min(W,r.columns*76+50)+'px;max-width:none"><rect x="20" y="20" width="'+(W-40)+'" height="'+(H-40)+'" rx="5" class="body"/>'+emt+cables+jbs+lights+feeds+t(W/2,15,dim(r.length))+t(W/2,H-6,'Room width '+dim(r.width))+'</svg></div><p class="lc-note">Solid thick line = EMT; dashed lines = fixture cable; squares = distribution JBs, rectangles = luminaires. C = circuit. Individual cables may overlap in this schematic. One feed per spine; upstream home runs are not drawn.</p>';
    }
    function routeDetails(r) {
      const b = r.backbone, k = b.takeoff;
      const table = (label, heads, rows) => '<details><summary>'+label+'</summary><table><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></details>';
      return '<h3>Routing &amp; material estimate</h3><div class="lb-tiles">'+[['Distribution JBs',k.junctionBoxes],['EMT spines',k.backbones],['EMT centreline',dim(k.emtM)],['Fixture cable',dim(k.cableM)],['Cable pieces',k.cableRuns],['Cable ends',k.cableEnds],['Most circuits in one EMT segment',k.maxCircuitsInSegment]].map(([a,v])=>'<div><span>'+a+'</span><b>'+v+'</b></div>').join('')+'</div>'+
        '<p class="lc-note">Planar centreline only, from room-edge feed points. Excludes panel home runs, vertical whips, slack, obstacles, fittings, supports and waste. Cable ends are not a connector count. Confirm actual cable type, support and routes on site.</p>'+
        table('Junction box schedule',['JB / circuit','Lights by side','Load','Cable'],b.boxes.map(j=>['JB'+j.n+' / C'+j.circuit,j.sides[0].length+' + '+j.sides[1].length,f(j.amps,2)+' A · '+f(j.watts,1)+' W',dim(j.cableM)]))+
        table('EMT segment schedule',['Spine / end JB','Length','Circuits present'],b.backbones.flatMap(bank=>bank.segments.map((seg,i)=>['S'+bank.n+' / JB'+bank.boxes[i].n,dim(seg.lengthM),seg.circuits.map(n=>'C'+n).join(', ')])));
    }
    function plan(r) {
      if (r.backbone) return backbonePicture(r);
      // Symbol scale is deliberately schematic so labels remain readable on phones.
      const W = Math.max(360, r.columns * 48 + 64), H = Math.max(190, r.rows * 56 + 64);
      const x = p => 32 + (p.col + .5) * (W-64) / r.columns;
      const y = p => 32 + (p.row + .5) * (H-64) / r.rows;
      const lines = r.circuits.map(c => '<polyline fill="none" stroke="' + color(c.n) + '" stroke-width="2.8" stroke-dasharray="5 3" points="' + c.fixtures.map(p=>x(p)+','+(y(p)-12)).join(' ') + '"/>').join('');
      const symbols = r.circuits.flatMap(c => c.fixtures.map(p =>
        '<g><title>Fixture ' + p.n + ', circuit ' + c.n + '</title><path d="M' + x(p) + ' ' + (y(p)-12) + 'v13" class="thin"/><rect x="' + (x(p)-4) + '" y="' + (y(p)-16) + '" width="8" height="8" class="body"/><circle cx="' + x(p) + '" cy="' + (y(p)+6) + '" r="8" class="lit" style="stroke:' + color(c.n) + '"/>' + t(x(p), y(p)+24, 'C'+c.n, 'tag') + '</g>')).join('');
      return '<div class="lb-scroll"><svg role="img" aria-label="' + r.count + ' ceiling fixtures assigned to ' + r.circuits.length + ' circuits; dashed paths are conceptual group routes" viewBox="0 0 ' + W + ' ' + H + '" style="min-width:' + Math.min(W, r.columns*38+40) + 'px;max-width:none"><rect x="20" y="20" width="' + (W-40) + '" height="' + (H-40) + '" rx="5" class="body"/>' + lines + symbols + t(W/2,15,dim(r.length)) + t(W/2,H-6,'Room width ' + dim(r.width)) + '</svg></div><p class="lc-note">○ Luminaire · □ junction position · dashed lines = circuit grouping, not measured EMT routing. Circuit numbers also identify groups without color.</p>';
    }
    function mountPicture(r) {
      const mount = val('mount'), other = r.poles === 2 ? 'L2' : 'N';
      const hanging = mount === 'hook' ? (r.backbone ? '<path d="M54 27v24m42-24v24" class="dash"/>' : '<path d="M76 27v12q0 10 7 10t7-7" class="line"/>') : mount === 'pendant' ? '<path d="M76 27v25" stroke-width="6" stroke="currentColor"/>' : '<path d="M55 29v24h42V29" class="line"/>';
      q('#lb-mounting').innerHTML = '<svg viewBox="0 0 360 192" role="img" aria-label="Generic structural support, separate junction box and luminaire, and parallel connection schematic"><rect x="20" y="18" width="145" height="9" class="body"/>' + t(93,12,'Building structure') + hanging + (r.backbone ? '<rect x="44" y="51" width="66" height="11" rx="2" class="lit"/>' : '<rect x="61" y="50" width="42" height="6" class="body"/><path d="M63 56l-12 16h62l-12-16z" class="lit"/>') + '<rect x="122" y="31" width="17" height="15" class="body"/><path d="M130 46q0 20-27 16" class="dash"/>' + t(136,57,'J-box','soft') + t(82,87,'Approved support') + t(82,101,'Cord / whip from J-box','soft') +
        t(262,12,'Parallel loads') + '<rect x="209" y="19" width="105" height="24" rx="4" class="body"/>' + t(261,34,r.breaker+' A branch concept') + '<path d="M210 43v100m113-100v100" class="line"/>' + t(215,157,'L1','soft') + t(313,157,other,'soft') +
        [62,101,140].map((yy,i)=>'<path d="M210 '+yy+'h42m20 0h51" class="line"/><circle cx="262" cy="'+yy+'" r="10" class="lit"/><path d="M255 '+(yy-7)+'l14 14m0-14l-14 14" class="thin"/>').join('') + t(260,184,'Bonding not drawn','soft') + '</svg>';
      q('#lb-mount-note').textContent = (mount === 'hook' ? 'Use a listed hook/chain or suspension accessory on suitable structure.' : mount === 'pendant' ? 'Use an approved pendant adapter and structural support, not an unsupported cord.' : 'Use the listed yoke/bracket and approved structural fasteners for the substrate.') + ' Support the junction box and raceway separately as required; the cord or whip is not the fixture support. Luminaires connect in parallel at rated supply voltage.';
    }
    const readBranch = () => ({ fixture: val('fixture'), voltage: val('voltage'), breaker: val('breaker'), rows: val('rows'), columns: val('columns'), mode: val('mode'), watts: val('watts'), amps: val('amps'), pf: val('pf'), length: val('length') === '' ? '' : Number(val('length'))*(metricBranch?1:L.FT), width: val('width') === '' ? '' : Number(val('width'))*(metricBranch?1:L.FT), driverLimit: val('driverLimit'), sideLimit: val('sideLimit'), boxLimit: val('boxLimit'), wiring: val('wiring') });
    let imported = null, pending = null;
    const C = root.EWBPlanCircuitList;
    try {
      const stored = C && sessionStorage.getItem(C.LIGHT_COUNT_KEY);
      if (stored) { sessionStorage.removeItem(C.LIGHT_COUNT_KEY); if (stored.length <= 2048) { const parsed=JSON.parse(stored); if(C.validLightingCount(parsed)) pending=parsed; } }
    } catch(e) { /* storage may be unavailable */ }
    function importNote() {
      const i=imported || pending;
      q('#lb-plan-import').hidden = !i;
      q('#lb-import-accept').hidden = !!imported;
      q('#lb-import-ignore').textContent = imported ? 'Detach checked count' : 'Dismiss';
      if (i) q('#lb-import-note').textContent = (imported ? 'Using ' : 'Ready to import ') + i.count + ' checked '+i.fixtureType+' symbols (page '+i.page+'). '+(i.grid ? 'Suggested grid: '+i.grid.rows+' × '+i.grid.columns+'.' : 'No regular grid identified; enter a rectangular arrangement matching the count.')+' Review completeness, room dimensions, supply and fixture ratings. This is not a measured drawing.';
    }
    q('#lb-import-accept').onclick = () => {
      if (!pending || !C.validLightingCount(pending)) { pending=null; importNote(); return; }
      imported=pending; pending=null;
      for (const [id,value] of Object.entries({fixture:'manual',mode:'backbone',voltage:'',breaker:'',rows:imported.grid?.rows??'',columns:imported.grid?.columns??'',length:'',width:'',watts:'',amps:'',pf:'',driverLimit:''})) q('#lb-'+id).value=value;
      branch.querySelector('details').open=true;
      importNote(); render();
    };
    q('#lb-import-ignore').onclick = () => { imported=pending=null; importNote(); render(); };
    q('#lb-panel').onclick = () => {
      const raw=readBranch(), r=L.branchPlan(raw), draft=L.lightingPanelDraft(raw);
      if (!draft || imported && imported.count!==r.count) return;
      if (!root.confirm('Send '+r.circuits.length+' ordinary lighting circuits and '+r.backbone.boxes.length+' JBs to Panel Designer? '+(r.preset?'Example fixture data; verify actual job label.':r.confirmed?'Verify entered label data.':'Current is estimated; verify nameplate.')+' Measured lengths and controls are not included.')) return;
      try { sessionStorage.setItem(L.LIGHT_PANEL_KEY,JSON.stringify(draft)); } catch(e) { root.alert('This device could not transfer the layout.'); return; }
      location.href='/one-line.html?from=lighting';
    };
    const central = () => ['douglas2','ge3','lutronXP'].includes(val('control'));
    function controlResult() {
      const r = L.controlLayout(readBranch(),val('control'),val('zone'),val('control-supply'));
      if (imported && Number(val('rows')) * Number(val('columns')) !== imported.count) return {error:'Match the checked fixture count before planning controls.',groups:[],panel:null};
      return r;
    }
    function renderControls() {
      q('#lb-control-supply-label').hidden = !central();
      const r = controlResult(), mode=val('control');
      q('#lb-control-open').hidden = !r.panel;
      const notes = {
        local:'AC power from the breaker panel through appropriately rated local switches/sensors. A zone is not another breaker.',
        douglas2:'AC power from the breaker panel via relay contacts; two-wire low-voltage switch controls. Verify actual relay, pulse/transformer and inrush limits.',
        ge3:'AC power via relay contacts; separate ON, OFF and common low-voltage controls. Verify LED suitability and inrush.',
        lutronXP:'AC power via the switching panel; control link and actual LED ratings require verification.',
        '0-10':'AC power remains on the lighting branch circuits; a compatible 0–10 V pair controls each dimming group. Verify switched power, driver/sink current, wiring and off behaviour.',
        dali:'AC power remains on the lighting branch circuits; a separately designed digital bus assigns compatible drivers to zones. Verify actual addresses, bus supply and wiring. No DC driver assumptions.',
        remote:'Remote DC power supplies are a different electrical design, not ordinary AC fixtures.'
      };
      const summary = r.groups.length ? '<p><b>'+r.circuits+' proposed breakers · '+r.groups.length+' proposed control zones</b></p>' : '';
      const rows = r.groups.length ? '<details><summary>Control zone schedule</summary><table><thead><tr><th>Zone</th><th>Branch</th><th>Fixtures</th><th>Load</th></tr></thead><tbody>'+r.groups.map(g=>'<tr><td>'+esc(g.name)+'</td><td>C'+g.circuit+'</td><td>'+g.count+'</td><td>'+f(g.amps,2)+' A</td></tr>').join('')+'</tbody></table></details>' : '';
      q('#lb-control-result').innerHTML = '<p class="lc-note">'+esc(notes[mode])+'</p>'+summary+(r.error?'<p class="lc-note">'+esc(r.error)+'</p>':'')+rows+(r.panel?'<p class="lc-note">One relay and provisional switch per zone. Same circuit identifier means the same breaker, not the same switched output. Independent relay zones may need separate switched conductors in the shared EMT; the route takeoff excludes them. Actual panel slots, control-wire lengths, emergency lighting and device ratings are not verified. This is a separate planning copy, not live synchronization; avoid double counting on the one-line.</p>':'');
    }
    q('#lb-control-open').onclick = () => {
      const r=controlResult();
      if (!r.panel || !root.confirm('Replace the current editable Lighting Control Panel draft with '+r.groups.length+' proposed relay zones on '+r.circuits+' branch circuits? Save the current panel first if needed. Input basis: '+r.basis+'. The layout remains in this session; this is not live synchronization.')) return;
      editor.set(r.panel); $('name').value='Layout control schedule'; say('Imported a planning copy. Review actual ratings, circuit numbers and control wiring.');
      $('views').querySelector('[data-view="design"]').click(); root.scrollTo(0,0);
    };
    importNote();
    function render() {
      q('#lb-manual').hidden = val('fixture') !== 'manual';
      q('#lb-backbone').hidden = val('mode') !== 'backbone';
      const r = L.branchPlan(readBranch());
      if (imported && Number(val('rows')) * Number(val('columns')) !== imported.count) r.errors.push('Rows × fixtures per row must equal the '+imported.count+' checked luminaires. Detach the count to change the total.');
      renderControls();
      const draft = !r.errors.length && L.lightingPanelDraft(readBranch());
      q('#lb-panel').hidden = !draft;
      q('#lb-panel-note').hidden = !!r.errors.length || val('mode') !== 'backbone';
      q('#lb-panel-note').textContent = draft ? 'Add logical branch circuits and boxes to a compatible panel. Measured wire lengths, controls and actual equipment checks are not transferred.' : 'Panel transfer supports ordinary 120/277/347 V line-to-neutral office layouts of up to 84 circuits and 400 devices. Fix any design errors first.';
      if (r.errors.length) { q('#lb-answer').innerHTML = '<strong class="is-bad">Check inputs</strong>'; q('#lb-warnings').innerHTML = r.errors.map(e=>'<li class="is-bad">'+esc(e)+'</li>').join(''); for(const id of ['tiles','picture','spacing','schedule','route','mounting','mount-note','theory']) q('#lb-'+id).textContent=''; return; }
      const one = r.backbone ? (r.circuits.length+' planned circuit'+(r.circuits.length===1?'':'s')+' · '+r.backbone.boxes.length+' junction boxes') : r.oneFits ? (r.confirmed ? 'Fits one breaker by entered load limits' : 'Estimated load fits one breaker') : 'Exceeds one breaker limit';
      q('#lb-answer').innerHTML = '<strong class="' + (r.backbone ? (r.exceeds ? 'is-bad' : '') : r.oneFits ? '' : 'is-bad') + '">' + esc(one) + '</strong><span>' + (r.preset ? 'Example data' : r.confirmed ? 'Entered label current' : 'Estimated current — verify label') + ' · not Code approval</span>';
      q('#lb-tiles').innerHTML = [['Fixtures',r.count],['Input W',f(r.totalWatts,0)+' W'],['All on one',f(r.totalAmps,2)+' A'],['80% limit',f(r.limit,2)+' A'],['Max fixtures/circuit',r.max],['Minimum by load',r.minCircuits??'Not feasible'],['Planned circuits',r.circuits.length],['Fixture input',f(r.amps,3)+' A']].map(([a,b])=>'<div><span>'+a+'</span><b>'+b+'</b></div>').join('');
      const notes = [];
      if (r.exceeds) notes.push(['bad','Fix: selected layout exceeds the steady-state or entered driver count limit. Change grouping or verified equipment.']);
      if (!r.confirmed) notes.push(['warn','Current is estimated from input watts and PF, not a confirmed known load. Enter actual maximum nameplate current at the selected voltage.']);
      if (r.driverLimit === null) notes.push(['warn','Inrush not checked: verify maker’s maximum drivers for the exact breaker and control device.']);
      if (r.backbone) {
        if (r.backbone.rowsPerBank < 2*r.backbone.sideLimit && r.max < 2*r.backbone.sideLimit) notes.push(['warn','Entered fixture/driver limit reduces the number of rows served by each box.']);
        notes.push(['warn','A new-circuit estimate only: verify spare breaker capacity, actual existing loads, room/fire barriers, switching and emergency zones. No automatic phase/neutral assignment.']);
      }
      if (r.circuits.some(c=>c.fixtures.length>12)) notes.push(['warn','More than 12 fixtures: confirm known connected load under Rule 8-304 and actual circuit ratings.']);
      notes.push(['warn','Voltage drop, conductor ampacity/derating, branch protection, supply topology, controls and emergency lighting remain unchecked.']);
      q('#lb-warnings').innerHTML = notes.map(([level, n])=>'<li class="is-'+level+'">'+esc(n)+'</li>').join('');
      q('#lb-picture').innerHTML = plan(r);
      q('#lb-route').innerHTML = r.backbone ? routeDetails(r) : '';
      q('#lb-spacing').textContent = 'Centres: '+dim(r.spacingX)+' along the rows × '+dim(r.spacingY)+' across; half-spacing to walls. Verify actual ceiling and required illuminance.';
      q('#lb-schedule').innerHTML = '<table><thead><tr><th scope="col">Circuit</th><th scope="col">Lights</th><th scope="col">Load</th><th scope="col">Limit check</th></tr></thead><tbody>'+r.circuits.map(c=>'<tr><td>C'+c.n+(c.boxes?' · '+c.boxes.map(n=>'JB'+n).join(', '):'')+'</td><td>'+c.fixtures.length+'</td><td>'+f(c.amps,2)+' A · '+f(c.breakerLoadPct,1)+'%</td><td>'+(c.over?'Over':'Within entered limit')+'</td></tr>').join('')+'</tbody></table>';
      q('#lb-theory').innerHTML = '<p><b>Calculation:</b> '+r.count+' × '+f(r.amps,3)+' A = '+f(r.totalAmps,2)+' A; '+r.breaker+' A × 0.80 = '+f(r.limit,2)+' A. '+(r.confirmed?'Use the maximum input A at actual supply voltage.':'Estimate I = input W ÷ (V × PF).')+' '+(r.poles===2?'This example assumes a line-to-line 2-pole branch.':'This example assumes a line-to-neutral branch.')+' Confirm actual panel supply and breaker poles. A breaker does not replace any required lighting control.</p>';
      mountPicture(r);
    }
    q('#lb-office').addEventListener('click', () => {
      if (imported && !root.confirm('Detach the checked fixture count and use example data instead?')) return;
      imported=pending=null; importNote();
      const example = {fixture:'manual',voltage:'347',breaker:'20',rows:'6',columns:'4',mode:'backbone',watts:'40',amps:'',pf:'.95',driverLimit:'',sideLimit:'3',boxLimit:'',wiring:'chain',mount:'hook',length:String(20/(metricBranch?1:L.FT)),width:String(12/(metricBranch?1:L.FT))};
      for (const [id,value] of Object.entries(example)) q('#lb-'+id).value=value;
      q('#lb-zone').value='box';
      render();
    });
    q('#lb-voltage').addEventListener('input', () => { q('#lb-control-supply').value=''; q('#lb-amps').value=''; q('#lb-driverLimit').value=''; });
    q('#lb-breaker').addEventListener('input', () => { q('#lb-driverLimit').value=''; });
    q('#lb-fixture').addEventListener('input', () => { q('#lb-amps').value=''; q('#lb-driverLimit').value=''; });
    for (const id of ['amps','watts','pf']) q('#lb-'+id).addEventListener('input', () => { q('#lb-driverLimit').value=''; });
    q('#lb-mode').addEventListener('input', () => { if (val('mode') !== 'backbone') q('#lb-zone').value='circuit'; });
    branch.addEventListener('input', render);
    branch.addEventListener('change', render);
    for (const id of ['m','ft']) $(id).addEventListener('click', () => {
      const next = id === 'm'; if (next === metricBranch) return;
      for (const key of ['length','width']) if(val(key)!=='') q('#lb-'+key).value = +(Number(val(key))*(next?L.FT:1/L.FT)).toFixed(5);
      metricBranch=next; displayUnits(); render();
    });
    render();
  }
})(window);
