'use strict';
// AI Assist inside the real calculators: it opens on every page, changes nothing before the person agrees, and then gives the same answer as typing by hand.
// Needs Playwright (PLAYWRIGHT_MODULE, CHROME_BIN); axe-core (AXE_MODULE) adds a readability check of the open panel.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let axe = ''; try { axe = fs.readFileSync(require.resolve(process.env.AXE_MODULE || 'axe-core/axe.min.js'), 'utf8'); } catch (e) { console.log('axe-core not found: the readability check is skipped.'); }
const pages = [...new Set(JSON.parse(fs.readFileSync(path.join(root, 'tool-directory.json'), 'utf8')).map(t => t.path))].filter(a => { const f = path.join(root, a.split(/[?#]/)[0]); return fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes('src="/ai-assist.js"'); });
let sharing = false, sent = [];
const server = http.createServer((q, r) => { const name = q.url.split('?')[0], f = path.join(root, path.basename(name)), json = x => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(x)); };
  if (sharing && name === '/api/chatgpt/status') return json({ sharingEnabled: true }); if (sharing && name === '/api/chatgpt/models') return json({ models: [{ slug: 'm1' }] });
  if (sharing && name === '/api/chatgpt/respond') { let b = ''; q.on('data', c => b += c); q.on('end', () => { sent.push(JSON.parse(b)); json({ text: 'The drop is high. <img src=x onerror=alert(1)>\nSET: One-way run (m) = 20\nSET: Main bus = 5' }); }); return; }
  if (name.startsWith('/api/')) return q.socket.destroy(); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  const open = async (at, o = {}) => { const c = await browser.newContext({ viewport: { width: o.width || 390, height: 800 }, serviceWorkers: 'block' }); if (o.theme) await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), o.theme); const p = await c.newPage(); p.bad = []; p.on('pageerror', e => p.bad.push(String(e))); await p.goto(base + at); await p.waitForTimeout(200); return p; };
  // The button sits in the page's header, or in a slim row at the top, and never floats over an input.
  const start = async p => { if (await p.locator('#ewb-assist #panel').isVisible()) return; for (const b of await p.locator('.ewb-assist-spot .opener').all()) if (await b.isVisible()) return b.click(); assert.fail('no visible AI Assist button on ' + p.url()); };
  const ask = async (p, words) => { await start(p); await p.locator('#ewb-assist #ask').fill(words); await p.locator('#ewb-assist #go').click(); await p.waitForTimeout(150); };
  try {
    let few = [];
    for (const at of pages) { const p = await open(at); await start(p); await p.waitForTimeout(80); assert.ok(await p.locator('#ewb-assist #panel').isVisible(), at); assert.ok((await p.locator('#ewb-assist #where').textContent()).length > 2, at + ' has no name');
      const c = await p.evaluate(() => { const c = EWBAssistPage.context(); return { n: c.fields.length, bad: c.fields.filter(f => /password|e-?mail|verified .* before|i have/i.test(f.label)).map(f => f.label) }; }); assert.deepEqual(c.bad, [], at); assert.equal(await p.locator('.ewb-theme-floating').count(), 0, at + ' has a floating button'); if (!c.n) few.push(at); assert.deepEqual(p.bad, [], at); await p.context().close(); }
    // Pages that start on a menu of tools have no inputs until one is chosen.
    for (const at of few) assert.match(at, /advanced-calculations|wire-connector|bend-calcs|power-design/, at + ' shows AI Assist no inputs');

    // A folded setting can still be set, and its fold opens so the person sees the change.
    { const f = await open('/panel-load-balancing.html'); assert.equal(await f.locator('#settings').evaluate(e => e.open), false); await ask(f, 'main breaker 125 A'); await f.locator('#ewb-assist #more button.main').click(); await f.waitForTimeout(400); assert.equal(await f.locator('#main').inputValue(), '125'); assert.equal(await f.locator('#settings').evaluate(e => e.open), true); assert.match(await f.locator('#mainLabel').innerText(), /125 A main breaker/); assert.equal(await f.evaluate(() => EWBAssistPage.context().fields.some(x => /Tandem load B/i.test(x.group || ''))), false); await f.context().close(); }

    const p = await open('/circuit-sizing.html'), run = p.locator('#oneWayLengthM'), before = await run.inputValue(); await ask(p, '35 A load at 600 V three-phase, 150 ft away'); assert.equal(await run.inputValue(), before, 'nothing changes before the person agrees');
    await p.locator('#ewb-assist #more button.main').click(); await p.waitForTimeout(600); assert.equal(await run.inputValue(), '45.72'); const by = await p.locator('#result').innerText(); assert.match(await p.locator('#ewb-assist #more').innerText(), /reported/);
    const q = await open('/circuit-sizing.html'); await q.getByLabel('Actual load (A)').fill('35'); await q.locator('#oneWayLengthM').fill('45.72'); await q.getByRole('button', { name: /Review this circuit/ }).click(); await q.waitForTimeout(400); assert.equal(by.replace(/\d{4}-\d\d-\d\dT\S+/g, ''), (await q.locator('#result').innerText()).replace(/\d{4}-\d\d-\d\dT\S+/g, ''), 'same answer as typing it');
    await p.locator('#ewb-assist #more').getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(200); assert.equal(await run.inputValue(), before, 'undo puts it back');

    // The iPhone app opens packaged pages from a folder, with their script addresses made local. Nothing may depend on a server there.
    const folder = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ewb-')); for (const f of fs.readdirSync(root)) if (/\.(html|js|css)$/.test(f)) { const body = fs.readFileSync(path.join(root, f), 'utf8'); fs.writeFileSync(path.join(folder, f), f.endsWith('.html') ? body.replace(/((?:src|href)=")\/([\w-]+\.(?:js|css))(?:\?[^"]*)?"/g, '$1$2"') : body); }
    const l = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage(); await l.goto('file://' + folder + '/circuit-sizing.html'); await l.waitForTimeout(200); await ask(l, '35 A load, 150 ft away'); assert.equal(await l.locator('#ewb-assist #where').textContent(), 'Circuit sizing, ampacity & voltage drop'); await l.locator('#ewb-assist #more button.main').click(); await l.waitForTimeout(600); assert.equal(await l.locator('#oneWayLengthM').inputValue(), '45.72'); fs.rmSync(folder, { recursive: true, force: true });

    // A better tool opens with the same words, once.
    await ask(p, 'transformer 45 kVA 600 V to 208 V'); await p.locator('#ewb-assist .tools button', { hasText: 'Transformer sizing' }).click(); await p.waitForTimeout(1000); assert.match(p.url(), /guided-calculators\.html/); assert.match(await p.locator('#ewb-assist #more').innerText(), /45 kVA/); assert.equal(await p.evaluate(() => localStorage.getItem('ewb.assist.request')), null);

    // The person's own ChatGPT: sent only when pressed, shown as text, and its suggestion still waits for a yes.
    sharing = true; const g = await open('/circuit-sizing.html'); await ask(g, 'Is this drop acceptable?'); await g.locator('#ewb-assist [value=external]').check(); await g.locator('#ewb-assist #explain').click(); assert.equal(sent.length, 0); await g.getByRole('button', { name: 'Ask ChatGPT to explain' }).click(); assert.equal(sent.length, 0); await g.getByRole('button', { name: 'Send to ChatGPT' }).click(); await g.waitForTimeout(500);
    assert.equal(sent.length, 1); assert.match(sent[0].messages[0].text, /Is this drop acceptable\?/); assert.ok(!/worksheet name|project/i.test(sent[0].messages[0].text)); const shown = await g.locator('#ewb-assist #more').innerText(); assert.match(shown, /<img src=x/); assert.ok(!/SET:/.test(shown)); assert.match(shown, /20 m/); assert.notEqual(await g.locator('#oneWayLengthM').inputValue(), '20'); sharing = false;

    if (axe) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) for (const width of [320, 1200]) { const a = await open('/guided-calculators.html?tool=xfmr', { theme, width }); await a.evaluate(axe); await ask(a, '45 kVA transformer and 20 hp'); for (const state of ['proposal', 'result']) { if (state === 'result') await a.locator('#ewb-assist #explain').click(); const found = await a.evaluate(() => axe.run('#ewb-assist', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target))); assert.deepEqual(found, [], `${theme} ${width} ${state}`); }
      const box = await a.locator('#ewb-assist #panel').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width + 1, 'the panel fits'); await a.keyboard.press('Escape'); assert.ok(!await a.locator('#ewb-assist #panel').isVisible()); assert.ok((await Promise.all((await a.locator('.ewb-assist-spot .opener').all()).map(b => b.isVisible()))).some(Boolean)); await a.context().close(); }
    console.log(`AI Assist passed on ${pages.length} calculator addresses.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
