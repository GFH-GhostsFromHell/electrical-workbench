/* Page for the transformer installation steps. The steps, sizes and expected readings come from transformer-install-engine.js. */
(function () {
  'use strict';
  const E = window.EWBTransformerInstall, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const KEY = 'ewb.transformerInstall.v1', FIELDS = ['config', 'kva', 'pv', 'sv', 'protect', 'device', 'bond', 'path'], tool = $('utility-tool');
  const example = id => { const [kva, pv, sv] = E.find(id).start; return { kva: String(kva), pv: String(pv), sv: String(sv) }; };
  let raw = { config: 'step-down', ...example('step-down'), protect: 'both', device: 'breaker', bond: 'unit', path: 'electrode' }, jobs = {}, plan = null, borrowed = false;
  const read = v => { const t = String(v).trim().replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'); return t === '' ? null : Number(t); }, amps = v => v === null ? '—' : (v < 100 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('en-CA') + ' A';
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.raw && E.find(s.raw.config)) { for (const k of FIELDS) if (typeof s.raw[k] === 'string') raw[k] = s.raw[k]; if (s.jobs && typeof s.jobs === 'object') jobs = s.jobs; } } catch (e) { /* start from the example */ }
  // A calculator can hand over a size in the address. It is shown, and the plain page keeps its own.
  const handed = E.fromLink(location.hash.slice(1)); if (handed) { for (const k of ['kva', 'pv', 'sv']) raw[k] = String(handed[k]); raw.config = handed.config; borrowed = true; }

  // Ticks and readings belong to one exact setup. A changed input shows that setup's own list, so an old tick never carries over.
  const job = () => { const j = plan && jobs[plan.key]; return { done: (j && j.done) || {}, got: (j && j.got) || {} }; };
  function keep(change) {
    if (plan && change) { const j = job(); change(j); delete jobs[plan.key]; jobs[plan.key] = j; const keys = Object.keys(jobs); if (keys.length > 12) delete jobs[keys[0]]; }
    let own = raw; if (borrowed) try { own = JSON.parse(localStorage.getItem(KEY)).raw || raw; } catch (e) { own = raw; }
    try { localStorage.setItem(KEY, JSON.stringify({ raw: own, jobs })); } catch (e) { /* the steps still work */ }
  }

  function picture(p) {
    const c = p.config, t = (x, y, s, cls = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${cls}">${esc(s)}</text>`, wire = d => `<path d="${d}" class="wire"/>`, line = d => `<path d="${d}" class="line"/>`, dot = (x, y, cls = 'body') => `<circle cx="${x}" cy="${y}" r="6" class="${cls}"/>`;
    const earth = (x, y) => line(`M${x},${y}V${y + 8}M${x - 11},${y + 8}H${x + 11}M${x - 7},${y + 12}H${x + 7}M${x - 3},${y + 16}H${x + 3}`), box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" class="body"/>`;
    let body = '', H;
    if (c.bank) {
      const tail = c.corner ? 'BCA' : 'CAB', [s1, s2] = p.sides.supply, l1 = p.sides.load[0], l2 = p.sides.load[1] || p.sides.neutral; H = c.neutral ? 262 : 232;
      [0, 1, 2].forEach(i => { const y = 26 + i * 64; body += box(96, y, 168, 52) + t(180, y + 31, 'Unit ' + (i + 1), 'num') + [[s1, 'ABC'[i], 15], [s2, tail[i], 38]].map(([b, ph, d]) => wire(`M40,${y + d}H96`) + dot(96, y + d) + t(108, y + d + 4, b, 'soft', 'start') + t(30, y + d + 4, ph, 'num', 'end')).join('')
        + (c.neutral ? wire(`M264,${y + 15}H318`) + t(328, y + 19, 'ABC'[i], 'num', 'start') + line(`M264,${y + 38}H292`) : '') + dot(264, y + 15) + dot(264, y + 38) + t(252, y + 19, l1, 'soft', 'end') + t(252, y + 42, l2, 'soft', 'end'); });
      if (c.neutral) body += line('M292,64V226') + line('M292,218H318') + t(328, 222, 'N', 'num', 'start') + (raw.bond === 'panel' ? '' : earth(292, 226) + t(276, 240, 'Bond here', '', 'end'));
      else body += wire('M264,64H290V105H264') + wire('M264,128H290V169H264') + `<path d="M264,192H338V41H264" class="guy"/>` + t(332, 222, 'Open corner: measure first', '', 'end');
      return `<svg viewBox="0 0 360 ${H}" role="img" aria-label="${esc(p.name + '. ' + (c.corner ? 'The last corner of the load delta stays open until it is measured.' : 'The three ' + l2 + ' bushings join to make the neutral.'))}">${t(30, 14, 'Supply', 'soft')}${t(330, 14, 'Load', 'soft')}${body}</svg>`;
    }
    const left = p.sides.supply, right = p.sides.load, three = c.phases === 3, names = three ? ['A', 'B', 'C'] : ['L1', 'L2'], top = 46, gap = 30, rows = Math.max(left.length, right.length + (c.neutral || c.float ? 1 : 0)), foot = top + rows * gap + 8;
    H = foot + 62; body += box(100, 24, 160, foot - 24) + t(180, 42, p.title.split(',')[0], 'num');
    left.forEach((b, i) => { const y = top + 14 + i * gap; body += wire(`M40,${y}H100`) + dot(100, y) + t(112, y + 4, b, 'num', 'start') + t(30, y + 4, names[i], 'num', 'end'); });
    if (c.float) { const y = top + 14 + left.length * gap; body += dot(100, y) + t(112, y + 4, c.float, 'num', 'start') + `<path d="M62,${y - 8}l16,16M78,${y - 8}l-16,16" class="force"/>` + t(56, y + 4, 'Empty', 'badText', 'end'); }
    right.forEach((b, i) => { const y = top + 14 + i * gap; body += wire(`M260,${y}H320`) + dot(260, y) + t(248, y + 4, b, 'num', 'end') + t(330, y + 4, three || right.length > 1 ? names[i] : 'L', 'num', 'start'); });
    body += line(`M130,${foot}V${foot + 18}`) + earth(130, foot + 18) + t(112, foot + 26, 'Case bond', '', 'end');
    if (c.neutral) { const y = top + 14 + right.length * gap; body += line(`M260,${y}H320`) + dot(260, y) + t(248, y + 4, p.sides.neutral, 'num', 'end') + t(330, y + 4, 'N', 'num', 'start'); body += raw.bond === 'panel' ? line(`M306,${y}V${foot + 18}`) + earth(306, foot + 18) + t(290, foot + 50, 'Bond at the first disconnect', '', 'end') : `<path d="M260,${y}V${foot + 18}" class="key"/>` + earth(260, foot + 18) + t(276, foot + 30, 'Bond here', '', 'start'); }
    else body += t(330, foot + 26, 'No neutral', '', 'end');
    return `<svg viewBox="0 0 360 ${H}" role="img" aria-label="${esc(`${p.name}. Supply on ${left.join(', ')}. Load on ${right.join(', ')}. ${c.neutral ? 'Neutral on ' + p.sides.neutral + '.' : 'No neutral.'}${c.float ? ' ' + c.float + ' stays empty.' : ''}`)}">${t(30, 14, 'Supply', 'soft')}${t(330, 14, 'Load', 'soft')}${body}</svg>`;
  }

  function stepHtml(s, done) { return `<li class="${s.stop ? 'stop' : ''}"><label class="check"><input type="checkbox" id="s-${s.id}" data-step="${s.id}" ${done[s.id] ? 'checked' : ''}><span>${s.stop ? '<b class="flag">Must do</b> ' : ''}${esc(s.text)}</span></label>${s.why || s.ref || s.link ? `<p class="hint">${esc(s.why || '')}${s.ref ? ` <span class="ref">${esc(s.ref)}</span>` : ''}${s.link ? ` <a href="${esc(s.link[0])}">${esc(s.link[1])}</a>` : ''}</p>` : ''}</li>`; }
  const readingHtml = got => `<div id="readings"><h3>Readings with no load</h3><div class="fields">${plan.readings.map(r => `<label class="field"><span>${esc(r.name)} (${r.kind === 'zero' ? 'close to 0' : 'about ' + Math.round(r.want)} V)</span><input id="r-${r.id}" data-reading="${r.id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(got[r.id] || '')}"></label>`).join('')}</div>${plan.config.neutral ? '' : '<p class="hint">Phase-to-ground readings mean little on an ungrounded delta. Use the ground detector.</p>'}<p id="verdict" role="status"></p></div>`;
  const title = s => { const d = job().done, k = s.steps.filter(x => d[x.id]).length; return `${k === s.steps.length ? '✓ ' : ''}${esc(s.title)} <span class="soft">${k} of ${s.steps.length}</span>`; };
  function drawSteps() {
    const { done, got } = job(), next = plan.stages.find(s => s.steps.some(x => !done[x.id]));
    $('steps').innerHTML = plan.stages.map((s, i) => `<details class="stage" data-stage="${s.id}" ${s === next ? 'open' : ''}><summary><span><b>${i + 1}.</b> <span data-title="${s.id}">${title(s)}</span></span></summary><ol>${s.steps.map(x => stepHtml(x, done)).join('')}</ol>${s.id === 'power' ? readingHtml(got) : ''}</details>`).join('');
    verdict();
  }
  function verdict() {
    const { got } = job(), v = E.judge(plan.readings, Object.fromEntries(plan.readings.map(r => [r.id, read(got[r.id] ?? '')]))), el = $('verdict');
    for (const r of v.rows) { const box = $('r-' + r.id); if (box) box.setAttribute('aria-invalid', String(r.got !== null && !r.ok)); }
    const off = v.rows.filter(r => r.got !== null && !r.ok).map(r => r.name + (r.off === null ? '' : ` (${r.off > 0 ? '+' : '−'}${Math.abs(r.off).toFixed(1)}%)`));
    el.className = off.length ? 'badText' : ''; el.textContent = off.length ? 'Out of line: ' + off.join(', ') + '. ' + v.notes.join(' ') : v.ok ? 'All readings are within 5% of the nameplate.' : v.rows.some(r => r.got !== null) ? 'Good so far. Fill in the rest.' : '';
  }
  function progress() {
    const { done } = job(), all = plan.stages.flatMap(s => s.steps), k = all.filter(s => done[s.id]).length, next = all.find(s => !done[s.id]);
    $('count').textContent = `${k} of ${all.length} steps done`; $('bar').max = all.length; $('bar').value = k; $('nextStep').textContent = next ? 'Next: ' + next.text : 'Every step is ticked. This is a record, not an approval.';
    for (const s of plan.stages) { const el = document.querySelector(`[data-title="${s.id}"]`); if (el) el.innerHTML = title(s); }
  }
  function render(fields) {
    if (fields) for (const k of FIELDS) $('f-' + k).value = raw[k];
    const c = E.find(raw.config); $('about').textContent = c.about; $('f-bond').closest('label').hidden = $('f-path').closest('label').hidden = !c.neutral;
    let error = ''; try { plan = E.plan({ ...raw, kva: read(raw.kva), pv: read(raw.pv), sv: read(raw.sv) }); } catch (e) { plan = null; error = e.message; }
    const a = $('answer'); a.className = 'answer' + (error ? ' error' : ''); a.toggleAttribute('data-no-answer', !!error); a.innerHTML = plan ? `<strong>${esc(plan.title)}</strong><span>${esc(plan.name)}</span>` : `<strong>${esc(error)}</strong>`;
    for (const id of ['picture', 'tiles', 'progress', 'stepCard', 'checked']) $(id).hidden = !plan; if (!plan) { $('steps').innerHTML = ''; return; }
    const z = plan.sizing, what = raw.device === 'fuse' ? 'fuse' : 'breaker'; $('picture').innerHTML = picture(plan);
    $('tiles').innerHTML = [['Supply full load', amps(z.primaryA)], ['Load full load', amps(z.secondaryA)], ['Supply ' + what, z.pick === null ? (z.most === null ? 'See Rule 26-254' : 'Up to ' + amps(z.most)) : amps(z.pick)], ['Load ' + what, raw.protect === 'primary' ? 'None: confirm' : z.second === null ? 'See Rule 26-254' : 'Up to ' + amps(z.second)], ['Supply wire', z.wireP === null ? '—' : 'At least ' + amps(z.wireP)], ['Load wire', z.wireS === null ? '—' : 'At least ' + amps(z.wireS)]].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    drawSteps(); progress();
  }

  $('f-config').innerHTML = [...new Set(E.CONFIGS.map(c => c.group))].map(g => `<optgroup label="${esc(g)}">${E.CONFIGS.filter(c => c.group === g).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
  tool.addEventListener('input', e => {
    const el = e.target, d = el.dataset;
    if (d.field) {
      // A new connection brings its own example only while the last example is untouched. Typed values stay.
      if (d.field === 'config') { const old = example(raw.config), plain = ['kva', 'pv', 'sv'].every(k => raw[k] === old[k]); raw.config = el.value; if (plain) Object.assign(raw, example(el.value)); render(true); } else { raw[d.field] = el.value; render(false); }
      keep();
    } else if (d.step) { keep(j => { if (el.checked) j.done[d.step] = 1; else delete j.done[d.step]; }); progress(); }
    else if (d.reading) { keep(j => { if (el.value.trim()) j.got[d.reading] = el.value; else delete j.got[d.reading]; }); verdict(); }
  });
  $('go').addEventListener('click', () => { const { done } = job(), s = plan.stages.flatMap(x => x.steps).find(x => !done[x.id]); if (!s) return; const box = $('s-' + s.id); box.closest('details').open = true; box.scrollIntoView({ block: 'center' }); box.focus({ preventScroll: true }); });
  $('clear').addEventListener('click', () => { if (!plan || !confirm('Clear every tick and reading for this transformer?')) return; delete jobs[plan.key]; keep(); drawSteps(); progress(); });
  render(true); if (!borrowed) keep();
})();
