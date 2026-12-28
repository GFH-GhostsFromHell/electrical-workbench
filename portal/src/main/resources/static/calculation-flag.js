/*
 * Reports a questionable calculator result to the developers as a ticket. ai-assist.js loads this on every calculator. A page without
 * AI Assist adds <script src="/calculation-flag.js" defer></script> and gets its own button. data-context="none" on that tag
 * leaves inputs and results out, for pages that hold personal, customer or safety records.
 *
 * AI Assist can find a problem and write the reasoning, but a person sees the exact ticket and sends it. Nothing is sent before that.
 * With no connection or no sign-in the ticket waits on this device. A ticket never changes a calculation.
 */
(function (w) {
'use strict';
const KEY = 'ewb.calculation-tickets.v1', PATH = '/api/profile/calculation-tickets', KEEP = 20;
const text = (v, max) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max), list = (v, count, max) => (Array.isArray(v) ? v : []).map(s => text(s, max)).filter(Boolean).slice(0, count);

/** Results no calculator should show, whatever the inputs. Each is a sentence that says what is wrong and why. */
function problems(results) {
  const out = [];
  for (const line of results || []) {
    const bad = /(?:^|[^\w])(NaN|-?Infinity|∞|undefined|\[object Object\])(?![\w])/.exec(line);
    if (bad) { out.push(`“${text(line, 160)}” contains “${bad[1]}”. That is a failed calculation, not a value.`); continue; }
    /* Only "name = -12 A". A range such as 10-20 A, a margin or a change can properly hold a minus sign. */
    const minus = /^([^=:]{2,80})[=:]\s*[-−]\s?(\d[\d,.]*)\s*(A|kA|V|kV|VA|kVA|W|kW|mm²|Ah|kcmil)(?![\w])/.exec(line);
    if (minus && !/spare|margin|remain|differ|change|short|balance|adjust|room|left|angle|phasor|sequence|real|imag|reactive|net|flow|saving|deviation|error/i.test(minus[1])) out.push(`“${text(line, 160)}” is negative. ${minus[1].trim()} cannot be less than zero.`);
  }
  return [...new Set(out)].slice(0, 6);
}
/** One ticket, cut to what the server accepts. `source`: USER, AI_ASSIST or AI_MODEL. */
function ticket(o) {
  return { id: o.id, source: o.source, platform: o.platform, appVersion: text(o.appVersion, 80), toolId: text(o.toolId, 80), toolName: text(o.toolName, 160) || 'Unnamed calculator', route: text(o.route, 200),
    reason: text(o.reason, 2000), expected: text(o.expected, 500), reference: text(o.reference, 500), findings: list(o.findings, 12, 4000),
    inputs: (o.inputs || []).slice(0, 80).map(i => ({ label: text(i.label, 160), value: text(i.value, 200) })), results: list(o.results, 60, 300) };
}
const ready = t => !!(t.reason || t.findings.length);
/** The ticket as plain text, for a device that can neither send nor keep it. */
const words = t => ['Calculator: ' + t.toolName, 'Page: ' + t.route, t.reason && 'Why it looks wrong: ' + t.reason, t.findings.length && 'AI reasoning (unverified):\n- ' + t.findings.join('\n- '), t.expected && 'Expected: ' + t.expected, t.reference && 'Based on: ' + t.reference,
  t.inputs.length && 'Inputs:\n' + t.inputs.map(i => '- ' + i.label + ': ' + i.value).join('\n'), t.results.length && 'Result shown:\n- ' + t.results.join('\n- ')].filter(Boolean).join('\n\n');

function waiting(store) { try { const v = JSON.parse(store.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(t => t && typeof t.id === 'string') : []; } catch (e) { return []; } }
/** False when the device refuses or already holds as many as it may. An unsent ticket is never dropped to make room. */
function hold(store, t) { try { const all = waiting(store).filter(x => x.id !== t.id); if (all.length >= KEEP) return false; const raw = JSON.stringify([...all, t]); store.setItem(KEY, raw); return store.getItem(KEY) === raw; } catch (e) { return false; } }
function drop(store, id) { try { const all = waiting(store).filter(t => t.id !== id); if (all.length) store.setItem(KEY, JSON.stringify(all)); else store.removeItem(KEY); } catch (e) { /* It is offered again, and the server knows the ID. */ } }
/** 'sent' with a reference, 'refused' when the server will never take it, or 'later'. */
async function send(t, ask) {
  let r; try { r = await ask(PATH, { method: 'POST', credentials: 'same-origin', redirect: 'manual', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(t) }); } catch (e) { return { state: 'later' }; }
  if (r.status === 400 || r.status === 409 || r.status === 413) return { state: 'refused' };
  if (!r.ok) return { state: 'later', signIn: r.status === 401 || r.type === 'opaqueredirect' };
  try { const j = await r.json(); return j.saved === true && typeof j.reference === 'string' ? { state: 'sent', reference: j.reference } : { state: 'later' }; } catch (e) { return { state: 'later' }; }
}
const api = { KEY, PATH, problems, ticket, ready, words, waiting, hold, drop, send };
if (typeof module === 'object' && module.exports) { module.exports = api; return; }

// ---- the page -----------------------------------------------------------------------------------------------------------------
const d = w.document; if (w.EWBFlag || w.self !== w.top || !d.documentElement.attachShadow || /JavaFX\//.test(w.navigator.userAgent)) return; // The JavaFX app is retired.
/* The Android app adds this file to a page it holds as text, and says which page that is. */
const given = w.EWBFlagPage || '', tag = d.currentScript, alone = !!given || (!!tag && !('assist' in tag.dataset)), bare = tag?.dataset.context === 'none';
const store = () => { try { return w.localStorage; } catch (e) { return { getItem: () => null, setItem() {}, removeItem() {} }; } };
/* The Android and iPhone apps keep and send tickets themselves: their packaged pages have no way to reach the website. */
const native = () => w.EWBTickets?.file ? raw => w.EWBTickets.file(raw) : w.webkit?.messageHandlers?.ewbTicket ? raw => { w.webkit.messageHandlers.ewbTicket.postMessage(raw); return true; } : null;
const platform = () => w.EWBTickets ? 'android' : w.webkit?.messageHandlers?.ewbTicket ? 'ios' : w.location.hostname === 'ewb-preview.invalid' ? 'windows' : /ElectricalWorkbenchApp\/Android/.test(w.navigator.userAgent) ? 'android' : 'web';
const uuid = () => w.crypto.randomUUID ? w.crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ w.crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));

/** What a page without AI Assist shows. Free text is never read, because it can name a person or a job. */
const PRIVATE = /\b(name|e-?mail|phone|address|password|project|customer|client|serial|inspector|notes?|worker|licen[cs]e|search|theme|file)\b/i;
function plain() {
  const seen = e => e.checkVisibility ? e.checkVisibility() : e.getClientRects().length > 0, clean = e => String(e?.innerText ?? e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const inputs = [], results = [], h = [...d.querySelectorAll('main h1,h1,main h2,h2')].find(e => seen(e) && clean(e));
  if (!bare) {
    for (const e of d.querySelectorAll('input[type=number],input[inputmode],input[type=checkbox],select')) {
      if (!seen(e) || e.multiple) continue; const copy = e.labels?.[0]?.cloneNode(true); copy?.querySelectorAll('input,select,option,button').forEach(x => x.remove());
      const label = clean(copy) || e.getAttribute('aria-label') || '', value = e.type === 'checkbox' ? (e.checked ? 'On' : 'Off') : e.tagName === 'SELECT' ? e.selectedOptions[0]?.text : e.value;
      if (label && value && !PRIVATE.test(label)) inputs.push({ label, value });
    }
    const boxes = [...d.querySelectorAll('output,[id*=result i],[class*=result i],[id*=answer i],[class*=warning i]')].filter(e => seen(e) && !e.querySelector('input,select,textarea') && !/^(button|input|label|a|script|style)$/i.test(e.tagName));
    for (const e of boxes.filter(e => !boxes.some(o => o !== e && o.contains(e)))) for (const line of String(e.innerText || '').split('\n').map(s => s.replace(/\s+/g, ' ').trim())) if (line.length > 1 && !PRIVATE.test(line) && !results.includes(line)) results.push(line);
  }
  return { id: '', name: (clean(h) || d.title.split(/[·|–—]/)[0]).trim(), inputs, results };
}
const make = (name, set = {}, ...kids) => { const e = d.createElement(name); for (const [k, v] of Object.entries(set)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter(k => k || k === 0)); return e; };
const THEMES = { daylight: ['#fff', '#10273a', '#4a6072', '#c3d3df', '#14557b', '#fff', '#8a2b00'], midnight: ['#15283b', '#f4f8ff', '#c3d5e4', '#56738b', '#86c8e4', '#06202c', '#ffcf8a'], workshop: ['#fffaf2', '#392b20', '#64503e', '#cdb99c', '#74411e', '#fff', '#8a2b00'], contrast: ['#050505', '#fff', '#fff', '#ffe15c', '#ffe15c', '#000', '#ffe15c'] };
const CSS = `:host{all:initial}*{box-sizing:border-box}dialog{font:16px/1.45 Inter,system-ui,sans-serif;color:var(--t);background:var(--b);border:1px solid var(--l);border-radius:12px;padding:16px;width:min(560px,calc(100vw - 20px));max-height:calc(100dvh - 20px);overflow:auto}dialog::backdrop{background:#0009}h2{font-size:18px;margin:0 0 8px}label{display:block;font-weight:650;margin:12px 0 4px}textarea,input{display:block;width:100%;font:inherit;color:inherit;background:var(--b);border:1px solid var(--l);border-radius:10px;padding:10px;min-height:44px}textarea{min-height:96px;resize:vertical}button{font:inherit;font-weight:650;min-height:44px;padding:8px 14px;border:1px solid var(--l);border-radius:10px;background:transparent;color:inherit;cursor:pointer}button.main{background:var(--a);color:var(--o);border-color:var(--a)}button:disabled{opacity:.6}:focus-visible{outline:3px solid #c77700;outline-offset:2px}.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}p{margin:8px 0;overflow-wrap:anywhere}ul{margin:4px 0;padding-left:20px;overflow-wrap:anywhere}.dim{color:var(--m);font-size:14px}.bad{color:var(--w);font-weight:650}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:650}pre{white-space:pre-wrap;font:inherit;font-size:14px;overflow-wrap:anywhere;margin:0}@media print{:host{display:none!important}}`;
const LATER = 'Saved on this device. It is sent when you are connected and signed in.', answers = new Map();
/** The Android and iPhone apps call this once they have sent or kept a ticket. */
function answered(id, state, reference) { answers.get(id)?.({ state, reference }); answers.delete(id); }
async function deliver(t) {
  const app = native();
  if (app) { const told = new Promise(ok => { answers.set(t.id, ok); w.setTimeout(() => { answers.delete(t.id); ok({ state: 'held' }); }, 20000); }); let took = false; try { took = app(JSON.stringify(t)); } catch (e) { took = false; } if (took) return told; answers.delete(t.id); return { state: 'stuck' }; }
  /* Kept first, so closing the page while it sends does not lose it. */
  const kept = hold(store(), t), r = await send(t, (a, b) => w.fetch(a, b));
  if (r.state !== 'later') { drop(store(), t.id); return r; } return { state: kept ? 'held' : 'stuck' };
}
/** `o`: source, findings, and `context` with name, id, inputs and results. The person can add their reasons, and sees all of it before sending. */
function open(o = {}) {
  const c = o.context || w.EWBAssistPage?.reported?.() || plain(), findings = list(o.findings, 12, 4000), from = d.activeElement, id = uuid();
  const host = make('div', { className: 'no-print' }), ui = host.attachShadow({ mode: 'open' }), colours = THEMES[w.EWBTheme?.current?.() || d.documentElement.dataset.ewbTheme] || THEMES.daylight;
  ['b', 't', 'm', 'l', 'a', 'o', 'w'].forEach((k, i) => host.style.setProperty('--' + k, colours[i]));
  const why = make('textarea', { id: 'why', maxLength: 2000 }), expected = make('input', { id: 'expected', maxLength: 500 }), basis = make('input', { id: 'basis', maxLength: 500 }), say = make('p', { role: 'status' }), all = make('pre');
  const build = () => ticket({ id, source: findings.length ? o.source || 'AI_ASSIST' : 'USER', platform: platform(), appVersion: w.EWBTickets?.version?.() || '', toolId: c.id, toolName: c.name, route: given || '/' + w.location.pathname.split('/').pop() + w.location.search + w.location.hash, reason: why.value, expected: expected.value, reference: basis.value, findings, inputs: c.inputs, results: c.results });
  const show = () => { all.textContent = words(build()); }, tell = (s, bad) => { say.textContent = s; say.className = bad ? 'bad' : ''; };
  const go = make('button', { type: 'button', className: 'main' }, 'Send to the developers'), shut = make('button', { type: 'button' }, 'Cancel');
  const box = make('dialog', { 'aria-labelledby': 'title' }, make('h2', { id: 'title' }, 'Report a questionable result'), make('p', { className: 'dim' }, c.name),
    findings.length ? make('div', {}, make('p', {}, o.source === 'AI_MODEL' ? 'What ChatGPT said:' : 'What AI Assist found:'), make('ul', {}, ...findings.map(f => make('li', {}, f)))) : null,
    make('label', { htmlFor: 'why' }, findings.length ? 'Anything to add? (optional)' : 'What looks wrong, and why?'), why,
    make('label', { htmlFor: 'expected' }, 'What did you expect? (optional)'), expected,
    make('label', { htmlFor: 'basis' }, 'What is that based on? (optional)'), basis, make('p', { className: 'dim' }, 'Such as a rule number, a nameplate or a hand calculation. Leave out customer and project names.'),
    make('details', {}, make('summary', {}, 'See everything that is sent'), all), make('p', { className: 'dim' }, 'Your account name goes with it. Do not use this result until you have checked it another way.'), say, make('div', { className: 'row' }, go, shut));
  const close = () => { box.close(); host.remove(); from?.focus?.(); };
  for (const e of [why, expected, basis]) e.oninput = show; show(); shut.onclick = close; box.oncancel = e => { e.preventDefault(); close(); }; ui.addEventListener('keydown', e => e.stopPropagation());
  go.onclick = async () => {
    const t = build(); if (!ready(t)) { tell('Say what looks wrong first.', true); why.focus(); return; }
    go.disabled = true; for (const e of [why, expected, basis]) e.disabled = true; tell('Sending…'); const r = await deliver(t); shut.textContent = 'Close';
    if (r.state === 'sent') { tell('Sent. Your ticket is ' + r.reference + '.'); go.remove(); }
    else if (r.state === 'held') { tell(LATER); go.remove(); }
    else { tell(r.state === 'refused' ? 'The server did not accept this report. Copy it and send it from the support page.' : 'This could not be sent or saved. Copy it and send it from the support page.', true); go.replaceWith(make('button', { type: 'button', onclick: async () => { try { await w.navigator.clipboard.writeText(words(t)); tell('Copied.'); } catch (e) { box.querySelector('details').open = true; tell('Copy the text above by hand.', true); } } }, 'Copy report')); }
    shut.focus();
  };
  ui.append(make('style', {}, CSS), box); d.body.append(host); box.showModal(); why.focus();
}
let flushing = false;
async function flush() {
  if (flushing || native() || w.navigator.onLine === false) return; flushing = true;
  try { for (const t of waiting(store())) { const r = await send(t, (a, b) => w.fetch(a, b)); if (r.state === 'later') break; drop(store(), t.id); } } finally { flushing = false; }
}
w.EWBFlag = { ...api, open, answered, flush };
function start() {
  w.addEventListener('online', flush); if (waiting(store()).length) w.setTimeout(flush, 3000);
  /* A drawing fills its page, so it puts the button in its own menu or results: any button marked data-flag-open. */
  d.addEventListener('click', e => { if (e.target.closest?.('[data-flag-open]')) open(); });
  if (!alone || tag?.dataset.button === 'none') return; const b = make('button', { type: 'button', className: 'no-print', id: 'ewb-flag-result' }, 'Report a questionable result'); b.style.cssText = 'display:block;box-sizing:border-box;max-width:100%;min-height:44px;margin:14px 0;padding:8px 14px;font:600 14px Inter,system-ui,sans-serif;border:1px solid currentColor;border-radius:10px;background:transparent;color:inherit;cursor:pointer'; b.onclick = () => open();
  (d.querySelector('main') || d.body).append(b);
}
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(typeof window === 'undefined' ? globalThis : window);
