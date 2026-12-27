/*
 * AI Assist: the same helper inside every calculator. Load it with one tag: <script src="/ai-assist.js" defer></script>
 *
 * It reads the labels, inputs, warnings and results that are on the page, so a new calculator needs no code here: label the inputs, and put
 * results in an <output>, or an element whose id or class says "result", "answer" or "summary". ai-assist.test.cjs lists pages without it.
 *
 * It works on the device, offline, and sends nothing. It proposes inputs from the person's own words, waits for them to agree, fills the
 * page's real inputs and presses its real button. It never works out a result. ai-assist-engine.js holds the language part.
 * A live model is used only on the website, only through the person's own connected ChatGPT account, and only when they press that button.
 */
(function (w) {
'use strict';
const d = w.document; if (w.EWBAssistPage || w.self !== w.top || !d.documentElement.attachShadow || /JavaFX\//.test(w.navigator.userAgent)) return; // The JavaFX app is retired.
/* The iPhone app opens pages from its own folder, so files are found beside this one and pages are known by name. */
const BESIDE = String(d.currentScript?.src || '').replace(/[^/]*$/, ''), HERE = '/' + w.location.pathname.split('/').pop();
const KEEP = 'ewb.assist.request', MINUTES = 5, RESULT = 'output,[id*=result i],[class*=result i],[id*=answer i],[id=summary],[class*=warning i],[class*=assessment i]';
const PRIVATE = /\b(name|e-?mail|phone|address|password|passcode|project|customer|client|serial|inspector|notes?|comment|worker|licen[cs]e|search|find a|saved drafts?|theme|colou?r theme|file)\b/i;
/* A person has to look at the equipment before ticking these, so words alone never do it. */
const OATH = /\b(i (?:have|verified|confirm|checked|reviewed)|verified|confirmed?|inspected|not inspected|approved|acknowledge)\b/i;
const seen = e => e.checkVisibility ? e.checkVisibility() : e.getClientRects().length > 0, text = e => String(e?.innerText ?? e?.textContent ?? '').replace(/\s+/g, ' ').trim();
/* A closed fold marked data-assist still counts: its inputs are part of the calculator, and filling one opens the fold so the change is seen. */
const folds = e => { const all = []; for (let f = e.parentElement?.closest('details:not([open])'); f; f = f.parentElement?.closest('details:not([open])')) all.push(f); return all; }, within = e => { if (seen(e)) return true; const all = folds(e); if (!all.length || !all.every(f => f.dataset.assist !== undefined) || !seen(all[all.length - 1])) return false; for (let x = e; x && x !== all[all.length - 1]; x = x.parentElement) if (x.hidden) return false; return true; };
let host, ui, engine, openers = [], lastFocus = null, chat = null, asked = '', busy = false, interaction = 0, readyPromise;

// ---- what is on the page ----------------------------------------------------------------------------------------------------
function label(e) {
  const from = e.labels?.[0] || (e.getAttribute('aria-labelledby') && d.getElementById(e.getAttribute('aria-labelledby').split(' ')[0])); let s = '';
  if (from) { const c = from.cloneNode(true); c.querySelectorAll('input,select,textarea,button,option,output').forEach(x => x.remove()); s = c.textContent; }
  return (s.replace(/\s+/g, ' ').trim() || e.getAttribute('aria-label') || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 90);
}
function group(e) { const f = e.closest('fieldset'), legend = f && text(f.querySelector('legend')); if (legend) return legend.slice(0, 60); const box = e.closest('article,section,.card,details,tr'), head = box && box.querySelector('h2,h3,h4,summary,th'); return head ? text(head).slice(0, 60) : ''; }
function fields() {
  const list = []; for (const e of d.querySelectorAll('input,select')) {
    const type = (e.type || '').toLowerCase(); if (!within(e) || e.disabled || e.readOnly || e.closest('[role=dialog],dialog,#ewb-theme-panel') || /^(password|email|tel|file|hidden|submit|button|reset|image|search|url|date|time|month|datetime-local|color|radio)$/.test(type)) continue;
    const name = label(e); if (!name || PRIVATE.test(name)) continue; const base = { el: e, label: name, id: String(list.length), required: e.required, invalid: !!e.validity && !e.validity.valid && !e.validity.valueMissing };
    if (e.tagName === 'SELECT') { if (e.multiple || e.options.length > 400) continue; const options = [...e.options].filter(o => !o.disabled).map(o => ({ value: o.value, text: (o.text || '').replace(/\s+/g, ' ').trim().slice(0, 90) })); if (options.some(o => /not inspected/i.test(o.text))) continue; list.push({ ...base, kind: 'choice', value: e.value, options }); }
    else if (type === 'checkbox') { if (!OATH.test(name)) list.push({ ...base, kind: 'check', value: e.checked }); }
    else if (type === 'number' || (type === 'text' && ((e.value.trim() !== '' && Number.isFinite(Number(e.value))) || engine?.fieldUnit({ label: name }))) || type === 'range' || /decimal|numeric/.test(e.inputMode || '')) { const n = v => v === '' || v === null || !Number.isFinite(Number(v)) ? null : Number(v); list.push({ ...base, kind: 'number', value: e.value, min: n(e.getAttribute('min')), max: n(e.getAttribute('max')) }); }
  }
  // Repeated labels need their heading to tell them apart.
  const count = new Map(); for (const f of list) count.set(f.label, (count.get(f.label) || 0) + 1); for (const f of list) if (count.get(f.label) > 1 || f.el.closest('fieldset')) f.group = group(f.el);
  const twins = new Map(); for (const f of list) { const k = f.label + '|' + (f.group || ''), n = (twins.get(k) || 0) + 1; twins.set(k, n); if (n > 1) f.group = ((f.group || '') + ' ' + n).trim(); } return list;
}
function results() {
  const all = [...d.querySelectorAll(RESULT)].filter(e => seen(e) && !e.closest('[role=dialog],dialog,form.search') && !e.querySelector('input,select,textarea') && !/^(script|style|button|input|label|a)$/i.test(e.tagName)), top = all.filter(e => !all.some(o => o !== e && o.contains(e))), out = [];
  for (const e of top) for (const line of String(e.innerText || '').split('\n').map(s => s.replace(/\s+/g, ' ').trim())) if (line.length > 1 && !out.includes(line)) out.push(line.slice(0, 240)); return out.slice(0, 40);
}
const title = () => { const h = [...d.querySelectorAll('main h1,h1,main h2,h2')].find(e => seen(e) && text(e)); return (text(h) || d.title.split(/[·|–—]/)[0]).trim().slice(0, 90); };
/** What this calculator is and holds right now. */
const context = () => ({ id: (engineTool() || {}).id || HERE.replace(/^\/|\.html$/g, ''), name: (engineTool() || {}).name || title(), path: HERE, route: HERE + w.location.search + w.location.hash, fields: fields(), results: results(), warnings: results().filter(s => /warn|check|verify|exceed|not permitted|too (?:small|high|low)|outside|review/i.test(s)) });
const engineTool = () => { const here = HERE + w.location.search, route = here + w.location.hash, tools = w.EWBAssistTools || []; return tools.find(t => t.path === route) || tools.find(t => t.path === here) || (tools.filter(t => t.path.split(/[?#]/)[0] === HERE).length === 1 ? tools.find(t => t.path.split(/[?#]/)[0] === HERE) : null); };

// ---- filling the page ---------------------------------------------------------------------------------------------------------
function fill(c) {
  const list = fields(), matches = list.filter(f => f.label === c.field.label && f.group === c.field.group && f.kind === c.field.kind);
  const f = list.find(f => f.el === c.field.el) || (matches.length === 1 ? matches[0] : null);
  if (!f) return false; const e = f.el;
  if (!e.isConnected || e.disabled || e.readOnly) return false;
  if (f.kind === 'choice' && !f.options.some(o => String(o.value) === String(c.value))) return false;
  if (f.kind === 'number' && c.value !== '' && (!Number.isFinite(Number(c.value)) || (f.min != null && Number(c.value) < f.min) || (f.max != null && Number(c.value) > f.max))) return false;
  for (const fold of folds(e)) if (fold.dataset.assist !== undefined) fold.open = true;
  if (f.kind === 'check') { if (e.checked !== c.value) e.click(); return e.isConnected && e.checked === c.value; }
  const proto = e.tagName === 'SELECT' ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, c.value);
  e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true }));
  if (e.isConnected) return e.value === c.value;
  const after = fields().filter(x => x.label === f.label && x.group === f.group && x.kind === f.kind);
  return after.length === 1 && String(after[0].value) === String(c.value);
}
/** The page's own calculate button, looking outward from the inputs that changed. */
function runner(e) { const is = b => seen(b) && !b.disabled && /^(calculate|size|review this|compare starting|check|convert torque|work out|run)\b/i.test(text(b) || b.value || ''); for (let at = e?.parentElement; at; at = at.parentElement) { const b = [...at.querySelectorAll('button,input[type=submit]')].find(is); if (b) return b; } return null; }
const wait = ms => new Promise(r => w.setTimeout(r, ms));

// ---- the panel ----------------------------------------------------------------------------------------------------------------
const THEMES = { daylight: ['#ffffff', '#10273a', '#4a6072', '#c3d3df', '#eef5fa', '#14557b', '#ffffff', '#8a2b00'], midnight: ['#15283b', '#f4f8ff', '#c3d5e4', '#56738b', '#1d3850', '#86c8e4', '#06202c', '#ffcf8a'], workshop: ['#fffaf2', '#392b20', '#64503e', '#cdb99c', '#f6ead9', '#74411e', '#ffffff', '#8a2b00'], contrast: ['#050505', '#ffffff', '#ffffff', '#ffe15c', '#111111', '#ffe15c', '#000000', '#ffe15c'] };
const CSS = `:host{all:initial;display:block;grid-column:1/-1;align-self:stretch;min-width:0;width:100%;max-width:100%;box-sizing:border-box;margin:14px 0;font:16px/1.45 Inter,system-ui,sans-serif;color:var(--t)}*{box-sizing:border-box}[hidden]{display:none!important}
button,textarea{font:inherit;color:inherit}button{min-height:44px;padding:8px 14px;border:1px solid var(--l);border-radius:10px;background:var(--s);font-weight:650;cursor:pointer}button.main{background:var(--a);color:var(--o);border-color:var(--a)}button:focus-visible,textarea:focus-visible,input:focus-visible{outline:3px solid #c77700;outline-offset:2px}
#shell{background:var(--b);border:1px solid var(--l);border-radius:12px;overflow:hidden}#expand{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;border-radius:0;background:var(--s);padding:12px 16px}#expand small{font-weight:400;color:var(--m);flex:1}#expand span:last-child{font-size:20px;color:var(--a)}#panel{position:static;width:100%;display:flex;flex-direction:column;background:var(--b);border-top:1px solid var(--l)}
header{display:flex;align-items:center;gap:10px;padding:10px 10px 10px 16px;border-bottom:1px solid var(--l)}h2{font-size:17px;margin:0;flex:1}h2 small{display:block;font-weight:500;font-size:13px;color:var(--m)}h3{font-size:15px;margin:18px 0 6px}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:650}#body{padding:14px 16px 20px;min-width:0}#actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 14px}#actions button{text-align:left;overflow-wrap:anywhere}#actions button:first-child{background:var(--a);color:var(--o);border-color:var(--a)}
.handoff-entry{display:block;width:100%;min-height:44px;padding:8px 10px;font:inherit;color:inherit;border:1px solid var(--l);border-radius:10px;background:var(--b);margin:4px 0 10px}textarea{display:block;width:100%;min-height:76px;padding:10px;border:1px solid var(--l);border-radius:10px;background:var(--b);font-size:16px;resize:vertical}label.big{font-weight:650;display:block;margin-bottom:6px}.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}p{margin:8px 0}.dim{color:var(--m);font-size:14px}.bad{color:var(--w);font-weight:650}
button:disabled{opacity:.6;cursor:not-allowed}ul{list-style:none;margin:0;padding:0}.pick{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--l);min-height:44px}.pick input{width:22px;height:22px;margin:1px 0 0;accent-color:var(--a);flex:none}.pick b{display:block}.pick span{flex:1;overflow-wrap:anywhere}.out li{padding:5px 0;border-bottom:1px solid var(--l);overflow-wrap:anywhere}.tools button{display:block;width:100%;text-align:left;margin-top:8px}.tools small{display:block;font-weight:400;color:var(--m)}pre{white-space:pre-wrap;font:inherit;background:var(--s);padding:12px;border-radius:10px;overflow-wrap:anywhere;margin:8px 0}
@media(max-width:480px){#expand{flex-wrap:wrap;gap:4px 8px;padding:10px 12px}#expand small{min-width:100px;font-size:12px}#body{padding:12px}#actions button{padding:8px;font-size:14px}header{padding-left:12px}}@media print{:host{display:none!important}}`;
const make = (tag, set = {}, ...kids) => { const e = d.createElement(tag); for (const [k, v] of Object.entries(set)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; }, $ = id => ui.getElementById(id);
function paint() { let t = w.EWBTheme?.current?.() || d.documentElement.dataset.ewbTheme; if (!t) try { t = w.localStorage.getItem('ewb.theme.v1'); } catch (e) { t = ''; } const c = THEMES[t] || THEMES.daylight; for (const h of [host, ...d.querySelectorAll('.ewb-assist-spot')]) ['b', 't', 'm', 'l', 's', 'a', 'o', 'w'].forEach((k, i) => h.style.setProperty('--' + k, c[i])); }
function mount() {
  host = make('div', { id: 'ewb-assist', className: 'no-print' }); ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = `<style>${CSS}</style><div id="shell"><button id="expand" type="button" aria-controls="panel" aria-expanded="false"><strong>AI Assist</strong><small>Next steps · Code · Review</small><span id="indicator" aria-hidden="true">+</span></button><section id="panel" role="region" aria-label="AI Assist actions" hidden><header><h2><span id="where"></span></h2><button id="shut" type="button">Close</button></header><div id="body"><div id="actions"><button id="next" type="button">Next calculation</button><button id="explain" type="button">Review inputs &amp; results</button><button id="code" type="button">CEC 2024 references</button><button id="drawing" type="button" hidden>Single-line drawing</button></div><label class="big" for="ask">Describe the job or the change you want</label><textarea id="ask" maxlength="600" placeholder="e.g. 40 A load, 600 V three-phase, 150 ft away, aluminum"></textarea><div class="row"><button id="go" type="button" class="main">Find the inputs</button></div><p class="dim">Works on this device. Nothing is sent unless you choose to share.</p><div id="say" role="status"></div><div id="more"></div></div></section></div>`;
  const main=d.querySelector('main'), layout=main&&w.getComputedStyle(main);
  if(main&&!(layout.display.includes('flex')&&layout.flexDirection.startsWith('row')))main.append(host);
  else if(main)main.after(host);else d.body.append(host);
  place(); paint(); w.addEventListener('ewb-theme-change', paint);
  openers.forEach(b => { b.onclick = () => { lastFocus = b; show(true); }; });
  $('expand').onclick=()=>{lastFocus=$('expand');show($('panel').hidden);};
  $('shut').onclick = () => show(false); $('go').onclick = () => read($('ask').value);
  const action = fn => async () => { if (busy) return; const token = ++interaction; asked = $('ask').value; try { await ready(); if (token === interaction) { say(); more(fn()); } } catch(e) { say(e.message,true); } };
  $('explain').onclick=action(report); $('next').onclick=action(nextReport); $('code').onclick=action(codeReport); $('drawing').onclick=action(drawingReport);
  $('ask').oninput = () => { ++interaction; if ($('more').childElementCount) { say('Question changed. Find inputs or review again.'); more(); } };
  $('ask').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); read($('ask').value); } }; ui.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') show(false); });
  if (!receiveTransformerHandoff() && !receiveCircuitHandoff() && !receiveServicePanelHandoff()) try { const k = JSON.parse(w.localStorage.getItem(KEEP) || 'null'); if (k) { if (k.path === HERE || k.expires < Date.now()) w.localStorage.removeItem(KEEP); if (k.path === HERE && k.expires > Date.now() && typeof k.text === 'string') w.setTimeout(() => show(true).then(() => { $('ask').value = k.text.slice(0, 600); read($('ask').value); }), 350); } } catch (e) { /* A blocked store only means nothing is carried over. */ }
}
/** The button sits in the page's own header, or where a page marks a place with data-ai-assist. A page with neither gets a slim row at the top, and its floating Theme button moves there too, so nothing covers an input. */
function place() {
  const marked = [...d.querySelectorAll('[data-ai-assist]')], head = d.querySelector('.top-actions') || d.querySelector('header nav') || d.querySelector('header .toplinks') || row(), spots = [...marked, head.appendChild(make('span'))];
  for (const s of spots) { s.classList.add('ewb-assist-spot', 'no-print'); s.style.cssText += ';display:inline-block;flex:none'; const r = s.attachShadow({ mode: 'open' }); r.innerHTML = `<style>:host{font:16px/1.2 Inter,system-ui,sans-serif}button{font:600 14px Inter,"Segoe UI",system-ui,sans-serif;min-height:44px;padding:6px 14px;border-radius:8px;border:1px solid var(--b);background:var(--a);color:var(--o);cursor:pointer;white-space:nowrap}button:focus-visible{outline:3px solid #c77700;outline-offset:2px}@media print{:host{display:none!important}}</style><button type="button" class="opener" aria-expanded="false">Assist</button>`; openers.push(r.querySelector('button')); }
}
function row() {
  const shared = w.EWBTheme?.bar?.(); if (shared) return shared;
  const bar = make('div', { id: 'ewb-top-row', className: 'no-print' }); bar.style.cssText = 'display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:8px 12px 4px;grid-column:1/-1;width:100%;box-sizing:border-box'; d.body.prepend(bar);
  const theme = () => { const t = d.getElementById('ewb-theme-host'); if (t && t.parentElement !== bar) { t.classList.remove('ewb-theme-floating'); bar.append(t); } }; theme(); w.setTimeout(theme, 0); return bar;
}
const load = src => new Promise((ok, no) => d.head.append(make('script', { src, onload: ok, onerror: () => no(Error('AI Assist could not load. Reload the page and try again.')) })));
async function ready() { if (!readyPromise) readyPromise = (async()=>{ if (!w.EWBAssistTools) await load(BESIDE + 'ai-assist-tools.js'); if (!w.EWBAssist) await load(BESIDE + 'ai-assist-engine.js'); engine = w.EWBAssist; })().catch(e=>{readyPromise=null;throw e;}); await readyPromise; }
async function show(on) {
  const wasHidden=$('panel').hidden;
  $('panel').hidden = !on; $('expand').setAttribute('aria-expanded',String(on)); $('indicator').textContent=on?'−':'+';
  for (const b of openers) b.setAttribute('aria-expanded', String(on));
  if (!on) { ++interaction; (lastFocus || $('expand'))?.focus(); return; }
  paint(); if(wasHidden){host.scrollIntoView({block:'nearest'});$('next').focus({preventScroll:true});}
  try { await ready(); const c=context(), extras=engine.workflowExtras(c,w.EWBAssistTools||[]);
    $('where').textContent = c.name; $('drawing').hidden=!extras.drawing||!available(extras.drawing.path);
    if (chat === null) { chat = false; try { const r = await w.fetch('/api/chatgpt/status', { headers: { Accept: 'application/json' }, cache: 'no-store' }); if (r.ok && /json/.test(r.headers.get('content-type') || '')) chat = !!(await r.json()).sharingEnabled; } catch (e) { chat = false; } } } catch (e) { say(e.message, true); }
}
const say = (s = '', bad) => { $('say').replaceChildren(...(s ? [make('p', { className: bad ? 'bad' : '' }, s)] : [])); }, more = (...x) => $('more').replaceChildren(...x.flat().filter(Boolean));
const nameOf = f => f.label + (f.group ? ' · ' + f.group : ''), now = f => f.kind === 'choice' ? f.options.find(o => o.value === f.value)?.text || 'not chosen' : f.kind === 'check' ? (f.value ? 'On' : 'Off') : f.value === '' ? 'blank' : f.value;

/** Shows what the words would change. Nothing on the page changes here. */
async function read(words) {
  if (busy) return; const token = ++interaction; asked = words.trim(); if (!asked) { say('Type what you know, such as volts, amps, distance or material.', true); $('ask').focus(); return; } try { await ready(); } catch (e) { say(e.message, true); return; }
  if (token !== interaction) return; const c = context(), list = c.fields, r = engine.understand(asked, list); offer(r.changes, r.questions, r.unused, list, r.same, engine.snapshot(c));
}
function offer(found, questions, unused, list, same = [], state = engine.snapshot(context())) {
  const changes = [...found]; const rows = make('ul'), add = c => { const box = make('input', { type: 'checkbox', checked: !c.note, disabled: !!c.note }); c.box = box; rows.append(make('li', {}, make('label', { className: 'pick' }, box, make('span', {}, make('b', {}, c.shown), nameOf(c.field), make('span', { className: 'dim', style: 'display:block' }, 'Now: ' + now(c.field)), c.note ? make('span', { className: 'bad', style: 'display:block' }, c.note) : null)))); };
  found.forEach(add); const asks = questions.map(q => { const box = make('div', {}, make('h3', {}, q.text), make('div', { className: 'row' }, ...q.options.map(c => make('button', { type: 'button', onclick: () => { if (!changes.some(x => x.field.id === c.field.id)) { changes.push(c); add(c); } else { say('This input already has a proposal. Review it or rephrase the request.', true); } box.remove(); finish(); } }, nameOf(c.field) + (c.field.kind === 'choice' ? ': ' + c.shown : ''))))); return box; });
  const act = make('div', { className: 'row' }), finish = () => { act.replaceChildren(...(changes.length ? [make('button', { type: 'button', className: 'main', onclick: () => apply(changes, state) }, runner(changes[0].field.el) ? 'Fill in and calculate' : 'Fill in')] : [])); head.hidden = !changes.length; miss(); };
  const head = make('h3', {}, 'Inputs to change'), left = make('p', { className: 'dim' }), miss = () => { const blank = list.filter(f => f.kind === 'number' && f.value === '' && !/optional|if known/i.test(f.label) && !changes.some(c => c.field === f)).map(f => f.label); left.textContent = blank.length && changes.length ? 'Still blank: ' + blank.slice(0, 6).join(', ') + '.' : ''; };
  const kept = same.length ? make('p', { className: 'dim' }, 'Already set: ' + same.map(c => c.field.label + ' ' + c.shown).join(', ') + '.') : null;
  say(found.length || questions.length ? 'Check these before anything changes.' : same.length ? 'The calculator already has that.' : list.length < 2 ? 'Choose what to work out on this page first, then ask again.' : unused.length ? 'I could not safely match: ' + unused.join(', ') + '.' : 'I could not match that to an input here. Name the input, such as "voltage 600 V".');
  more(head, rows, ...asks, kept, left, act, unused.length && (found.length || questions.length) ? make('p', { className: 'dim' }, 'Not used here: ' + unused.join(', ') + '.') : null, tools((!found.length && !questions.length && !same.length) || unused.length ? 'A better fit may be' : '')); finish();
}
async function apply(changes, state) {
  if (busy) return;
  const picked = changes.filter(c => c.box.checked && !c.note);
  if (!picked.length) { say('Tick at least one input.', true); return; }
  if (state !== engine.snapshot(context())) { say('Calculator inputs or results changed. Find the inputs again before applying.', true); more(report()); return; }
  busy = true; controls(true);
  const before = results().join('|'), first = picked[0].field.el, missed = [], applied = [];
  try {
    // Choices first: picking a method can redraw or limit the numeric inputs.
    for (const c of [...picked].sort((a, b) => (a.field.kind === 'number') - (b.field.kind === 'number'))) {
      if (fill(c)) applied.push(c); else missed.push(c.field.label);
      await wait(20);
    }
    say('Working…');
    const button = applied.length && !missed.length ? runner(first.isConnected ? first : fields()[0]?.el) : null;
    if (button) button.click();
    if (applied.length) for (let i = 0; i < 25; i++) { await wait(100); if (results().join('|') !== before) { await wait(120); break; } }
    const need = [...d.querySelectorAll('input:invalid,select:invalid')].filter(seen).map(label).filter(Boolean).slice(0, 5);
    say(missed.length ? 'Not changed: ' + missed.join(', ') + '. Review the inputs by hand before calculating.' : need.length ? 'Filled in. The calculator still needs: ' + need.join(', ') + '.' : button ? 'Filled in and requested the calculator’s own review.' : 'Filled in.', !!missed.length);
    more(report(), applied.length ? undo(applied, engine.snapshot(context())) : null);
  } finally { busy = false; controls(false); }
}
function controls(disabled) { for (const id of ['ask','go','explain']) $(id).disabled = disabled; }
function undo(picked, state) {
  return make('div', { className: 'row' }, make('button', { type: 'button', onclick: async () => {
    if (busy) return;
    if (state !== engine.snapshot(context())) { say('Calculator inputs or results changed after filling. Undo would overwrite newer work, so it was skipped.', true); more(report()); return; }
    busy = true; controls(true);
    try {
      const missed = [];
      for (const c of [...picked].sort((a,b) => (a.field.kind === 'number') - (b.field.kind === 'number'))) {
        if (!fill({ field: c.field, value: c.field.value })) missed.push(c.field.label);
        await wait(20);
      }
      const b = !missed.length && runner(picked[0].field.el.isConnected ? picked[0].field.el : fields()[0]?.el);
      if (b) b.click();
      say(missed.length ? 'Could not restore: ' + missed.join(', ') + '. Review the calculator.' : 'Restored the directly changed inputs. Check any dependent settings.', !!missed.length);
      more(report());
    } finally { busy = false; controls(false); }
  } }, 'Undo'));
}

/** Reviewed handoff: only the result projection from the real connected-loads
 * calculator, not parsed result text or a provider suggestion. One tab,
 * same origin, fixed destination, no workflow account record. */
function sourceHandoff(c) {
  if(c.route===engine.SERVICE_PANEL_HANDOFF.sourceRoute)return servicePanelSource(c);
  if(c.route===engine.CIRCUIT_HANDOFF.sourceRoute)return circuitSource(c);
  const h = engine.TRANSFORMER_HANDOFF;
  if (c.id!==h.sourceId || c.route!==h.sourceRoute || !available(h.targetRoute) ||
      !w.EWBAssistTools?.some(t=>t.id===h.targetId&&t.path===h.targetRoute)) return null;
  const snapshot = w.EWBTransformerLoadsReviewDraft?.();
  if (!engine.makeTransformerHandoff(snapshot)) return make('p',{className:'dim'},'Complete the connected loads and obtain a common transformer size before preparing a protection review.');
  return make('div',{className:'tools'},make('h3',{},'Continue this transformer study'),
    make('button',{type:'button',onclick:previewTransformerHandoff},'Review transformer protection',make('small',{},'Carry the recommended rating, voltages and phase to the existing protection worksheet.')));
}
const handoffSummary = (h, heading='Connected loads → transformer protection') => {
  const x=h.data;
  return make('div',{},make('h3',{},heading),
    make('ul',{className:'out'},
      make('li',{},'Recommended transformer: '+x.kva+' kVA'),
      make('li',{},'Primary: '+x.primaryV+' V'),make('li',{},'Secondary: '+x.secondaryV+' V'),
      make('li',{},'Phase: '+x.phases+'-phase'),
      make('li',{},'Required size with spare: '+Number(x.requiredKva.toFixed(3))+' kVA')),
    x.mixedDemand?make('p',{className:'bad'},'Source includes both finished service demand and equipment loads. Verify that nothing is counted twice.'):null,
    make('p',{className:'dim'},'Source: Transformer From Connected Loads; current calculation revision '+x.sourceRevision+'. Planning estimate only. Confirm the actual equipment, connections and adopted Code. This is not an approved nameplate or protection selection.'));
};
function previewTransformerHandoff() {
  if (busy) return;
  const cfg=engine.TRANSFORMER_HANDOFF, h=engine.makeTransformerHandoff(w.EWBTransformerLoadsReviewDraft?.());
  if (!h || context().route!==cfg.sourceRoute) {say('No current transformer estimate to hand off. Review the connected loads first.',true);more(report());return;}
  const token=++interaction, source=JSON.stringify(h.data);
  say('Review the four proposed inputs before opening the protection worksheet.');
  more(handoffSummary(h),make('p',{className:'dim'},'Only the four inputs above and numeric study provenance are stored temporarily in this tab. No load names or records are transferred. The destination will ask again before filling anything.'),
    make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
      if (busy || token!==interaction) return;
      const latest=engine.makeTransformerHandoff(w.EWBTransformerLoadsReviewDraft?.());
      if (!latest || JSON.stringify(latest.data)!==source) {say('Connected loads changed. Review the new result before continuing.',true);more(report());return;}
      try {
        w.sessionStorage.removeItem(cfg.key);
        const value=JSON.stringify(latest);w.sessionStorage.setItem(cfg.key,value);
        if(w.sessionStorage.getItem(cfg.key)!==value)throw Error('Session storage did not retain the draft');
      } catch(e) {say('This app cannot carry a draft between pages. Enter the four values manually in the protection worksheet.',true);return;}
      go(cfg.targetRoute);
    }},'Open transformer protection'),make('button',{type:'button',onclick:()=>{++interaction;say();more(report());}},'Back')));
}
/** Claim a draft once on the exact destination. Opening the destination
 * never changes an input. A failed/expired/unrecognized draft is ignored. */
