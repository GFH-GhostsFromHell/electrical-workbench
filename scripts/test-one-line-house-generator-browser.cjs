/* The house with a standby generator on the one-line drawing, in a real browser: every run has a wire and a raceway, whichever side is on, and a meter base can be added. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), shots = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [];
  try {
    for (const [width, height, theme] of [[360, 740, 'daylight'], [390, 844, 'midnight'], [1280, 860, 'daylight'], [1280, 860, 'contrast']]) {
      const at = `${width} ${theme}: `, c = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' }); c.setDefaultTimeout(10000); await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.on('pageerror', e => problems.push(at + e.message));
      const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, `house-${n}-${width}-${theme}.png`) }); }, fits = async w => assert.ok(await p.evaluate(x => document.documentElement.scrollWidth <= x, width), at + w + ' scrolls sideways');
      await p.goto(base + 'one-line.html'); await p.locator('#olStarts [data-start=housegen]').click(); await p.waitForFunction(() => window.__ewbOneLine?.drawing.items.length === 7); if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape');
      await p.locator('#olFit').click(); await fits('drawing'); await shot('drawing');
      const sizes = () => p.evaluate(() => { const o = window.__ewbOneLine; return o.drawing.wires.map(w => [o.results.wires[w.id].size, o.results.wires[w.id].need]); }), normal = await sizes(); assert.ok(normal.every(q => q[0]), at + 'every run has a size');
      // It opens on the sizes: wire and raceway on all four runs, with the generator side off.
      const labels = () => p.evaluate(() => [...document.querySelectorAll('.ol-draw .t-val')].map(q => q.textContent).filter(q => /EMT/.test(q)).sort()), seen = await labels(); assert.equal(seen.length, 4, at + seen.join(' | ')); assert.equal(seen.filter(q => /^#3\/0 \* · 1-1\/2″ EMT/.test(q)).length, 3, at + seen.join(' | ')); assert.equal(seen.filter(q => /^#1\/0 \* · 1-1\/4″ EMT/.test(q)).length, 1, at + seen.join(' | '));
      assert.equal(await p.locator('[data-mode][aria-pressed=true]').getAttribute('data-mode'), 'size', at + 'the Sizes button is the one pressed');
      const hit = await p.evaluate(() => { const b = [...document.querySelectorAll('.ol-draw .t-val')].filter(q => /EMT/.test(q.textContent)).map(q => q.getBoundingClientRect()); return b.some((x, i) => b.slice(i + 1).some(y => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom)); }); assert.equal(hit, false, at + 'wire labels overlap');
      assert.ok(await p.evaluate(() => { const text = [...document.querySelectorAll('.ol-draw .t-val')], edge = text[0].ownerSVGElement.getBoundingClientRect(); return text.every(q => q.getBoundingClientRect().right <= edge.right + 1); }), at + 'a label runs off the drawing');
      await p.locator('#olPalette [data-type=meter]').click(); assert.ok(await p.evaluate(() => window.__ewbOneLine.drawing.items.some(i => i.type === 'switch' && i.kind === 'meter' && /^Meter \d/.test(i.tag))), at + 'meter base added'); await p.locator('[data-tab=item]').click(); assert.match(await p.locator('#olPane').innerText(), /Meter base[\s\S]*Rating \(A\)/i); assert.equal(await p.locator('#olf-open').count(), 0, 'a meter base is not opened'); await fits('meter'); await shot('meter'); await c.close();
    }
    assert.deepEqual(problems, []); console.log('House with a standby generator: 4 sizes and themes, every run sized, meter base added.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
