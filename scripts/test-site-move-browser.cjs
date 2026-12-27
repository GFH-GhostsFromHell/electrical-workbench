'use strict';
/* Opens both production addresses in a real browser, answered from this checkout: nothing reaches the internet.
 * Usage: PLAYWRIGHT_MODULE=<path> node scripts/test-site-move-browser.cjs [screenshot folder] */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { NEW, OLD, DONE } = require('../portal/src/main/resources/static/site-move.js');
const files = path.join(__dirname, '../portal/src/main/resources/static'), shots = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const drawings = names => JSON.stringify({ current: names[0], drawings: Object.fromEntries(names.map(n => [n, { id: n, items: [{ id: 'i' }], wires: [] }])) });
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const open = async options => {
    const context = await browser.newContext(options);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (![NEW, OLD, 'https://other.example'].includes(url.origin)) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
      const file = path.join(files, url.pathname === '/' ? 'index.html' : path.basename(url.pathname));
      return fs.existsSync(file) ? route.fulfill({ contentType: types[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }) : route.fulfill({ status: 404, body: '' });
    });
    return context;
  };
  const get = (page, key) => page.evaluate(k => localStorage.getItem(k), key), put = (page, items) => page.evaluate(all => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, items);
  try {
    for (const width of [320, 390, 1100]) {
      const context = await open({ viewport: { width, height: 800 } }), old = await context.newPage(), fresh = await context.newPage();
      await old.goto(OLD + '/start.html'); assert.equal(await old.getByRole('button', { name: 'Copy my work' }).count(), 0, 'offered with nothing to copy');
      await put(old, { 'ewb.oneLine.v1': drawings(['old', 'both']), 'ewb.strutRack.project.v1': '{"rack":1}', 'ewb.theme.v1': 'midnight' });
      await fresh.goto(NEW + '/move-work.html'); await put(fresh, { 'ewb.oneLine.v1': drawings(['both', 'new']) });
      await old.goto(OLD + '/start.html'); const button = old.getByRole('button', { name: 'Copy my work' }); await button.waitFor();
      assert.ok((await button.boundingBox()).height >= 44, 'button is too small');
      assert.ok(await old.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sideways scrolling at ' + width);
      if (shots) await old.screenshot({ path: path.join(shots, 'offer-' + width + '.png') });
      const [popup] = await Promise.all([context.waitForEvent('page'), button.click()]);
      await popup.getByText('Your saved work is here now.').waitFor(); await old.getByText('Copied to electricalworkbench.ca').waitFor();
      if (shots) await popup.screenshot({ path: path.join(shots, 'copied-' + width + '.png') });
      assert.deepEqual(Object.keys(JSON.parse(await get(fresh, 'ewb.oneLine.v1')).drawings).sort(), ['both', 'new', 'old']);
      assert.equal(await get(fresh, 'ewb.strutRack.project.v1'), '{"rack":1}'); assert.equal(await get(fresh, DONE), null);
      assert.equal(Object.keys(JSON.parse(await get(old, 'ewb.oneLine.v1')).drawings).length, 2, 'the old copy changed');
      await old.reload(); assert.equal(await old.getByRole('button', { name: 'Copy my work' }).count(), 0, 'offered twice');
      await context.close();
    }
    // No other site can write here, even when it opened the page.
    const context = await open(), other = await context.newPage(); await other.goto('https://other.example/terms.html');
    const [popup] = await Promise.all([context.waitForEvent('page'), other.evaluate(address => { window.w = window.open(address); }, NEW + '/move-work.html')]);
    await popup.waitForLoadState(); await other.evaluate(() => window.w.postMessage({ type: 'ewb-move-items', items: { 'ewb.oneLine.v1': 'bad' } }, '*')); await popup.waitForTimeout(300);
    assert.equal(await get(popup, 'ewb.oneLine.v1'), null, 'another site wrote saved work');
    // Never offered at the new address.
    const page = await context.newPage(); await page.goto(NEW + '/move-work.html'); await put(page, { 'ewb.oneLine.v1': drawings(['a']) }); await page.goto(NEW + '/start.html'); await page.waitForTimeout(300);
    assert.equal(await page.getByRole('button', { name: 'Copy my work' }).count(), 0, 'offered at the new address');
    console.log('Saved work is copied between addresses at 320, 390 and 1100 px; nothing is replaced, removed or accepted from another site.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
