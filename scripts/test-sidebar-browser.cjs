'use strict';
// The website's menu stays on every page and is only made smaller or bigger. Invented accounts; no server is contacted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let tier = 'TIER_4', signedIn = true, left = 0, asked = 0;
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0], f = path.join(root, p === '/' ? 'index.html' : p);
  if (p === '/logout') { left++; signedIn = false; return r.end(); }
  if (p === '/api/profile') { asked++; r.statusCode = signedIn ? 200 : 401; r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify(signedIn ? { username: 'sam', displayName: 'Sam <b>Sample</b>', subscriptionTier: tier } : {})); }
  if (p.startsWith('/api/')) { r.statusCode = 503; r.setHeader('content-type', 'application/json'); return r.end('{}'); }
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  let body = fs.readFileSync(f); if (p === '/portal.html') body = String(body).replace('</body>', '<script src="/enterprise-team.js"></script><script src="/enterprise-deeplink.js"></script></body>'); // as PortalPageController does
  r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(body);
});
// These send the person on, or are never part of the signed-in site.
const SKIP = ['index', 'account', 'bend-instruction-lab', 'calculator-center', 'status'], VISITOR = ['privacy', 'support', 'terms', 'downloads', 'testers', 'move-work', 'account-deletion'];
server.listen(0, 'localhost', async () => {
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), origin = 'http://localhost:' + server.address().port;
  const fresh = async (width, more = {}) => { const context = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: 'block', ...more }), page = await context.newPage(); await page.route(u => !u.href.startsWith(origin), r => r.abort()); return { context, page }; };
  const menu = page => page.locator('#ewb-sidebar'), wait = (page, ms = 350) => page.waitForTimeout(ms), current = page => page.locator('#ewb-sidebar .row[aria-current]').allTextContents();
  const pages = fs.readdirSync(root).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).filter(n => !SKIP.includes(n)), problems = [];
  try {
    // Every page, both sizes: the menu is there, covers nothing, and makes no page scroll sideways that did not before.
    for (const size of ['full', 'small']) {
      const { context, page } = await fresh(1280), plain = await fresh(1280 - (size === 'full' ? 248 : 64)); await page.addInitScript(s => localStorage.setItem('ewb.sidebar.v1', s), size); await plain.page.addInitScript(() => { window.EWBSidebar = {}; });
      await page.goto(origin + '/portal.html'); await wait(page, 600);
      for (const name of pages) {
        await page.goto(origin + '/' + name + '.html'); await wait(page); const room = size === 'full' ? 248 : 64;
        const seen = await page.evaluate(() => { const m = document.getElementById('ewb-sidebar'); return { width: m ? m.getBoundingClientRect().width : 0, body: document.body.getBoundingClientRect().left, over: document.documentElement.scrollWidth - innerWidth, front: m ? document.elementFromPoint(20, 300) === m : false }; });
        if (seen.width !== room || seen.body < room || !seen.front) problems.push(name + ' ' + size + ' ' + JSON.stringify(seen));
        if (seen.over > 0) { await plain.page.goto(origin + '/' + name + '.html'); await wait(plain.page); const was = await plain.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (seen.over > was) problems.push(name + ' ' + size + ' is ' + seen.over + ' px too wide (was ' + was + ')'); }
      }
      await context.close(); await plain.context.close();
    }
    assert.deepEqual(problems, []);
    // It is made smaller with one press, and stays that way on the next page and after coming back.
    const { context, page } = await fresh(1440), errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto(origin + '/portal.html'); await wait(page, 700);
    assert.equal(await page.locator('.shell>.sidebar').isVisible(), false, 'one menu, not two'); assert.deepEqual(await current(page), ['Home']); assert.equal(await page.locator('#ewb-sidebar b').count(), 0, 'a name stays text'); assert.match(await page.locator('#ewb-sidebar .who').textContent(), /^Sam <b>Sample<\/b> · TIER 4$/);
    const old = await page.evaluate(() => [...document.querySelectorAll('.sidebar .nav>*')].filter(e => !e.hidden && !(e.id === 'adminNav' && e.style.display !== 'flex')).map(e => e.querySelector('.label').textContent));
    assert.deepEqual(await page.locator('#ewb-sidebar nav .row').allTextContents(), old, 'the same places as the menu in portal.html');
    await menu(page).getByRole('link', { name: 'Find a Tool' }).click(); await page.waitForURL('**/start.html'); await wait(page); assert.deepEqual(await current(page), ['Find a Tool']);
    const button = page.locator('#ewb-sidebar .size'); assert.equal(await button.getAttribute('aria-expanded'), 'true'); await button.focus(); await page.keyboard.press('Enter');
    assert.equal((await menu(page).boundingBox()).width, 64); assert.deepEqual([await button.getAttribute('aria-label'), await button.getAttribute('aria-expanded')], ['Make the menu bigger', 'false']);
    await menu(page).getByRole('link', { name: 'Equipment Troubleshooting' }).click(); await page.waitForURL('**/troubleshooting-kb.html'); await wait(page); assert.equal((await menu(page).boundingBox()).width, 64, 'still small on the next page'); assert.deepEqual(await current(page), ['Equipment Troubleshooting']);
    await page.reload(); await wait(page); assert.equal((await menu(page).boundingBox()).width, 64); await page.locator('#ewb-sidebar .size').click(); assert.equal((await menu(page).boundingBox()).width, 248);
    // Parts of the dashboard open from any page, and inside the dashboard without loading it again.
    await menu(page).getByRole('link', { name: 'Profile & Settings' }).click(); await page.waitForURL('**/portal.html#profile'); await wait(page, 700); assert.ok(await page.isVisible('#view-profile')); assert.deepEqual(await current(page), ['Profile & Settings']);
    await page.evaluate(() => { window.same = true; }); await menu(page).getByRole('link', { name: 'Business Team' }).click(); await wait(page); assert.ok(await page.isVisible('#view-enterprise') && await page.evaluate(() => window.same)); assert.deepEqual(await current(page), ['Business Team']);
    await menu(page).getByRole('link', { name: 'Home' }).click(); await wait(page); assert.ok(await page.isVisible('#view-dashboard') && !page.url().includes('#'));
    // Paper has no menu.
    await page.emulateMedia({ media: 'print' }); assert.deepEqual([await menu(page).isVisible(), await page.evaluate(() => getComputedStyle(document.documentElement).paddingLeft)], [false, '0px']); await page.emulateMedia({ media: null });
    // Phones and small windows keep their own header.
    await page.setViewportSize({ width: 390, height: 800 }); assert.equal(await menu(page).isVisible(), false); assert.ok(await page.locator('.shell>.sidebar').isVisible() && await page.evaluate(() => document.documentElement.scrollWidth <= 390)); await page.setViewportSize({ width: 1440, height: 800 });
    // Signing out clears the menu for the next person.
    await page.locator('#ewb-sidebar').getByRole('button', { name: 'Sign out' }).click(); await page.waitForURL(origin + '/'); await wait(page); assert.equal(left, 1); assert.equal(await page.evaluate(() => sessionStorage.getItem('ewb.sidebar.who.v1')), null); assert.equal(await menu(page).count(), 0); assert.deepEqual(errors, []); await context.close();
    // The Theme button never covers a page's title or links, on any window width.
    const narrow = await fresh(390), covered = []; for (const name of ['start', 'support', 'calculators', 'guided-calculators', 'advanced-calculations', 'field-suite', 'calculator-center']) {
      await narrow.page.goto(origin + '/' + name + '.html'); await wait(narrow.page);
      for (let width = 320; width <= 1000; width += 40) { await narrow.page.setViewportSize({ width, height: 800 }); if (await narrow.page.evaluate(() => { const t = document.getElementById('ewb-theme-button').getBoundingClientRect(); return [...document.querySelectorAll('body>header :is(strong,h1,p,a)')].some(e => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].some(r => r.width && r.right > t.left + 1 && r.left < t.right - 1 && r.bottom > t.top + 1 && r.top < t.bottom - 1); }); })) covered.push(name + ' ' + width); }
    }
    assert.deepEqual(covered, []); await narrow.context.close();
    // A visitor's public page shows no menu and asks the server nothing about an account.
    const visitor = await fresh(1280); asked = 0; for (const name of VISITOR) { await visitor.page.goto(origin + '/' + name + '.html'); await wait(visitor.page); assert.equal(await menu(visitor.page).count(), 0, name); } const before = asked;
    await visitor.page.goto(origin + '/burial-depth.html'); await wait(visitor.page); assert.equal(await menu(visitor.page).count(), 0, 'signed out'); assert.ok(before === 0, 'visitors: ' + before); await visitor.context.close();
    // A tool opened directly in a new tab has the menu, with only what the plan offers. A smaller window starts with icons.
    signedIn = true; tier = 'TIER_1'; const direct = await fresh(1100); await direct.page.goto(origin + '/burial-depth.html'); await wait(direct.page, 600); assert.equal((await menu(direct.page).boundingBox()).width, 64); assert.equal(await direct.page.locator('#ewb-sidebar nav .row').count(), 8); await direct.context.close();
    // The apps have their own menus.
    for (const userAgent of ['Mozilla/5.0 (Linux; Android 14; Tablet; wv) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Safari/537.36 ElectricalWorkbenchApp/Android']) { const app = await fresh(1280, { userAgent }); await app.page.goto(origin + '/burial-depth.html'); await wait(app.page, 500); assert.equal(await menu(app.page).count(), 0, userAgent); await app.context.close(); }
    const desk = await fresh(1280); await desk.page.addInitScript(() => { window.chrome = Object.assign(window.chrome || {}, { webview: {} }); }); await desk.page.goto(origin + '/burial-depth.html'); await wait(desk.page, 500); assert.equal(await menu(desk.page).count(), 0, 'Windows app'); await desk.context.close();
    console.log('The menu passed on ' + pages.length + ' pages in both sizes, with dashboard parts, print, phones, sign-out, visitors and the apps.');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); server.close(); }
});
