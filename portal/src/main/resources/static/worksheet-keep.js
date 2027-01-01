/* "Save or print" for the worksheets that had neither: box fill, conduit fill, pull box, cable tray, overhead and the utility tools.
 * One file for the website and every app. It reads what the page shows and never changes a formula.
 * Saved worksheets go in the designReports list, so the Calculation Report prints them and account sync carries them.
 */
(function (root) {
  'use strict';
  // A name in `always` is read even while its section is closed. `bad` marks a place where the page reports a problem.
  // A page puts data-no-answer on its result while the entries are wrong or missing. Error wording alone cannot be told from an answer.
  const utility = { root: '#utility-tool', result: ['#answer', '#tiles', '#steps', '.steps'] };
  const PAGES = {
    'box-fill': { title: 'Box fill', every: true, result: ['#summary'], always: ['#math'], skip: ['#rotation', '#quickKind', '#quickGauge'], picture: '#view' },
    'conduit-fill': { title: 'Conduit fill', result: ['#fillHeadline'], always: ['#metrics', '#minimum'], skip: ['#theme'], add: '#add', picture: '#preview' },
    'pull-box-calcs': { title: 'Pull box', result: ['.metrics:has(#x)'], always: ['#worked'], skip: ['#face', '#entryWorkspace :is(#wall,#trade,#entryRow,#entryCol)', '#fabHoles :is(input,select)', '#fabAlign', '#fabPitchU', '#fabPitchV', '#fabMargin', '#fabOffsetU', '#fabOffsetV'], picture: '#box2d, #box3d' },
    'cable-tray-planner': { title: 'Cable tray', every: true, result: ['#run-result', '#fab-result', '#bend-result'], bad: ['#run-error', '#fab-error', '#bend-error'], panel: '[role=tabpanel]:not([hidden])' },
    'soil-resistivity': { title: 'Soil resistivity', result: ['#surveyAnswer', '#summary', '#table', '#single', '#formula'], add: '#add' },
    'overhead-layout': { title: 'Overhead line layout', result: ['#layout-result'], picture: '#pole-plan' },
    'termination-torque': { title: 'Termination torque', result: ['#torque-result'] },
    'industrial-commissioning': { title: 'Protection and relay worksheet', result: ['#result'] },
    'service-mast-planner': { title: 'Service mast', result: ['#mast-result'] },
    'power-quality': { title: 'Power quality', ...utility }, 'fire-alarm': { title: 'Fire alarm circuit', ...utility }, 'grounding-bonding': { title: 'Grounding and bonding', ...utility },
    'conductor-weight': { title: 'Conductor weight', ...utility }, 'sag-tension': { title: 'Sag and tension', ...utility }, 'pole-guy': { title: 'Pole pull and guy', ...utility },
    'generator-install': { title: 'Standby generator', root: '#utility-tool', result: ['#answer', '#tiles'], always: ['#checks', '#siteList', '#materials', '#count', '#verdict'], every: true },
    'transformer-install': { title: 'Transformer installation', root: '#utility-tool', result: ['#answer', '#tiles', '#count', '#verdict'], every: true },
    'transformer-taps': { title: 'Transformer taps', ...utility }, 'transformer-connections': { title: 'Transformer connections', ...utility }, 'service-voltage': { title: 'Service voltage', ...utility }
  };
  const tidy = t => String(t == null ? '' : t).replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
  /** A page that has no answer yet, or reports a problem, has nothing to keep. */
  const unfinished = t => !t || /^(?:enter\b|choose\b|select\b|add at least\b|no calculation\b|inputs? changed\b|check (?:the |your )?(?:input|entr)|invalid\b|cannot\b|correct\b)/i.test(t) || !/\d/.test(t);
  /** What the printed list shows. Everything is saved, so an empty or zero entry comes back as it was. */
  const listed = i => i.seen && i.shown !== '' && i.shown !== '0';
  /** The saved record. Inputs travel as text because the same list also holds other tools' designs. */
  function record(page, form, answer, inputs, at) {
    const text = tidy(answer); if (unfinished(text)) throw Error('Finish the worksheet first. There is no result to save yet.');
    const name = tidy(form.name).slice(0, 120), project = tidy(form.project).slice(0, 120), notes = tidy(form.notes).slice(0, 2000);
    const entered = inputs.filter(listed).map(i => i.label + ': ' + i.shown).join('\n');
    const out = { saved: at, tool: page, title: name || PAGES[page].title, result: text + (entered ? '\n\nEntered\n' + entered : '') + '\n\nCheck it against the code in force, the equipment markings and the site.', inputs: JSON.stringify(inputs.map(({ key, value }) => [key, value])) };
    if (project) out.project = project; if (notes) out.notes = notes;
    // The account keeps 64 KB for one record. A cut-off record would be worse than none.
    if (JSON.stringify(out).length > 60000) throw Error('This worksheet is too large to save. Print it instead.');
    return out;
  }
  const api = { PAGES, tidy, unfinished, listed, record };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const doc = root.document, page = root.location.pathname.split('/').pop().replace(/\.html$/, ''), plan = PAGES[page], R = root.EWBSaved;
  if (!plan || !R || root.EWBWorksheetKeep || root.self !== root.top) return;
  root.EWBWorksheetKeep = api;
  const el = (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props || {}); n.append(...kids); return n; };
  const shown = n => n.checkVisibility ? n.checkVisibility() : !!n.getClientRects().length;
  const main = doc.querySelector(plan.root || 'main') || doc.body, area = () => plan.panel && doc.querySelector(plan.panel) || main;
  const all = list => (list || []).flatMap(q => [...area().querySelectorAll(q)]);

  function answer() {
    if (all(plan.bad).some(n => shown(n) && tidy(n.textContent)) || all(plan.result).some(n => shown(n) && n.hasAttribute('data-no-answer'))) return '';
    // A tile is a caption and a figure in separate elements. Read as one line, the way it looks.
    const words = n => tidy(shown(n) ? n.innerText : n.textContent), read = n => n.matches('.tiles,.results,.metrics') ? [...n.children].map(c => [...c.children].sort((a, b) => /^(?:B|STRONG)$/.test(a.tagName) - /^(?:B|STRONG)$/.test(b.tagName)).map(words).filter(Boolean).join(': ') || words(c)).join('\n')
      : n.querySelector('.tiles,.results,.metrics') || n.tagName === 'DETAILS' ? [...n.children].filter(c => !c.hidden && !c.matches('summary,button,small,svg,canvas,[role=status]')).map(read).filter(Boolean).join('\n') : words(n);
    const first = all(plan.result).filter(shown).map(read).filter(Boolean); if (!first.length) return '';
    return [...new Set(first.concat(all(plan.always).map(read).filter(t => t && !unfinished(t))))].join('\n');
  }
  function labelOf(n) {
    const own = n.getAttribute('aria-label'), by = n.labels && n.labels[0]; if (own) return tidy(own);
    if (!by) return n.name || n.id || 'Value';
    const copy = by.cloneNode(true); copy.querySelectorAll('input,select,textarea,button,small,.help').forEach(k => k.remove()); return tidy(copy.textContent).replace(/\n/g, ' ') || n.name || n.id;
  }
  function controls() {
    const skip = new Set(all(plan.skip)), seen = new Map();
    return [...area().querySelectorAll('input,select,textarea')].filter(n => !skip.has(n) && !/^(?:file|hidden|password|button|submit|range)$/.test(n.type) && !n.closest('#ewbKeep,#ewb-assist,#ewb-theme-host,[id*="ssistant"]')).map(n => {
      // Rows added by the worker have no id, so their place in the list tells them apart.
      const base = n.id || n.name || labelOf(n), at = seen.get(base) || 0; seen.set(base, at + 1); return { n, key: base + (at ? '#' + at : '') };
    });
  }
  const tick = n => n.type === 'checkbox' || n.type === 'radio', value = n => tick(n) ? n.checked : n.value;
  // Units and modes are often pressed buttons, not fields. Without them 10 ft could come back as 10 m.
  const choices = () => [...main.querySelectorAll('button[aria-pressed],button[role=tab]')].filter(n => !n.closest('#ewbKeep,#ewb-assist,#ewb-theme-host,.preview-controls,.preview-tabs,#contentsList')).map(n => ({ n, key: '~' + (n.id || (n.closest('[aria-label]') || main).getAttribute('aria-label') + ' ' + tidy(n.textContent)), on: n.getAttribute('aria-pressed') === 'true' || n.getAttribute('aria-selected') === 'true' }));
  // What a page keeps outside its fields, such as the pull box entries. It may refuse, for example before a review.
  const held = () => { const k = root.EWBKeepState && root.EWBKeepState.get(); return k ? [{ key: '!page', value: k.value, label: k.label, shown: k.shown, seen: true }] : []; };
  function inputs() {
    return choices().filter(c => c.on).map(c => ({ key: c.key, value: true, label: tidy((c.n.closest('[role=group],[role=tablist]') || c.n).getAttribute('aria-label')) || 'Choice', shown: tidy(c.n.textContent), seen: !!c.n.closest('.seg') }))
      .concat(controls().map(({ n, key }) => ({ key, value: value(n), label: labelOf(n), shown: tick(n) ? (n.checked ? 'Yes' : 'No') : n.tagName === 'SELECT' ? tidy(n.selectedOptions[0] && n.selectedOptions[0].textContent) : tidy(n.value), seen: !!plan.every || shown(n) || !!n.closest('details:not([open])') })), held());
  }

  const name = el('input', { type: 'text', maxLength: 120, autocomplete: 'off', placeholder: plan.title }), job = el('input', { type: 'text', maxLength: 120, autocomplete: 'off' }), notes = el('textarea', { rows: 2, maxLength: 2000 });
  const save = el('button', { type: 'button', textContent: 'Save' }), print = el('button', { type: 'button', textContent: 'Print or save PDF' }), say = el('p', { className: 'keep-say' }), where = el('p', { className: 'keep-hint', textContent: 'Saved on this device.' }), list = el('div', { className: 'keep-list' }), summary = el('summary', { textContent: 'Save or print' });
  say.setAttribute('role', 'status'); save.dataset.keep = 'save'; print.dataset.keep = 'print';
  const field = (text, input) => el('label', {}, el('span', { textContent: text }), input);
  const box = el('details', { id: 'ewbKeep', className: 'no-print' }, summary, el('div', { className: 'keep-fields' }, field('Name', name), field('Job or project', job), field('Notes', notes)), el('div', { className: 'keep-actions' }, save, print), say, list, where);
  const tell = (text, bad) => { say.textContent = text; say.classList.toggle('bad', !!bad); };

  const shelf = R.open('designReports', draw, m => { where.textContent = m; });
  const mine = () => shelf.list().filter(r => r.tool === page).sort((a, b) => String(b.saved).localeCompare(String(a.saved)));
  function draw() {
    const rows = mine(); summary.textContent = 'Save or print' + (rows.length ? ' · ' + rows.length + ' saved' : '');
    list.replaceChildren(...rows.map(r => {
      const open = el('button', { type: 'button', textContent: 'Open' }), drop = el('button', { type: 'button', textContent: 'Delete' }), id = r._syncId || r.id, what = (r.title || plan.title) + ', ' + String(r.saved || '').slice(0, 10);
      open.setAttribute('aria-label', 'Open ' + what); drop.setAttribute('aria-label', 'Delete ' + what);
      open.addEventListener('click', () => put(r));
      drop.addEventListener('click', () => { if (!root.confirm('Delete ' + what + '? If it is in your account, it is removed there too.')) return; try { shelf.remove(id); draw(); tell('Deleted.'); } catch (e) { tell(R.storageError(e), true); } });
      return el('details', {}, el('summary', { textContent: String(r.saved || '').slice(0, 10) + ' ' + (r.title || plan.title) + (r.project ? ', ' + r.project : '') }), el('pre', { textContent: r.result || '' }), ...(r.notes ? [el('p', { textContent: 'Notes: ' + r.notes })] : []), el('div', { className: 'keep-actions' }, ...(r.inputs ? [open] : []), drop));
    }));
  }
  const make = () => record(page, { name: name.value, project: job.value, notes: notes.value }, answer(), inputs(), R.stamp());
  save.addEventListener('click', () => { try { shelf.add(make()); draw(); tell('Saved. It can go in the calculation report.'); } catch (e) { tell(R.storageError(e), true); } });

  /** Puts the saved entries back. The page works the answer out again itself, so an old result is never shown as current. */
  function put(r) {
    let wanted; try { wanted = JSON.parse(r.inputs); if (!Array.isArray(wanted)) throw Error(); } catch (e) { tell('These entries could not be read. The saved result is still below.', true); return; }
    const set = n => ['input', 'change'].forEach(t => n.dispatchEvent(new Event(t, { bubbles: true })));
    for (const [key] of wanted) if (key.startsWith('~')) { const c = choices().find(x => x.key === key); if (c && !c.on) c.n.click(); }
    const fields = wanted.filter(([key]) => !/^[~!]/.test(key)), own = wanted.find(([key]) => key === '!page'), has = () => new Set(controls().map(c => c.key)), add = plan.add && doc.querySelector(plan.add);
    if (add) for (let n = 0; n < 40 && !add.disabled && fields.some(([key]) => !has().has(key)); n++) add.click();
    // One choice can bring up other fields or fill them in, so go through the list again until it settles.
    for (let turn = 0; turn < 4; turn++) for (const [key, v] of fields) { const c = controls().find(x => x.key === key); if (c && value(c.n) !== v) { if (tick(c.n)) c.n.checked = v; else c.n.value = v; set(c.n); } }
    let kept = true; if (own) try { kept = !!root.EWBKeepState && root.EWBKeepState.set(own[1]); } catch (e) { kept = false; }
    const now = new Map(controls().map(c => [c.key, value(c.n)])), pressed = new Set(choices().filter(c => c.on).map(c => c.key)), lost = wanted.filter(([key, v]) => key === '!page' ? !kept : key.startsWith('~') ? !pressed.has(key) : now.get(key) !== v).length + [...now.keys()].filter(key => !fields.some(f => f[0] === key)).length;
    name.value = r.title === plan.title ? '' : r.title || ''; job.value = r.project || ''; notes.value = r.notes || '';
    tell(lost ? lost + ' of ' + wanted.length + ' entries could not be put back. Compare every entry with the saved copy before you use the answer.' : 'Entries are back. Check them' + (plan.result.some(q => q.endsWith('-result')) || page === 'industrial-commissioning' ? ', then calculate again.' : '.'), !!lost);
    // Some pages hold more than their fields, such as wires drawn on a picture. Say so when the answer is not the saved one.
    const current = answer(); if (!lost && current && !String(r.result || '').startsWith(tidy(current))) tell('Entries are back, but the answer is not the saved one. Compare it with the saved copy before you use it.', true);
    main.scrollIntoView({ block: 'start' });
  }

  /** The drawing as it looks now. A canvas is copied as a picture, because its content does not travel with the element. */
  function picture() {
    const from = (plan.picture ? [...doc.querySelectorAll(plan.picture)] : [...main.querySelectorAll('.picture')]).filter(shown)[0], art = from && (from.matches('svg,canvas') ? from : [...from.querySelectorAll('svg,canvas')].find(shown)); if (!art) return null;
    if (art.tagName === 'CANVAS') { try { return el('img', { src: art.toDataURL('image/png'), alt: art.getAttribute('aria-label') || 'Drawing' }); } catch (e) { return null; } }
    const copy = art.cloneNode(true), a = [art, ...art.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')];
    // The page's own style rules do not reach the sheet, and a dark theme would print pale lines on white.
    a.forEach((n, i) => { const s = root.getComputedStyle(n); for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'fill-opacity', 'opacity', 'font-size', 'font-weight', 'text-anchor']) b[i].style.setProperty(p, s.getPropertyValue(p)); });
    copy.removeAttribute('hidden'); return copy;
  }
  let sheet = null; const close = () => { doc.documentElement.classList.remove('ewb-keep-print'); if (sheet) sheet.remove(); sheet = null; };
  print.addEventListener('click', () => {
    let r; try { r = make(); } catch (e) { tell(e.message === 'Finish the worksheet first. There is no result to save yet.' ? 'Finish the worksheet first. There is no result to print yet.' : e.message, true); return; }
    close(); const art = picture(), text = answer(), rows = inputs().filter(listed);
    sheet = el('section', { id: 'ewbKeepSheet' }, el('h1', { textContent: r.title }), el('p', { textContent: [r.title === plan.title ? '' : plan.title, r.project, 'Printed ' + r.saved.replace('T', ' ').slice(0, 16)].filter(Boolean).join(' · ') }), el('h2', { textContent: 'Result' }), el('pre', { textContent: text }));
    if (art) sheet.append(el('div', { className: 'keep-art' }, art));
    if (rows.length) sheet.append(el('h2', { textContent: 'Entered' }), el('table', {}, el('tbody', {}, ...rows.map(i => el('tr', {}, el('th', { scope: 'row', textContent: i.label }), el('td', { textContent: i.shown }))))));
    if (r.notes) sheet.append(el('h2', { textContent: 'Notes' }), el('p', { textContent: r.notes }));
    sheet.append(el('p', { textContent: 'A planning aid, not an approval. A qualified person checks it against the code in force, the equipment markings and the site.' }));
    doc.body.append(sheet); doc.documentElement.classList.add('ewb-keep-print'); root.print();
  });
  // A phone prints after print() returns, so the sheet stays ready until the page is used again.
  for (const use of ['pointerdown', 'keydown', 'input']) doc.addEventListener(use, () => { if (sheet) close(); }, true);

  doc.head.append(el('style', { textContent: `
#ewbKeep{margin:12px 0;border:1px solid var(--ewb-border,#aabfd0);border-radius:12px;padding:4px 12px;background:var(--ewb-surface,#fff);color:var(--ewb-text,#14283e);font:15px/1.45 system-ui,sans-serif;text-align:left}
#ewbKeep>summary{display:flex;align-items:center;min-height:44px;font-weight:650;cursor:pointer}#ewbKeep>summary::before{content:'▸';margin-right:8px}#ewbKeep[open]>summary::before{content:'▾'}
#ewbKeep .keep-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:8px}#ewbKeep label{display:grid;gap:3px;margin:0;font-size:14px;color:inherit}#ewbKeep label>span{font-weight:600}
#ewbKeep :is(input,textarea){width:100%;min-height:44px;margin:0;padding:8px 9px;border:1px solid var(--ewb-border,#aabfd0);border-radius:8px;background:var(--ewb-surface,#fff);color:var(--ewb-text,#14283e);font:inherit;font-size:16px}
#ewbKeep .keep-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}html body #ewbKeep#ewbKeep button{width:auto;min-height:44px;margin:0;padding:8px 14px;border:1px solid var(--ewb-border,#aabfd0)!important;border-radius:9px;background:var(--ewb-surface,#fff)!important;color:var(--ewb-text,#14283e)!important;font:inherit;font-weight:650;cursor:pointer}
html body #ewbKeep#ewbKeep button[data-keep=save]{background:var(--ewb-accent,#145a7f)!important;color:var(--ewb-accent-text,#fff)!important;border-color:var(--ewb-accent,#145a7f)!important}
#ewbKeep :is(button,input,textarea,summary):focus-visible{outline:3px solid var(--ewb-focus,#bd7600);outline-offset:1px}
#ewbKeep p{margin:6px 0}#ewbKeep .keep-say:empty{display:none}#ewbKeep .keep-say.bad{color:var(--ewb-bad,#ab271c)!important;font-weight:650}#ewbKeep .keep-hint{font-size:13px;color:var(--ewb-muted,#455b70)}
#ewbKeep .keep-list details{border-top:1px solid var(--ewb-border,#aabfd0);margin:0;padding:0;background:transparent;border-radius:0}#ewbKeep .keep-list summary{min-height:44px;padding:11px 0;cursor:pointer;overflow-wrap:anywhere}#ewbKeep pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:320px;overflow:auto;margin:0;padding:0;border:0;background:transparent;color:inherit;font:14px/1.5 system-ui,sans-serif}
#ewbKeepSheet{display:none}@media print{#ewbKeep{display:none!important}html.ewb-keep-print,html.ewb-keep-print body{background:#fff!important;margin:0!important;padding:0!important;display:block!important}html.ewb-keep-print body>:not(#ewbKeepSheet){display:none!important}
html.ewb-keep-print #ewbKeepSheet{display:block!important;font:14px/1.5 system-ui,sans-serif;background:#fff!important}#ewbKeepSheet :is(h1,h2,p,pre,th,td){color:#000!important;background:#fff!important}#ewbKeepSheet h1{font-size:22px;margin:0 0 4px}#ewbKeepSheet h2{font-size:16px;margin:14px 0 4px;border-bottom:1px solid #888}#ewbKeepSheet pre{white-space:pre-wrap;font:inherit;margin:0;padding:0;border:0}#ewbKeepSheet table{border-collapse:collapse;width:100%}#ewbKeepSheet :is(th,td){border-bottom:1px solid #ccc;text-align:left;padding:3px 8px 3px 0;font-weight:400;vertical-align:top}#ewbKeepSheet tr{break-inside:avoid}#ewbKeepSheet .keep-art{margin:10px 0;break-inside:avoid;color:#14283e;-webkit-print-color-adjust:exact;print-color-adjust:exact}#ewbKeepSheet .keep-art>*{display:block;max-width:100%;max-height:90mm;height:auto}}` }));
  const assist = doc.getElementById('ewb-assist'); if (assist && assist.parentElement === main) assist.before(box); else main.append(box);
  draw();
})(typeof window === 'object' ? window : globalThis);