function receiveTransformerHandoff() {
  if (HERE+w.location.search+w.location.hash!=='/guided-calculators.html?tool=xfmr') return false;
  let raw;
  try { raw=w.sessionStorage.getItem('ewb.assist.transformer-handoff.v1');if(!raw)return false;
    w.sessionStorage.removeItem('ewb.assist.transformer-handoff.v1');
  } catch(e){return false;}
  if(raw.length>2048)return false;
  let draft;try{draft=JSON.parse(raw);}catch(e){return false;}
  const token=++interaction;
  ready().then(()=>{
    if(token!==interaction||!engine.validTransformerHandoff(draft,context().route)||!w.EWBTransformerHandoff)return;
    // The panel opens with a second explicit review, independently of the optional model-status request.
    show(true);offerTransformerHandoff(draft);
  }).catch(()=>{});
  return true;
}
function offerTransformerHandoff(draft) {
  const adapter=w.EWBTransformerHandoff, before=adapter.capture(), token=++interaction;
  say('A reviewed planning estimate is available. No inputs have been changed.');
  more(handoffSummary(draft),make('p',{className:'dim'},'Use these four proposed values only if this is the intended transformer. Existing bank arrangement, impedance and conductor/protection study factors will be cleared. The worksheet requires separate review and calculation.'),
    make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
      if(busy||token!==interaction)return;
      if(!engine.validTransformerHandoff(draft,context().route)||JSON.stringify(before)!==JSON.stringify(adapter.capture())) {
        say('The draft expired or the destination changed. No inputs were replaced. Start from the connected-loads result again.',true);more(report());return;
      }
      if(!adapter.apply(draft.data)){say('The transformer worksheet rejected these inputs. Nothing was approved.',true);more(report());return;}
      const after=adapter.capture();
      say('Copied the four planning inputs. Protection factors, impedance and bank arrangement need your review. No calculation was requested.');
      more(make('h3',{},'Review required before calculation'),make('p',{},'Enter the actual transformer settings in the worksheet and confirm review before calculating. The proposed rating is not a selected device.'),
        make('div',{className:'row'},make('button',{type:'button',onclick:()=>show(false)},'Back to worksheet'),
          make('button',{type:'button',onclick:()=>{
            if(busy)return;
            if(!adapter.restore(before,after)){say('Inputs or results changed after the handoff. Undo would overwrite newer work, so it was skipped.',true);more(report());return;}
            say('Restored previous input values. The result and confirmation remain invalidated; review and calculate again.');more(report());
          }},'Undo handoff')),handoffSummary(draft));
    }},'Use four inputs'),make('button',{type:'button',onclick:()=>{++interaction;say('Handoff discarded; no inputs changed.');more(report());}},'Discard')));
}

