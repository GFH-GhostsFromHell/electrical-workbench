/* Pick a Receptacle: by job, by supply or from the chart, with the special type the place calls for. Data and rules are in receptacle-data.js. */
(function () {
  'use strict';
  const D = window.EWBReceptacles, R = window.EWBSaved, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), DRAFT = 'ewb.receptacles.draft.v1', TOOL = 'receptacle-selector', f = v => String(Math.round(v * 10) / 10);
  const SUPPLY = [['125', '120 V'], ['250', '208 or 240 V, no neutral'], ['125/250', '120/240 V with neutral'], ['277', '277 V'], ['347', '347 V'], ['480', '480 V, single-phase'], ['600', '600 V, single-phase'], ['250-3', '208 or 240 V, three-phase'], ['480-3', '480 V, three-phase'], ['600-3', '600 V, three-phase'], ['120/208-3', '120/208 V, three-phase with neutral'], ['277/480-3', '277/480 V, three-phase with neutral'], ['347/600-3', '347/600 V, three-phase with neutral']];
  let state = { mode: 'job', job: 'general', id: '5-15R', places: ['home'], types: [], volts: '125', amps: '12', continuous: false, style: '', only: '', old: false, view: 'r' };
  const cfg = () => D.find(state.id), needed = () => Object.keys(D.rules(cfg(), state.places).need);
  /** Moves the special types along with the shape or place: rule-driven ones come and go, the person's own choices stay. */
  function follow(change) { const before = needed(); change(); const now = needed(); state.types = [...new Set([...state.types.filter(k => !before.includes(k)), ...now])].filter(k => D.TYPES[k][3].includes(state.id)); }
  const setJob = id => { const j = D.job(id); follow(() => { state.job = id; state.id = j.ids[0]; state.places = [...j.places]; }); state.types = [...new Set([...needed(), ...j.types])]; };
  setJob('general');
  function take(d) {
    if (!d || typeof d !== 'object') return; const next = { ...state }; for (const [k, v] of Object.entries(state)) if (typeof d[k] === typeof v && !Array.isArray(v)) next[k] = d[k];
    if (!D.find(next.id) || !D.job(next.job) || !SUPPLY.some(q => q[0] === next.volts) || !['job', 'supply', 'all'].includes(next.mode)) return;
    if (!['', 'lock', 'blade'].includes(next.style)) next.style = ''; if (next.only && !SUPPLY.some(q => q[0] === next.only)) next.only = ''; if (next.view !== 'p') next.view = 'r';
    next.places = Array.isArray(d.places) ? d.places.filter(k => Object.hasOwn(D.PLACES, k)) : []; next.types = Array.isArray(d.types) ? d.types.filter(k => Object.hasOwn(D.TYPES, k)) : []; state = next;
  }
  try { take(JSON.parse(localStorage.getItem(DRAFT))); } catch (e) { /* start with the general outlet */ }
  const say = (s, bad) => { $('message').textContent = s; $('message').className = 'hint' + (bad ? ' badText' : ''); };

  const option = (v, t, now) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(t)}</option>`, pick = (k, text, list, wide) => `<label class="field${wide ? ' wide' : ''}"><span>${text}</span><select data-k="${k}">${list.map(([v, t]) => option(v, t, state[k])).join('')}</select></label>`, tick = (k, text) => `<label class="check"><input type="checkbox" data-k="${k}"${state[k] ? ' checked' : ''}>${text}</label>`, STYLE = [['', 'Either'], ['blade', 'Straight blade'], ['lock', 'Locking (twist)']];
  function how() {
    $('how').innerHTML = state.mode === 'job' ? `<label class="field wide"><span>What is it for?</span><select data-k="job">${D.JOBS.map(([g, rows]) => `<optgroup label="${g}">${rows.map(([k, n]) => option(k, n, state.job)).join('')}</optgroup>`).join('')}</select></label>`
      : state.mode === 'supply' ? pick('volts', 'Supply', SUPPLY, true) + `<label class="field"><span>Load (A)</span><input data-k="amps" type="text" inputmode="decimal" autocomplete="off" maxlength="8" value="${esc(state.amps)}"></label>` + pick('style', 'Style', STYLE) + tick('continuous', 'Runs 3 hours or more (use 80% of the rating)')
      : pick('only', 'Voltage', [['', 'All'], ...SUPPLY]) + pick('style', 'Style', STYLE) + tick('old', 'Show old shapes with no ground');
  }
  const card = c => `<button type="button" data-id="${c.id}" aria-pressed="${c.id === state.id}" aria-label="${c.id} ${c.amps} A, ${esc(D.VOLTS[c.volts][0].replace('three-phase', '3Ø'))}${c.old ? ', old, no ground' : ''}"><svg viewBox="-52 -52 104 104" aria-hidden="true">${D.face(c)}</svg><b>${c.id}</b><small>${c.amps} A, ${esc(D.VOLTS[c.volts][0].replace('three-phase', '3Ø'))}</small></button>`;
  /** What the strip offers now. Returns why it is empty, if it is. */
  function offers() {
    if (state.mode === 'job') return { rows: D.job(state.job).ids.map(D.find) };
    if (state.mode === 'supply') { try { const m = D.match({ volts: state.volts, amps: R.number(state.amps) ?? NaN, continuous: state.continuous, style: state.style }); return m.picks.length ? { rows: m.picks, note: state.continuous ? `Needs ${f(m.need)} A: ${f(R.number(state.amps))} A at 80%.` : '' } : { rows: [], note: m.most === null ? 'No common receptacle for that supply and style.' : `The largest here is ${m.most} A, and this needs ${f(m.need)} A. Look at a pin-and-sleeve device, or wire it in with a disconnect.` }; } catch (e) { return { rows: [], note: e.message }; } }
    return { rows: D.list.filter(c => (state.old || !c.old) && (!state.only || c.volts === state.only) && (!state.style || c.lock === (state.style === 'lock'))), groups: true };
  }
  function strip() {
    const o = offers(); $('strip').className = 'strip' + (o.groups ? ' all' : ''); const note = o.note || (!o.rows.length ? 'Nothing matches. Change the voltage or style.' : '');
    $('strip').innerHTML = o.groups && o.rows.length ? SUPPLY.map(([v]) => { const rows = o.rows.filter(c => c.volts === v); return rows.length ? `<h2>${D.VOLTS[v][0]}</h2>` + rows.map(card).join('') : ''; }).join('') : o.rows.map(card).join('') + (note ? `<p class="hint" role="status">${esc(note)}</p>` : '');
  }
  const marks = k => state.types.includes(k);
  /** The device as it looks on the wall: colour and marks change with the type. */
  function device(c) {
    const twin = D.MID.includes(c.id), fill = marks('red') ? '#c5372c' : marks('ig') ? '#f0791f' : marks('surge') ? '#3f7fc4' : '#f5f1e6', ink = marks('red') || marks('surge') ? '#fff' : '#1c2126', T = (x, y, s, size = 9) => `<text x="${x}" y="${y}" text-anchor="middle" style="fill:${ink};font:750 ${size}px system-ui,sans-serif">${s}</text>`, small = `<g transform="scale(.62)">${D.face(c, { fill })}</g>`;
    if (!twin) return `<rect x="-58" y="-86" width="116" height="172" rx="9" fill="#e4e1d8" stroke="#1c2126" stroke-width="1.5"/><g>${D.face(c, { fill })}</g>${marks('ig') ? '<path d="M0 58l9 16h-18z" fill="#f0791f" stroke="#1c2126"/>' : ''}<circle cy="-77" r="3.5" fill="#1c2126"/><circle cy="78" r="3.5" fill="#1c2126"/>`;
    const at = [-50, 50], corner = [marks('tr') ? 'TR' : '', marks('wr') ? 'WR' : ''].filter(Boolean).join(' ');
    return `<rect x="-58" y="-100" width="116" height="200" rx="9" fill="#e4e1d8" stroke="#1c2126" stroke-width="1.5"/><rect x="-38" y="-90" width="76" height="180" rx="8" fill="${fill}" stroke="#1c2126" stroke-width="1.2"/>${at.map(y => `<g transform="translate(0 ${y})">${small}</g>`).join('')}`
      + (marks('gfci') || marks('afci') ? `<rect x="-29" y="-10" width="27" height="13" rx="2" fill="#fff" stroke="#1c2126"/><rect x="2" y="-10" width="27" height="13" rx="2" fill="#1c2126"/><text x="-15.5" y="-1" text-anchor="middle" style="fill:#1c2126;font:750 7.5px system-ui">TEST</text><text x="15.5" y="-1" text-anchor="middle" style="fill:#fff;font:750 7.5px system-ui">RESET</text>${T(0, 13, [marks('gfci') && 'GFCI', marks('afci') && 'AFCI'].filter(Boolean).join(' + '), 8)}` : marks('usb') ? '<rect x="-25" y="-7" width="20" height="9" rx="2" fill="#1c2126"/><rect x="5" y="-7" width="20" height="9" rx="4.500" fill="#1c2126"/>' : '')
      + (corner ? T(corner.length > 2 ? -21 : -29, -80, corner) : '') + (marks('hg') ? '<circle cx="30" cy="-82" r="5" fill="#1f9a45" stroke="#fff" stroke-width="1"/>' : '') + (marks('ig') ? '<path d="M29 72l8 14h-16z" fill="#fff" stroke="#1c2126" stroke-width="1.4"/><path d="M29 76l4.500 8h-9z" fill="#f0791f"/>' : '') + (marks('ctrl') ? `<path d="M-33 75a6 6 0 1 0 8 0M-29 71v8" fill="none" stroke="${ink}" stroke-width="1.8"/>` : '');
  }
  function picture(c) {
    const plug = state.view === 'p', on = state.types.map(k => D.TYPES[k][0]); return `<svg viewBox="0 0 360 222" role="img" aria-label="${esc(`${c.id}, ${c.use}. ${on.length ? 'Shown as ' + on.join(', ') + '. ' : ''}Terminals: ${D.wires(c).map(w => w[0] + ' ' + w[1]).join(', ')}.`)}"><g transform="translate(74 106)">${device(c)}</g><g transform="translate(248 98) scale(1.72)">${D.face(c, { letters: true, plug })}</g><text x="248" y="208" text-anchor="middle">${plug ? c.plug + ', blade side' : c.id + ' front, ground up'}</text></svg>`;
  }
  function render() {
    const c = cfg(), q = D.facts(c), j = state.mode === 'job' ? D.job(state.job) : null, fromJob = j && j.ids.includes(c.id);
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === state.mode); for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === state.view);
    const list = D.check(c, state.types, state.places), bad = list.some(x => x.level === 'bad');
    $('answer').innerHTML = `<strong>${esc(c.id)}</strong><span>${c.amps} A, ${q.volts}${state.types.length ? '. ' + state.types.map(k => D.TYPES[k][0]).join(', ') : ''}. ${esc(c.use)}.</span>`; $('picture').innerHTML = picture(c);
    const words = { bad: 'Fix', warn: 'Check', do: 'To do', look: 'Look for' }, order = ['bad', 'warn', 'look', 'do']; $('alerts').innerHTML = [...list, ...(state.types.length ? [{ level: 'look', text: state.types.map(k => D.TYPES[k][2]).join('. ') + '.' }] : []), ...(fromJob && j.note ? [{ level: 'do', text: j.note }] : [])].sort((x, y) => order.indexOf(x.level) - order.indexOf(y.level)).map(x => `<li class="${['do', 'look'].includes(x.level) ? '' : x.level}"><b>${words[x.level]}:</b> ${esc(x.text)}</li>`).join('');
    $('tiles').innerHTML = [['Breaker', c.amps + ' A'], ['Steady load, at most', f(q.carry) + ' A'], ['Poles and wires', `${q.poles}-pole, ${q.wires}-wire`], ['Style', c.lock ? 'Locking' : 'Straight blade'], ['Matching plug', c.plug], ...(c.fits ? [['Also takes', c.fits], ['T-slot, also listed as', c.alias]] : [])].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    $('wires').innerHTML = `<thead><tr><th>Slot</th><th>Wire</th><th>Goes to</th></tr></thead><tbody>${D.wires(c).map(w => `<tr><td><b>${w[0]}</b></td><td>${w[1]}</td><td>${c.id === 'SS2-50R' && w[0] === 'G' ? 'Green screw (metal shell)' : w[2]}</td></tr>`).join('')}</tbody>`;
    const need = needed(); $('places').innerHTML = Object.entries(D.PLACES).map(([k, t]) => `<button type="button" data-place="${k}" aria-pressed="${state.places.includes(k)}">${t}</button>`).join('');
    const kinds = Object.entries(D.TYPES).filter(([k, t]) => t[3].includes(c.id) || state.types.includes(k)); $('types').innerHTML = kinds.length ? kinds.map(([k, t]) => `<button type="button" data-type="${k}" aria-pressed="${marks(k)}">${t[0]}${need.includes(k) ? ' (needed here)' : ''}<small>${t[1]}.</small></button>`).join('') : '<p class="hint">This shape is sold in one standard type. Check the maker for others.</p>';
    $('save').disabled = $('copy').disabled = false; $('answer').dataset.state = bad ? 'fix' : 'ok'; for (const b of document.querySelectorAll('#strip [data-id]')) b.setAttribute('aria-pressed', b.dataset.id === state.id);
    try { localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) { /* the answer still shows */ }
  }
  const text = () => { const c = cfg(), list = D.check(c, state.types, state.places); return [D.spec(c, state.types), 'Breaker: ' + c.amps + ' A', ...(state.places.length ? ['Where: ' + state.places.map(k => D.PLACES[k]).join('; ')] : []), 'Wires: ' + D.wires(c).map(w => `${w[0]} ${w[1].toLowerCase()}`).join('; '), ...list.map(x => ({ bad: 'Fix', warn: 'Check', do: 'To do' })[x.level] + ': ' + x.text)].join('\n'); };
  const shelf = R.open('designReports', saved, m => { $('where').textContent = m; });
  function saved() { const rows = shelf.list().filter(r => r.tool === TOOL).sort((x, y) => String(y.saved).localeCompare(String(x.saved))); $('designs').innerHTML = rows.length ? rows.map(r => { const id = esc(r._syncId || r.id); return `<details><summary>${esc(String(r.saved || '').slice(0, 10))} ${esc(r.title || 'Receptacle')}</summary><pre style="white-space:pre-wrap">${esc(r.result || '')}</pre><div class="actions"><button type="button" data-open="${id}">Open</button><button type="button" data-delete="${id}">Delete</button></div></details>`; }).join('') : '<p class="hint">Nothing saved yet.</p>'; }
  const act = fn => { try { fn(); saved(); } catch (e) { say(R.storageError(e), true); } }, draw = () => { how(); strip(); render(); }, tool = $('utility-tool');
  /** By supply, the smallest fitting shape is chosen as numbers change. */
  const settle = () => { const o = offers(); if (state.mode !== 'all' && o.rows.length && !o.rows.some(c => c.id === state.id)) follow(() => { state.id = o.rows[0].id; }); };
  tool.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; say(''); const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (k === 'job') setJob(v); else state[k] = v; settle(); strip(); render(); });
  tool.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, flip = (list, k) => list.includes(k) ? list.filter(x => x !== k) : [...list, k]; if (!d.view) say('');
    if (d.mode) { const was = state.mode; state.mode = d.mode; if (d.mode === 'job') { if (was !== 'job') setJob(state.job); } else if (was === 'job') follow(() => { state.places = []; }); settle(); draw(); }
    else if (d.id) { follow(() => { state.id = d.id; }); render(); const top = $('result').getBoundingClientRect().top; if (top > innerHeight * .75 || top < 0) $('result').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
    else if (d.view) { state.view = d.view; render(); }
    else if (d.place) { follow(() => { state.places = flip(state.places, d.place); }); render(); document.querySelector(`[data-place="${d.place}"]`).focus(); }
    else if (d.type) { state.types = flip(state.types, d.type); render(); document.querySelector(`[data-type="${d.type}"]`)?.focus(); }
    else if (b.id === 'copy') { const done = ok => say(ok ? 'Copied.' : 'Copy is not available here. Save it, then select the text below.'); if (navigator.clipboard) navigator.clipboard.writeText(text()).then(() => done(true), () => done(false)); else done(false); }
    else if (b.id === 'save') act(() => { shelf.add({ saved: R.stamp(), tool: TOOL, title: [state.id, ...state.types.map(k => D.TYPES[k][0])].join(', '), result: text(), inputs: JSON.stringify(state) }); say('Saved. It can go in the calculation report.'); })
    else if (d.open) { const r = shelf.list().find(x => (x._syncId || x.id) === d.open); try { take(JSON.parse(r.inputs)); draw(); scrollTo(0, 0); } catch (x) { say('That one cannot be opened. Its details are still shown.', true); } }
    else if (d.delete && confirm('Delete this saved receptacle? If it is in your account, it is removed there too.')) act(() => shelf.remove(d.delete));
  });
  draw(); saved();
})();
