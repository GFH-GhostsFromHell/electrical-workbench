/* The page for the circuit jobs. Every number comes from calc-engine.js, which runs the existing calculators. */
(function (root) {
  'use strict';
  const X = root.EWBCalcEngine, number = root.EWBSaved.number, KEY = 'ewb.complete-circuit.v1', FT = .3048;
  const $ = id => document.getElementById(id), esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), title = document.querySelector('h1').textContent;
  const f = (v, d = 1) => v.toLocaleString('en-CA', { maximumFractionDigits: d }), MODES = { load: 'load-circuit', motor: 'motor-circuit', transformer: 'motor-circuit' }, tx = s => s.mode === 'transformer', motor = s => s.mode !== 'load', plain = s => !motor(s);
  const PIPE = Object.keys(root.EWBTakeoff.RACEWAY).map(k => [k, k]);
  // [key, label, choices or null, show when, goes under More options, kind]
  const FIELDS = [
    ['flcA', 'Motor full-load current (A)', null, motor], ['loadA', 'Load current (A)', null, plain], ['volts', 'Voltage (V)'], ['phases', 'Phase', [['3', 'Three-phase'], ['1', 'Single-phase']]], ['device', 'Fuse or breaker', [['fuse', 'Time-delay fuses'], ['breaker', 'Breaker'], ['fast', 'Fast fuses']], motor], ['continuous', 'Continuous load', [['', 'Choose'], ['yes', 'Yes, or not sure'], ['no', 'No']], plain],
    ['branchM', s => 'Run to the ' + (motor(s) ? 'motor' : 'load') + ' (' + s.unit + ')', null, null, 0, 'length'], ['unit', 'Lengths in', [['m', 'Metres'], ['ft', 'Feet']]],
    ['panelKA', s => 'Fault current at the panel (kA)' + (motor(s) ? '' : ', if known'), null, s => !tx(s)], ['raceway', 'Conduit', [['none', 'Not in conduit'], ...PIPE]],
    ['primaryV', 'Transformer primary (V)', null, tx], ['zPct', 'Transformer impedance (%Z)', null, tx], ['feederM', s => 'Transformer to panel (' + s.unit + ')', null, tx, 0, 'length'], ['othersA', 'Other motors, amps each', null, tx, 0, 'list'],
    ['metal', 'Wire metal', [['copper', 'Copper'], ['aluminum', 'Aluminum']], null, 1], ['overloadFactor', 'Motor service factor', [['', 'Not known'], ['1.15', 'Under 1.15'], ['1.25', '1.15 or more']], motor, 1], ['correction', 'Wire correction (%)', null, null, 1], ['branchLimit', s => 'Drop limit to the ' + (motor(s) ? 'motor' : 'load') + ' (%)', null, null, 1], ['neutral', 'Extra neutral in the conduit?', [['no', 'No'], ['yes', 'Yes']], s => s.raceway !== 'none', 1],
    ['ratedKA', 'Fuse or breaker rating (kA)', null, null, 1], ['feederLimit', 'Drop limit on the feeder (%)', null, tx, 1], ['sparePct', 'Spare transformer capacity (%)', null, tx, 1], ['sourceKA', 'Fault current at the primary (kA)', null, tx, 1], ['failsToStart', 'Does it start on the usual size?', [['no', 'Yes, or not tried'], ['yes', 'No, it trips']], motor, 1]
  ];
  const fresh = () => ({ mode: 'load', ...Object.fromEntries(FIELDS.map(([k, , pick]) => [k, pick ? pick[0][0] : ''])), branchLimit: '3', feederLimit: '2' });
  const EXAMPLE = { load: { loadA: '32', volts: '208', continuous: 'yes', branchM: '35', panelKA: '14', raceway: PIPE[0][0] }, motor: { flcA: '27', volts: '600', branchM: '40', panelKA: '18', raceway: PIPE[0][0] }, transformer: { flcA: '52', volts: '208', branchM: '40', primaryV: '600', zPct: '4', feederM: '10', othersA: '12, 8', sparePct: '20' } };
  let state = fresh(), last = null, text = '';
  try { const d = JSON.parse(root.localStorage.getItem(KEY)); if (d) for (const [k, v] of Object.entries(fresh())) if (typeof d[k] === typeof v && d[k].length < 80) { const pick = FIELDS.find(q => q[0] === k)?.[2]; if (k === 'mode' ? Object.hasOwn(MODES, d[k]) : !pick || pick.some(q => q[0] === d[k])) state[k] = d[k]; } } catch (e) { /* start blank */ }
  const asked = root.location.hash.slice(1); if (Object.hasOwn(MODES, asked)) state.mode = asked;
  const nameOf = q => typeof q[1] === 'function' ? q[1](state) : q[1], shown = q => !q[3] || q[3](state), sayOf = (q, v) => q[2] ? q[2].find(z => z[0] === v)?.[1] ?? v : v;

  /* A circuit opened from a drawing. What the page held before is kept, so it can be put back. */
  const ORIGIN = 'ewb.circuit.origin.v1', session = { get(k) { try { return JSON.parse(root.sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { v ? root.sessionStorage.setItem(k, JSON.stringify(v)) : root.sessionStorage.removeItem(k); } catch (e) { /* It then lasts for this page only. */ } } };
  const word = (t, n) => typeof t === 'string' && t.length > 0 && t.length <= n, sound = o => o && Object.hasOwn(MODES, o.mode) && o.from && word(o.from.drawing, 60) && word(o.from.item, 60) && word(o.from.tag, 60) && typeof o.from.name === 'string' && o.from.name.length <= 120 && Array.isArray(o.gaps) && o.gaps.length < 12 && o.gaps.every(g => word(g, 300));
  let origin = session.get(ORIGIN); if (!sound(origin)) origin = null;
  { const box = session.get(X.drawing.openKey); session.set(X.drawing.openKey, null);
    if (box && box.v === 1 && box.until > Date.now() && box.until <= Date.now() + 300000 && sound(box) && box.values && typeof box.values === 'object') {
      const next = { ...fresh(), mode: box.mode, unit: box.unit === 'ft' ? 'ft' : 'm' }; for (const [k, v] of Object.entries(box.values)) { const q = FIELDS.find(z => z[0] === k); if (!q || k === 'unit') continue; const t = typeof v === 'boolean' ? (v ? 'yes' : 'no') : typeof v === 'number' && Number.isFinite(v) ? String(q[5] === 'length' && next.unit === 'ft' ? Number((v / FT).toFixed(3)) : v) : typeof v === 'string' ? v : ''; if (q[2] ? q[2].some(z => z[0] === t) : t.length < 40) next[k] = t; }
      const empty = fresh(), used = Object.keys(empty).some(k => k !== 'mode' && state[k] !== empty[k]); origin = { mode: box.mode, from: box.from, gaps: box.gaps, earlier: used ? state : origin && origin.earlier || null }; state = next; session.set(ORIGIN, origin); } }
  function showOrigin() { $('origin').hidden = !origin; if (!origin) return; $('originText').textContent = `From ${origin.from.tag} on “${origin.from.name}”. The drawing changes only when you send it back and agree there.`; $('originGaps').replaceChildren(...origin.gaps.map(g => { const li = document.createElement('li'); li.textContent = g; return li; })); $('toOrigin').textContent = 'Update ' + origin.from.tag + ' on the drawing'; $('earlier').hidden = !origin.earlier; }
  function leave() { origin = null; session.set(ORIGIN, null); showOrigin(); }

  /** What was typed, as the job's inputs. Something that is not a number stays wrong, so the engine says so. */
  function values() {
    const v = motor(state) ? { supply: tx(state) ? 'transformer' : 'panel' } : {};
    for (const q of FIELDS) {
      const [k, , pick, , , kind] = q, t = state[k].trim(); if (k === 'unit' || !shown(q) || t === '') continue;
      if (['failsToStart', 'continuous', 'neutral'].includes(k)) v[k] = t === 'yes';
      else if (kind === 'list') v[k] = t.split(/[;\s]+|,\s*/).filter(Boolean).map(x => number(x) ?? NaN);
      else if (pick && !['phases', 'overloadFactor'].includes(k)) v[k] = t;
      else { const n = number(t) ?? NaN; v[k] = kind === 'length' && state.unit === 'ft' ? n * FT : n; }
    }
    return v;
  }
  const len = m => f(state.unit === 'ft' ? m / FT : m) + ' ' + state.unit, wire = o => o.size + ' ' + state.metal, DEVICE = { fuse: 'fuses', breaker: 'breaker', fast: 'fast fuses' };

  const at = r => id => r.steps[id] && r.steps[id].status === 'done' ? r.steps[id].outputs : null, main = r => at(r)(motor(state) ? 'motor' : 'load');
  function draw(r) {
    const m = main(r), o = at(r), b = o('branch'), t = o('transformer'), fd = o('feeder'), fdv = o('feederDevice'), k = o('fault'), rows = [];
    if (tx(state)) { rows.push(['tx', 'Transformer', t ? f(t.kva) + ' kVA' : 'Not sized yet']); rows.push(['wire', 'Feeder', fd ? wire(fd) + ', ' + f(fd.dropPct) + '% drop' : 'Not sized yet']); }
    rows.push(['bar', tx(state) ? 'Panel or splitter' : 'Panel', (fdv ? 'Up to ' + f(fdv.deviceA) + ' A' : '') + (k ? (fdv ? ', ' : '') + f(k.panelKA) + ' kA' : '')]); const c = o('conduit'), end = motor(state) ? 'motor' : 'load';
    rows.push(['device', motor(state) ? 'Motor ' + DEVICE[state.device] : 'Fuse or breaker', m ? (motor(state) ? 'Up to ' : '') + f(m.deviceA) + ' A' : 'Not sized yet'], ['wire', 'Wire to the ' + end, b ? wire(b) + ', ' + f(b.dropPct) + '% drop' : 'Not sized yet']);
    if (c && c.trade) rows.push(['wire', 'Conduit', (c.runs > 1 ? c.runs + ' × ' : '') + c.trade + ', ' + f(c.fillPct) + '% full']);
    rows.push([end, motor(state) ? 'Motor' : 'Load', m ? (motor(state) ? state.flcA : state.loadA) + ' A' + (k ? ', ' + f(k.motorKA ?? k.loadKA) + ' kA' : '') : '']);
    const step = 44, h = rows.length * step + 6, x = 30;
    const mark = { tx: y => `<circle cx="${x}" cy="${y - 6}" r="10" class="body"/><circle cx="${x}" cy="${y + 6}" r="10" class="body" style="fill-opacity:.6"/>`, wire: () => '', bar: y => `<rect x="${x - 20}" y="${y - 4}" width="40" height="8" rx="2" class="mark"/>`, device: y => `<rect x="${x - 8}" y="${y - 13}" width="16" height="26" rx="3" class="body"/>`, motor: y => `<circle cx="${x}" cy="${y}" r="15" class="body"/><text x="${x}" y="${y + 5}" text-anchor="middle" class="num">M</text>`, load: y => `<rect x="${x - 14}" y="${y - 12}" width="28" height="24" rx="4" class="body"/>` };
    return `<svg viewBox="0 0 360 ${h}" role="img" aria-label="${esc('From the supply to the ' + end + '. ' + rows.map(q => q[1] + ': ' + (q[2] || 'no value')).join('. '))}"><path d="M${x},8V${h - 28}" class="wire"/>` + rows.map(([kind, name, value], n) => { const y = 24 + n * step; return mark[kind](y) + `<text x="64" y="${y - 3}">${esc(name)}</text><text x="64" y="${y + 13}" class="num">${esc(value)}</text>`; }).join('') + '</svg>';
  }
  const show = (v, d) => v === null ? 'none' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : Array.isArray(v) ? v.join(', ') : typeof v === 'number' ? f(v, 2) + (['x', 'pf', 'ratio', 'count', ''].includes(d.unit) ? '' : ' ' + d.unit) : v;
  const STATE = { needs: 'Needs an entry', waiting: 'Waiting for an earlier step', error: 'Could not be worked out' };
  function proof(r) {
    return r.order.map(id => r.steps[id]).filter(s => s.status !== 'skipped').map(s => { const m = X.module(s.module); return `<div class="proof"><b>${esc(s.name)}</b>` + (s.status === 'done' ? Object.entries(m.outputs).filter(([k]) => s.outputs[k] !== null).map(([k, d]) => `<span>${esc(d.label)}: ${esc(show(s.outputs[k], d))}</span>`).join('') : `<span>${esc(STATE[s.status])}${s.error ? ': ' + esc(s.error) : ''}</span>`) + s.assumed.map(a => `<small>Assumed ${esc(a.label.toLowerCase())}: ${esc(show(a.value, a))}. ${esc(a.why)}</small>`).join('') + `<small>${esc(s.reference)}.</small><small>${s.verified ? 'Verified' : 'Not verified'}: ${esc(s.verification)}</small></div>`; }).join('');
  }
  /** The answer in a few words, for the page and for AI Assist. */
  function sum(r) {
    const m = main(r), b = at(r)('branch'), amps = motor(state) ? 'flcA' : 'loadA', untouched = !state[amps] && !state.volts;
    const labels = r.missing.map(q => { const d = FIELDS.find(z => z[0] === q.input); return (d ? nameOf(d) : q.label).replace(/ \([^)]*\).*$/, '').toLowerCase(); }), ask = labels.length ? 'Still needed: ' + labels.join(', ') + '.' : '';
    const failed = r.errors.length > 0, fix = r.notes.some(n => n.level === 'bad'), look = r.notes.some(n => n.level === 'warn'), head = failed ? r.errors[0] : m && b ? `${f(m.deviceA)} A ${motor(state) ? DEVICE[state.device] : 'fuse or breaker'}, ${wire(b)}` : untouched ? 'Enter the ' + (motor(state) ? 'motor' : 'load') : 'Keep going';
    return { failed, untouched, head, sub: failed ? '' : ask || (fix ? 'Fix the items below' : look ? 'Look at the check below. Not Code verified' : 'Numbers fit. Not Code verified') };
  }
  function render() {
    const r = last = X.solve(X.job(MODES[state.mode]), values(), last), o = at(r), m = main(r), b = o('branch'), k = o('fault'), { failed, untouched, head, sub } = sum(r);
    const html = `<strong>${esc(head)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}`; $('answer').className = 'answer' + (failed ? ' error' : ''); if ($('answer').innerHTML !== html) $('answer').innerHTML = html;
    $('picture').innerHTML = failed || untouched ? '' : draw(r);
    const tiles = failed ? [] : [m && motor(state) && ['Overload, at most', f(m.overloadA) + ' A'], m && motor(state) && ['Disconnect, at least', f(m.disconnectA) + ' A'], b && ['Longest run on this wire', len(b.longestM)], k && k.totalDropPct > 0 && ['Total voltage drop', f(k.totalDropPct) + '%', k.totalDropPct > 5 ? 'bad' : 'ok'], k && motor(state) && ['Dip while starting', f(k.startDipPct) + '%', k.startDipPct > 15 ? 'warn' : 'ok'], o('protection') && o('protection').primaryDeviceA && ['Primary protection, at most', f(o('protection').primaryDeviceA) + ' A']].filter(Boolean);
    $('tiles').innerHTML = tiles.map(([a, v, c]) => `<div class="${c || ''}"><span>${esc(a)}</span><b>${esc(v)}</b></div>`).join('');
    const WORD = { bad: 'Fix: ', warn: 'Check: ', info: '' }; $('alerts').innerHTML = failed ? '' : r.notes.map(n => `<li class="${n.level}">${WORD[n.level]}${esc(n.text)}</li>`).join('');
    $('proof').innerHTML = proof(r); $('copy').disabled = $('toDrawing').disabled = $('toOrigin').disabled = !r.complete; $('toOrigin').hidden = !origin || origin.mode !== state.mode;
    text = !r.complete ? '' : [title + ' · ' + X.job(MODES[state.mode]).name, head + '. ' + sub, '', 'Entered:', ...FIELDS.filter(q => shown(q) && state[q[0]] !== '').map(q => '  ' + nameOf(q) + ': ' + (q[2] ? q[2].find(z => z[0] === state[q[0]])[1] : state[q[0]])), '', ...r.order.map(id => r.steps[id]).filter(s => s.status === 'done').flatMap(s => [s.name, ...Object.entries(X.module(s.module).outputs).filter(([q]) => s.outputs[q] !== null).map(([q, d]) => '  ' + d.label + ': ' + show(s.outputs[q], d)), ...s.assumed.map(a => '  Assumed ' + a.label.toLowerCase() + ': ' + show(a.value, a))]), '', ...r.notes.map(n => WORD[n.level] + n.text), '', 'Planning help. Not checked against the licensed Code.'].join('\n');
    try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* keep working without saved inputs */ }
  }
  function fields() {
    const held = document.activeElement && document.activeElement.id, make = more => FIELDS.filter(q => !!q[4] === more && shown(q)).map(q => { const [k, , pick, , , kind] = q; return `<label class="field"><span>${esc(nameOf(q))}</span>` + (pick ? `<select id="f-${k}" data-k="${k}">${pick.map(([v, n]) => `<option value="${esc(v)}"${state[k] === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : `<input id="f-${k}" data-k="${k}" type="text" inputmode="${kind === 'list' ? 'text' : 'decimal'}" autocomplete="off"${kind === 'list' ? ' placeholder="12, 8"' : ''} value="${esc(state[k])}">`) + '</label>'; }).join('');
    $('fields').innerHTML = make(false); $('moreFields').innerHTML = make(true); document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode))); if (held && held.startsWith('f-') && $(held)) $(held).focus();
  }
  const both = () => { fields(); render(); };
  function inUnit(s, unit) { const out = { ...s, unit }; if (unit !== s.unit) for (const q of ['branchM', 'feederM']) { const v = number(s[q]); if (v !== null) out[q] = String(Number((unit === 'ft' ? v / FT : v * FT).toFixed(2))); } return out; }
  /* AI Assist: a circuit in words. The job is worked out on a copy, so the page only changes when the person agrees. */
  const held = s => JSON.stringify(s), START = fresh();
  root.EWBCompleteCircuit = {
    state: () => held(state),
    /** req comes from circuitRequest() in ai-assist-engine.js, with any answers added to its set. */
    propose(req) {
      const blank = Object.keys(START).every(k => k === 'mode' || state[k] === START[k]), asks = [...req.asks], mode = req.mode && req.mode !== state.mode ? req.mode : req.mode === null && blank && !req.known ? null : state.mode;
      if (req.stop) return { stop: req.stop }; if (!mode) return { asks: [{ key: 'mode', text: 'What does it feed?', options: [['load', 'A load'], ['motor', 'A motor'], ['transformer', 'A motor, with a new transformer']] }], rows: [], kept: [], assumed: [], refused: req.refused };
      const same = mode === state.mode, unit = req.set.unit || state.unit; let next = same ? inUnit(state, unit) : { ...fresh(), mode, unit }; const set = { ...req.set }, amps = mode === 'load' ? 'loadA' : 'flcA';
      if ('amps' in set) { set[amps] = set.amps; delete set.amps; } if ('others' in set) { set.othersA = set.others; delete set.others; } const back = state, refused = [...req.refused];
      try {
        state = next; const used = new Set();
        for (const [k, v] of Object.entries(set)) { const q = FIELDS.find(z => z[0] === k); if (!q || (q[3] && !q[3]({ ...next, ...set }))) { if (q && k !== 'unit') refused.push({ text: nameOf(q).replace(/ \([^)]*\).*$/, '') + ' ' + sayOf(q, v), why: 'It is not used in this job.' }); continue; } next[k] = v; if (k !== 'unit') used.add(k); }
        // Two choices change the answer and have no safe default, so they are asked for when the words and the page do not say.
        const entered = same && (back[amps] !== '' || back.volts !== ''), waiting = new Set(asks.map(a => a.key));
        if (!used.has('phases') && !entered) asks.push({ key: 'phases', text: 'Three-phase or single-phase?', options: [['3', 'Three-phase'], ['1', 'Single-phase']] }); if (mode === 'load' && !next.continuous) asks.push({ key: 'continuous', text: 'Is it a continuous load?', options: [['yes', 'Yes, or not sure'], ['no', 'No']] });
        const row = q => [nameOf(q), sayOf(q, next[q[0]])], live = FIELDS.filter(q => q[0] !== 'unit' && shown(q)), rows = live.filter(q => used.has(q[0])).map(row), kept = live.filter(q => !used.has(q[0]) && !waiting.has(q[0]) && next[q[0]] !== '' && same && next[q[0]] !== START[q[0]]).map(row), pending = new Set(asks.map(a => a.key));
        const assumed = live.filter(q => !used.has(q[0]) && !pending.has(q[0]) && ['device', 'metal', 'branchLimit', 'feederLimit'].includes(q[0]) && next[q[0]] === START[q[0]]).map(row), r = X.solve(X.job(MODES[mode]), values()), s = sum(r);
        return { mode, name: X.job(MODES[mode]).name + (mode === 'transformer' ? ' with a new transformer' : ''), next, rows, kept, assumed, asks, refused, head: s.failed || r.steps.branch.status === 'done' ? s.head : '', sub: s.sub, failed: s.failed, fix: r.notes.filter(n => n.level !== 'info').map(n => n.text) };
      } finally { state = back; }
    },
    /** Puts a proposal, or the state before it, on the page. */
    use(s) { if (!s || !Object.hasOwn(MODES, s.mode)) return false; state = { ...fresh(), ...s }; both(); if (FIELDS.some(q => q[4] && shown(q) && state[q[0]] !== START[q[0]])) $('more').open = true; return true; }
  };
  // Browsers send both events for a list, so each kind of control listens to one.
  function edit(e) {
    const k = e.target.dataset && e.target.dataset.k; if (!k || (e.target.tagName === 'SELECT') !== (e.type === 'change')) return;
    if (k === 'unit') state = inUnit(state, e.target.value);
    state[k] = e.target.value; if (e.type === 'change') fields(); render();
  }
  document.addEventListener('input', edit); document.addEventListener('change', edit);
  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; both(); }));
  $('example').addEventListener('click', () => { leave(); state = { ...fresh(), mode: state.mode, ...EXAMPLE[state.mode] }; both(); });
  $('reset').addEventListener('click', () => { leave(); state = { ...fresh(), mode: state.mode }; both(); });
  $('copy').addEventListener('click', async () => { const b = $('copy'); try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (e) { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); b.textContent = ok ? 'Copied' : 'Copy did not work'; } setTimeout(() => { b.textContent = 'Copy result'; }, 1600); });
  // The drawing gets what was entered and works the job out again with the same engine.
  $('toDrawing').hidden = Array.isArray(root.EWBPages) && !root.EWBPages.includes('/one-line.html');
  const send = (b, target) => { const raw = X.drawing.pack(last, Date.now(), target); try { if (!raw) return; root.sessionStorage.setItem(X.drawing.key, raw); } catch (e) { b.textContent = 'This device could not carry it over'; return; } const a = document.createElement('a'); a.href = '/one-line.html'; a.hidden = true; document.body.append(a); a.click(); a.remove(); };
  $('toDrawing').addEventListener('click', () => send($('toDrawing'), null)); $('toOrigin').addEventListener('click', () => { const from = origin && origin.from; if (from) send($('toOrigin'), { drawing: from.drawing, item: from.item }); });
  $('earlier').addEventListener('click', () => { const old = origin && origin.earlier; if (!old) return; const ok = fresh(); for (const k of Object.keys(ok)) if (typeof old[k] === 'string' && old[k].length < 80) { const pick = FIELDS.find(q => q[0] === k)?.[2]; if (k === 'mode' ? Object.hasOwn(MODES, old[k]) : !pick || pick.some(q => q[0] === old[k])) ok[k] = old[k]; } leave(); state = ok; both(); });
  showOrigin(); both();
})(window);