/** An optional follow-on for the exact primary or secondary winding circuit.
 * Source voltage/phase are entered worksheet values, not a recalculation or
 * nameplate certification. The user supplies actual A and measured metres. */
const sideName=side=>side==='primary'?'Primary':'Secondary';
function circuitSource(c) {
  const cfg=engine.CIRCUIT_HANDOFF,adapter=w.EWBTransformerHandoff;
  if(c.id!==cfg.sourceId||!adapter||!available(cfg.targetRoute)||
    !w.EWBAssistTools?.some(t=>t.id===cfg.targetId&&t.path===cfg.targetRoute))return null;
  const before=adapter.capture();
  const options=['primary','secondary'].map(side=>({side,basis:engine.transformerCircuitBasis(before.values,side)}));
  return make('div',{className:'tools'},make('h3',{},'Continue to circuit sizing'),
    ...options.map(({side,basis})=>basis?make('button',{type:'button',onclick:()=>previewCircuitHandoff(side)},
      'Review '+side+' circuit',make('small',{},basis.voltage+' V · '+basis.phases+'-phase · enter actual load and length')):
      make('p',{className:'dim'},sideName(side)+': enter a supported voltage (up to 1,000 V) and phase to use this circuit worksheet.')),
    make('p',{className:'dim'},'For the winding circuit only, not a different-voltage branch. General circuit arithmetic does not replace transformer-specific protection or conductor rules.'));
}
function circuitSummary(data) {
  return make('div',{},make('h3',{},sideName(data.side)+' transformer circuit → circuit sizing'),
    make('ul',{className:'out'},make('li',{},'Entered winding voltage: '+data.voltage+' V'),
      make('li',{},'System: '+(data.phases===3?'3-phase balanced':'1-phase two-wire')),
      make('li',{},'Actual load entered: '+data.load+' A'),
      make('li',{},'Measured one-way run entered: '+data.lengthM+' m')),
    make('p',{className:'dim'},'Planning inputs only. No transformer FLA, breaker, conductor, impedance, factor or approval is transferred.'));
}
function previewCircuitHandoff(side) {
  if(busy)return;
  const cfg=engine.CIRCUIT_HANDOFF, adapter=w.EWBTransformerHandoff, before=adapter?.capture();
  const basis=engine.transformerCircuitBasis(before?.values,side);
  if(!basis||context().route!==cfg.sourceRoute){say('Review the selected winding voltage and phase first.',true);more(report());return;}
  const token=++interaction;
  const load=make('input',{id:'handoff-load',className:'handoff-entry',type:'number',min:'0.000001',max:'10000',step:'any',required:true,inputMode:'decimal'});
  const length=make('input',{id:'handoff-length',className:'handoff-entry',type:'number',min:'0.000001',max:'10000',step:'any',required:true,inputMode:'decimal'});
  say('Enter the actual circuit load and measured run. No values are assumed from transformer kVA.');
  more(make('h3',{},sideName(side)+' circuit · '+basis.voltage+' V · '+basis.phases+'-phase'),
    make('p',{className:'dim'},'Verify the actual operating voltage and system (balanced 3-phase or 2-wire 1-phase). Use the applicable transformer rules separately.'),
    make('label',{htmlFor:load.id},'Actual circuit load (A)'),load,make('label',{htmlFor:length.id},'Measured one-way run (m)'),length,
    make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
      if(busy||token!==interaction)return;
      if(JSON.stringify(adapter.capture())!==JSON.stringify(before)){say('Transformer worksheet changed. Review the new winding inputs first.',true);more(report());return;}
      const draft=engine.makeCircuitHandoff({...basis,load:Number(load.value),lengthM:Number(length.value)});
      if(!load.checkValidity()||!length.checkValidity()||!draft){say('Enter a positive actual load and measured one-way length in metres (up to six decimal places); both are required.',true);return;}
      // Review the exact values before transferring. Editing the form is
      // possible before this step; the second page accepts them separately.
      const approvedData=JSON.stringify(draft.data), reviewToken=++interaction;
      say('Review the four proposed inputs before opening the circuit worksheet.');
      more(circuitSummary(draft.data),make('div',{className:'row'},
        make('button',{type:'button',className:'main',onclick:()=>{
          if(busy||reviewToken!==interaction)return;
          if(JSON.stringify(adapter.capture())!==JSON.stringify(before)){say('Transformer worksheet changed. Review again before continuing.',true);more(report());return;}
          const latest=engine.makeCircuitHandoff(JSON.parse(approvedData));
          if(!latest||context().route!==cfg.sourceRoute)return;
          try{
            w.sessionStorage.removeItem(cfg.key);const raw=JSON.stringify(latest);w.sessionStorage.setItem(cfg.key,raw);
            if(w.sessionStorage.getItem(cfg.key)!==raw)throw Error('Draft not retained');
          }catch(e){say('This app cannot carry a draft between pages. Enter the four reviewed values manually.',true);return;}
          go(cfg.targetRoute);
        }},'Open circuit sizing'),
        make('button',{type:'button',onclick:()=>previewCircuitHandoff(side)},'Edit inputs')));
    }},'Review circuit inputs'),make('button',{type:'button',onclick:()=>{++interaction;say();more(report());}},'Back')));
}
function receiveCircuitHandoff() {
  if(HERE+w.location.search+w.location.hash!=='/circuit-sizing.html')return false;
  let raw;try{
    raw=w.sessionStorage.getItem('ewb.assist.circuit-handoff.v1');if(!raw)return false;
    w.sessionStorage.removeItem('ewb.assist.circuit-handoff.v1');
  }catch(e){return false;}
  if(raw.length>2048)return false;
  let draft;try{draft=JSON.parse(raw);}catch(e){return false;}
  const token=++interaction;
  ready().then(()=>{
    if(token!==interaction||!engine.validCircuitHandoff(draft,context().route)||!w.EWBCircuitHandoff)return;
    show(true);offerCircuitHandoff(draft);
  }).catch(()=>{});
  return true;
}
function offerCircuitHandoff(draft) {
  const adapter=w.EWBCircuitHandoff,before=adapter.capture(),token=++interaction;
  say('A reviewed circuit draft is available. No inputs have been changed.');
  more(circuitSummary(draft.data),make('p',{className:'dim'},'Accept only if this describes the intended circuit. Existing conductor, sizing, correction, voltage-drop and protective-device values will be cleared. Review remaining settings before calculating.'),
    make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
      if(busy||token!==interaction)return;
      if(!engine.validCircuitHandoff(draft,context().route)||JSON.stringify(before)!==JSON.stringify(adapter.capture())){
        say('The draft expired or the destination changed. No inputs were replaced. Start from the transformer worksheet again.',true);more(report());return;}
      if(!adapter.apply(draft.data)){say('The circuit worksheet rejected this draft. Nothing was approved.',true);more(report());return;}
      const after=adapter.capture();
      say('Copied four planning inputs only. Review the remaining settings; no calculation was requested.');
      more(make('h3',{},'Complete the circuit worksheet'),make('p',{},'Choose actual conductor material, installation conditions, protective device and voltage-drop target. Check transformer-specific rules separately.'),
        make('div',{className:'row'},make('button',{type:'button',onclick:()=>show(false)},'Back to worksheet'),
          make('button',{type:'button',onclick:()=>{
            if(busy)return;
            if(!adapter.restore(before,after)){say('Inputs or results changed after the handoff. Undo would overwrite newer work, so it was skipped.',true);more(report());return;}
            say('Restored previous inputs. Review and calculate again; prior results and confirmation remain invalidated.');more(report());
          }},'Undo circuit handoff')),circuitSummary(draft.data));
    }},'Use four circuit inputs'),make('button',{type:'button',onclick:()=>{++interaction;say('Handoff discarded; no inputs changed.');more(report());}},'Discard')));
}

