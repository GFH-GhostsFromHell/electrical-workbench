'use strict';
// One Service demand tool: each building opens its own questions and applies its own rule. Answers below were worked out by hand.
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core'), root = path.resolve(__dirname, '../portal/src/main/resources/static');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), shots = process.env.SCREENSHOT_DIR;
  try {
    for (const [width, theme] of [[320, 'daylight'], [390, 'midnight'], [430, 'workshop'], [1280, 'contrast']]) {
      const c = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), bad = [], calls = [];
      await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.setDefaultTimeout(8000);
      p.on('pageerror', e => bad.push(e.message)); p.on('request', q => { if (q.url().includes('/api/calculators/')) calls.push(q.url()); });
      await p.goto(base + '/guided-calculators.html?tool=service');
      const run = async () => { await p.locator('#service .btn', { hasText: 'Calculate & explain' }).click(); return p.locator('#o_service').textContent(); }, pick = v => p.locator('#s_occ').selectOption(v), shown = () => p.locator('#serviceComponents .field:visible input').evaluateAll(l => l.map(e => e.id));
      const fits = async at => { const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(o <= 1, `${at} is ${o}px too wide at ${width}`); };
      const shot = async name => { if (shots) await p.screenshot({ path: path.join(shots, `${name}-${width}.png`), fullPage: true }); };
      // House, 150 m² with a range: 6000 + 6000 W is under the 24 kW Code minimum, so 100 A at 240 V.
      assert.match(await run(), /Demand load = 24000 VA[^]*Service current = 100\.00 A/); assert.ok(!await p.locator('#s_ph').isVisible()); await fits('House'); await shot('house');
      // Apartment, suites alike: 12 suites at 5 + 6 = 11 kW each, 11 × (1 + 1.3 + 0.8 + 1.75) = 53.35 kW.
      await pick('Apartment / multi-suite'); assert.doesNotMatch(await p.locator('#o_service').textContent(), /24000/, 'The last building is cleared'); assert.match(await run(), /53\.35 kW/); await fits('Same suites');
      // Suites that differ: 12 + 0.65 × 18.5 = 24.025 kW, 66.69 A at 208 V 3-phase.
      await p.locator('#s_suites').selectOption('Suites differ'); assert.deepEqual(await shown(), ['sm_list', 'sm_hvac', 'sm_ev', 'sm_common']);
      await p.fill('#sm_list', '8, 10.5, 12'); assert.match(await run(), /Next 2 at 65%: 18\.50 kW × 0\.65 = 12\.03 kW[^]*24\.03 kW[^]*66\.69 A/); await fits('Suites differ'); await shot('suites-differ');
      const picture = p.locator('#service .ewb-visual'); assert.match(await picture.innerText(), /66\.69 A/); await p.fill('#sm_common', '8'); assert.match(await picture.innerText(), /Inputs changed/); assert.doesNotMatch(await picture.innerText(), /66\.69/); assert.match(await run(), /30\.03 kW/);
      await p.fill('#sm_list', '6 x 8, 12'); await p.fill('#sm_common', '0'); assert.match(await run(), /Demand load = 32800 VA/); // 12 + 0.65 × 16 + 0.40 × 16 + 0.25 × 16
      for (const t of ['', '12', '12, x', '12,,8', '12 8', '0 x 8, 12', '-8, 12']) { await p.fill('#sm_list', t); assert.match(await run(), /^Check inputs/, t); }
      for (const [b, want] of [['School', /RULE \][^]*8-204/], ['Hospital', /8-206/], ['Industrial / other', /8-210/]]) { await pick(b); assert.match(await run(), want); await fits(b); }
      await p.fill('#so_heat', '-5'); assert.match(await run(), /^Check inputs.*not negative/);
      // Own factors: every factor can be seen and counts all of the load until it is changed. 150 kVA at 600 V is 144.34 A.
      await pick('My own demand factors'); assert.equal(await p.locator('[id^=s_df]:visible').count(), 6); await p.fill('#s_va2', '50000'); assert.match(await run(), /Demand load = 150000 VA[^]*144\.34 A/); await fits('Own factors'); await shot('own-factors');
      await p.fill('#s_df2', '0'); assert.match(await run(), /^Check inputs.*left out/);
      await pick('Hotel / motel'); assert.match(await p.locator('#s_hint').innerText(), /Up to 900 m²/); await pick('My own demand factors'); await p.fill('#s_df2', '1'); assert.match(await run(), /150000 VA/);
      // A saved draft brings back the building and its numbers.
      await pick('Apartment / multi-suite'); await p.locator('#s_suites').selectOption('Suites differ'); await p.fill('#sm_list', '9, 7'); await p.fill('#s_v', '600');
      const back = await p.evaluate(() => { const kept = [...document.querySelectorAll('#service.active input,#service.active select')].filter(e => e.id && !e.disabled).map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]); const set = (e, v) => { e[e.type === 'checkbox' ? 'checked' : 'value'] = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }; set(document.getElementById('s_occ'), 'School'); for (const [id, v] of kept) set(document.getElementById(id), v); return [document.getElementById('s_v').value, document.getElementById('sm_list').value, document.getElementById('sm_list').closest('.field').hidden, kept.length]; });
      assert.deepEqual(back, ['600', '9, 7', false, 8]);
      await p.goto(base + '/power-design.html#generator'); assert.equal(await p.getByText(/mixed-suite/i).count(), 0); assert.equal(await p.locator('#apartments').count(), 0);
      assert.deepEqual(bad, []); assert.deepEqual(calls, [], 'Works without the server'); await c.close();
    }
    console.log('Service demand passed: every building, suites that differ, own factors, drafts, four widths and themes, no server calls.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
