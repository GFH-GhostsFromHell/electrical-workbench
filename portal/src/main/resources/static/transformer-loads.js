/* Transformer from connected loads. The arithmetic and the common sizes are those of the Windows design desk it replaces;
   transformer-loads-cases.json holds that page's answers. */
(function (root) {
  'use strict';
  const S1 = [.5, .75, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 25, 37.5, 50, 75, 100, 167, 250, 333, 500], S3 = [3, 6, 9, 15, 30, 45, 75, 112.5, 150, 225, 300, 500, 750, 1000, 1500, 2000, 2500, 3000];
  const SERVICE = 'Service (finished demand)', TYPES = ['General', 'Lighting', 'Receptacles', 'Motor / HVAC', 'Heating', 'EV charging', 'Controls', SERVICE], UNITS = ['kVA', 'VA', 'kW', 'W', 'A'];
  const n2 = x => x.toLocaleString('en-CA', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  function check(v, name, min, max) { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Enter ' + name + ' as one number.'); if (v < min || (max !== undefined && v > max)) throw new Error('Check ' + name + ': enter ' + min + (max !== undefined ? ' to ' + max : ' or more') + '.'); return v; }
  function calculate({ three, pv, sv, spare, loads }) {
    check(pv, 'the primary voltage', 0); check(sv, 'the secondary voltage', 0); if (!pv || !sv) throw new Error('The voltages must be greater than zero.'); check(spare, 'the spare capacity', 0, 200);
    if (!loads.length) throw new Error('Add at least one load.');
    const k = three ? Math.sqrt(3) : 1, rows = []; let connected = 0, demand = 0, design = 0, service = 0;
    loads.forEach((l, i) => {
      const name = String(l.name || '').trim() || 'load ' + (i + 1), q = check(l.qty, 'the quantity for ' + name, .0001), size = check(l.load, 'the load for ' + name, .0001), pf = check(l.pf, 'the power factor for ' + name, .01, 1), done = l.type === SERVICE, pct = done ? 100 : check(l.demand, 'the demand for ' + name, 0, 100);
      const base = l.unit === 'kVA' ? size * q : l.unit === 'VA' ? size * q / 1000 : l.unit === 'kW' ? size * q / pf : l.unit === 'W' ? size * q / 1000 / pf : k * sv * size * q / 1000;
      const after = base * pct / 100, used = !done && l.cont ? after * 1.25 : after; if (done) service++;
      connected += base; demand += after; design += used; rows.push({ name, base, used, pct, done, cont: !done && !!l.cont });
    });
    if (design <= 0) throw new Error('The design load is zero. Check the demand percentages.');
    const need = design * (1 + spare / 100), list = three ? S3 : S1, pick = list.find(x => x + 1e-9 >= need) || null, next = list.find(x => x > (pick || Infinity)) || null, current = (kva, v) => kva * 1000 / (k * v);
    return { three, pv, sv, spare, rows, connected, demand, design, need, pick, next, largest: list.at(-1), primary: pick && current(pick, pv), secondary: pick && current(pick, sv), loaded: pick && design / pick * 100, both: service > 0 && service < loads.length };
  }
  /** The saved text. Its lines are read back by the report and by older saved designs. */
  function report(r) {
    const t = ['System: ' + (r.three ? '3-phase' : '1-phase') + ', ' + r.pv + ' V to ' + r.sv + ' V', '', 'Loads', ...r.rows.map(x => '  ' + x.name + ': ' + n2(x.base) + ' kVA' + (x.done ? ', finished service demand' : ', ' + x.pct + '% demand' + (x.cont ? ', 125% continuous' : '')) + ' = ' + n2(x.used) + ' kVA'), '', 'Connected: ' + n2(r.connected) + ' kVA', 'After demand: ' + n2(r.demand) + ' kVA', 'After continuous factor: ' + n2(r.design) + ' kVA', 'With ' + r.spare + '% spare: ' + n2(r.need) + ' kVA', ''];
    if (r.pick) t.push('Next common size: ' + r.pick + ' kVA', 'Primary full-load current: ' + r.primary.toFixed(1) + ' A', 'Secondary full-load current: ' + r.secondary.toFixed(1) + ' A', 'Loaded to ' + r.loaded.toFixed(1) + '% without the spare', r.next ? 'One size up: ' + r.next + ' kVA' : 'This is the largest common size listed.');
    else t.push('Larger than the biggest common size listed (' + r.largest + ' kVA). Use a manufacturer size or split the loads.');
    return t.join('\n');
  }
  /** Explicit numeric projection of the existing calculation result. No names,
   * load rows, saved records or inferred protection settings are transferred. */
  function handoffResult(r, revision) {
    if (!r || typeof r.three !== 'boolean' || !Number.isSafeInteger(revision) || revision < 1 ||
        typeof r.both !== 'boolean' || ![r.pick,r.pv,r.sv,r.need].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>0) ||
        r.pick + 1e-9 < r.need) return null;
    return {kva:r.pick,primaryV:r.pv,secondaryV:r.sv,phases:r.three?3:1,requiredKva:r.need,mixedDemand:r.both,sourceRevision:revision};
  }
  const api = { S1, S3, SERVICE, TYPES, UNITS, calculate, report, handoffResult };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.EWBTransformerLoads = api; if (!root.document.getElementById('loads')) return; // the calculation engine uses the sizing only

  const R = root.EWBSaved, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), DRAFT = 'ewb.transformerLoads.draft.v1';
  const fresh = (name = '', type = 'General', load = '', unit = 'kVA', pf = '0.9', cont = false) => ({ name, type, qty: '1', load, unit, pf, demand: '100', cont });
  const example = () => ({ three: '3', pv: '600', sv: '208', spare: '20', loads: [fresh('Lighting', 'Lighting', '12', 'kW', '0.95', true), fresh('Receptacles', 'Receptacles', '8', 'kVA', '1'), fresh('Mechanical', 'Motor / HVAC', '18')] });
  let state = example(), result = null, openRow = -1, resultRevision = 0;
  try { const d = JSON.parse(root.localStorage.getItem(DRAFT)); if (d && Array.isArray(d.loads) && d.loads.every(l => l && typeof l.load === 'string')) state = { ...state, ...d }; } catch (e) { /* start from the example */ }
  const amps = v => v.toLocaleString('en-CA', { maximumFractionDigits: v < 100 ? 1 : 0 }) + ' A', option = (list, v) => list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const say = (s, bad) => { $('message').textContent = s; $('message').className = 'hint' + (bad ? ' badText' : ''); };

  function picture(r) {
    const size = r.pick || r.need, full = Math.min(1, r.design / size), extra = Math.min(1 - full, r.design * r.spare / 100 / size), top = 34, h = 104, base = top + h, coil = x => [0, 1, 2, 3].map(i => `<path d="M${x},${top + 12 + i * 20}a10,10 0 0 1 0,20" class="line"/>`).join('');
    let y = 178; const shown = r.rows.slice(0, 6), most = Math.max(...shown.map(x => x.used), .001);
    const bars = shown.map(x => { const w = Math.max(3, 150 * x.used / most), name = x.name.length > 15 ? x.name.slice(0, 14) + '…' : x.name, s = `<text x="8" y="${y + 12}">${esc(name)}</text><rect x="116" y="${y}" width="${w}" height="16" rx="3" class="mark"/><text x="${124 + w}" y="${y + 13}" class="num">${n2(x.used)} kVA</text>`; y += 24; return s; }).join('');
    return `<svg viewBox="0 0 360 ${y + 6}" role="img" aria-label="${esc(`${r.three ? 'Three' : 'Single'}-phase transformer from ${r.pv} to ${r.sv} volts. The loads fill ${Math.round(full * 100)} percent of ${r.pick ? r.pick + ' kVA' : 'the size needed'}.`)}">
      <path d="M8,${top + h / 2}H120M240,${top + h / 2}H352" class="wire"/><rect x="120" y="${top}" width="120" height="${h}" rx="6" class="body"/><rect x="122" y="${base - 2 - (h - 4) * full}" width="116" height="${(h - 4) * full}" class="mark" opacity=".3"/><rect x="122" y="${base - 2 - (h - 4) * (full + extra)}" width="116" height="${(h - 4) * extra}" class="mark" opacity=".12"/>${coil(160)}<g transform="translate(360 0) scale(-1 1)">${coil(160)}</g>
      <text x="180" y="22" text-anchor="middle" class="num">${r.pick ? r.pick + ' kVA' : 'No common size'}</text><text x="8" y="${top + h / 2 - 28}">Primary</text><text x="8" y="${top + h / 2 - 10}" class="num">${r.pv} V</text><text x="352" y="${top + h / 2 - 28}" text-anchor="end">Secondary</text><text x="352" y="${top + h / 2 - 10}" text-anchor="end" class="num">${r.sv} V</text>${r.pick ? `<text x="8" y="${top + h / 2 + 20}" class="num">${amps(r.primary)}</text><text x="352" y="${top + h / 2 + 20}" text-anchor="end" class="num">${amps(r.secondary)}</text>` : ''}
      <text x="180" y="${base + 18}" text-anchor="middle" class="soft">${r.pick ? 'Filled to ' + r.loaded.toFixed(0) + '%, plus ' + r.spare + '% spare' : 'Needs ' + n2(r.need) + ' kVA'}</text>${bars}${r.rows.length > 6 ? `<text x="352" y="${y + 2}" text-anchor="end" class="soft">and ${r.rows.length - 6} more</text>` : ''}</svg>`;
  }
  const outline = (l, i) => { const x = result && result.rows[i]; return `<b>${esc(l.name || 'Load ' + (i + 1))}</b> <span class="soft">${esc(l.qty)} × ${esc(l.load || '?')} ${esc(l.unit)}${x ? ', ' + n2(x.used) + ' kVA' : ''}</span>`; };
  function drawLoads() {
    $('loads').innerHTML = state.loads.map((l, i) => { const f = (k, label, html) => `<label class="field"><span>${label}</span>${html || `<input data-i="${i}" data-k="${k}" type="text" inputmode="${k === 'name' ? 'text' : 'decimal'}" autocomplete="off" value="${esc(l[k])}">`}</label>`, pick = (k, label, list) => f(k, label, `<select data-i="${i}" data-k="${k}">${option(list, l[k])}</select>`), done = l.type === SERVICE;
      return `<details class="load" data-row="${i}" ${i === openRow ? 'open' : ''}><summary><span data-outline="${i}">${outline(l, i)}</span></summary><div class="fields"><label class="field wide"><span>Name</span><input data-i="${i}" data-k="name" type="text" autocomplete="off" maxlength="60" value="${esc(l.name)}"></label>${f('load', 'Load')}${pick('unit', 'Unit', UNITS)}${f('qty', 'Quantity')}${pick('type', 'Type', TYPES)}${/W$/.test(l.unit) ? f('pf', 'Power factor') : ''}${done ? '<p class="hint">Enter a finished CEC demand figure. Demand and the 125% factor are not applied again.</p>' : f('demand', 'Demand (%)') + `<label class="check"><input type="checkbox" data-i="${i}" data-k="cont" ${l.cont ? 'checked' : ''}>Continuous load (125%)</label>`}</div><div class="actions"><button type="button" data-drop="${i}">Remove this load</button></div></details>`; }).join('');
  }
  function render() {
    resultRevision++;
    const num = v => { const x = R.number(v); return x === null ? NaN : x; }; result = null; let error = '';
    // Power factor only matters for loads entered in watts, so a hidden one never blocks the answer.
    try { result = calculate({ three: state.three === '3', pv: num(state.pv), sv: num(state.sv), spare: num(state.spare), loads: state.loads.map(l => ({ ...l, qty: num(l.qty), load: num(l.load), pf: /W$/.test(l.unit) ? num(l.pf) : 1, demand: num(l.demand) })) }); } catch (e) { error = e.message; }
    const r = result, a = $('answer'); a.className = 'answer' + (error || !r.pick ? ' error' : ''); a.innerHTML = error ? `<strong>${esc(error)}</strong>` : r.pick ? `<strong>${r.pick} kVA</strong><span>next common size, ${r.three ? 'three' : 'single'}-phase</span>` : `<strong>No common size fits</strong><span>${n2(r.need)} kVA is needed</span>`;
    $('picture').innerHTML = r ? picture(r) : ''; $('tiles').innerHTML = r ? [['Connected', n2(r.connected) + ' kVA'], ['After demand', n2(r.demand) + ' kVA'], ['With 125% continuous', n2(r.design) + ' kVA'], [`With ${r.spare}% spare`, n2(r.need) + ' kVA'], ...(r.pick ? [['Primary full load', amps(r.primary)], ['Secondary full load', amps(r.secondary)]] : [])].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') : '';
    $('alerts').innerHTML = r ? [...(r.pick ? [r.next ? `One size up is ${r.next} kVA.` : 'This is the largest common size listed.'] : ['Use a manufacturer size or split the loads.']), ...(r.both ? ['You have service and equipment loads. Make sure nothing is counted twice.'] : []), 'Confirm protection, conductors, impedance and the manufacturer rating.'].map(s => `<li>${s}</li>`).join('') : '';
    $('math').textContent = r ? report(r) : ''; $('save').disabled = $('copy').disabled = !r; state.loads.forEach((l, i) => { const o = document.querySelector(`[data-outline="${i}"]`); if (o) o.innerHTML = outline(l, i); });
    const fits = r && r.pick && r.pv <= 750 && r.sv <= 750; $('install').hidden = !fits; if (fits) $('installLink').href = '/transformer-install.html#' + new URLSearchParams({ kva: r.pick, pv: r.pv, sv: r.sv, ph: r.three ? 3 : 1 });
    try { root.localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) { /* the answer still shows */ }
  }
  function draw() { for (const k of ['three', 'pv', 'sv', 'spare']) $(k).value = state[k]; drawLoads(); render(); drawLoads(); }
  const shelf = R.open('transformerDesigns', saved, m => { $('where').textContent = m; });
  function saved() {
    const rows = shelf.list().slice().sort((a, b) => String(b.saved).localeCompare(String(a.saved))), loose = shelf.loose();
    $('designs').innerHTML = rows.length ? rows.map(r => `<details><summary>${esc(String(r.saved || '').slice(0, 10))} ${esc((/(?:Next common size|RECOMMENDED STANDARD SIZE): ([^\n]*)/.exec(r.result || '') || [, r.title || 'Design'])[1])}</summary><pre>${esc(r.result || '')}</pre><div class="actions">${r.inputs ? `<button type="button" data-open="${esc(r._syncId || r.id)}">Open</button>` : ''}<button type="button" data-delete="${esc(r._syncId || r.id)}">Delete</button></div></details>`).join('') : '<p class="hint">No designs saved.</p>';
    $('adopt').hidden = !loose; $('adoptText').textContent = loose + ' design' + (loose === 1 ? ' was' : 's were') + ' saved on this device while signed out.';
  }
  const act = fn => { try { fn(); saved(); } catch (e) { say(R.storageError(e), true); } };
  const tool = $('utility-tool');
  tool.addEventListener('toggle', e => { const d = e.target; if (d.matches?.('.load')) openRow = d.open ? Number(d.dataset.row) : openRow === Number(d.dataset.row) ? -1 : openRow; }, true);
  tool.addEventListener('input', e => {
    const el = e.target, i = el.dataset.i; if (i !== undefined) { const l = state.loads[i], k = el.dataset.k; l[k] = el.type === 'checkbox' ? el.checked : el.value; if (k === 'type' || k === 'unit') { if (l.type === SERVICE) { l.demand = '100'; l.cont = false; } drawLoads(); document.querySelector(`[data-i="${i}"][data-k="${k}"]`).focus(); } } else if (el.id in state) state[el.id] = el.value; else return;
    say(''); render();
  });
  tool.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.drop !== undefined) { state.loads.splice(Number(d.drop), 1); openRow = -1; draw(); $('add').focus(); }
    else if (b.id === 'add') { state.loads.push(fresh()); openRow = state.loads.length - 1; draw(); document.querySelector(`[data-i="${openRow}"][data-k="name"]`).focus(); }
    else if (b.id === 'reset') { state = example(); openRow = -1; draw(); }
    else if (b.id === 'save') act(() => { shelf.add({ saved: R.stamp(), title: 'Transformer from connected loads', result: report(result), inputs: JSON.stringify(state) }); say('Design saved. It can go in the calculation report.'); })
    else if (b.id === 'copy') { const done = ok => say(ok ? 'Copied.' : 'Copy is not available here. Open “How this was worked out” and select the text.'); if (root.navigator.clipboard) root.navigator.clipboard.writeText(report(result)).then(() => done(true), () => done(false)); else done(false); }
    else if (d.open) { const r = shelf.list().find(x => (x._syncId || x.id) === d.open); try { state = { ...example(), ...JSON.parse(r.inputs) }; openRow = -1; draw(); root.scrollTo(0, 0); } catch (x) { say('That design cannot be opened for editing. Its result is still shown.', true); } }
    else if (d.delete && root.confirm('Delete this saved design? If it is in your account, it is removed there too.')) act(() => shelf.remove(d.delete));
    else if (b.id === 'adoptGo') act(shelf.adopt);
  });
  root.EWBTransformerLoadsReviewDraft = () => {
    // If a browser or another component changed an input without its normal
    // event, the displayed calculation can be stale. Do not export it.
    if (['three','pv','sv','spare'].some(k=>$(k).value!==String(state[k]))) return null;
    for (const node of tool.querySelectorAll('[data-i][data-k]')) {
      const row=state.loads[Number(node.dataset.i)], k=node.dataset.k;
      if(!row || (node.type==='checkbox'?node.checked!==!!row[k]:node.value!==String(row[k]??'')))return null;
    }
    return handoffResult(result,resultRevision);
  };
  draw(); saved();
})(typeof window === 'object' ? window : globalThis);