/** Service demand -> existing independent dwelling-demand comparison.
 * No service/branch ratings are auto-selected; the panel is a split-phase
 * model, unlike the general service calculator's other occupancies. */
function servicePanelSource(c) {
 const cfg=engine.SERVICE_PANEL_HANDOFF;
 if(c.id!==cfg.sourceId||!available(cfg.targetRoute)||!w.EWBAssistTools?.some(t=>t.id===cfg.targetId&&t.path===cfg.targetRoute))return null;
 const snapshot=w.EWBServiceDemandReviewDraft?.();
 if(!engine.makeServicePanelHandoff(snapshot))return make('p',{className:'dim'},'A current 240 V residential service calculation is required for the split-phase panel comparison. Other occupancies and voltages use different worksheets.');
 return make('div',{className:'tools'},make('h3',{},'Continue this dwelling service study'),
  make('button',{type:'button',onclick:previewServicePanelHandoff},'Review panel demand comparison',
    make('small',{},'Compare the calculated dwelling demand with independently entered main and bus ratings.')));
}
function servicePanelSummary(data) {
 return make('div',{},make('h3',{},'Dwelling service → panel demand comparison'),
   make('ul',{className:'out'},make('li',{},'Calculated dwelling demand: '+data.demandVA/1000+' kVA'),
     make('li',{},'Worksheet service current: '+data.serviceCurrentA+' A at 240 V, single-phase'),
     make('li',{},'Worksheet service-size suggestion: '+data.worksheetServiceA+' A (unverified)')),
   make('p',{className:'dim'},'Source calculation revision '+data.sourceRevision+'. Planning only: not an approved main breaker, bus rating, feeder ampacity or measured leg current.'));
}
function previewServicePanelHandoff() {
 if(busy)return;
 const cfg=engine.SERVICE_PANEL_HANDOFF,draft=engine.makeServicePanelHandoff(w.EWBServiceDemandReviewDraft?.());
 if(!draft||context().route!==cfg.sourceRoute){say('Calculate the current 240 V dwelling demand first.',true);more(report());return;}
 const source=JSON.stringify(draft.data),token=++interaction;
 const confirmed=make('input',{type:'checkbox'});
 say('Review the calculated demand and confirm the applicable panel system.');
 more(servicePanelSummary(draft.data),make('label',{className:'pick'},confirmed,make('span',{},'This is the same single dwelling with a 120/240 V split-phase panel.')),
   make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
     if(busy||token!==interaction)return;
     if(!confirmed.checked){say('Confirm the same dwelling and 120/240 V split-phase panel first.',true);return;}
     const latest=engine.makeServicePanelHandoff(w.EWBServiceDemandReviewDraft?.());
     if(!latest||JSON.stringify(latest.data)!==source){say('Service demand changed. Recalculate and review before continuing.',true);more(report());return;}
     try{w.sessionStorage.removeItem(cfg.key);const raw=JSON.stringify(latest);w.sessionStorage.setItem(cfg.key,raw);
       if(w.sessionStorage.getItem(cfg.key)!==raw)throw Error('Draft not retained');
     }catch(e){say('This app cannot transfer the draft. Enter the calculated demand manually in the panel comparison.',true);return;}
     go(cfg.targetRoute);
   }},'Open panel comparison'),make('button',{type:'button',onclick:()=>{++interaction;say();more(report());}},'Back')));
}
function receiveServicePanelHandoff() {
 if(HERE+w.location.search+w.location.hash!=='/panel-load-balancing.html')return false;
 let raw;try{raw=w.sessionStorage.getItem('ewb.assist.service-panel-handoff.v1');if(!raw)return false;
   w.sessionStorage.removeItem('ewb.assist.service-panel-handoff.v1');
 }catch(e){return false;}
 if(raw.length>2048)return false;
 let draft;try{draft=JSON.parse(raw);}catch(e){return false;}
 const token=++interaction;
 ready().then(()=>{
   if(token!==interaction||!engine.validServicePanelHandoff(draft,context().route)||!w.EWBPanelDemandHandoff)return;
   show(true);offerServicePanelHandoff(draft);
 }).catch(()=>{});
 return true;
}
function offerServicePanelHandoff(draft) {
 const adapter=w.EWBPanelDemandHandoff,before=adapter.capture(),token=++interaction;
 say('A reviewed dwelling demand is available. No panel inputs have been changed.');
 more(servicePanelSummary(draft.data),
   make('p',{className:'dim'},'Current panel entries: main '+(before.values.main||'blank')+' A, bus '+(before.values.panel||'blank')+' A. These may be defaults. Verify actual ratings; this transfer will not change them or add circuits.'),
   make('p',{},'Only the independent calculated dwelling demand field will be replaced (currently '+(before.values.codeKva||'blank')+' kVA).'),
   make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
     if(busy||token!==interaction)return;
     if(!engine.validServicePanelHandoff(draft,context().route)||JSON.stringify(before)!==JSON.stringify(adapter.capture())){
       say('The draft expired or the destination changed. No inputs were replaced. Start from the service calculation again.',true);more(report());return;}
     if(!adapter.apply(draft.data)){say('The panel worksheet rejected this draft. Review its inputs first.',true);more(report());return;}
     const after=adapter.capture();
     say('Copied calculated demand only. Main, bus, other limits and circuits are unchanged.');
     more(make('h3',{},'Review actual panel and feeder'),
       make('p',{},'Panel settings and the demand comparison are now open. Compare the calculated demand with the entered equipment limits; verify the ratings, applicable service/feeder rules, conductor ampacity, measured run and voltage drop separately.'),
       make('div',{className:'row'},make('button',{type:'button',onclick:()=>show(false)},'Back to panel'),
        make('button',{type:'button',onclick:()=>{
          if(busy)return;
          if(!adapter.restore(before,after)){say('Inputs or results changed after the handoff. Undo would overwrite newer work, so it was skipped.',true);more(report());return;}
          say('Restored the previous independent demand value. Panel entries are unchanged.');more(report());
        }},'Undo demand handoff')),
       servicePanelSummary(draft.data),
       available('/circuit-sizing.html')?make('div',{className:'tools'},make('button',{type:'button',onclick:()=>go('/circuit-sizing.html')},
        'Review feeder arithmetic separately',make('small',{},'No values carried. Confirm the correct service/feeder rule, load basis and length before sizing.'))):null);
   }},'Use calculated demand'),make('button',{type:'button',onclick:()=>{++interaction;say('Handoff discarded; no inputs changed.');more(report());}},'Discard')));
}

