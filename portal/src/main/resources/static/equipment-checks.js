/* Pre-use checks for lift trucks, lifts, loaders and fall-protection gear. Works offline: checks are saved on the device first.
 * The lists are general prompts in our own words. The machine's own manual always comes first.
 * Signed in on the website or the Windows app, account-sync.js also keeps the checks in the person's account.
 */
(function (root) {
  'use strict';
  const LIST_VERSION = 1, BUCKET = 'equipmentChecks', KEY = 'ewb.records.v1.' + BUCKET;

  const WALK = 'Walk around, power off', RUN = 'Test the controls', SITE = 'Look at the work area';
  const site = more => [SITE, ['Ground is firm and level enough: no holes, drop-offs, soft spots or unmarked trenches', 'Overhead power lines found, and the required distance can be kept', 'People, traffic and overhead obstructions are controlled'].concat(more || [])];
  const MACHINES = [
    { id: 'forklift', name: 'Forklift', groups: [
      [WALK, ['Manual with the truck; capacity plate readable and right for the attachment', 'Tires, wheels and wheel nuts in good condition', 'Forks straight, not cracked, and locked in place', 'Mast, carriage, chains and pins: no cracks, bends or looseness', 'Hoses and cylinders secure, no fluid leaks', 'Fluid levels and fuel, or battery charge, cables and caps', 'Propane tank, hose and fittings secure, with no smell of gas', 'Overhead guard and load backrest secure and undamaged', 'Seat and seat belt work', 'Fire extinguisher in place and charged, if fitted']],
      [RUN, ['Service brake and parking brake hold', 'Steering moves smoothly', 'Lift, lower and tilt work smoothly through full travel', 'Horn, lights and back-up alarm work', 'Gauges normal; no warning lights or odd noises']],
      site()] },
    { id: 'skid-steer', name: 'Skid steer', groups: [
      [WALK, ['Manual with the machine; warning labels and rated capacity readable', 'Tires or tracks, wheel nuts and rollers in good condition', 'Lift arms, pins and cylinders: no cracks, bends or missing keepers', 'Bucket or attachment undamaged, with both quick-attach locks fully engaged', 'Hoses and couplers secure, no fluid leaks', 'Engine oil, coolant, hydraulic oil and fuel levels', 'Cab structure (ROPS/FOPS), screens and door undamaged', 'Seat belt and restraint bar work', 'Steps, grab handles and cab floor clean', 'Fire extinguisher in place and charged, if fitted']],
      [RUN, ['Controls lock when the restraint bar is up or the operator leaves the seat, as the manual describes', 'Drive and steering respond correctly, and return to neutral', 'Parking brake holds', 'Lift arms and bucket tilt work smoothly', 'Horn, lights and back-up alarm or camera work', 'Gauges normal; no warning lights or odd noises']],
      site(['Buried services located before any digging'])] },
    { id: 'scissor-lift', name: 'Scissor lift', groups: [
      [WALK, ['Manual on the lift; inspection tag current; capacity and warning labels readable', 'Tires, wheels and wheel nuts in good condition', 'Scissor arms, pins and welds: no cracks, bends or looseness', 'Hoses, cylinders and wiring secure, no fluid leaks', 'Battery charged and cables secure, or fuel and fluid levels', 'Guardrails, mid-rails, toe boards and platform floor sound and clean', 'Entry gate or chain closes and latches', 'Platform extension slides and locks', 'Pothole guards and any outriggers undamaged', 'Fall-arrest anchor points undamaged and marked, where harnesses are used']],
      [RUN, ['Ground controls and selector switch work', 'Emergency stop works at the ground and on the platform', 'Emergency lowering works', 'Platform controls work: lift, lower, drive, steer', 'Brakes hold', 'Tilt and motion alarms, horn and lights work']],
      site(['Wind and weather are within the limits in the manual'])] },
    { id: 'boom-lift', name: 'Boom lift', groups: [
      [WALK, ['Manual on the lift; inspection tag current; capacity and warning labels readable', 'Tires, wheels and wheel nuts in good condition', 'Boom sections, pins and welds: no cracks, dents or looseness', 'Turntable, counterweight and covers secure', 'Hoses, cylinders, cables and wiring secure, no fluid leaks', 'Battery charge, or engine oil, coolant, hydraulic oil and fuel levels', 'Platform floor, guardrails and gate sound, and the gate latches', 'Harness anchor points undamaged and marked', 'Harness and lanyard inspected and ready for everyone in the basket', 'Outriggers or extending axles undamaged, if fitted']],
      [RUN, ['Ground controls and selector switch work', 'Emergency stop works at the ground and on the platform', 'Emergency lowering or auxiliary power works', 'Foot switch or enable control works, and motion stops when released', 'Boom, turntable, basket level, drive and steer work smoothly', 'Brakes hold', 'Tilt and motion alarms, horn and lights work']],
      site(['Wind and weather are within the limits in the manual', 'Rescue plan in place for someone hanging in a harness'])] },
    { id: 'telehandler', name: 'Telehandler', groups: [
      [WALK, ['Manual in the cab; load chart readable and right for the attachment', 'Tires, wheels and wheel nuts in good condition', 'Boom sections, wear pads, pins and chains: no cracks, dents or looseness', 'Forks or attachment undamaged and locked to the carriage', 'Hoses and cylinders secure, no fluid leaks', 'Engine oil, coolant, hydraulic oil and fuel levels', 'Cab structure (ROPS/FOPS), glass and mirrors undamaged', 'Seat and seat belt work', 'Stabilizers undamaged, if fitted', 'Fire extinguisher in place and charged, if fitted']],
      [RUN, ['Service brake and parking brake hold', 'All steering modes work', 'Boom raise, lower, extend and retract smoothly', 'Fork tilt, frame levelling and stabilizers work', 'Load or stability indicator, boom angle and level gauges work', 'Horn, lights and back-up alarm or camera work', 'Gauges normal; no warning lights or odd noises']],
      site(['Load weight known and within the load chart at the planned reach'])] },
    // Worn or carried gear. No hour meter and no work area: the anchor, clearance and rescue plan are the site's own review.
    { id: 'harness', name: 'Full-body harness', gear: true, groups: [
      ['Label and history', ['Label readable, with the model, serial number and date made', 'Within the service life in the manual, and its periodic inspection is up to date', 'Has never stopped a fall, and no fall indicator has opened']],
      ['Webbing and stitching', ['All webbing: no cuts, fraying, worn spots or broken fibres when bent into a curve', 'No burns, melted or stiff spots, paint, chemical stains or sun fading', 'Stitching complete: nothing pulled, cut or missing', 'No knots, home repairs, extra holes or parts from another maker']],
      ['Metal and plastic parts', ['D-rings: no cracks, bends, sharp edges or deep rust, and they turn freely', 'Back D-ring plate and pads not cracked, and held in place', 'Buckles, grommets and adjusters: not bent or cracked, and they lock and hold', 'Strap keepers in place']],
      ['Fit', ['Right size for this worker, and the weight with tools is within the label', 'Back D-ring sits between the shoulder blades; chest and leg straps snug and not twisted']]] },
    { id: 'lanyard', name: 'Lanyard with absorber', gear: true, groups: [
      ['Label and history', ['Label readable, with the model, serial number, length and date made', 'Within the service life in the manual, and its periodic inspection is up to date', 'Has never stopped a fall']],
      ['Rope, webbing or cable', ['Full length: no cuts, fraying, broken strands or kinks', 'No burns, melted spots, chemical stains or sun fading', 'Stitching, splices and thimbles complete and tight', 'No knots and no home repairs']],
      ['Energy absorber', ['Pack closed, with its cover whole and no webbing pulled out', 'No sign that it has started to open']],
      ['Hooks', ['Hooks and gates: no cracks, bends, sharp edges or deep rust', 'Gates close by themselves and lock', 'Hook fits the harness D-ring and the anchor without loading the gate', 'Length and type are the ones the site fall-protection plan calls for']]] },
    { id: 'srl', name: 'Self-retracting lifeline', gear: true, groups: [
      ['Label and history', ['Label readable, with the model, serial number and date made', 'Factory service or periodic inspection is up to date', 'Has never stopped a fall, and the load indicator is not showing']],
      ['Housing and line', ['Housing, handle and screws: no cracks, dents or missing parts', 'Full line pulled out: no cuts, broken wires, kinks, burns or rust', 'Line pulls out and winds back smoothly, without slack', 'Line locks with a sharp pull, and lets go again']],
      ['Connections', ['Hook gates close by themselves and lock, and the swivel turns', 'Anchor connector undamaged and right for this unit', 'Made for how it is used here: overhead, foot level or over an edge']]] },
    { id: 'other', name: 'Other machine', groups: [
      [WALK, ['Manual available; capacity and warning labels readable', 'Tires, tracks or wheels in good condition', 'Frame, arms, pins and welds: no cracks, bends or looseness', 'Attachment undamaged and locked in place', 'Hoses and cylinders secure, no leaks', 'Fluid levels and fuel, or battery charge', 'Guards and covers in place', 'Seat, seat belt and cab structure undamaged']],
      [RUN, ['Brakes hold', 'Steering and controls work smoothly', 'Emergency stop and other safety devices work', 'Horn, lights and alarms work', 'Gauges normal; no warning lights or odd noises']],
      site()] }
  ];
  const machine = id => MACHINES.find(m => m.id === id);
  const isGear = id => !!(machine(id) || {}).gear;
  const itemsOf = id => machine(id).groups.flatMap(g => g[1]);
  const two = n => String(n).padStart(2, '0');
  // Local time. An ISO date would show tomorrow for a check done in the evening.
  const day = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  const clean = t => String(t == null ? '' : t).trim();

  /** answers: one {result:'ok'|'defect'|'na', note} for each item, in order. */
  function review(id, answers) {
    const items = itemsOf(id), given = items.map((_, i) => answers[i] || {});
    const done = given.filter(a => a.result).length, defects = given.filter(a => a.result === 'defect').length;
    return { total: items.length, done, defects, unexplained: given.findIndex(a => a.result === 'defect' && !clean(a.note)), next: given.findIndex(a => !a.result), status: defects ? 'DEFECT' : done === items.length ? 'NO DEFECTS' : 'INCOMPLETE' };
  }

  /** Makes the record, or throws an Error with .at naming what is missing. A check that found a defect can stop there. */
  function build(id, form, answers, now, newId) {
    const stop = (text, at) => { const e = Error(text); e.at = at; throw e; }, r = review(id, answers);
    if (id === 'other' && !clean(form.kind)) stop('Enter what kind of machine it is.', 'kind');
    if (!clean(form.asset)) stop('Enter the unit number or serial number.', 'asset');
    if (!clean(form.operator)) stop('Enter who did the check.', 'operator');
    if (r.unexplained >= 0) stop('Say what is wrong with each defect.', r.unexplained);
    if (r.status === 'INCOMPLETE') stop((r.total - r.done) + ' item' + (r.total - r.done === 1 ? ' is' : 's are') + ' not checked yet.', r.next);
    return { _syncId: newId, date: day(now), time: two(now.getHours()) + ':' + two(now.getMinutes()), completedAt: now.toISOString(), machine: id, equipment: id === 'other' ? clean(form.kind) : machine(id).name, asset: clean(form.asset), hours: clean(form.hours), operator: clean(form.operator), project: clean(form.project), status: r.status, checked: r.done, total: r.total,
      results: itemsOf(id).map((item, i) => { const a = answers[i] || {}, out = { item, result: a.result || 'not checked' }; if (a.result === 'defect') out.note = clean(a.note); return out; }), notes: clean(form.notes), listVersion: LIST_VERSION };
  }
  const unitKey = r => r.machine + '|' + (r.machine === 'other' ? clean(r.equipment).toLowerCase() + '|' : '') + clean(r.asset).toLowerCase().replace(/\s+/g, ' ');
  const newestFirst = rows => rows.slice().sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  /** The latest check of each unit, newest first. */
  function units(rows) { const seen = new Map(); for (const r of newestFirst(rows)) if (!seen.has(unitKey(r))) seen.set(unitKey(r), r); return [...seen.values()]; }
  const faults = r => (r.results || []).filter(x => x.result === 'defect');
  function csv(rows) {
    // A leading = + - or @ would run as a formula in a spreadsheet.
    const q = v => { let s = clean(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    return '\ufeff' + [['Date', 'Time', 'Equipment', 'Unit', 'Hours', 'Checked by', 'Site', 'Result', 'Defects', 'Notes']].concat(newestFirst(rows).map(r => [r.date, r.time, r.equipment, r.asset, r.hours, r.operator, r.project, r.status, faults(r).map(f => f.item + ': ' + f.note).join('; '), r.notes])).map(r => r.map(q).join(',')).join('\r\n');
  }
  const api = { MACHINES, LIST_VERSION, KEY, BUCKET, machine, itemsOf, day, review, build, unitKey, units, newestFirst, faults, csv, isGear };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.EWBEquipmentChecks = api;

  const doc = root.document, $ = id => doc.getElementById(id), ls = root.localStorage;
  const el = (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props || {}); n.append(...kids); return n; };
  const FIELDS = ['kind', 'asset', 'hours', 'operator', 'project', 'notes'], ACCOUNT = 'ewb.equipmentChecks.account.v1';
  // Packed pages in a phone app. They reach the account only through the app.
  const onlyHere = root.location.protocol === 'file:' || /(^|\.)appassets\.androidplatform\.net$/.test(root.location.hostname);
  /** The phone apps keep page storage apart for each account and pass sync requests on, so the plain list belongs to the person signed in. */
  const inApp = onlyHere && !!(root.EWBAccount || root.EWBAccountSend);
  const windowsApp = root.location.hostname === 'ewb-preview.invalid';
  let account = '', current = '', answers = [], shown = 30, broken = false;
  try { if (!onlyHere && !windowsApp) account = ls.getItem(ACCOUNT) || ''; } catch (e) { /* storage is off */ }
  // Records belong to one account, so a second person signing in on this browser does not receive them.
  const keyFor = user => KEY + (user ? '.' + encodeURIComponent(user) : ''), key = () => keyFor(account), draftKey = id => key() + '.draft.' + id;

  function read(k) { const t = ls.getItem(k); if (!t) return []; const v = JSON.parse(t); if (!Array.isArray(v)) throw Error('Saved checks could not be read. They were not changed.'); return v; }
  function list() { try { broken = false; return read(key()); } catch (e) { broken = true; return []; } }
  function write(rows) { ls.setItem(key(), JSON.stringify(rows)); if (root.EWAccountSync) root.EWAccountSync.run(); }
  const newId = () => 'w' + (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const say = (text, kind) => { const m = $('message'); m.textContent = text; m.className = 'message' + (kind ? ' ' + kind : ''); };
  const storageError = e => e.name === 'QuotaExceededError' ? 'This device has no room left for saved checks. Save a copy to a file, then delete old checks.' : e.message;
  function when(r) { const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1); return r.date === day(now) ? 'today' : r.date === day(y) ? 'yesterday' : r.date; }
  const badge = r => r.status === 'DEFECT' ? el('strong', { className: 'badge bad', textContent: '✕ Defect: do not use' }) : r.date === day(new Date()) ? el('strong', { className: 'badge ok', textContent: '✓ Checked today' }) : el('strong', { className: 'badge due', textContent: '! Check before use' });

  function tab(name) { for (const n of ['check', 'saved']) { $(n + 'Tab').setAttribute('aria-selected', n === name); $(n + 'Pane').hidden = n !== name; } if (name === 'saved') saved(); }

  function picker() {
    const rows = units(list()), box = $('machines'); box.replaceChildren();
    for (const m of MACHINES) {
      const last = rows.find(r => r.machine === m.id), b = el('button', { type: 'button', className: 'machine' }, el('b', { textContent: m.name }), el('small', { textContent: last ? 'Last check ' + when(last) + ', ' + last.asset : 'No checks yet' }));
      b.dataset.machine = m.id; b.setAttribute('aria-pressed', m.id === current); b.addEventListener('click', () => open(m.id)); box.append(b);
    }
  }

  function open(id) {
    current = id; answers = []; let draft = null;
    try { draft = JSON.parse(ls.getItem(draftKey(id)) || 'null'); } catch (e) { /* start again */ }
    // Yesterday's half-finished check says nothing about the machine today.
    if (!draft || draft.day !== day(new Date()) || draft.version !== LIST_VERSION || !Array.isArray(draft.answers)) draft = null;
    const last = newestFirst(list())[0];
    for (const f of FIELDS) $(f).value = draft ? clean(draft.form[f]) : f === 'operator' || f === 'project' ? (last ? clean(last[f]) : '') : '';
    if (draft) answers = draft.answers.map(a => a || {});
    $('kindField').hidden = id !== 'other'; $('hoursField').hidden = isGear(id); $('defectHelp').textContent = isGear(id) ? 'Do not use this gear. Take it out of service, mark it so nobody else picks it up, and tell your supervisor. You can save now without finishing the list.' : 'Do not use this machine. Tag it out, tell your supervisor, and have a competent person repair and clear it. You can save now without finishing the list.'; $('gearHelp').hidden = !isGear(id); $('formTitle').textContent = machine(id).name + ' check';
    const box = $('items'); box.replaceChildren(); let i = 0;
    for (const [title, items] of machine(id).groups) {
      const set = el('section', { className: 'group' }, el('h3', { textContent: title }));
      for (const item of items) set.append(row(item, i++));
      box.append(set);
    }
    $('units').replaceChildren(...units(list()).filter(r => r.machine === id).map(r => el('option', { value: r.asset })));
    $('form').hidden = false; $('bar').hidden = false; $('noMachine').hidden = true; say(draft ? 'Your unfinished check from today is still here.' : ''); picker(); progress(); history();
    $('formTitle').scrollIntoView({ block: 'start' });
  }

  function row(item, i) {
    const f = el('fieldset', { className: 'item', id: 'item' + i }, el('legend', { textContent: item })), pick = el('div', { className: 'pick' });
    const note = el('input', { type: 'text', id: 'note' + i, value: clean((answers[i] || {}).note), maxLength: 500 }), wrap = el('label', { className: 'note', textContent: 'What is wrong?' }, note);
    const mark = () => { const r = (answers[i] || {}).result || ''; f.dataset.result = r; wrap.hidden = r !== 'defect'; };
    for (const [v, text] of [['ok', '✓ OK'], ['defect', '✕ Defect'], ['na', 'N/A']]) {
      const input = el('input', { type: 'radio', name: 'item' + i, value: v, checked: (answers[i] || {}).result === v });
      input.addEventListener('change', () => { answers[i] = Object.assign({}, answers[i], { result: v }); mark(); keep(); if (v === 'defect') note.focus(); });
      pick.append(el('label', {}, input, el('span', { textContent: text })));
    }
    note.addEventListener('input', () => { answers[i] = Object.assign({}, answers[i], { note: note.value }); keep(); });
    f.append(pick, wrap); mark(); return f;
  }

  const form = () => Object.fromEntries(FIELDS.map(f => [f, $(f).value]));
  function keep() { try { ls.setItem(draftKey(current), JSON.stringify({ day: day(new Date()), version: LIST_VERSION, form: form(), answers })); } catch (e) { /* the check can still be saved */ } progress(); say(''); }
  function progress() {
    const r = review(current, answers), p = $('progress');
    p.className = r.defects ? 'bad' : r.status === 'NO DEFECTS' ? 'ok' : '';
    p.textContent = r.defects ? '✕ ' + r.defects + ' defect' + (r.defects === 1 ? '' : 's') + '. Do not use it.' : r.status === 'NO DEFECTS' ? '✓ All ' + r.total + ' items done' : r.done + ' of ' + r.total + ' done';
    $('defectHelp').hidden = !r.defects;
  }
  /** What the last check of this exact unit said. */
  function history() {
    const box = $('lastCheck'), mine = clean($('asset').value) && units(list()).find(r => unitKey(r) === unitKey({ machine: current, equipment: $('kind').value, asset: $('asset').value }));
    box.hidden = !mine; if (!mine) return;
    box.className = 'message' + (mine.status === 'DEFECT' ? ' bad' : '');
    box.textContent = mine.status === 'DEFECT' ? 'The last check of this unit (' + when(mine) + ', ' + mine.time + ') found: ' + faults(mine).map(f => f.note).join('; ') + '. Do not use it until ' + (isGear(current) ? 'a competent person has decided on it.' : 'a competent person has repaired and cleared it.') : 'Last check of this unit: ' + when(mine) + ' at ' + mine.time + ' by ' + mine.operator + ', no defects.';
  }

  function save() {
    let r;
    try { r = build(current, form(), answers, new Date(), newId()); } catch (e) {
      say(e.message, 'bad'); const at = typeof e.at === 'number' ? $('item' + e.at) : $(e.at); if (!at) return;
      const target = typeof e.at === 'number' ? (answers[e.at] && answers[e.at].result ? $('note' + e.at) : at.querySelector('input')) : at;
      target.focus({ preventScroll: true }); at.scrollIntoView({ block: 'center' }); return;
    }
    try { write(read(key()).concat(r)); } catch (e) { say('Not saved. ' + storageError(e), 'bad'); return; }
    try { ls.removeItem(draftKey(current)); } catch (e) { /* nothing to clear */ }
    current = ''; answers = []; $('form').hidden = true; $('bar').hidden = true; picker(); tab('saved'); root.scrollTo(0, 0);
    say('Saved ' + r.equipment + ' ' + r.asset + ', ' + r.date + ' at ' + r.time + '. ' + (r.status === 'DEFECT' ? (isGear(r.machine) ? 'Defect found: take it out of service, mark it and tell your supervisor now.' : 'Defect found: tag it out, keep it out of use and tell your supervisor now.') + ' This app does not send a message.' : 'No defects recorded.'), r.status === 'DEFECT' ? 'bad' : 'ok');
  }

  function saved() {
    const rows = newestFirst(list()), box = $('unitList'), log = $('log'), filter = $('filter').value;
    if (broken) say('Saved checks could not be read. They were not changed.', 'bad');
    box.replaceChildren(...units(rows).map(r => el('div', { className: 'unit' }, el('span', {}, el('b', { textContent: r.equipment + ' ' + r.asset }), el('small', { textContent: 'Last check ' + when(r) + ' at ' + r.time })), badge(r))));
    if (!rows.length) box.append(el('p', { textContent: 'No checks saved yet.' }));
    const wanted = rows.filter(r => !filter || r.machine === filter);
    log.replaceChildren(...wanted.slice(0, shown).map(entry)); if (rows.length && !wanted.length) log.append(el('p', { textContent: 'No checks of this kind saved.' }));
    $('more').hidden = wanted.length <= shown; $('csv').disabled = !rows.length;
    let loose = 0; if (account) try { loose = read(KEY).length; } catch (e) { /* leave it alone */ }
    $('adopt').hidden = !loose; $('adoptText').textContent = loose + ' check' + (loose === 1 ? ' was' : 's were') + ' saved on this device while signed out.';
  }
  function entry(r) {
    const d = el('details', { className: 'entry' }, el('summary', {}, el('b', { textContent: r.date + ' ' + r.time }), ' ' + r.equipment + ' ' + r.asset + ' ', el('span', { className: r.status === 'DEFECT' ? 'bad' : 'ok', textContent: r.status === 'DEFECT' ? '✕ Defect' : '✓ No defects' })));
    d.addEventListener('toggle', () => {
      if (!d.open || d.dataset.ready) return; d.dataset.ready = '1';
      const print = el('button', { type: 'button', textContent: 'Print or save PDF' }), drop = el('button', { type: 'button', textContent: 'Delete' });
      print.addEventListener('click', () => { $('report').replaceChildren(el('h1', { textContent: 'Pre-use equipment check' }), ...sheet(r)); doc.body.classList.add('report'); root.print(); });
      drop.addEventListener('click', () => { if (!root.confirm('Delete the ' + r.date + ' check of ' + r.equipment + ' ' + r.asset + '? ' + (account || windowsApp ? 'It is also removed from your account.' : 'This cannot be undone.'))) return; try { write(read(key()).filter(x => x._syncId !== r._syncId)); } catch (e) { say(storageError(e), 'bad'); } saved(); picker(); });
      d.append(...sheet(r), el('div', { className: 'actions' }, print, drop));
    });
    return d;
  }
  function sheet(r) {
    const line = (a, b) => b ? [el('dt', { textContent: a }), el('dd', { textContent: b })] : [], words = { ok: '✓ OK', defect: '✕ Defect', na: 'N/A' };
    return [el('dl', {}, ...line('Completed', r.date + ' at ' + r.time), ...line('Equipment', r.equipment + ' ' + r.asset), ...line('Hour meter', r.hours), ...line('Checked by', r.operator), ...line('Site', r.project), ...line('Result', r.status === 'DEFECT' ? 'Defect found: do not use' : 'No defects recorded'), ...line('Notes', r.notes)),
      el('table', {}, el('tbody', {}, ...(r.results || []).map(x => el('tr', {}, el('td', { textContent: x.item + (x.note ? ': ' + x.note : '') }), el('td', { className: x.result === 'defect' ? 'bad' : '', textContent: words[x.result] || 'Not checked' }))))),
      el('p', { textContent: 'A record of what the operator entered. It is not a certification, and does not replace the manufacturer’s inspection.' })];
  }
  function download() { const a = el('a', { href: URL.createObjectURL(new Blob([csv(list())], { type: 'text/csv' })), download: 'equipment-checks-' + day(new Date()) + '.csv' }); doc.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function adopt() { try { const have = new Set(read(key()).map(r => r._syncId)); write(read(key()).concat(read(KEY).filter(r => !have.has(r._syncId)))); ls.removeItem(KEY); say('Added to your account.', 'ok'); } catch (e) { say(storageError(e), 'bad'); } saved(); picker(); }

  async function connect() {
    const where = $('sync'), changed = () => { picker(); if (!$('savedPane').hidden) saved(); };
    where.textContent = 'Checks are saved on this device.'; if ((onlyHere && !inApp) || !root.EWAccountSync) return;
    if (!windowsApp && !inApp) try {
      const r = await root.fetch('/api/profile', { credentials: 'same-origin', cache: 'no-store' });
      const name = r.ok && !r.redirected ? clean((await r.json()).username) : '';
      if (r.ok || r.status === 401 || r.status === 403) { const was = account; account = name; if (name) ls.setItem(ACCOUNT, name); else ls.removeItem(ACCOUNT); if (was !== name) changed(); }
      if (!name) { where.textContent = 'Checks are saved on this device only. Sign in to keep them in your account.'; return; }
    } catch (e) { where.textContent = 'No connection. Checks are saved on this device.'; if (!account) return; }
    root.EWAccountSync.onStatus(m => { where.textContent = 'Saved on this device. ' + m; });
    root.EWAccountSync.register(BUCKET, key(), changed);
  }

  for (const n of ['check', 'saved']) $(n + 'Tab').addEventListener('click', () => { say(''); tab(n); });
  for (const f of FIELDS) $(f).addEventListener('input', () => { keep(); if (f === 'asset' || f === 'kind') history(); });
  for (const m of MACHINES) $('filter').append(el('option', { value: m.id, textContent: m.name }));
  $('filter').addEventListener('change', () => { shown = 30; saved(); }); $('more').addEventListener('click', () => { shown += 50; saved(); });
  $('save').addEventListener('click', save); $('csv').addEventListener('click', download); $('adoptGo').addEventListener('click', adopt);
  // Phones print after window.print() returns, so the report stays ready until the page is used again.
  for (const use of ['pointerdown', 'keydown']) doc.addEventListener(use, () => doc.body.classList.remove('report'), true);
  // The theme button floats over the Save button unless it has a place of its own.
  const seat = () => { const t = $('ewb-theme-host'); if (t) { t.classList.remove('ewb-theme-floating'); $('eqTop').append(t); } }; seat(); doc.addEventListener('DOMContentLoaded', () => setTimeout(seat));
  picker(); const asked = root.location.hash.slice(1); if (asked === 'saved') tab('saved'); else if (machine(asked)) open(asked);
  connect();
})(typeof window === 'object' ? window : globalThis);
