/* Page for planning and installing a standby generator. Every number, check and step comes from generator-install-engine.js. */
(function () {
  'use strict';
  const E = window.EWBGeneratorInstall, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), tool = $('utility-tool');
  const KEY = 'ewb.generatorInstall.v1', TABS = ['loads', 'gear', 'site', 'steps', 'material'], EQUIP = ['kw', 'kva', 'start', 'breaker', 'normal', 'ats', 'fault', 'wcr', 'gas', 'otherGas', 'meter'], WORD = { ok: 'OK', fix: 'Fix', look: 'Check', todo: 'Fill in' };
  const row = (name, hookup, amps = '', motor = false, lra = '', held = false) => ({ name, hookup, qty: '1', amps, pf: '', motor, lra, held });
  // Names only. The amps stay blank, because they have to come from the nameplate.
  const PRESETS = [['Fridge', 'ln', true], ['Freezer', 'ln', true], ['Lights and receptacles', 'ln'], ['Furnace fan', 'ln', true], ['Sump pump', 'ln', true], ['Well pump', 'll', true], ['Air conditioner', 'll', true], ['Heat pump', 'll', true], ['Water heater', 'll'], ['Range', 'll'], ['Dryer', 'll'], ['EV charger', 'll'], ['Hot tub', 'll'], ['Three-phase motor', '3p', true], ['Other load', 'll'], ['Other motor', 'll', true]];
  const blank = () => ({ example: false, unit: 'm', system: '120/240', scope: 'service', neutral: 'solid', fuel: 'ng', auto: 'auto', lifeSafety: false, spare: '20', loads: [], startAs: 'kva', mark: '', run: '', needs: {}, got: {}, low: '', high: '', ...Object.fromEntries(EQUIP.map(k => [k, ''])) });
  const example = () => ({ ...blank(), example: true, loads: [row('Lights and receptacles', 'ln', '15'), row('Fridge', 'ln', '6', true, '30'), row('Furnace fan', 'ln', '7', true, '28'), row('Sump pump', 'ln', '9', true, '35'), row('Air conditioner', 'll', '16', true, '80'), row('EV charger', 'll', '32', false, '', true)] });
  let st = example(), jobs = {}, tab = 'loads', plan = null, openRow = -1;
  const read = v => { const t = String(v == null ? '' : v).trim().replace(/[ \u00a0]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'); return t === '' ? null : Number(t); }, n = (v, d = 1) => v.toLocaleString('en-CA', { maximumFractionDigits: d });
  const good = s => s && typeof s === 'object' && Array.isArray(s.loads) && s.loads.length <= 60 && s.loads.every(l => l && typeof l.name === 'string' && typeof l.amps === 'string') && E.by(E.SYSTEMS, s.system) && E.by(E.SCOPES, s.scope) && E.by(E.FUELS, s.fuel) && E.by(E.NEUTRALS, s.neutral);
  const take = s => { const b = blank(); for (const k of Object.keys(b)) if (typeof s[k] === typeof b[k]) b[k] = s[k]; b.loads = s.loads.map(l => ({ ...row('', 'll'), ...l })); return b; };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && good(s.st)) { st = take(s.st); if (s.jobs && typeof s.jobs === 'object') jobs = s.jobs; } } catch (e) { /* start from the example */ }

  const metres = v => { const x = read(v); return x === null ? null : st.unit === 'ft' ? x * E.FT : x; }, shownLength = m => n(st.unit === 'ft' ? m / E.FT : m, 2) + ' ' + st.unit, job = () => { const j = plan && jobs[plan.key]; return { done: (j && j.done) || {}, got: (j && j.got) || {} }; };
  function keep(change) { if (plan && change) { const j = job(); change(j); jobs[plan.key] = j; } try { localStorage.setItem(KEY, JSON.stringify({ st, jobs })); } catch (e) { /* the page still works */ } }
  const input = () => ({ system: st.system, scope: st.scope, neutral: st.neutral, fuel: st.fuel, auto: st.auto === 'auto', lifeSafety: st.lifeSafety, spare: read(st.spare), unit: st.unit, runM: metres(st.run), loads: st.loads.map(l => ({ ...l, qty: read(l.qty), amps: read(l.amps), pf: read(l.pf), lra: read(l.lra) })), equip: { ...Object.fromEntries(EQUIP.map(k => [k, read(st[k])])), startAs: st.startAs, mark: st.mark }, needs: Object.fromEntries(Object.entries(st.needs).map(([k, v]) => [k, metres(v)])), got: Object.fromEntries(Object.entries(st.got).map(([k, v]) => [k, metres(v)])) });

  const text = (x, y, s, cls = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${cls}">${esc(s)}</text>`, box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" class="body"/>`, hot = d => `<path d="${d}" class="wire"/>`, neutral = d => `<path d="${d}" class="guy"/>`, earth = (x, y) => `<path d="M${x},${y}V${y + 10}M${x - 11},${y + 10}H${x + 11}M${x - 7},${y + 14}H${x + 7}M${x - 3},${y + 18}H${x + 3}" class="line"/>`;
  /** Utility, switch, panel and generator, with each place the neutral is bonded. */
  function oneLine() {
    const service = st.scope === 'service', none = st.neutral === 'none', solid = st.neutral === 'solid', A = v => { const x = read(v); return x > 0 ? n(x) + ' A' : '? A'; }; let b = '';
    b += hot(service ? 'M66,50H190' : 'M66,50H86M166,50H190') + neutral(service ? 'M66,78H190' : none ? 'M66,78H86' : 'M66,78H86M166,78H190') + hot('M272,50H294') + (none ? '' : neutral('M272,78H294'));
    b += box(4, 30, 62, 66) + text(35, 68, 'Utility', 'num') + box(190, 30, 82, 66) + text(231, 50, 'Transfer', 'num') + text(231, 68, A(st.ats)) + text(231, 86, E.poles(E.by(E.SYSTEMS, st.system), st.neutral) + '-pole') + box(294, 30, 62, 66) + (st.scope === 'selected' ? text(325, 60, 'Chosen', 'num') + text(325, 76, 'circuits', 'num') : text(325, 68, 'Panel', 'num'));
    if (!service) b += box(86, 30, 80, 66) + text(126, 60, st.scope === 'after' ? 'Main' : 'Main', 'num') + text(126, 76, st.scope === 'after' ? 'switch' : 'panel', 'num');
    b += service ? earth(206, 96) + text(186, 112, 'Service bond here', '', 'end') : earth(126, 96) + text(106, 112, 'Service bond', '', 'end');
    b += hot('M136,166H238V96') + (none ? '' : neutral('M136,190H256V96')) + box(4, 146, 132, 62) + text(70, 172, 'Generator', 'num') + text(70, 192, (read(st.kw) > 0 ? n(read(st.kw)) + ' kW, ' : '') + A(st.breaker));
    b += solid ? `<path d="M22,214l14,14M36,214l-14,14" class="force"/>` + text(46, 226, 'No neutral bond at the generator', '', 'start') : earth(29, 208) + text(50, 226, 'Bond the neutral here, once', '', 'start');
    b += `<path d="M206,240H232" class="guy"/>` + text(238, 244, 'Dashed: neutral', 'soft', 'start');
    return `<svg viewBox="0 0 360 252" role="img" aria-label="${esc(`One-line drawing. ${plan ? plan.scope.about : ''} ${solid ? 'The generator neutral is not bonded at the generator.' : 'The generator neutral is bonded once, at the generator.'}`)}">${b}</svg>`;
  }
  /** Top view. Distances are labels only, so a wrong number never looks like a scaled drawing. */
  function sitePlan() {
    const at = Object.fromEntries(plan.site.map(c => [c.id, c])), mark = c => c.got === null ? '?' : shownLength(c.got) + (c.state === 'ok' ? ' ✓' : ' ✗'), cls = c => 'halo ' + (c.state === 'fix' ? 'badText' : ''), line = (d, c) => `<path d="${d}" class="${c.state === 'fix' ? 'force' : 'thin'}"/>`;
    let b = `<rect x="4" y="20" width="352" height="18" class="metal"/>` + text(180, 14, 'Building') + `<rect x="36" y="20" width="46" height="18" class="mark"/><rect x="278" y="20" width="46" height="18" class="mark"/>` + text(4, 54, 'Window, door', 'halo', 'start') + text(356, 54, 'Air intake', 'halo', 'end');
    b += line('M180,38V98', at.back) + line('M134,98L70,60', at.opening) + line('M226,98L290,60', at.intake) + line('M180,162V204', at.sides) + line('M4,210H356', at.sides);
    b += `<rect x="116" y="98" width="128" height="64" rx="7" class="body"/>` + text(180, 124, 'Generator', 'num') + text(180, 144, 'Above: ' + mark(at.above), at.above.state === 'fix' ? 'badText' : '');
    b += text(180, 74, mark(at.back), cls(at.back)) + text(92, 90, mark(at.opening), cls(at.opening), 'end') + text(268, 90, mark(at.intake), cls(at.intake), 'start') + text(180, 190, 'Front and ends: ' + mark(at.sides), cls(at.sides));
    if (at.relief) b += line('M116,140H44', at.relief) + `<circle cx="34" cy="140" r="10" class="body"/>` + text(4, 166, 'Gas vent', '', 'start') + text(80, 132, mark(at.relief), cls(at.relief));
    return `<svg viewBox="0 0 360 228" role="img" aria-label="${esc('Generator seen from above. ' + plan.site.map(c => c.name + ': ' + (c.got === null ? 'not measured' : shownLength(c.got) + (c.state === 'ok' ? ', enough' : ', too close'))).join('. '))}">${b}${text(180, 224, 'Not to scale', 'soft')}</svg>`;
  }

  const option = (list, v) => list.map(x => `<option value="${esc(x.id)}" ${x.id === v ? 'selected' : ''}>${esc(x.name)}</option>`).join(''), sys = () => E.by(E.SYSTEMS, st.system);
  const outline = l => `<b>${esc(l.name || 'Load')}</b> <span class="soft">${l.qty !== '1' ? esc(l.qty) + ' × ' : ''}${l.amps ? esc(l.amps) + ' A' : ''}${l.held ? (l.amps ? ', ' : '') + 'locked out' : ''}</span>${l.amps && (!l.motor || l.lra) ? '' : ' <span class="flagged">' + (l.amps ? 'Needs LRA' : 'Needs amps') + '</span>'}`;
  function drawLoads() {
    const f = (i, k, label, mode = 'decimal', more = '') => `<label class="field ${more}"><span>${label}</span><input id="l-${i}-${k}" data-i="${i}" data-k="${k}" type="text" inputmode="${mode}" autocomplete="off" maxlength="60" value="${esc(st.loads[i][k])}"></label>`, tick = (i, k, label) => `<label class="check"><input id="l-${i}-${k}" data-i="${i}" data-k="${k}" type="checkbox" ${st.loads[i][k] ? 'checked' : ''}><span>${label}</span></label>`;
    $('loads').innerHTML = st.loads.map((l, i) => `<details data-row="${i}" ${i === openRow ? 'open' : ''}><summary><span data-outline="${i}">${outline(l)}</span></summary><div class="fields">${f(i, 'name', 'Name', 'text', 'wide')}${f(i, 'amps', 'Running amps, each')}<label class="field"><span>Voltage</span><select id="l-${i}-hookup" data-i="${i}" data-k="hookup">${option(E.hookups(sys()), l.hookup)}</select></label>${f(i, 'qty', 'How many')}${f(i, 'pf', 'Power factor, if known')}${tick(i, 'motor', 'It has a motor or compressor')}${l.motor ? f(i, 'lra', 'Locked-rotor amps (LRA), each', 'decimal', 'wide') : ''}${tick(i, 'held', 'Locked out on generator power, so it is not counted')}</div><div class="actions"><button type="button" data-drop="${i}">Remove</button></div></details>`).join('');
  }
  function drawSite() {
    $('siteRows').innerHTML = E.clearances(st.fuel).map(c => `<div><b>${esc(c.name)}</b>${c.maker ? `<label class="field"><span>Needs (${st.unit})</span><input id="need-${c.id}" data-need="${c.id}" aria-label="${esc(c.name)}, needs" type="text" inputmode="decimal" autocomplete="off" placeholder="${n(st.unit === 'ft' ? c.need / E.FT : c.need, 2)}" value="${esc(st.needs[c.id] || '')}"></label>` : `<div class="field"><span class="soft">Needs</span><span class="fixed">${shownLength(c.need)}</span></div>`}<label class="field"><span>Measured (${st.unit})</span><input id="got-${c.id}" data-got="${c.id}" aria-label="${esc(c.name)}, measured" type="text" inputmode="decimal" autocomplete="off" value="${esc(st.got[c.id] || '')}"></label><p class="hint">${esc(c.source)}</p></div>`).join('');
  }
  const item = (state, name, t, ref) => `<li class="${state}"><p><span class="state">${WORD[state]}</span> · <b>${esc(name)}</b> \n${esc(t)}${ref ? ` <span class="ref">${esc(ref)}</span>` : ''}</p></li>`;
  const stepHtml = (s, done) => `<li class="${s.stop ? 'stop' : ''}"><label class="check"><input type="checkbox" id="s-${s.id}" data-step="${s.id}" ${done[s.id] ? 'checked' : ''}><span>${s.stop ? '<b class="flag">Must do</b> ' : ''}${esc(s.text)}</span></label>${s.why || s.ref || s.link ? `<p class="hint">${esc(s.why || '')}${s.ref ? ` <span class="ref">${esc(s.ref)}</span>` : ''}${s.link ? ` <a href="${esc(s.link[0])}">${esc(s.link[1])}</a>` : ''}</p>` : ''}</li>`;
  const want = r => r.kind === 'gas' ? 'from the data plate' : r.kind === 'loadhz' || r.kind === 'hz' ? 'about 60 Hz' : 'about ' + Math.round(r.want) + ' V';
  const readingHtml = got => `<div id="readings"><h3>Readings</h3><div class="fields">${st.fuel === 'diesel' ? '' : `<label class="field"><span>Lowest gas pressure (in. w.c.)</span><input id="f-low" data-field="low" type="text" inputmode="decimal" autocomplete="off" value="${esc(st.low)}"></label><label class="field"><span>Highest gas pressure (in. w.c.)</span><input id="f-high" data-field="high" type="text" inputmode="decimal" autocomplete="off" value="${esc(st.high)}"></label>`}${plan.readings.map(r => `<label class="field"><span>${esc(r.name)} (${want(r)})</span><input id="r-${r.id}" data-reading="${r.id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(got[r.id] || '')}"></label>`).join('')}</div><p class="hint">Within 5% volts, 0.5 Hz with no load and 2 Hz loaded are planning marks. The maker’s range comes first.</p><p id="verdict" role="status"></p></div>`;
  const title = s => { const d = job().done, k = s.steps.filter(x => d[x.id]).length; return `${k === s.steps.length ? '✓ ' : ''}${esc(s.title)} <span class="soft">${k} of ${s.steps.length}</span>`; };
  let drawn = '';
  function drawSteps(force) {
    // The step list is rebuilt only when its words change, so a field being typed in never loses its place.
    const words = JSON.stringify(plan.stages) + plan.key; if (!force && words === drawn) return; drawn = words;
    const { done, got } = job(), next = plan.stages.find(s => s.steps.some(x => !done[x.id])), open = new Set([...document.querySelectorAll('#steps details[open]')].map(d => d.dataset.stage));
    $('steps').innerHTML = plan.stages.map((s, i) => `<details class="stage" data-stage="${s.id}" ${open.size ? (open.has(s.id) ? 'open' : '') : s === next ? 'open' : ''}><summary><span><b>${i + 1}.</b> <span data-title="${s.id}">${title(s)}</span></span></summary><ol>${s.steps.map(x => stepHtml(x, done)).join('')}</ol>${s.id === 'start' ? readingHtml(got) : ''}</details>`).join(''); verdict();
  }
  function verdict() {
    const { got } = job(), v = E.judge(plan.readings, Object.fromEntries(plan.readings.map(r => [r.id, read(got[r.id])])), { min: read(st.low), max: read(st.high) }), el = $('verdict'); if (!el) return;
    for (const r of v.rows) { const b = $('r-' + r.id); if (b) b.setAttribute('aria-invalid', String(r.ok === false)); }
    el.className = v.bad.length ? 'badText' : ''; el.textContent = v.bad.length ? 'Out of line: ' + v.bad.map(r => r.name).join(', ') + '. ' + v.notes.join(' ') : v.notes.length ? v.notes.join(' ') : v.ok ? 'All readings are in line.' : v.rows.some(r => r.got !== null) ? 'Good so far. Fill in the rest.' : '';
  }
  function progress() {
    const { done } = job(), all = plan.stages.flatMap(s => s.steps), k = all.filter(s => done[s.id]).length, next = all.find(s => !done[s.id]);
    $('count').textContent = `${k} of ${all.length} steps done`; $('bar').max = all.length; $('bar').value = k; $('nextStep').textContent = next ? 'Next: ' + next.text : 'Every step is ticked. This is a record, not an approval.';
    for (const s of plan.stages) { const el = document.querySelector(`[data-title="${s.id}"]`); if (el) el.innerHTML = title(s); }
  }
  function show(next) { tab = TABS.includes(next) ? next : 'loads'; for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab)); for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== tab; }

  function render() {
    const s = sys(), three = s.phases === 3; let error = ''; try { plan = E.plan(input()); } catch (e) { error = e.message; plan = null; }
    $('exampleNote').hidden = !st.example; $('fresh').textContent = st.example ? 'Start my own job' : 'Start a new job'; $('about').textContent = E.by(E.SCOPES, st.scope).about;
    $('kvaName').textContent = three ? 'kVA' : 'kVA, if not the same as kW'; $('startName').textContent = st.startAs === 'lra' ? `LRA at ${s.line} V` : 'Starting kVA'; $('normalName').textContent = st.scope === 'service' ? 'Service size (A)' : st.scope === 'after' ? 'Main switch fuse or breaker (A)' : 'Breaker that feeds it (A)'; $('gasFields').hidden = st.fuel === 'diesel'; $('meterName').textContent = st.fuel === 'lp' ? 'Tank and regulator (BTU/h)' : 'Meter capacity (BTU/h)'; $('runName').textContent = `Generator to switch (${st.unit})`;
    st.loads.forEach((l, i) => { const o = document.querySelector(`[data-outline="${i}"]`); if (o) o.innerHTML = outline(l); });
    const L = plan && plan.load, a = $('answer'), stop = error || (L.ok ? '' : L.missing[0]); a.className = 'answer' + (stop ? ' error' : ''); a.toggleAttribute('data-no-answer', !!stop);
    const tally = plan ? [plan.fix && plan.fix + ' to fix', plan.look && plan.look + ' to check', plan.todo && plan.todo + ' to fill in'].filter(Boolean).join(' · ') || 'Nothing left to fix or fill in' : '';
    a.innerHTML = (stop ? `<strong>${esc(stop)}</strong>` : `<strong>Needs ${n(L.needKw)} kW</strong><span>on your fuel, at your site, with ${n(read(st.spare))}% spare</span>`) + (tally ? `<span class="tally">${tally}</span>` : '');
    $('tiles').hidden = $('checked').hidden = !!stop; for (const id of ['checks', 'picture', 'sitePicture', 'siteList', 'steps', 'materials']) $(id).hidden = !plan; $('progress').hidden = !plan; if (!plan) { drawn = ''; $('steps').innerHTML = ''; return; }
    if (!stop) $('tiles').innerHTML = [['Running', n(L.kw) + ' kW'], ['Running amps', n(L.amps) + ' A'], [L.biggest ? 'Hardest start: ' + L.biggest : 'Hardest start', L.startKva === null ? 'No motors' : n(L.startKva) + ' kVA']].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    $('picture').innerHTML = oneLine(); $('checks').innerHTML = [...plan.load.missing.map(m => item('todo', 'Loads', m)), ...[...plan.checks].sort((x, y) => 'fix look todo ok'.indexOf(x.state) - 'fix look todo ok'.indexOf(y.state)).map(c => item(c.state, c.name, c.text, c.ref))].join('\n');
    $('sitePicture').innerHTML = sitePlan(); $('siteList').innerHTML = plan.site.map(c => item(c.state, c.name, c.got === null ? `Measure it. Needs ${shownLength(c.need)}.` : `${shownLength(c.got)}, needs ${shownLength(c.need)}.`)).join('\n');
    $('materials').innerHTML = plan.materials.map(m => `<li><b>${esc(m.qty)}</b> · ${esc(m.what)}</li>`).join('\n'); drawSteps(); progress();
  }
  /** Puts every field on the page to match the state. */
  function fill() {
    $('f-neutral').innerHTML = option(E.NEUTRALS.filter(x => x.id !== 'none' || sys().phases === 3), st.neutral); $('addLoad').innerHTML = '<option value="">Choose…</option>' + PRESETS.map((p, i) => p[1] === '3p' && sys().phases !== 3 ? '' : `<option value="${i}">${p[0]}</option>`).join('');
    for (const el of tool.querySelectorAll('[data-field]')) { const v = st[el.dataset.field]; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
    drawLoads(); drawSite(); render();
  }
  function changeField(k, el) {
    const v = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'unit' && v !== st.unit) { const turn = x => { const y = read(x); return y === null || !Number.isFinite(y) ? x : String(Math.round((v === 'ft' ? y / E.FT : y * E.FT) * 1000) / 1000); }; for (const set of [st.needs, st.got]) for (const id of Object.keys(set)) set[id] = turn(set[id]); st.run = turn(st.run); }
    st[k] = v;
    if (k === 'system') { const ok = E.hookups(sys()).map(h => h.id); for (const l of st.loads) if (!ok.includes(l.hookup)) l.hookup = 'll'; if (sys().phases !== 3 && st.neutral === 'none') st.neutral = 'solid'; }
    if (['system', 'fuel', 'unit'].includes(k)) { fill(); return true; } if (k === 'low' || k === 'high') verdict(); else render(); return false;
  }

  $('f-system').innerHTML = option(E.SYSTEMS); $('f-scope').innerHTML = option(E.SCOPES); $('f-fuel').innerHTML = option(E.FUELS);
  tool.addEventListener('input', e => {
    const el = e.target, d = el.dataset;
    if (d.field) { changeField(d.field, el); keep(); if (d.field === 'system' || d.field === 'fuel' || d.field === 'unit') $(el.id).focus({ preventScroll: true }); }
    else if (d.k) { const i = Number(d.i); st.loads[i][d.k] = el.type === 'checkbox' ? el.checked : el.value; if (d.k === 'motor') { openRow = i; drawLoads(); $(el.id).focus({ preventScroll: true }); } render(); keep(); }
    else if (d.need) { st.needs[d.need] = el.value; render(); keep(); } else if (d.got) { st.got[d.got] = el.value; render(); keep(); }
    else if (d.step) { keep(j => { if (el.checked) j.done[d.step] = 1; else delete j.done[d.step]; }); progress(); }
    else if (d.reading) { keep(j => { if (el.value.trim()) j.got[d.reading] = el.value; else delete j.got[d.reading]; }); verdict(); }
  });
  $('addLoad').addEventListener('change', e => { const p = PRESETS[e.target.value]; if (!p || e.target.value === '') return; if (st.loads.length < 60) { st.loads.push(row(p[0], p[1], '', !!p[2])); openRow = st.loads.length - 1; drawLoads(); } e.target.value = ''; render(); keep(); $(`l-${openRow}-amps`).focus(); });
  tool.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'), drop = e.target.closest('[data-drop]'), gas = e.target.closest('a[href="#gas"]');
    if (t) show(t.dataset.tab); else if (drop) { st.loads.splice(Number(drop.dataset.drop), 1); openRow = -1; drawLoads(); render(); keep(); $('addLoad').focus(); } else if (gas) { e.preventDefault(); show('gear'); $('f-gas').focus(); }
  });
  $('fresh').addEventListener('click', () => { if (!st.example && !confirm('Start a new job? This clears the loads, entries, ticks and readings on this page. Save first if you need them.')) return; const unit = st.unit; st = { ...blank(), unit }; jobs = {}; openRow = -1; drawn = ''; $('steps').innerHTML = ''; fill(); keep(); $('addLoad').focus(); });
  $('go').addEventListener('click', () => { const { done } = job(), s = plan.stages.flatMap(x => x.steps).find(x => !done[x.id]); if (!s) return; const b = $('s-' + s.id); b.closest('details').open = true; b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); });
  $('clear').addEventListener('click', () => { if (!plan || !confirm('Clear every tick and reading for this hookup?')) return; delete jobs[plan.key]; keep(); drawSteps(true); progress(); });
  $('copy').addEventListener('click', async () => { const t = plan.materials.map(m => m.qty + '\t' + m.what).join('\n'); try { await navigator.clipboard.writeText(t); $('copied').textContent = 'Copied.'; } catch (e) { $('copied').textContent = 'This device did not allow copying. Use Save or print below.'; } });
  // Save or print keeps the whole job, because the load list grows and shrinks.
  window.EWBKeepState = { get: () => ({ value: JSON.stringify({ st, job: job() }), label: 'Hookup', shown: E.by(E.SCOPES, st.scope).name }), set(v) { const s = JSON.parse(v); if (!good(s.st)) return false; st = take(s.st); openRow = -1; drawn = ''; $('steps').innerHTML = ''; fill(); if (plan && s.job) { jobs[plan.key] = { done: s.job.done || {}, got: s.job.got || {} }; drawSteps(true); progress(); } keep(); return true; } };
  /** A job sent from the one-line drawing. Nothing changes until the person takes it. */
  const HAND = 'ewb.generatorInstall.add.v1'; let sent = null; try { sent = JSON.parse(localStorage.getItem(HAND)); } catch (e) { /* nothing was sent */ }
  const forget = () => { sent = null; $('sent').hidden = true; try { localStorage.removeItem(HAND); } catch (e) { /* it expires anyway */ } };
  if (sent && Date.now() - sent.at < 864e5 && Date.now() >= sent.at - 6e4 && good({ ...blank(), ...sent.job })) { $('sent').hidden = false; $('sentText').textContent = `${sent.job.loads.length} loads and the ratings from “${sent.from}” are ready.` + (sent.more > 0 ? ' This tool follows the first transfer switch.' : '') + (st.example ? '' : ' Using them replaces the job on this page. Save it first if you need it.'); } else if (sent) forget();
  $('useSent').addEventListener('click', () => { st = take({ ...blank(), ...sent.job, unit: st.unit }); jobs = {}; openRow = -1; drawn = ''; $('steps').innerHTML = ''; forget(); fill(); keep(); }); $('dropSent').addEventListener('click', forget);
  show(location.hash.slice(1)); window.addEventListener('hashchange', () => { if (TABS.includes(location.hash.slice(1))) show(location.hash.slice(1)); }); fill();
})();
