'use strict';
// Signs in, opens the start page once, cuts the connection, then opens every tool that every plan has and works some of them out.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'tool-directory.json'), 'utf8'));
// These ask the portal for each answer, or for a plan. Offline they stay closed.
const ONLINE = ['installation-route-planner', 'power', 'code-updates'];
// Given by tier, so never kept here. The page that uses them works without them.
const BY_TIER = fs.readdirSync(root).filter(f => f.startsWith('plan-route')).map(f => '/' + f);
const asked = [], server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); asked.push(u.pathname); const json = v => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(v)); };
  if (u.pathname === '/api/profile') return json({ username: 'worker-a' }); if (u.pathname.startsWith('/api/')) return json(u.pathname.startsWith('/api/sync') ? [] : {});
  const f = path.join(root, path.basename(u.pathname)); if (!path.basename(u.pathname) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
});
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const at = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  try {
    const c = await browser.newContext({ viewport: { width: 390, height: 800 } }), p = await c.newPage(), errors = []; p.on('pageerror', e => errors.push(p.url() + ' ' + e.message));
    await p.goto(at + '/start.html'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller);
    // The connection really goes away: the server stops as well.
    await c.setOffline(true); server.closeAllConnections(); await new Promise(d => server.close(d)); const before = asked.length;
    await p.goto(at + '/start.html'); await p.waitForFunction(() => /^No connection/.test(document.getElementById('accountStatus').textContent)); assert.ok(await p.locator('.task').count() > 3);
    const failed = [];
    for (const t of catalog.filter(t => !ONLINE.includes(t.id))) {
      const missing = []; const note = r => { const u = new URL(r.url()); if (u.origin === at && !u.pathname.startsWith('/api/') && !(t.id === 'symbol-count' && BY_TIER.includes(u.pathname))) missing.push(u.pathname); }; p.on('requestfailed', note);
      try { await p.goto(at + t.path); await p.waitForTimeout(120); const seen = await p.evaluate(() => ({ at: location.pathname, text: document.body.innerText.trim().length })); if (seen.at !== t.path.split(/[?#]/)[0] || seen.text < 150) failed.push(t.id + ' opened ' + JSON.stringify(seen)); } catch (e) { failed.push(t.id + ' ' + e.message.split('\n')[0]); }
      p.off('requestfailed', note); if (missing.length) failed.push(t.id + ' is missing ' + missing.join(', '));
    }
    assert.deepEqual(failed, []); assert.deepEqual(errors, []);
    await p.goto(at + '/plan-takeoff.html'); await p.click('#ptSample'); await p.waitForFunction(() => document.getElementById('ptBusy').hidden && !document.getElementById('ptSide').hidden); await p.click('#ptTabRoute'); assert.match(await p.innerText('#ptPanel'), /Routes are part of Tier 3[^]*connect to the internet/);
    assert.deepEqual(await p.evaluate(async () => { const kept = []; for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) kept.push(new URL(q.url).pathname); return kept.filter(x => x.startsWith('/plan-route')); }), []);
    // Answers, not just pages. The motor worksheet normally asks the server.
    await p.goto(at + '/calculators.html?section=s28&tab=0'); await p.locator('.section.active button:visible', { hasText: 'Calculate' }).first().click(); await p.waitForFunction(() => /\d+(\.\d+)? ?A/.test(document.querySelector('.section.active').innerText.split('Calculate').pop())); assert.doesNotMatch(await p.locator('.section.active').innerText(), /Failed to fetch|HTTP \d/);
    await p.goto(at + '/box-fill.html'); assert.match(await p.innerText('#summary'), /147\.6 \/ 344\.1 mL/); await p.click('#ewbKeep > summary'); await p.click('[data-keep=save]'); assert.match(await p.innerText('.keep-say'), /^Saved/); await p.reload(); assert.match(await p.innerText('#ewbKeep > summary'), /1 saved/);
    await p.goto(at + '/calculation-report.html'); await p.getByText('Circuit designs (1)').waitFor();
    // A page given by plan is not kept.
    await assert.rejects(p.goto(at + '/engineering-power.html')); assert.equal(asked.length, before);
    console.log('Website offline passed: ' + (catalog.length - ONLINE.length) + ' of ' + catalog.length + ' tools open without a connection.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
