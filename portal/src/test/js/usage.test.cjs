'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const at = f => fs.readFileSync(path.join(__dirname, '../../main/resources/static', f), 'utf8');
const wait = () => new Promise(r => setTimeout(r, 5));

/* A page small enough to see everything the script does to it. */
function page(url, { saved = {}, id = 'G-TEST12345', agent = 'Mozilla/5.0 Chrome/140 Safari/537.36', referrer = '', app } = {}) {
  const found = new Map(), scripts = [], asked = [], cleared = [], store = new Map(Object.entries(saved));
  const make = tag => ({ tag, style: {}, kids: [], setAttribute() { }, append(...k) { this.kids.push(...k); }, remove() { found.delete(this.id); }, set textContent(v) { this.kids = v ? [v] : []; }, get textContent() { return this.kids.map(k => typeof k === 'string' ? k : k.textContent).join(''); } });
  const add = el => { if (el.id) found.set(el.id, el); };
  const document = { readyState: 'complete', referrer, documentElement: { dataset: {} }, createElement: make, getElementById: k => found.get(k) || null, head: { append: s => scripts.push(s.src) }, body: { append: add }, addEventListener() { }, get cookie() { return '_ga=1; _ga_X=2; JSESSIONID=3'; }, set cookie(v) { cleared.push(v); } };
  const window = { document, navigator: { userAgent: agent, maxTouchPoints: 0 }, location: new URL(url), localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v) }, fetch: async u => { asked.push(u); return { ok: true, json: async () => ({ measurementId: id }) }; } };
  if (app) window.EWBPages = [];
  window.self = window.top = window;
  if (/privacy/.test(url)) { const host = make('p'); host.id = 'usage-choice'; add(host); }
  vm.runInNewContext(at('usage.js'), { window, URL, Date, Object });
  return { window, store, scripts, asked, cleared, found, press: text => found.get('ewb-usage-ask').kids.find(k => k.textContent === text).onclick() };
}
const HOME = 'https://electricalworkbench.ca/';

test('nothing is requested from Google before a yes', async () => {
  const p = page(HOME); await wait();
  assert.ok(p.found.has('ewb-usage-ask')); assert.deepEqual(p.scripts, []); assert.equal(p.window.dataLayer, undefined);
  p.press('No'); assert.deepEqual(p.scripts, []); assert.equal(p.store.get('ewb.usage.v1'), 'no'); assert.ok(!p.found.has('ewb-usage-ask'));
  const again = page(HOME, { saved: { 'ewb.usage.v1': 'no' } }); await wait();
  assert.ok(!again.found.has('ewb-usage-ask')); assert.deepEqual(again.scripts, []);
});
test('a yes counts the page, without the query, hash or full referrer, and with advertising refused', async () => {
  const p = page(HOME + 'start.html?token=abc#job-12', { referrer: 'https://www.google.com/search?q=private' }); await wait(); p.press('Yes');
  assert.deepEqual(p.scripts, ['https://www.googletagmanager.com/gtag/js?id=G-TEST12345']);
  const sent = JSON.stringify(p.window.dataLayer.map(a => [...a]));
  assert.ok(!/token|job-12|private/.test(sent), sent);
  const config = [...p.window.dataLayer.find(a => a[0] === 'config')][2], consent = [...p.window.dataLayer[0]];
  assert.equal(config.page_location, HOME + 'start.html'); assert.equal(config.page_referrer, 'https://www.google.com/');
  assert.equal(config.allow_google_signals, false); assert.deepEqual([consent[0], consent[2].ad_storage, consent[2].ad_user_data], ['consent', 'denied', 'denied']);
});
test('a calculator is never covered by the question, but is counted after a yes elsewhere', async () => {
  const quiet = page(HOME + 'box-fill.html'), landing = page(HOME + 'tools/box-fill-calculator'); await wait(); assert.ok(landing.found.has('ewb-usage-ask')); assert.ok(!quiet.found.has('ewb-usage-ask')); assert.deepEqual(quiet.scripts, []);
  const agreed = page(HOME + 'box-fill.html', { saved: { 'ewb.usage.v1': 'yes' } }); await wait(); assert.equal(agreed.scripts.length, 1);
});
test('the apps and an unset server stay silent', async () => {
  const yes = { 'ewb.usage.v1': 'yes' };
  for (const agent of ['Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) Chrome/140', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605', 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36 Edg/140 EWBWindows/1']) {
    const p = page(HOME, { agent, saved: yes }); await wait(); assert.deepEqual([p.scripts, p.asked], [[], []], agent);
  }
  const packaged = page(HOME, { app: true, saved: yes }); await wait(); assert.deepEqual(packaged.asked, []);
  const off = page(HOME, { id: '', saved: yes }); await wait(); assert.deepEqual(off.scripts, []); assert.ok(!off.found.has('ewb-usage-ask'));
});
test('the privacy page turns it off again and removes only the analytics cookies', async () => {
  const p = page(HOME + 'privacy.html', { saved: { 'ewb.usage.v1': 'yes' } }); await wait();
  const box = p.found.get('usage-choice').kids[0].kids[0]; assert.equal(box.checked, true);
  box.checked = false; box.onchange();
  assert.equal(p.store.get('ewb.usage.v1'), 'no'); assert.equal(p.window['ga-disable-G-TEST12345'], true);
  assert.ok(p.cleared.length && p.cleared.every(c => /^_ga/.test(c)), p.cleared.join());
});
test('the shared theme file loads it on the public website only', () => {
  assert.match(at('workbench-theme.js'), /hostname==='electricalworkbench\.ca'&&w\.self===w\.top&&!w\.EWBPages/);
  assert.match(at('privacy.html'), /id="usage"/);
});