/** Keep guided transfer actions distinct from links that only navigate. */
function relatedTools(c,r) {
  const next=r.next.filter(t=>available(t.path));
  return next.length?make('div',{className:'tools'},make('h3',{},'Other next calculations'),
    ...next.map(t=>make('button',{type:'button',onclick:()=>go(t.path)},t.name,make('small',{},t.why))),
    make('p',{className:'dim'},'These open a separate calculator. No values are carried by these links.')):null;
}
function nextReport() {
  const c=context(),r=engine.reviewContext(c,w.EWBAssistTools||[]),handoff=sourceHandoff(c),linked=relatedTools(c,r);
  return [make('h3',{},'Recommended next calculation'),handoff,linked,
    !handoff&&!linked?make('p',{},'No reviewed calculation chain is defined for this tool. Choose a related tool or review the current result.'):null,
    !handoff&&!linked?tools(''):null];
}
function codeReport() {
  const c=context(),x=engine.workflowExtras(c,w.EWBAssistTools||[]);
  return [make('h3',{},'CEC 2024 · verify your result'),
    make('p',{className:'dim'},'Lookup starting points only. Check the actual CSA C22.1:24 text, local amendments, exceptions, tables and equipment markings. A listed rule is not a finding of compliance.'),
    x.refs.length?make('ul',{className:'out'},...x.refs.map(t=>make('li',{},t))):make('p',{},'No specific rule mapping is established for this tool yet. Use the Code index or reference navigator.'),
    make('p',{className:'dim'},'Rule and section pointers come from the Workbench catalogue and calculator verification register; some calculation families remain unverified.'),
    x.reference&&available(x.reference)?make('div',{className:'tools'},make('button',{type:'button',onclick:()=>go(x.reference)},'Open electrical Code reference')):null];
}
function previewDrawingTransformer() {
  if(busy)return;
  const cfg=engine.ONE_LINE_TRANSFORMER_HANDOFF,draft=engine.makeOneLineTransformerHandoff(w.EWBTransformerLoadsReviewDraft?.());
  if(!draft||context().route!==cfg.sourceRoute){say('Review the current connected-loads estimate before continuing.',true);more(drawingReport());return;}
  const token=++interaction,source=JSON.stringify(draft.data);
  say('Review the four planning values before opening the single-line drawing.');
  more(handoffSummary(draft,'Connected loads → single-line drawing'),
    make('p',{className:'dim'},'The drawing will ask you to confirm its name and add an unconnected transformer. No breaker, wire, winding connection or impedance is assigned by this transfer.'),
    make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
      if(busy||token!==interaction)return;
      const latest=engine.makeOneLineTransformerHandoff(w.EWBTransformerLoadsReviewDraft?.());
      if(!latest||context().route!==cfg.sourceRoute||JSON.stringify(latest.data)!==source){
        say('Connected loads changed. Review the current estimate again.',true);more(drawingReport());return;
      }
      try{w.sessionStorage.removeItem(cfg.key);const raw=JSON.stringify(latest);w.sessionStorage.setItem(cfg.key,raw);
        if(w.sessionStorage.getItem(cfg.key)!==raw)throw Error('Draft not retained');
      }catch(e){say('This app cannot transfer the draft. Open the drawing and enter the reviewed values manually.',true);return;}
      go(cfg.targetRoute);
    }},'Open drawing with reviewed draft'),make('button',{type:'button',onclick:()=>{++interaction;say();more(drawingReport());}},'Back')));
}
function drawingReport() {
  const c=context(),x=engine.workflowExtras(c,w.EWBAssistTools||[]);
  if(!x.drawing||!available(x.drawing.path))return [make('p',{},'No specific drawing recommendation is available for this tool.')];
  const cfg=engine.ONE_LINE_TRANSFORMER_HANDOFF;
  const eligible=c.route===cfg.sourceRoute&&engine.makeOneLineTransformerHandoff(w.EWBTransformerLoadsReviewDraft?.());
  return [make('h3',{},'Suggested single-line drawing entries'),make('p',{className:'dim'},'Verify these values against the actual job before adding them to your drawing.'),
    make('ul',{className:'out'},...x.drawing.items.map(t=>make('li',{},t))),
    eligible?make('div',{className:'tools'},make('button',{type:'button',onclick:previewDrawingTransformer},'Review transformer for drawing',
      make('small',{},'Carry the current planning kVA, winding voltages and phase. Keep it unconnected until you review its equipment and supply.'))):null,
    c.route===cfg.sourceRoute&&!eligible?make('p',{className:'dim'},'A current valid connected-loads estimate is needed to prepare a drawing draft.'):null,
    make('p',{className:'dim'},'Opening the drawing alone does not insert equipment, copy values or change a saved project.'),
    make('div',{className:'tools'},make('button',{type:'button',onclick:()=>go(x.drawing.path)},'Open one-line drawing'))];
}

