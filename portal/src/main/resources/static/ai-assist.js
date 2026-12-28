/*
 * AI Assist: the same helper inside every calculator. Load it with one tag: <script src="/ai-assist.js" defer></script>
 *
 * It reads the labels, inputs, warnings and results that are on the page, so a new calculator needs no code here: label the inputs, and put
 * results in an <output>, or an element whose id or class says "result", "answer" or "summary". ai-assist.test.cjs lists pages without it.
 *
 * It works on the device, offline, and sends nothing. It proposes inputs from the person's own words, waits for them to agree, fills the
 * page's real inputs and presses its real button. It never works out a result. ai-assist-engine.js holds the language part.
 * calculation-flag.js sends a questionable result to the developers. AI Assist only writes the reasoning: the person reads it and sends it.
 * A live model is used only when the person presses for it: Internal is the device's own model, External is their own ChatGPT account.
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
  // Words on buttons, such as a view switch, are not results.
  const controls = new Set(top.flatMap(e => [...e.querySelectorAll('button')].map(text)));
  for (const e of top) for (const line of String(e.innerText || '').split('\n').map(s => s.replace(/\s+/g, ' ').trim())) if (line.length > 1 && !controls.has(line) && !out.includes(line)) out.push(line.slice(0, 240)); return out.slice(0, 40);
}
const title = () => { const h = [...d.querySelectorAll('main h1,h1,main h2,h2')].find(e => seen(e) && text(e)); return (text(h) || d.title.split(/[·|–—]/)[0]).trim().slice(0, 90); };
/** What this calculator is and holds right now. */
const context = () => ({ id: (engineTool() || {}).id || HERE.replace(/^\/|\.html$/g, ''), name: (engineTool() || {}).name || title(), path: HERE, route: HERE + w.location.search + w.location.hash, fields: fields(), results: results(), warnings: results().filter(s => /warn|check|verify|exceed|not permitted|too (?:small|high|low)|outside|review/i.test(s)) });
const engineTool = () => { const here = HERE + w.location.search, route = here + w.location.hash, tools = w.EWBAssistTools || []; return tools.find(t => t.path === route) || tools.find(t => t.path === here) || (tools.filter(t => t.path.split(/[?#]/)[0] === HERE).length === 1 ? tools.find(t => t.path.split(/[?#]/)[0] === HERE) : null); };

// ---- filling the page ---------------------------------------------------------------------------------------------------------
function fill(c) {
  if (c.field.direct) return put(c.field.el, c.value);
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
#shell{background:var(--b);border:1px solid var(--l);border-radius:12px;overflow:hidden}#expand{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;border-radius:0;background:var(--s);padding:12px 16px}#expand small{font-weight:400;color:var(--m);flex:1}#expand span:last-child{font-size:20px;color:var(--a)}#expand.odd small{color:var(--w);font-weight:650}#flag{display:block;width:100%;border:0;border-top:1px solid var(--l);border-radius:0;background:var(--b);color:var(--a);text-align:left;padding:8px 16px;font-size:14px}#panel{position:static;width:100%;display:flex;flex-direction:column;background:var(--b);border-top:1px solid var(--l)}
header{display:flex;align-items:center;gap:10px;padding:10px 10px 10px 16px;border-bottom:1px solid var(--l)}h2{font-size:17px;margin:0;flex:1}h2 small{display:block;font-weight:500;font-size:13px;color:var(--m)}h3{font-size:15px;margin:18px 0 6px}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:650}#body{padding:14px 16px 20px;min-width:0}#actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 14px}#actions button{text-align:left;overflow-wrap:anywhere}#actions button:first-child{background:var(--a);color:var(--o);border-color:var(--a)}
.handoff-entry{display:block;width:100%;min-height:44px;padding:8px 10px;font:inherit;color:inherit;border:1px solid var(--l);border-radius:10px;background:var(--b);margin:4px 0 10px}textarea{display:block;width:100%;min-height:76px;padding:10px;border:1px solid var(--l);border-radius:10px;background:var(--b);font-size:16px;resize:vertical}label.big{font-weight:650;display:block;margin-bottom:6px}#which{border:1px solid var(--l);border-radius:10px;margin:14px 0 0;padding:6px 12px 10px;min-width:0}#which legend{font-weight:650;padding:0 4px}.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.two label{display:flex;gap:8px;align-items:flex-start;min-height:44px;padding:8px;border:1px solid var(--l);border-radius:8px;cursor:pointer}.two input{width:20px;height:20px;min-height:0;flex:none;margin:2px 0 0;accent-color:var(--a)}.two small{display:block;color:var(--m)}#aistate{margin:8px 0 0}#aido:empty{display:none}#askbox{border-top:1px solid var(--l);margin-top:14px;padding-top:12px}#say:empty+#more:empty+#askbox{border-top:0;margin-top:0;padding-top:0}.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}p{margin:8px 0}.dim{color:var(--m);font-size:14px}.bad{color:var(--w);font-weight:650}
button:disabled{opacity:.6;cursor:not-allowed}ul{list-style:none;margin:0;padding:0}.pick{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--l);min-height:44px}.pick input{width:22px;height:22px;margin:1px 0 0;accent-color:var(--a);flex:none}.pick b{display:block}.pick span{flex:1;overflow-wrap:anywhere}.out li{padding:5px 0;border-bottom:1px solid var(--l);overflow-wrap:anywhere}.tools button{display:block;width:100%;text-align:left;margin-top:8px}.flow{border:1px solid var(--l);border-radius:10px;padding:0 12px;margin:0 0 10px}.flow ol{list-style:none;margin:0;padding:0}.flow li{margin:0 0 6px}.flow li button{width:100%;text-align:left;font-weight:500}.flow li span{display:block;padding:8px 0;font-weight:650}.tools small{display:block;font-weight:400;color:var(--m)}pre{white-space:pre-wrap;font:inherit;background:var(--s);padding:12px;border-radius:10px;overflow-wrap:anywhere;margin:8px 0}
@media(max-width:480px){#expand{flex-wrap:wrap;gap:4px 8px;padding:10px 12px}#expand small{min-width:100px;font-size:12px}#body{padding:12px}#actions button{padding:8px;font-size:14px}header{padding-left:12px}}@media print{:host{display:none!important}}`;
const make = (tag, set = {}, ...kids) => { const e = d.createElement(tag); for (const [k, v] of Object.entries(set)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; }, $ = id => ui.getElementById(id);
function paint() { let t = w.EWBTheme?.current?.() || d.documentElement.dataset.ewbTheme; if (!t) try { t = w.localStorage.getItem('ewb.theme.v1'); } catch (e) { t = ''; } const c = THEMES[t] || THEMES.daylight; for (const h of [host, ...d.querySelectorAll('.ewb-assist-spot')]) ['b', 't', 'm', 'l', 's', 'a', 'o', 'w'].forEach((k, i) => h.style.setProperty('--' + k, c[i])); }
function mount() {
  host = make('div', { id: 'ewb-assist', className: 'no-print' }); ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = `<style>${CSS}</style><div id="shell"><button id="expand" type="button" aria-controls="panel" aria-expanded="false"><strong>AI Assist</strong><small>Next steps · Code · Review</small><span id="indicator" aria-hidden="true">+</span></button><button id="flag" type="button">Report a questionable result</button><section id="panel" role="region" aria-label="AI Assist actions" hidden><header><h2><span id="where"></span></h2><button id="shut" type="button">Close</button></header><div id="body"><div id="actions"><button id="next" type="button">Next calculation</button><button id="explain" type="button">Review inputs &amp; results</button><button id="code" type="button">CEC 2024 references</button><button id="drawing" type="button" hidden>Single-line drawing</button><button id="project" type="button" hidden>Save to a project</button></div><div id="say" role="status"></div><div id="more"></div><div id="askbox"><label class="big" for="ask">Describe the job, or ask a question</label><textarea id="ask" maxlength="600" placeholder="e.g. 40 A load, 600 V three-phase, 150 ft away, aluminum"></textarea><div class="row"><button id="go" type="button" class="main">Find the inputs</button><button id="askai" type="button" hidden></button></div><fieldset id="which"><legend>AI to use</legend><div class="two"><label><input type="radio" name="ai" value="internal"><span><b>Internal</b><small>Stays on this device</small></span></label><label><input type="radio" name="ai" value="external"><span><b>External</b><small>ChatGPT or another AI</small></span></label></div><p id="aistate" class="dim"></p><div class="row" id="aido"></div></fieldset></div></div></section></div>`;
  const main=d.querySelector('main'), layout=main&&w.getComputedStyle(main);
  if(main&&!(layout.display.includes('flex')&&layout.flexDirection.startsWith('row')))main.append(host);
  else if(main)main.after(host);else d.body.append(host);
  place(); paint(); w.addEventListener('ewb-theme-change', paint);
  openers.forEach(b => { b.onclick = () => { lastFocus = b; show(true); }; });
  $('expand').onclick=()=>{lastFocus=$('expand');show($('panel').hidden);};
  $('flag').onclick=()=>flag(oddities());
  $('shut').onclick = () => show(false); $('go').onclick = () => read($('ask').value); $('askai').onclick = () => askAI();
  for (const r of ui.querySelectorAll('[name=ai]')) { r.checked = r.value === choice(); r.onchange = () => { if (busy || !r.checked) return; ++interaction; stopAI?.abort(); picked = r.value; try { w.localStorage.setItem(WHICH, picked); } catch (e) { /* The choice then lasts for this page only. */ } if ($('more').childElementCount) { more(); say('AI changed. Choose an action to continue.'); } paintAI(); }; }
  paintAI();
  const action = fn => async () => { if (busy) return; const token = ++interaction; asked = $('ask').value; try { await ready(); if (token === interaction) { say(); more(fn()); } } catch(e) { say(e.message,true); } };
  $('explain').onclick=action(report); $('next').onclick=action(nextReport); $('code').onclick=action(codeReport); $('drawing').onclick=action(drawingReport); $('project').onclick=action(projectReport);
  $('ask').oninput = () => { ++interaction; if ($('more').childElementCount) { say('Question changed. Find inputs or review again.'); more(); } };
  $('ask').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); read($('ask').value); } }; ui.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') show(false); });
  loadFlag().then(watch, () => { $('flag').hidden = true; });
  w.addEventListener('hashchange', receiveFlow); // Two worksheets on one page: only the end of the address changes.
  if (!receiveTransformerHandoff() && !receiveCircuitHandoff() && !receiveServicePanelHandoff() && !receiveFlow()) try { const k = JSON.parse(w.localStorage.getItem(KEEP) || 'null'); if (k) { if (k.path === HERE || k.expires < Date.now()) w.localStorage.removeItem(KEEP); if (k.path === HERE && k.expires > Date.now() && typeof k.text === 'string') w.setTimeout(() => show(true).then(() => { $('ask').value = k.text.slice(0, 600); read($('ask').value); }), 350); } } catch (e) { /* A blocked store only means nothing is carried over. */ }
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
const loadFlag = () => w.EWBFlag ? Promise.resolve() : new Promise((ok, no) => { const s = make('script', { src: BESIDE + 'calculation-flag.js', onload: ok, onerror: no }); s.dataset.assist = ''; d.head.append(s); });
async function ready() { if (!readyPromise) readyPromise = (async()=>{ if (!w.EWBAssistTools) await load(BESIDE + 'ai-assist-tools.js'); if (!w.EWBAssist) await load(BESIDE + 'ai-assist-engine.js'); if (!w.EWBFlow) await load(BESIDE + 'ai-assist-workflows.js'); engine = w.EWBAssist; })().catch(e=>{readyPromise=null;throw e;}); await readyPromise; }
async function show(on) {
  const wasHidden=$('panel').hidden;
  $('panel').hidden = !on; $('expand').setAttribute('aria-expanded',String(on)); $('indicator').textContent=on?'−':'+';
  for (const b of openers) b.setAttribute('aria-expanded', String(on));
  if (!on) { ++interaction; stopAI?.abort(); (lastFocus || $('expand'))?.focus(); return; }
  paint(); if(wasHidden){host.scrollIntoView({block:'nearest'});$('next').focus({preventScroll:true});}
  try { await ready(); const c=context(), extras=engine.workflowExtras(c,w.EWBAssistTools||[]);
    $('where').textContent = c.name; $('drawing').hidden=!extras.drawing||!available(extras.drawing.path); $('project').hidden=!saver()&&!d.querySelector('.has-live,#o_xfmr,#projectSave');
    if (chat === null) { chat = false; try { const r = await w.fetch('/api/chatgpt/status', { headers: { Accept: 'application/json' }, cache: 'no-store' }); if (r.ok && /json/.test(r.headers.get('content-type') || '')) chat = !!(await r.json()).sharingEnabled; } catch (e) { chat = false; } }
    await look(); } catch (e) { say(e.message, true); }
}
const say = (s = '', bad) => { $('say').replaceChildren(...(s ? [make('p', { className: bad ? 'bad' : '' }, s)] : [])); }, more = (...x) => $('more').replaceChildren(...x.flat().filter(Boolean));
const nameOf = f => f.label + (f.group ? ' · ' + f.group : ''), now = f => f.kind === 'choice' ? f.options.find(o => o.value === f.value)?.text || 'not chosen' : f.kind === 'check' ? (f.value ? 'On' : 'Off') : f.value === '' ? 'blank' : f.value;

/** Shows what the words would change. Nothing on the page changes here. */
async function read(words) {
  if (busy) return; const token = ++interaction; asked = words.trim(); if (!asked) { say('Type what you know, such as volts, amps, distance or material.', true); $('ask').focus(); return; } try { await ready(); } catch (e) { say(e.message, true); return; }
  if (token !== interaction) return; const circuit = engine.circuitRequest(asked); if (circuit && w.EWBCompleteCircuit) return circuitCard(circuit);
  const c = context(), list = c.fields, r = engine.understand(asked, list); offer(r.changes, r.questions, r.unused, list, r.same, engine.snapshot(c)); if (engine.wholeCircuit(circuit)) circuitOffer();
}
/** On another calculator: the same words can work out the whole circuit. The words are kept as for any other tool. */
function circuitOffer() {
  const t = toolFor('complete-circuit'); if (!t || !available(t.path)) return;
  $('more').append(make('div', { className: 'tools', id: 'whole' }, make('h3', {}, 'This describes a whole circuit'), make('button', { type: 'button', onclick: () => carry(t) }, 'Work it all out together', make('small', {}, 'Breaker, wire, voltage drop, conduit and fault current in ' + t.name))));
}
/** On the Complete Circuit page: what was read, what is asked, and the answer it would give. The page changes only on Fill in. */
function circuitCard(req) {
  const page = w.EWBCompleteCircuit, before = page.state(), p = page.propose(req); if (p.stop) { say(p.stop); more(tools('A better fit may be')); return; }
  const answer = (key, a, v) => { const set = { ...req.set }, next = { ...req, set, asks: req.asks.filter(x => x !== a) }; if (key === 'mode') { next.mode = v; next.known = true; } else if (key === 'ka') set[v] = a.value; else set[key] = v; circuitCard(next); };
  const part = (name, rows) => rows.length ? [make('h3', {}, name), rowsOf(rows)] : [], asks = p.asks.map(a => make('div', {}, make('h3', {}, a.text), btns(...a.options.map(([v, label]) => press(label, () => answer(a.key, a, v))))));
  const go = () => {
    if (busy) return; if (page.state() !== before) { say('The page changed. Find the inputs again before filling them in.', true); more(); return; } const old = JSON.parse(before); page.use(p.next); const filled = page.state(); say('Filled in. The answer is at the top of the page.');
    more(btns(press('Undo', () => { if (page.state() !== filled) { say('The page changed after filling. Undo would overwrite newer work, so it was skipped.', true); return; } page.use(old); say('Put back as it was.'); more(); })), report());
  };
  say(p.asks.length ? 'Answer the question' + (p.asks.length > 1 ? 's' : '') + ' first. Nothing on the page has changed.' : p.failed ? 'One value cannot be used. Nothing on the page has changed.' : 'Check these before anything changes.', p.failed);
  more(p.name ? make('h3', {}, p.name) : null, p.rows.length ? rowsOf(p.rows) : null, ...asks, ...part('Already on the page', p.kept), ...part('Not said, so set to', p.assumed), ...part('Not used', p.refused.map(x => [x.why, x.text])),
    p.asks.length || !p.head ? p.asks.length ? null : note(p.sub) : make('div', {}, make('h3', {}, p.failed ? 'Cannot work it out' : 'This would give'), make('p', { className: p.failed ? 'bad' : '' }, make('b', {}, p.head)), note(p.sub), ...p.fix.map(x => make('p', { className: 'bad' }, x))), p.asks.length || p.failed ? null : btns(press('Fill in', go, true)));
}
/** Shows proposed inputs. `flow` is set for values carried from another calculator: they are filled but nothing is calculated. */
function offer(found, questions, unused, list, same = [], state = engine.snapshot(context()), flow = null) {
  const changes = [...found]; const rows = make('ul'), add = c => { const box = make('input', { type: 'checkbox', checked: !c.note, disabled: !!c.note }); c.box = box; rows.append(make('li', {}, make('label', { className: 'pick' }, box, make('span', {}, make('b', {}, c.shown), nameOf(c.field), make('span', { className: 'dim', style: 'display:block' }, 'Now: ' + now(c.field)), c.note ? make('span', { className: 'bad', style: 'display:block' }, c.note) : null)))); };
  found.forEach(add); const asks = questions.map(q => { const box = make('div', {}, make('h3', {}, q.text), make('div', { className: 'row' }, ...q.options.map(c => make('button', { type: 'button', onclick: () => { if (!changes.some(x => x.field.id === c.field.id)) { changes.push(c); add(c); } else { say('This input already has a proposal. Review it or rephrase the request.', true); } box.remove(); finish(); } }, c.choice || nameOf(c.field) + (c.field.kind === 'choice' ? ': ' + c.shown : ''))))); return box; });
  const act = make('div', { className: 'row' }), finish = () => { act.replaceChildren(...(changes.length ? [make('button', { type: 'button', className: 'main', onclick: () => apply(changes, state, flow) }, flow ? 'Use these values' : runner(changes[0].field.el) ? 'Fill in and calculate' : 'Fill in')] : [])); head.hidden = !changes.length; miss(); };
  const head = make('h3', {}, flow ? 'From ' + flow.from : 'Inputs to change'), left = make('p', { className: 'dim' }), miss = () => { const blank = list.filter(f => f.kind === 'number' && f.value === '' && !/optional|if known/i.test(f.label) && !changes.some(c => c.field === f)).map(f => f.label); left.textContent = flow ? (flow.needs?.length ? 'You still enter: ' + flow.needs.join(', ') + '.' : '') : blank.length && changes.length ? 'Still blank: ' + blank.slice(0, 6).join(', ') + '.' : ''; };
  const kept = same.length ? make('p', { className: 'dim' }, 'Already set: ' + same.map(c => c.field.label + ' ' + c.shown).join(', ') + '.') : null;
  say(found.length || questions.length ? 'Check these before anything changes.' : same.length ? 'The calculator already has that.' : list.length < 2 ? 'Choose what to work out on this page first, then ask again.' : unused.length ? 'I could not safely match: ' + unused.join(', ') + '.' : 'I could not match that to an input here. Name the input, such as "voltage 600 V".');
  more(head, rows, ...asks, kept, left, flow ? note(flow.note) : null, act, flow ? null : unused.length && (found.length || questions.length) ? make('p', { className: 'dim' }, 'Not used here: ' + unused.join(', ') + '.') : null, flow ? null : tools((!found.length && !questions.length && !same.length) || unused.length ? 'A better fit may be' : '')); finish();
}
async function apply(changes, state, flow) {
  if (busy) return;
  const picked = changes.filter(c => c.box.checked && !c.note);
  if (!picked.length) { say('Tick at least one input.', true); return; }
  if (state !== engine.snapshot(context()) || picked.some(c => c.field.direct && c.field.el.value !== c.field.value)) { say('Calculator inputs or results changed. Find the inputs again before applying.', true); more(report()); return; }
  busy = true; controls(true);
  const before = results().join('|'), first = picked[0].field.el, missed = [], applied = [];
  try {
    // Choices first: picking a method can redraw or limit the numeric inputs.
    for (const c of [...picked].sort((a, b) => (a.field.kind === 'number') - (b.field.kind === 'number'))) {
      if (fill(c)) applied.push(c); else missed.push(c.field.label);
      await wait(20);
    }
    say('Working…');
    const button = !flow && applied.length && !missed.length ? runner(first.isConnected ? first : fields()[0]?.el) : null;
    if (button) button.click();
    if (flow && applied.length) flow.done();
    if (applied.length && !flow) for (let i = 0; i < 25; i++) { await wait(100); if (results().join('|') !== before) { await wait(120); break; } }
    const need = [...d.querySelectorAll('input:invalid,select:invalid')].filter(seen).map(label).filter(Boolean).slice(0, 5);
    say(missed.length ? 'Not changed: ' + missed.join(', ') + '. Review the inputs by hand before calculating.' : need.length ? 'Filled in. The calculator still needs: ' + need.join(', ') + '.' : button ? 'Filled in and requested the calculator’s own review.' : 'Filled in.', !!missed.length);
    more(applied.length ? undo(applied, engine.snapshot(context()), flow) : null, flow ? note(flow.note) : report());
  } finally { busy = false; controls(false); }
}
function controls(disabled) { for (const r of ui.querySelectorAll('[name=ai]')) r.disabled = disabled; for (const id of ['ask','go','askai','explain','next','code','drawing','project']) $(id).disabled = disabled; }
function undo(picked, state, flow) {
  return make('div', { className: 'row' }, make('button', { type: 'button', onclick: async () => {
    if (busy) return;
    if (state !== engine.snapshot(context()) || picked.some(c => c.field.direct && c.field.el.value !== c.value)) { say('Calculator inputs or results changed after filling. Undo would overwrite newer work, so it was skipped.', true); more(report()); return; }
    busy = true; controls(true);
    try {
      const missed = [];
      for (const c of [...picked].sort((a,b) => (a.field.kind === 'number') - (b.field.kind === 'number'))) {
        if (!fill({ field: c.field, value: c.field.value })) missed.push(c.field.label);
        await wait(20);
      }
      if (flow && !missed.length) flow.done(false);
      const b = !flow && !missed.length && runner(picked[0].field.el.isConnected ? picked[0].field.el : fields()[0]?.el);
      if (b) b.click();
      say(missed.length ? 'Could not restore: ' + missed.join(', ') + '. Review the calculator.' : 'Restored the directly changed inputs. Check any dependent settings.', !!missed.length);
      more(report());
    } finally { busy = false; controls(false); }
  } }, 'Undo'));
}

// ---- connected calculations ---------------------------------------------------------------------------------------------------------
/* The links, limits and wording are in ai-assist-workflows.js. This part reads the page, asks, and fills. The trail lives in this tab only. */
const OUTPUT = { 'calc-transformer': 'o_xfmr', 'calc-motors': 'o_acm', 'calc-multi-motor': 'o_mm', 'calc-service': 'o_service' }, F = () => w.EWBFlow;
const DRAFT = { 'transformer-from-loads': () => w.EWBTransformerLoadsReviewDraft?.(), 'calc-voltage': () => w.EWBCircuitReviewDraft?.(), 'calc-panel-load-balancing': () => w.EWBPanelSchedule?.summary(), 'calc-drives': () => w.EWBMotorSelection?.() };
/** This calculator's current values, or null when there is no result or an input changed after it. */
function values(id) { const out = OUTPUT[id], area = out && d.getElementById(out)?.closest('.workspace,.module'), last = out && area && seen(area) ? w.EWBResults?.last?.(out) : null; return F().read(id, { data: last?.data, input: last?.input, draft: DRAFT[id]?.(), value: id => d.getElementById(id)?.value }); }
function trail() { try { return F().parse(w.sessionStorage.getItem(F().KEY)); } catch (e) { return null; } }
function store(t) { try { if (!t) { w.sessionStorage.removeItem(F().KEY); return true; } const raw = JSON.stringify(t); w.sessionStorage.setItem(F().KEY, raw); return w.sessionStorage.getItem(F().KEY) === raw; } catch (e) { return false; } }
/** Keeps this calculator's values for later steps. Called only after the person chose to continue. */
function keepStep(side) { const id = context().id, now = values(id); if (!now) return; const k = F().keep(trail(), id, now); if (k.trail) { if (side) k.trail.side = side; store(k.trail); } }
const toolFor = id => (w.EWBAssistTools || []).find(t => t.id === id), linkName = id => toolFor(id)?.name || F().STEPS[id];
const rowsOf = (rows, cls = 'out') => make('ul', { className: cls }, ...rows.map(r => make('li', {}, ...(Array.isArray(r) ? [make('b', {}, r[1]), ' ' + r[0]] : [r])))), note = s => s ? make('p', { className: 'dim' }, s) : null, btns = (...b) => make('div', { className: 'row' }, ...b), press = (text, onclick, main) => make('button', { type: 'button', className: main ? 'main' : '', onclick }, text);
/** Where the job is. A tick says a result was carried, not that it was approved. */
function strip(c) {
  const t = trail(), p = F().progress(t, c.id); if (!p) return null; const mark = { carried: '✓', here: '•', open: '○' }, word = { carried: 'carried', here: 'this page', open: 'open or skip' };
  return make('details', { className: 'flow' }, make('summary', {}, `${p.name} job · step ${p.at} of ${p.steps.length}`), make('ol', {}, ...p.steps.map(s => { const x = toolFor(s.id), can = s.state !== 'here' && x && available(x.path); return make('li', {}, can ? press(`${mark[s.state]} ${s.name} (${word[s.state]})`, () => go(x.path)) : make('span', {}, `${mark[s.state]} ${s.name} (${s.state === 'here' ? word.here : 'not in this app'})`)); })),
    note('Steps are optional. A tick means the result was carried, not checked or approved.'), t ? btns(press('Start a new job', () => { store(null); say('Carried values cleared.'); more(nextReport()); })) : null);
}
/** Buttons for the calculators that can take these values, and the reason when one cannot yet. */
function nextSteps(c) {
  const f = values(c.id), t = trail(), steps = F().next(c.id, f, t?.flow).filter(s => s.link.via !== 'winding' && toolFor(s.link.to) && available(toolFor(s.link.to).path)); if (!steps.length) return null;
  const ready = steps.filter(s => !s.why), wait = steps.filter(s => s.why);
  return make('div', { className: 'tools' }, ready.length ? make('h3', {}, 'Continue with these values') : null, ...ready.map(s => make('button', { type: 'button', onclick: () => previewLink(s.link) }, linkName(s.link.to), make('small', {}, brief(s.link, f)))),
    ...(f ? wait.map(s => note(linkName(s.link.to) + ': ' + s.why)) : [note(c.id === 'calc-voltage' ? 'Enter your own circuit first. The opening example is not carried.' : 'Calculate first, then these values can go to ' + steps.map(s => linkName(s.link.to)).join(', ') + '.')]));
}
const brief = (l, f) => l.via === 'circuit' ? 'Add this circuit to the schedule' : 'Carries ' + F().lines(l, f).map(x => x.shown).slice(0, 3).join(', ');
function carried(l, f, side) { if (l.via === 'circuit') { const r = F().circuitRow(f); return [['Load', r.a.value + ' VA'], ['Breaker', r.a.rating + ' A, ' + (r.type === 'double' ? 'two-pole 240 V' : 'one-pole 120 V')]]; } if (l.via === 'takeoff') return F().takeoffRows(f).map(r => ['', r.name]); return F().lines(l, f, side).map(x => [x.label, x.shown]); }
function previewLink(l) {
  if (busy) return; const c = context(), f = values(c.id); if (!f || F().blocked(l, f)) { say('There is no current result to carry. Calculate again first.', true); more(nextReport()); return; }
  const token = ++interaction, k = F().keep(trail(), c.id, f); say('Nothing is sent or filled in yet.');
  more(make('h3', {}, 'To ' + linkName(l.to)), rowsOf(carried(l, f)), k.changed.length ? make('p', { className: 'bad' }, 'You carried different values from here before. Look again at: ' + k.changed.map(linkName).join(', ') + '.') : null, l.needs?.length ? note('You still enter: ' + l.needs.join(', ') + '.') : null, note(l.note),
    btns(press('Open and review', () => { if (busy || token !== interaction) return; const now = values(context().id); if (!now || !F().same(now, f)) { say('The result changed. Look at the new values first.', true); more(nextReport()); return; } const t = F().open(k.trail, l.from, l.to); if (!t || !store(t)) { say('This app cannot carry values between pages. Enter them by hand.', true); return; } go(toolFor(l.to).path); }, true), press('Back', () => { ++interaction; say(); more(nextReport()); })), note('Numbers only, kept in this tab for up to 2 hours. No names or project details.'));
}
/** Values from earlier steps that fit this page. Offered again until they are in. */
function waiting(c) {
  const t = trail(); if (!t) return null; const from = F().LINKS.filter(l => l.to === c.id && t.steps[l.from] && !F().blocked(l, t.steps[l.from].facts) && !(l.via && l.via !== 'winding' && t.steps[l.from].used.includes(c.id))).map(l => ({ l, rows: F().lines(l, t.steps[l.from].facts, t.side).filter(x => { const e = d.querySelector(x.el); return e && x.how !== 'line' && Number(e.value) !== Number(x.value); }) })).filter(x => x.rows.length || x.l.via && x.l.via !== 'winding'); if (!from.length) return null;
  return make('div', { className: 'tools' }, make('h3', {}, 'From earlier steps'), ...from.map(({ l, rows }) => make('button', { type: 'button', onclick: () => offerLink(l) }, 'Use values from ' + linkName(l.from), make('small', {}, rows.map(x => x.shown).join(', ')))));
}
/** Opened from another calculator: shows what was carried. It fills nothing until the person agrees. */
function receiveFlow() {
  let raw; try { raw = w.sessionStorage.getItem('ewb.flow.trail.v1'); } catch (e) { return false; } if (!raw || !/"open":\{/.test(raw)) return false; const token = ++interaction;
  ready().then(() => { const t = trail(), o = t?.open; if (!t) { store(null); return; } if (!o) return; t.open = null; const mine = o.to === context().id; store(t); if (!mine || o.until <= Date.now() || token !== interaction) return; show(true); offerLink(F().link(o.from, o.to)); }).catch(() => {}); return true;
}
/** Sets one exact input by its element. Used for carried values, whose place is fixed in the link list. */
function put(e, value) { if (!e?.isConnected || e.disabled || e.readOnly) return false; for (let f = e.closest('details:not([open])'); f; f = f.parentElement.closest('details:not([open])')) f.open = true; const proto = { SELECT: w.HTMLSelectElement, TEXTAREA: w.HTMLTextAreaElement }[e.tagName] || w.HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(e, value); e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); return e.value === value; }
function offerLink(l) {
  const c = context(), t = trail(), f = t?.steps[l.from]?.facts; if (!f || l.to !== c.id) { say('Those values are no longer kept. Start from the earlier calculator again.', true); more(nextReport()); return; }
  const from = linkName(l.from), done = (on = true) => { const n = trail(); if (n) store(F().used(n, l.from, l.to, on)); };
  if (l.via === 'circuit' || l.via === 'takeoff') return offerCircuits(l, f, from, done);
  const own = { 'calc-voltage': w.EWBCircuitHandoff, 'calc-drives': w.EWBMotorHandoff }[c.id]; if (own?.start && l.via !== 'winding') return offerStart(l, f, from, done, own);
  const changes = [], same = [], by = new Map(); for (const x of F().lines(l, f, t.side)) {
    const e = d.querySelector(x.el); if (!e) continue; let value = x.value; if (x.how === 'pick') value = [...e.options].find(o => Number(o.value) === Number(x.value))?.value; if (value === undefined) continue; if (x.how === 'line') value = (e.value.trim() ? e.value.trimEnd() + '\n' : '') + x.value;
    const field = { el: e, direct: true, id: x.el, label: label(e) || x.label, kind: e.tagName === 'SELECT' ? 'choice' : 'number', value: e.value, options: e.tagName === 'SELECT' ? [...e.options].map(o => ({ value: o.value, text: o.text })) : [] }, one = { field, value, shown: x.shown, from, why: x.label };
    if (x.how !== 'line' && Number(e.value) === Number(value) && e.value !== '') same.push(one); else by.set(x.el, [...(by.get(x.el) || []), one]);
  }
  const questions = []; for (const all of by.values()) all.length > 1 ? questions.push({ text: 'Which device is this circuit’s?', options: all.map(o => ({ ...o, choice: o.why + ', ' + o.shown })) }) : changes.push(all[0]);
  if (changes.length || same.length) for (const s of l.clear || []) { const e = d.querySelector(s); if (e && e.value !== '' && e.value === e.defaultValue) changes.push({ field: { el: e, direct: true, id: s, label: (e.closest('.card')?.querySelector('b')?.textContent || '') + ' ' + label(e), kind: 'number', value: e.value, options: [] }, value: '', shown: 'Clear the example', from }); }
  offer(changes, questions, [], c.fields, same, engine.snapshot(c), { from, note: l.note, needs: l.needs, done });
}
/** Pages that open on an example: the carried values go in, everything else is cleared, and the page's own review box must be ticked. */
function offerStart(l, f, from, done, own) {
  const before = own.capture(), rows = F().lines(l, f).filter(x => d.querySelector(x.el)), token = ++interaction, data = Object.fromEntries(rows.map(x => [d.querySelector(x.el).id, x.value]));
  say('Check these before anything changes.'); more(make('h3', {}, 'From ' + from), rowsOf(rows.map(x => [x.label + '. Now: ' + (d.querySelector(x.el).value || 'blank'), x.shown])), make('p', {}, 'Every other input on this page is cleared, so no old or example number stays in.'), note('Then enter: ' + l.needs.join(', ') + '.'), note(l.note),
    btns(press('Use these and clear the rest', () => {
      if (busy || token !== interaction) return; if (JSON.stringify(own.capture()) !== JSON.stringify(before)) { say('The page changed. Nothing was replaced. Look again.', true); more(nextReport()); return; } if (!own.start(data)) { say('The page did not take these values. Enter them by hand.', true); return; }
      done(); const after = own.capture(); say('Filled in. Enter the rest, tick the review box, then calculate.'); more(btns(press('Go to the inputs', () => show(false), true), press('Undo', () => { if (!own.restore(before, after)) { say('You changed the page after this, so Undo was skipped.', true); return; } done(false); say('Your earlier inputs are back. Review and calculate again.'); more(nextReport()); })), note(l.note));
    }, true), press('Not now', () => { ++interaction; say('Nothing was changed.'); more(nextReport()); })));
}
function offerCircuits(l, f, from, done) {
  const P = w.EWBPanelSchedule, rows = l.via === 'circuit' ? [{ name: 'Circuit from ' + F().show('loadA', f.loadA) + ' load', ...F().circuitRow(f) }] : F().takeoffRows(f), before = JSON.stringify(P.capture()), token = ++interaction, n = rows.length + (rows.length === 1 ? ' circuit' : ' circuits');
  say('Nothing has been added yet.'); more(make('h3', {}, 'Add ' + n + ' from ' + from), rowsOf(rows.map(r => r.name + (r.a.value === '' ? ', load blank' : ', ' + r.a.value + ' VA, ' + r.a.rating + ' A breaker'))), note('They go in the first free spaces. Circuits already in the schedule are not changed.'), note(l.note),
    btns(press('Add ' + n, () => {
      if (busy || token !== interaction) return; if (JSON.stringify(P.capture()) !== before) { say('The schedule changed. Look again before adding.', true); more(nextReport()); return; } const made = P.addCircuits(rows); if (!made) { say('There are not enough free spaces. Nothing was added.', true); return; }
      done(); const after = JSON.stringify(P.capture()); say('Added. Set each name, load and breaker.'); more(btns(press('Undo', () => { if (JSON.stringify(P.capture()) !== after) { say('The schedule changed after this, so Undo was skipped.', true); return; } P.remove(made); done(false); say('Removed the added circuits.'); more(nextReport()); })), nextSteps(context()));
    }, true), press('Not now', () => { ++interaction; say('Nothing was changed.'); more(nextReport()); })));
}
/** A tick the person makes after looking, before a result leaves the calculator for a drawing or project. */
function checkedFirst(text, act) { const box = make('input', { type: 'checkbox' }); return [make('label', { className: 'pick' }, box, make('span', {}, 'I checked these values against the equipment and my Code book.')), btns(press(text, () => { if (!box.checked) { say('Tick the box after you have checked the values.', true); box.focus(); return; } act(); }, true))]; }
function drawingOffer(c) {
  const f = values(c.id), x = F().drawing(c.id, f); if (!x) return null;
  return make('div', {}, make('h3', {}, 'Add this ' + x.type + ' to a drawing'), rowsOf(F().drawingRows(x)), ...checkedFirst('Open the drawing', () => { const now = values(context().id), y = F().drawing(c.id, now); if (!y || !F().same(now, f)) { say('The result changed. Look at the new values first.', true); more(drawingReport()); return; } try { const raw = JSON.stringify(y); w.sessionStorage.setItem(F().DRAW.key, raw); if (w.sessionStorage.getItem(F().DRAW.key) !== raw) throw Error(); } catch (e) { say('This app cannot carry values between pages. Add it by hand.', true); return; } go(F().DRAW.route); }), note('The drawing asks again. It adds one item with no wires.'));
}
/** The page's own save form, so there is one kind of project record. */
const saver = () => [...d.querySelectorAll('.ewb-project-open,#saveWorksheet')].find(b => !b.disabled && b.isConnected && (seen(b) || b.id === 'saveWorksheet'));
function projectReport() {
  const b = saver(); if (!b) return [make('p', {}, 'Calculate first. The page’s save button then appears here.')];
  return [make('h3', {}, 'Save to a project'), ...checkedFirst('Open the save form', () => { const s = saver(); if (!s) { say('The result changed. Calculate again before saving.', true); return; } show(false); if (s.id === 'saveWorksheet') { s.closest('details').open = true; const p = d.getElementById('projectName'); p.scrollIntoView({ block: 'center' }); p.focus({ preventScroll: true }); } else { if (s.nextElementSibling?.hidden !== false) s.click(); s.scrollIntoView({ block: 'center' }); s.focus({ preventScroll: true }); } }), note('Saves the calculator’s exact inputs and result, marked as not Code verified.')];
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
  more(handoffSummary(h),make('p',{className:'dim'},'Only the four inputs above and numeric study provenance are stored in this tab, for up to 2 hours. No load names or records are transferred. The destination will ask again before filling anything.'),
    make('div',{className:'row'},make('button',{type:'button',className:'main',onclick:()=>{
      if (busy || token!==interaction) return;
      const latest=engine.makeTransformerHandoff(w.EWBTransformerLoadsReviewDraft?.());
      if (!latest || JSON.stringify(latest.data)!==source) {say('Connected loads changed. Review the new result before continuing.',true);more(report());return;}
      try {
        w.sessionStorage.removeItem(cfg.key);
        const value=JSON.stringify(latest);w.sessionStorage.setItem(cfg.key,value);
        if(w.sessionStorage.getItem(cfg.key)!==value)throw Error('Session storage did not retain the draft');
      } catch(e) {say('This app cannot carry a draft between pages. Enter the four values manually in the protection worksheet.',true);return;}
      keepStep(); go(cfg.targetRoute);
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
    make('p',{className:'dim'},'Planning inputs only. No transformer FLA, breaker, conductor, impedance, factor or approval is filled in. The worksheet’s calculated device and ampacity numbers stay in this tab for up to 2 hours, and are offered separately.'));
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
          keepStep(side); go(cfg.targetRoute);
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
     keepStep(); go(cfg.targetRoute);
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
/** `shown`: the page already lists the calculators that can take these values, so they are not repeated. */
function relatedTools(c,r,shown=false) {
  const f=shown?values(c.id):null,linked=new Set(f?F().next(c.id,f,trail()?.flow).filter(s=>!s.why&&s.link.via!=='winding').map(s=>s.link.to):[]);
  const next=r.next.filter(t=>available(t.path)&&!linked.has(t.id));
  return next.length?make('div',{className:'tools'},make('h3',{},'Other next calculations'),
    ...next.map(t=>make('button',{type:'button',onclick:()=>go(t.path)},t.name,make('small',{},t.why))),
    make('p',{className:'dim'},'These open a separate calculator. No values are carried by these links.')):null;
}
function nextReport() {
  const c=context(),r=engine.reviewContext(c,w.EWBAssistTools||[]),handoff=sourceHandoff(c),steps=nextSteps(c),linked=relatedTools(c,r,true);
  return [strip(c),waiting(c),handoff,steps,linked,
    !handoff&&!steps&&!linked?make('p',{},'No next calculation is set for this tool.'):null,
    !handoff&&!steps&&!linked?tools(''):null];
}
/** Two lists, so a rule whose text was compared is never confused with a place to start looking. */
function codeReport() {
  const c=context(),x=engine.workflowExtras(c,w.EWBAssistTools||[]),reviewed=x.refs.filter(t=>F().refStatus(t)==='reviewed'),places=x.refs.filter(t=>!reviewed.includes(t)),group=(name,rows)=>rows.length?[make('h3',{},name),make('ul',{className:'out'},...rows.map(t=>make('li',{},t)))]:[];
  return [make('p',{className:'dim'},'CEC 2024 (CSA C22.1:24). A listed rule is not a finding of compliance. Check your Code book, provincial amendments and equipment markings.'),
    ...group('Rule text read for this app',reviewed),reviewed.length?note('The worksheet covers part of each rule. Exceptions are yours to check.'):null,
    ...group('Where to look, not checked by the app',places),
    x.refs.length?null:make('p',{},'No rule is listed for this tool yet. Use the Code index.'),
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
  return [eligible?null:drawingOffer(c),make('h3',{},'Suggested single-line drawing entries'),make('p',{className:'dim'},'Verify these values against the actual job before adding them to your drawing.'),
    make('ul',{className:'out'},...x.drawing.items.map(t=>make('li',{},t))),
    eligible?make('div',{className:'tools'},make('button',{type:'button',onclick:previewDrawingTransformer},'Review transformer for drawing',
      make('small',{},'Carry the current planning kVA, winding voltages and phase. Keep it unconnected until you review its equipment and supply.'))):null,
    c.route===cfg.sourceRoute&&!eligible?make('p',{className:'dim'},'A current valid connected-loads estimate is needed to prepare a drawing draft.'):null,
    make('p',{className:'dim'},'Opening the drawing alone does not insert equipment, copy values or change a saved project.'),
    make('div',{className:'tools'},make('button',{type:'button',onclick:()=>go(x.drawing.path)},'Open one-line drawing'))];
}

/** What does not add up here: results that cannot be right, and once the panel has been opened, disagreements between the calculators. */
function oddities() { const c = context(), more = F() ? F().check(c.id, values(c.id), trail()) : []; return [...new Set([...(w.EWBFlag ? w.EWBFlag.problems(shareable(c).results) : []), ...more])]; }
const flag = (findings, source = 'AI_ASSIST') => w.EWBFlag.open({ source, findings });
/** Looks at the results after each change, so a failed calculation is pointed out without opening the panel. Nothing is sent. */
function watch() {
  let timer; const look = () => { const odd = oddities().length > 0; $('expand').classList.toggle('odd', odd); $('expand').querySelector('small').textContent = odd ? 'Something does not add up. Open Review.' : 'Next steps · Code · Review'; };
  const soon = () => { w.clearTimeout(timer); timer = w.setTimeout(look, 900); }; for (const e of ['input', 'change', 'click']) d.addEventListener(e, soon, true); soon();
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
  const f = values(c.id), plain = F().explain(c.id, f), odd = oddities();
  return [plain.length ? make('h3', {}, 'In plain words') : null, plain.length ? bullet(plain) : null, odd.length ? make('h3', {}, 'Does not add up') : null, ...odd.map(t => make('p', { className: 'bad' }, t)), odd.length && w.EWBFlag ? make('div', {}, note('Check your inputs first. If they are right, the calculator may be wrong.'), btns(press('Report this to the developers', () => flag(odd)))) : null, waiting(c), sourceHandoff(c), make('h3', {}, 'Input review'), ...issues, ...(plain.length ? [make('details', {}, make('summary', {}, 'Everything the calculator reported (' + c.results.length + ')'), resultRows(c.results))] : [make('h3', {}, 'What this calculator reported'), out]),
    make('p', { className: 'dim' }, 'Taken from this page: not an independent recalculation or verified Code review.'),
    make('h3', {}, 'What to check next'), bullet(r.checks), linked,
    ...explainButton(), linked ? null : tools('')];
}
const question = () => $('ask').value.trim() || 'Explain this result in plain words for an electrician, and what to check next.';
const shareable = c => ({ ...c, fields: c.fields.filter(f => !PRIVATE.test(f.group || '') &&
    !(f.kind === 'choice' && PRIVATE.test(f.options.find(o => String(o.value) === String(f.value))?.text || ''))),
    results: c.results.filter(s => !PRIVATE.test(s)) });
function preview() {
  if (busy) return;
  const c = context(), q = question(), state = engine.snapshot(c), message = engine.describe(shareable(c), q), remote = external();
  const token = ++interaction;
  const action = make('button', { type: 'button', className: 'main', onclick: () => send(action, {state, q, message, remote, token}) }, remote ? 'Send to ChatGPT' : 'Copy text');
  say('Review exactly what will leave this panel. Nothing has been sent or copied.');
  more(make('p', { className: 'dim' }, remote ? 'Uses your connected ChatGPT account. Only send if you are allowed to share every detail below.' : 'This copies text for ChatGPT, Claude, Gemini, Copilot or another AI. Workbench uploads nothing.'),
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
    const model = remoteInApp() ? 'app' : (await call('/api/chatgpt/models')).models?.[0]?.slug;
    if (!model) throw Error('ChatGPT offered no model for this account.');
    if (draft.token !== interaction) return;
    if (draft.state !== engine.snapshot(context()) || draft.q !== question()) {
      say('The calculator or question changed. Review the new text before sharing.', true); more(report()); return;
    }
    const answer = String((remoteInApp() ? await appAsk('external', draft.message) : await call('/api/chatgpt/respond', { model, messages: [{ role: 'user', text: draft.message }] })).text || '');
    if (draft.token !== interaction) return;
    const c = context(), body = answerCard('ChatGPT, unverified', answer, draft.message, c);
    if (draft.state !== engine.snapshot(c) || draft.q !== question()) {
      say('The calculator changed while ChatGPT was answering. This reply is for the earlier inputs; no suggestions can be applied.', true);
      more(body, report()); return;
    }
    const found = engine.suggested(answer, c.fields);
    if (found.length) offer(found, [], [], c.fields, [], engine.snapshot(c)); else more(report());
    say('ChatGPT can be wrong. Review any proposed input and use the calculator’s own results.'); $('more').prepend(body);
  } catch (e) { if (draft.token === interaction) say(e.message, true); } finally { button.disabled = false; }
}
// ---- internal or external ------------------------------------------------------------------------------------------------------------
/* Internal never leaves the device: the browser's or phone's own model where there is one, or else the built-in rules above.
 * External is the person's own ChatGPT account, or text they copy. Neither one fills an input or replaces a calculated result by itself. */
const WHICH = 'ewb.ai.source.v1', TEXT_ONLY = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] }, STATES = ['available', 'downloadable', 'downloading', 'off'];
let picked = null, brain = { state: 'unavailable' }, phone = null, stopAI = null;
function choice() { if (picked) return picked; let v = null; try { v = w.localStorage.getItem(WHICH); } catch (e) { /* Internal is the private choice. */ } return picked = v === 'external' ? 'external' : 'internal'; }
/** The app around a packaged page. iPhone answers a promise; Android calls EWBAssistReply with the same number. */
const waitingFor = new Map(); let calls = 0;
w.EWBAssistReply = (id, ok, body) => { const x = waitingFor.get(id); if (!x) return; waitingFor.delete(id); let r = {}; try { r = JSON.parse(body); } catch (e) { ok = false; } ok ? x.ok(r) : x.no(Error(r.message || 'The app did not answer. Try again.')); };
const inApp = () => !!(w.webkit?.messageHandlers?.ewbAssist || w.EWBAssistNative);
function appAsk(op, text = '') {
  const apple = w.webkit?.messageHandlers?.ewbAssist; if (apple) return apple.postMessage({ op, text }).catch(e => { throw Error(String(e?.message || e || 'The app did not answer. Try again.')); });
  if (!w.EWBAssistNative) return Promise.reject(Error('Not available here.')); return new Promise((ok, no) => { const id = ++calls; waitingFor.set(id, { ok, no }); w.EWBAssistNative.ask(id, op, text); });
}
const remoteInApp = () => !!phone?.external, external = () => remoteInApp() || !!chat;
/** Finds out what this device can do. Nothing is downloaded or sent. */
async function look() {
  let found = { state: 'unavailable' }, app = null;
  try { if (inApp()) { app = await appAsk('status'); if (STATES.includes(app.device)) found = { state: app.device, name: String(app.name || '').slice(0, 40), app: true }; } else if (w.LanguageModel?.availability) { const s = await w.LanguageModel.availability(TEXT_ONLY); if (STATES.includes(s)) found = { state: s, name: 'this browser' }; } } catch (e) { /* The built-in rules still work. */ }
  phone = app; brain = found; paintAI();
}
function paintAI() {
  const inside = choice() === 'internal', can = brain.state === 'available', ask = $('askai'), act = []; let text;
  if (inside) {
    text = brain.state === 'off' ? 'This phone may have its own AI model. Your text would stay on the phone, but Google gets technical data about its use, such as the phone model, an app ID and the length of the text. Until you turn it on, the built-in helper answers.' : can ? 'Uses the AI model in ' + (brain.name || 'this device') + '. It works offline, and your text stays on this device.' : brain.state === 'downloadable' ? 'This device can run its own AI model. It needs a one-time download, which can be several GB, so use Wi-Fi. Until then the built-in helper answers.' : brain.state === 'downloading' ? 'The AI model is still downloading. Until then the built-in helper answers.' : 'No on-device AI model was found, so the built-in helper answers. It uses fixed rules, works offline and sends nothing.';
    if (brain.state === 'off') act.push(make('button', { type: 'button', onclick: async () => { try { await appAsk('enable'); await look(); say(brain.state === 'unavailable' ? 'This phone has no AI model the app can use. The built-in helper still works.' : ''); } catch (e) { say(e.message, true); } } }, 'Turn on this phone’s AI'));
    if (phone?.on) act.push(make('button', { type: 'button', onclick: async () => { ++interaction; try { await appAsk('disable'); await look(); more(); say('This phone’s AI is off. The built-in helper still works.'); } catch (e) { say(e.message, true); } } }, 'Turn off this phone’s AI'));
    if (brain.state === 'downloadable') act.push(make('button', { type: 'button', onclick: getModel }, 'Download the AI model'));
  } else {
    text = external() ? 'Uses your ChatGPT account. You see the exact text before it is sent.' : phone?.blocked ? 'ChatGPT is turned off for this account. You can still copy the text into another AI.' : 'No AI account is connected here. You can copy the text into ChatGPT, Claude, Gemini, Copilot or another AI.' + (phone?.connect ? ' To send it from here, connect in Ask ChatGPT in this app.' : '');
    if (!external() && !inApp() && /^https?:$/.test(w.location.protocol) && available('/chatgpt.html')) act.push(make('button', { type: 'button', onclick: () => go('/chatgpt.html') }, 'Connect ChatGPT'));
  }
  $('aistate').textContent = text; $('aido').replaceChildren(...act); ask.hidden = inside && !can; ask.textContent = inside ? 'Ask on-device AI' : external() ? 'Ask ChatGPT' : 'Copy for an AI';
}
function explainButton() {
  if (choice() === 'external') return [make('div', { className: 'row' }, make('button', { type: 'button', onclick: () => preview() }, external() ? 'Ask ChatGPT to explain' : 'Copy for an AI')), make('p', { className: 'dim' }, 'You see the exact text first. Remove confidential job details from your question.')];
  return brain.state === 'available' ? [make('div', { className: 'row' }, make('button', { type: 'button', onclick: () => askInside() }, 'Explain with on-device AI'))] : [];
}
async function askAI() { if (busy) return; const token = ++interaction; try { await ready(); } catch (e) { say(e.message, true); return; } if (token === interaction) choice() === 'external' ? preview() : askInside(); }
/** One answer card for every model: what it said, then what in it does not come from this calculator. */
function answerCard(name, answer, given, c) {
  const text = answer.replace(/^\W*SET:.*$/gim, '').trim(), rules = F().unlisted(answer, engine.workflowExtras(c, w.EWBAssistTools || []).refs), made = F().strangers(text, given);
  return make('div', {}, make('h3', {}, name), make('pre', {}, text || 'No explanation was given.'), made.length ? make('p', { className: 'bad' }, 'Not from this calculator, so do not use: ' + made.join(', ') + '.') : null, rules.length ? make('p', { className: 'bad' }, 'Not in this app’s list for this tool, so it may be wrong: ' + rules.join(', ') + '. Look it up before using it.') : null,
    w.EWBFlag && text ? make('div', {}, note('If this reply questions the result, you can send it to the developers.'), btns(press('Report with this reply', () => flag([name + ': ' + text], 'AI_MODEL')))) : null);
}
async function askInside() {
  if (busy) return; if (brain.state !== 'available') { say('No on-device AI model is ready. The built-in helper still works.', true); return; }
  const c = context(), q = question(), state = engine.snapshot(c), text = F().brief(shareable(c), q), token = ++interaction, app = brain.app, stop = new AbortController(); let session = null; stopAI = stop;
  say('The on-device AI is answering. Your text stays on this device.'); more(make('div', { className: 'row' }, make('button', { type: 'button', onclick: () => { ++interaction; stop.abort(); more(report()); say('Stopped.'); } }, 'Stop')));
  try {
    let answer; if (app) answer = (await appAsk('device', F().INSIDE + '\n\n' + text)).text; else { session = await w.LanguageModel.create({ ...TEXT_ONLY, initialPrompts: [{ role: 'system', content: F().INSIDE }], signal: stop.signal }); answer = await session.prompt(text, { signal: stop.signal }); }
    if (token !== interaction) return; answer = String(answer || '').slice(0, 6000); if (!answer.trim()) throw Error('The on-device AI gave no answer. The built-in helper still works.');
    const now = context(), old = state !== engine.snapshot(now) || q !== question();
    more(answerCard('On-device AI, unverified', answer, text, c), report()); say(old ? 'The calculator or question changed. This answer is for the earlier inputs.' : 'A small AI model can be wrong. Use the calculator’s own results.', old);
  } catch (e) { if (token === interaction) { more(report()); say(e?.name === 'QuotaExceededError' ? 'That is too long for this device’s AI model. Ask a shorter question.' : e?.message || 'The on-device AI could not answer.', true); } } finally { try { session?.destroy(); } catch (e) { /* Already closed. */ } if (stopAI === stop) stopAI = null; }
}
/** Only on a press: the download is large, and the browser or phone keeps it. */
async function getModel() {
  const app = brain.app; brain = { ...brain, state: 'downloading' }; paintAI(); say('Downloading. You can keep working.');
  try {
    if (app) await appAsk('download'); else (await w.LanguageModel.create({ ...TEXT_ONLY, monitor(m) { m.addEventListener('downloadprogress', e => { if (choice() === 'internal') $('aistate').textContent = 'Downloading the AI model: ' + Math.round((e.loaded || 0) * 100) + '%'; }); } })).destroy();
    await look(); say(brain.state === 'available' ? 'The on-device AI is ready.' : 'The model is not ready yet. Open AI Assist again later.');
  } catch (e) { await look(); say('The AI model could not be downloaded. The built-in helper still works.', true); }
}
/** Presses a real link, which every app already sends to the right page. */
function go(path) { const a = make('a', { href: path, hidden: true }); d.body.append(a); a.click(); a.remove(); }
/** Other tools for these words. The words are kept on this device for a few minutes so the next page can read them. */
const available = path => { const here = HERE + w.location.search + w.location.hash, held = Array.isArray(w.EWBPages) ? w.EWBPages : null; return path !== here && (!held || held.includes(path.split(/[?#]/)[0])); };
function carry(t) { try { if (asked) w.localStorage.setItem(KEEP, JSON.stringify({ text: asked, path: t.path.split(/[?#]/)[0], expires: Date.now() + MINUTES * 60000 })); } catch (e) { /* The tool still opens. */ } go(t.path); }
function tools(heading) {
  const here = engineTool(), list = engine.findTools(heading ? asked : title(), w.EWBAssistTools || [], here?.id).filter(t => t.path.split(/[?#]/)[0] !== HERE && available(t.path)).slice(0, 3); if (!list.length) return null;
  return make('div', { className: 'tools' }, make('h3', {}, heading || 'Related tools'), ...list.map(t => make('button', { type: 'button', onclick: () => carry(t) }, t.name, make('small', {}, t.description))));
}
/** What a ticket carries: the same private labels and results are left out as when text is shared. */
function reported() { const c = shareable(context()); return { id: c.id, name: c.name, inputs: c.fields.filter(f => f.value !== '').map(f => ({ label: nameOf(f), value: now(f) })), results: c.results }; }
w.EWBAssistPage = { context, reported, open: () => show(true) };
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount); else mount();
})(window);
