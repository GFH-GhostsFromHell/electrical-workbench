/* One printable report from saved work. It reads records and changes none of them. */
(function (root) {
  'use strict';
  const SECTIONS = [['calculationRecords', 'Saved calculations', 1], ['designReports', 'Circuit designs', 1], ['transformerDesigns', 'Transformer designs', 1], ['panelSchedules', 'Panel schedules', 1], ['motorDesigns', 'Motor designs', 1], ['projects', 'Project records', 1], ['estimates', 'Estimates', 1], ['commissioning', 'Test sheets', 1], ['inspections', 'Inspections', 1], ['nameplates', 'Equipment nameplates', 0], ['materials', 'Material takeoffs', 0], ['unsafeConditions', 'Unsafe conditions', 0], ['recentCalculations', 'Recent calculations', 0]];
  const R = root.EWBSaved, $ = id => document.getElementById(id), DRAFT = 'ewb.calculationReport.draft.v1', el = (tag, s, cls) => { const e = document.createElement(tag); if (s !== undefined) e.textContent = s; if (cls) e.className = cls; return e; };
  const fields = ['title', 'client', 'site', 'notes', 'most'], found = new Map(); let state = { title: 'Electrical report', client: '', site: '', notes: '', most: '15', off: [], on: [] }, loading = true, user = '';
  try { const d = JSON.parse(root.localStorage.getItem(DRAFT)); if (d && Array.isArray(d.off) && Array.isArray(d.on)) state = { ...state, ...d }; } catch (e) { /* start fresh */ }
  const wanted = ([bucket, , usual]) => state.off.includes(bucket) ? false : state.on.includes(bucket) || !!usual, dated = r => R.describe(r, '').when;
  const rowsOf = bucket => { const rows = found.get(bucket) || []; return (bucket === 'projects' ? R.projectRows(rows) : rows).slice().sort((a, b) => dated(b).localeCompare(dated(a))); };

  function draw() {
    const limit = R.number(state.most), most = limit && limit >= 1 ? Math.floor(limit) : 15, out = $('report'); out.replaceChildren(el('h1', state.title.trim() || 'Electrical report'));
    for (const [k, v] of [['Client', state.client], ['Site', state.site], ['Made', new Date().toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })], ['Prepared by', user]]) if (v.trim()) out.append(el('p', k + ': ' + v.trim()));
    if (state.notes.trim()) out.append(el('h2', 'Notes and assumptions'), el('pre', state.notes.trim()));
    let count = 0, left = 0;
    for (const s of SECTIONS) { const rows = rowsOf(s[0]); if (!rows.length || !wanted(s)) continue; out.append(el('h2', s[1])); left += Math.max(0, rows.length - most);
      for (const r of rows.slice(0, most)) { const d = R.describe(r, s[1]), box = el('div', undefined, 'entry'); box.append(el('h3', d.title), el('p', [d.project, d.when].filter(Boolean).join(', '), 'hint')); if (d.body) box.append(el('pre', d.body)); if (d.notes) box.append(el('p', 'Notes: ' + d.notes)); out.append(box); count++; } }
    const any = SECTIONS.some(s => rowsOf(s[0]).length); if (!count) out.append(el('p', loading ? 'Looking for saved work…' : any ? 'Choose at least one section that has records.' : 'No saved work yet. Save a calculation, test sheet or project first, then come back.'));
    out.append(el('h2', 'Before you use this'), el('p', 'This is a planning and record-keeping aid, not an engineering seal or an inspection approval. A qualified person confirms each result against the code in force, the equipment markings and the site.'));
    $('answer').innerHTML = `<strong>${count} record${count === 1 ? '' : 's'}</strong><span>${loading ? 'still looking' : left ? `in this report, ${left} older left out` : 'in this report'}</span>`; $('print').disabled = !count;
    $('sections').replaceChildren(...SECTIONS.filter(s => rowsOf(s[0]).length).map(s => { const label = el('label', undefined, 'check'), box = el('input'); box.type = 'checkbox'; box.checked = wanted(s); box.dataset.section = s[0]; label.append(box, `${s[1]} (${rowsOf(s[0]).length})`); return label; }));
    if (!any) $('sections').append(el('p', loading ? 'Looking for saved work…' : 'Nothing is saved yet.', 'hint'));
  }
  const keep = () => { try { root.localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) { /* the report still shows */ } };
  for (const f of fields) { $(f).value = state[f]; $(f).addEventListener('input', () => { state[f] = $(f).value; keep(); draw(); }); }
  $('sections').addEventListener('change', e => { const b = e.target.dataset.section; if (!b) return; state.on = state.on.filter(x => x !== b); state.off = state.off.filter(x => x !== b); (e.target.checked ? state.on : state.off).push(b); keep(); draw(); document.querySelector(`[data-section="${b}"]`).focus(); });
  $('print').addEventListener('click', () => root.print());
  let run = 0;
  async function load() {
    const mine = ++run; user = await R.account();
    await Promise.all(SECTIONS.map(async ([b]) => { const rows = await R.all(b, user); if (mine === run) found.set(b, rows); }));
    if (mine !== run) return; loading = false; $('where').textContent = user ? 'Includes work saved on this device and in your account.' : R.windowsApp ? 'Includes work saved on this PC and in your linked account.' : 'Includes work saved on this device only.'; draw();
  }
  // The phone app hands over the records from its own screens once the page is open.
  root.addEventListener('ewb-device-records', load);
  draw(); load();
})(window);