/** Review what the calculator has, not what the Code requires. Never declares a pass. */
function report() {
  const c = context(), r = engine.reviewContext(c, w.EWBAssistTools || []);
  const bullet = items => make('ul', { className: 'out' }, ...items.map(s => make('li', {}, s)));
  const first = c.results.filter((s,i) => i < 5 || c.warnings.includes(s)), rest = c.results.filter(s => !first.includes(s));
  const resultRows = items => make('ul', { className: 'out' }, ...items.map(s => make('li', { className: c.warnings.includes(s) ? 'bad' : '' }, s)));
  const out = c.results.length ? make('div', {}, resultRows(first),
    rest.length ? make('details', {}, make('summary', {}, 'Show remaining results (' + rest.length + ')'), resultRows(rest)) : null)
    : make('p', {}, 'No result shown yet. Complete the inputs, then use the calculator.');
  const issues = [
    r.invalid.length ? make('p', { className: 'bad' }, 'Invalid or outside input limits: ' + r.invalid.join(', ') + '.') : null,
    r.missing.length ? make('p', { className: 'dim' }, 'Blank or unselected inputs to review: ' + r.missing.join(', ') + '.') : null,
    !c.fields.length ? make('p', { className: 'dim' }, 'No editable calculator inputs found. Choose the task first, then review again.') : !r.invalid.length && !r.missing.length ? make('p', { className: 'dim' }, 'No obvious blank or invalid visible inputs. Defaults and hidden settings may still need review.') : null
  ];
  const linked = relatedTools(c,r);
  const button = make('button', { type: 'button', onclick: () => preview() }, chat ? 'Ask ChatGPT to explain' : 'Copy for ChatGPT');
  return [sourceHandoff(c), make('h3', {}, 'Input review'), ...issues, make('h3', {}, 'What this calculator reported'), out,
    make('p', { className: 'dim' }, 'These are the page’s displayed results, not an independent recalculation or verified Code review. Calculate again after changing inputs.'),
    make('h3', {}, 'What to check next'), bullet(r.checks), linked,
    make('div', { className: 'row' }, button),
    make('p', { className: 'dim' }, 'Preview the exact text before copying or sending. Remove confidential job details from your question first.'), linked ? null : tools('')];
}
const question = () => $('ask').value.trim() || 'Explain this result in plain words for an electrician, and what to check next.';
const shareable = c => ({ ...c, fields: c.fields.filter(f => !PRIVATE.test(f.group || '') &&
    !(f.kind === 'choice' && PRIVATE.test(f.options.find(o => String(o.value) === String(f.value))?.text || ''))),
    results: c.results.filter(s => !PRIVATE.test(s)) });
