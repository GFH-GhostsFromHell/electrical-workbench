'use strict';
// Going back from a tool must return to the same search in Find a tool. No server is contacted; the account is invented.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0], f = path.join(root, p);
  // The account answers late, as it does on a slow connection, and draws the list a second time.
  if (p === '/api/profile') return setTimeout(() => { r.setHeader('content-type', 'application/json'); r.end('{"username":"sample","displayName":"Sam Sample","subscriptionTier":"TIER_3"}'); }, 250);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
server.listen(0, 'localhost', async () => {
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), origin = 'http://localhost:' + server.address().port;
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 700 }, serviceWorkers: 'block' }), page = await context.newPage();
      const look = () => page.evaluate(() => ({ q: document.getElementById('query').value, category: document.querySelector('.filter[aria-pressed=true]').dataset.category, y: Math.round(scrollY), shown: document.querySelectorAll('#catalog .task').length, clear: !document.getElementById('clearSearch').hidden }));
      const same = async (was, how) => { await page.waitForSelector('#catalog .task'); await page.waitForTimeout(500); const now = await look(); assert.equal(now.q, was.q, how); assert.equal(now.category, was.category, how); assert.equal(now.shown, was.shown, how); assert.ok(Math.abs(now.y - was.y) < 3, how + ': ' + was.y + ' became ' + now.y); };
      const leave = async n => { await page.locator('#catalog .task .open').nth(n).click(); await page.waitForURL(u => !u.pathname.endsWith('/start.html')); };
      await page.goto(origin + '/start.html?category=calculations'); await page.waitForTimeout(500);
      // Browse to another category than the address names, go down the list, open a tool.
      await page.click('.filter[data-category=installation]'); await page.evaluate(() => scrollTo(0, 500)); let was = await look(); assert.ok(was.y > 300);
      await page.locator('#catalog .task .open').nth(5).evaluate(a => a.click()); await page.waitForURL(u => !u.pathname.endsWith('/start.html')); await page.goBack(); await same(was, 'Back, ' + width);
      // A search, then the worksheet's own link, which names a category.
      await page.click('.filter[data-category=all]'); await page.fill('#query', 'motor'); was = { ...(await look()), y: await page.evaluate(() => Math.round(scrollY)) };
      await page.locator('#catalog .task .open').nth(1).evaluate(a => a.click()); await page.waitForURL(u => !u.pathname.endsWith('/start.html'));
      await page.evaluate(() => { const a = document.createElement('a'); a.href = '/start.html?category=calculations'; document.body.append(a); a.click(); }); await page.waitForURL('**/start.html*'); await same(was, 'a worksheet link, ' + width);
      // Home's own links still decide what is shown.
      await page.goto(origin + '/portal.html'); await page.evaluate(() => { const a = document.createElement('a'); a.href = '/start.html?category=testing'; document.body.append(a); a.click(); }); await page.waitForURL('**/start.html*'); await page.waitForTimeout(400);
      let now = await look(); assert.deepEqual([now.q, now.category, now.y, now.clear], ['', 'testing', 0, true], 'a category from Home');
      await page.click('#clearSearch'); now = await look(); assert.deepEqual([now.q, now.category, now.clear], ['', 'all', false], 'Clear search');
      await page.fill('#query', 'zzzz'); assert.ok(await page.locator('#none svg').isVisible() && await page.evaluate(w => document.documentElement.scrollWidth <= w, width));
      // The next person to sign in in this tab does not see it.
      await page.goto(origin + '/index.html'); assert.equal(await page.evaluate(() => sessionStorage.getItem('ewb.finder.v1')), null, 'sign-in clears it');
      await context.close();
    }
    console.log('Going back to Find a tool passed at 390 and 1280 px: Back, a worksheet link, Home links, Clear and sign-in.');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); server.close(); }
});
