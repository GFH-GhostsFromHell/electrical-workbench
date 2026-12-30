'use strict';
// The signed-in Home: search as you type, recent work, favourites and today's information. Invented accounts; no server is contacted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let answers = {};
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0], f = path.join(root, p);
  if (p.startsWith('/api/')) { const a = answers[p]; r.statusCode = a ? 200 : 503; r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify(a || {})); }
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const person = name => ({ '/api/profile': { username: name, displayName: name, subscriptionTier: 'TIER_1' }, '/api/client/bootstrap': { features: {} }, '/api/enterprise/access': {} });
server.listen(0, 'localhost', async () => {
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), origin = 'http://localhost:' + server.address().port;
  try {
    for (const width of [320, 390, 768, 1024, 1280, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' }), page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
      const home = async () => { await page.goto(origin + '/portal.html'); await page.waitForTimeout(500); };
      const fits = async what => assert.ok(await page.evaluate(w => document.documentElement.scrollWidth <= w, width), what + ' is wider than ' + width);
      // A new account, with nothing answering but the profile: no empty parts, and every link still there.
      answers = person('new'); await home(); await fits('a new Home');
      assert.deepEqual([await page.isVisible('#dashResume'), await page.isVisible('#todayWeather'), await page.isVisible('#todayNews'), await page.locator('#dashboardFavorites a').count()], [false, false, true, 8]);
      assert.equal(await page.locator('#dashKinds a').count(), 9);
      // Opening a tool makes it the first recent one.
      await page.click('#dashboardFavorites a[href="/box-fill.html"]'); await page.waitForURL('**/box-fill.html');
      answers = { ...person('new'), '/api/public/weather': { place: 'Toronto', sky: 'snow', words: 'Light <b>snow</b>', celsius: -3, night: false }, '/api/public/news/electrical': { items: [{ title: '<img src=x onerror=alert(1)>', type: 'OESC Bulletin', dateLabel: 'December 1, 2026' }] },
        '/api/sync/projects': [{ id: 'a', deleted: false, updatedAt: '2026-12-01T12:00:00Z', data: { name: 'Older job' } }, { id: 'b', deleted: false, updatedAt: '2026-12-20T12:00:00Z', data: { name: 'Newest job' } }, { id: 'c', deleted: true, updatedAt: '2026-12-28T12:00:00Z', data: { name: 'Deleted job' } }] };
      await home(); await fits('a used Home'); const recent = await page.locator('#dashboardRecent a').allTextContents();
      assert.equal(recent.length, 2); assert.match(recent[0], /box fill/i); assert.match(recent[1], /Newest job.*December 20/);
      assert.match(await page.textContent('#todayWeather'), /\u22123 \u00b0C, Light <b>snow<\/b>.*Toronto, Environment Canada/); assert.equal(await page.locator('#todayNews img, #todayWeather b').count(), 0, 'text from outside stays text');
      // Favourites come first and Home keeps eight tools.
      await page.evaluate(() => EWBToolState.favourite('burial-depth')); const tools = page.locator('#dashboardFavorites a');
      assert.deepEqual([await tools.count(), await tools.first().getAttribute('href')], [8, '/burial-depth.html']);
      // Search as you type, with the keyboard.
      await page.fill('#toolFinderSearch', 'motor'); assert.ok(await page.locator('#dashResults a').count() > 2); await fits('results');
      await page.press('#toolFinderSearch', 'ArrowDown'); await page.press('#toolFinderSearch', 'ArrowDown'); const second = page.locator('#dashResults a').nth(1);
      assert.deepEqual([await second.getAttribute('aria-selected'), await page.getAttribute('#toolFinderSearch', 'aria-activedescendant')], ['true', await second.getAttribute('id')]);
      await page.press('#toolFinderSearch', 'Escape'); assert.equal(await page.isVisible('#dashResults'), false);
      const where = (await second.getAttribute('href')).split(/[?#]/)[0]; await page.fill('#toolFinderSearch', 'motor '); await page.press('#toolFinderSearch', 'ArrowDown'); await page.press('#toolFinderSearch', 'ArrowDown'); await page.press('#toolFinderSearch', 'Enter'); await page.waitForURL(u => u.pathname === where);
      await home(); await page.fill('#toolFinderSearch', 'conduit'); await page.press('#toolFinderSearch', 'Enter'); await page.waitForURL('**/start.html?q=conduit');
      // Another person in the same browser starts with their own Home.
      answers = person('other'); await home(); assert.equal(await page.isVisible('#dashResume'), false); assert.equal(await page.locator('#dashboardFavorites .pin').count(), 0);
      assert.deepEqual(errors, []); await context.close();
    }
    console.log('Home passed at 6 widths: new and used accounts, search as you type, favourites, today, and a second person.');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); server.close(); }
});