function preview() {
  if (busy) return;
  const c = context(), q = question(), state = engine.snapshot(c), message = engine.describe(shareable(c), q), remote = chat;
  const token = ++interaction;
  const action = make('button', { type: 'button', className: 'main', onclick: () => send(action, {state, q, message, remote, token}) }, remote ? 'Send to ChatGPT' : 'Copy text');
  say('Review exactly what will leave this panel. Nothing has been sent or copied.');
  more(make('p', { className: 'dim' }, remote ? 'Uses your connected ChatGPT account. Only send if you are allowed to share every detail below.' : 'This copies text to your clipboard. Nothing is uploaded by Workbench.'),
    make('pre', {}, message), make('div', { className: 'row' }, action, make('button', {type:'button', onclick:()=>{++interaction;say();more(report());}}, 'Back')));
}
async function send(button, draft) {
  if (busy || button.disabled) return; if (draft.token !== interaction) { say('The preview expired. Review it again before sharing.', true); more(report()); return; }
  if (draft.state !== engine.snapshot(context()) || draft.q !== question()) {
    say('The calculator or question changed. Review the new text before sharing.', true); more(report()); return;
  }
  button.disabled = true;
  if (!draft.remote) {
    let ok = false;
    try { await w.navigator.clipboard.writeText(draft.message); ok = true; } catch (e) { const t = make('textarea', { value: draft.message }); ui.append(t); t.select(); try { ok = d.execCommand('copy'); } catch (x) { ok = false; } t.remove(); }
    if (draft.token !== interaction) return;
    if (ok) say('Copied. Paste it into ChatGPT or another assistant.'); else say('Copy the text below manually.');
    button.disabled = false; return;
  }
  say('ChatGPT is reading the confirmed text…');
  try {
    const call = async (path, body) => { const r = await w.fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.detail || j.message || 'ChatGPT did not answer. Try again.'); return j; };
    const model = (await call('/api/chatgpt/models')).models?.[0]?.slug;
    if (!model) throw Error('ChatGPT offered no model for this account.');
    if (draft.token !== interaction) return;
    if (draft.state !== engine.snapshot(context()) || draft.q !== question()) {
      say('The calculator or question changed. Review the new text before sharing.', true); more(report()); return;
    }
    const answer = String((await call('/api/chatgpt/respond', { model, messages: [{ role: 'user', text: draft.message }] })).text || '');
    if (draft.token !== interaction) return;
    const c = context(), body = make('pre', {}, answer.replace(/^\W*SET:.*$/gim, '').trim());
    if (draft.state !== engine.snapshot(c) || draft.q !== question()) {
      say('The calculator changed while ChatGPT was answering. This reply is for the earlier inputs; no suggestions can be applied.', true);
      more(body, report()); return;
    }
    const found = engine.suggested(answer, c.fields);
    if (found.length) offer(found, [], [], c.fields, [], engine.snapshot(c)); else more(report());
    say('ChatGPT can be wrong. Review any proposed input and use the calculator’s own results.'); $('more').prepend(body);
  } catch (e) { if (draft.token === interaction) say(e.message, true); } finally { button.disabled = false; }
}
/** Presses a real link, which every app already sends to the right page. */
function go(path) { const a = make('a', { href: path, hidden: true }); d.body.append(a); a.click(); a.remove(); }
/** Other tools for these words. The words are kept on this device for a few minutes so the next page can read them. */
const available = path => { const here = HERE + w.location.search + w.location.hash, held = Array.isArray(w.EWBPages) ? w.EWBPages : null; return path !== here && (!held || held.includes(path.split(/[?#]/)[0])); };
function tools(heading) {
  const here = engineTool(), list = engine.findTools(heading ? asked : title(), w.EWBAssistTools || [], here?.id).filter(t => t.path.split(/[?#]/)[0] !== HERE && available(t.path)).slice(0, 3); if (!list.length) return null;
  return make('div', { className: 'tools' }, make('h3', {}, heading || 'Related tools'), ...list.map(t => make('button', { type: 'button', onclick: () => { try { if (asked) w.localStorage.setItem(KEEP, JSON.stringify({ text: asked, path: t.path.split(/[?#]/)[0], expires: Date.now() + MINUTES * 60000 })); } catch (e) { /* The tool still opens. */ } go(t.path); } }, t.name, make('small', {}, t.description))));
}
w.EWBAssistPage = { context, open: () => show(true) };
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount); else mount();
})(window);
