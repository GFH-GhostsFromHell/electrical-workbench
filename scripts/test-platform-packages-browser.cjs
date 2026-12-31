'use strict';
// Opens every listed tool from only the files each app packs, on a small phone screen. A file the app forgot to pack, a script that stops,
// a control without a name or a page wider than the screen fails. Run: node scripts/test-platform-packages-browser.cjs [web,android,windows,ios]
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), pages = path.join(root, 'portal/src/main/resources/static'), own = path.join(root, 'windows-client-preview/Pages'), { packs } = require('./parity-matrix.cjs');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' }, tools = JSON.parse(fs.readFileSync(path.join(pages, 'tool-directory.json'), 'utf8'));
// There is no server here, so a page that asks for account data gets no answer, as with no signal.
// The apps never ask for these: they are the website's own. The PDF reader for the iPhone is made while packaging.
const expected = /^\/(?:field-tools-sw\.js|google-link\.js|pdf-packed\.js)/;
// Tier 3 and up. The website's offline copy is shared by every account on the device, so it must not hold these. The page has to work without them. Every app must pack them.
const byTier = new Set([...fs.readFileSync(path.join(root, 'portal/src/main/java/com/example/remoteportal/web/PlanRouteFilesController.java'), 'utf8').match(/FILES=Set\.of\(([^)]*)\)/)[1].matchAll(/"([^"]+)"/g)].map(m => '/' + m[1]));
// What each app's own browser says it is. The website's menu and visitor count stay out of the apps by it.
const AGENT = { android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 ElectricalWorkbenchApp/Android', ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' };
(async () => {
  const held = packs(), browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = []; let opened = 0;
  try {
    for (const app of (process.argv[2] || 'web,android,windows,ios').split(',')) {
      const set = app === 'web' ? held.webOffline : held[app]; assert.ok(set?.size > 50, app + ' packs nothing');
      if (app === 'web') for (const f of byTier) assert.ok(!set.has(f.slice(1)), 'the shared offline copy holds ' + f);
      const file = name => [pages, ...(app === 'windows' ? [own] : [])].map(d => path.join(d, name)).find(f => set.has(name) && fs.existsSync(f));
      const server = http.createServer((q, r) => { const name = new URL(q.url, 'http://x').pathname.slice(1), f = file(name); if (name.startsWith('api/')) return q.socket.destroy(); if (!f) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[name.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); });
      await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = 'http://127.0.0.1:' + server.address().port;
      for (const tool of tools) {
        if (!file(tool.path.split(/[?#]/)[0].slice(1))) continue;
        const c = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block', ...(AGENT[app] ? { userAgent: AGENT[app] } : {}) }), p = await c.newPage(), say = m => problems.push(`${app} ${tool.id}: ${m}`);
        if (app === 'windows') await p.addInitScript(() => { window.chrome = Object.assign(window.chrome || {}, { webview: {} }); }); // as WebView2 does
        p.on('pageerror', e => say(e.message)); p.on('response', r => { const at = new URL(r.url()).pathname; if (r.status() >= 400 && !expected.test(at) && !(app === 'web' && byTier.has(at))) say('does not pack ' + at); });
        await c.route('**/*', r => /^(?:blob|data):/.test(r.request().url()) || r.request().url().startsWith(base) ? r.continue() : r.abort());
        await p.goto(base + tool.path); await p.waitForTimeout(200);
        const seen = await p.evaluate(() => {
          const name = e => (e.getAttribute('aria-label') || e.title || (e.getAttribute('aria-labelledby') || '').split(' ').map(i => document.getElementById(i)?.textContent || '').join('') || [...(e.labels || [])].map(l => l.textContent).join('') || e.textContent || e.value || '').trim();
          return { broken: [...document.images].filter(i => i.checkVisibility() && i.complete && !i.naturalWidth && i.getAttribute('src')).map(i => i.getAttribute('src').slice(0, 90)), words: document.body.innerText.trim().length, over: document.documentElement.scrollWidth - innerWidth, bare: [...document.querySelectorAll('input:not([type=hidden]),select,textarea,button,a[href]')].filter(e => e.checkVisibility() && !name(e)).map(e => e.outerHTML.slice(0, 90)) };
        });
        seen.broken.forEach(b => say('shows a broken picture: ' + b));
        if (seen.words < 200) say('is nearly empty'); if (seen.over > 1) say(`is ${seen.over} px wider than the screen`); seen.bare.forEach(b => say('has a control without a name: ' + b)); opened++; await c.close();
      }
      server.close();
    }
  } finally { await browser.close(); }
  assert.deepEqual([...new Set(problems)], []); console.log(`Packed tools passed: ${opened} openings from each app's own files.`);
})().catch(e => { console.error(e.message); process.exit(1); });
