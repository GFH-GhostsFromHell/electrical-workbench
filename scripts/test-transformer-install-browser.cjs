/* Install a Transformer in a real browser: phone layout, every drawing, ticks that stay with their own setup, readings, saving and the links from the calculators. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), shots = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [];
  const room = async o => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...o }); c.setDefaultTimeout(10000); return c; };
  const open = async (c, file) => { const p = await c.newPage(); p.on('pageerror', e => problems.push(file + ': ' + e.message)); p.on('dialog', d => d.accept()); await p.goto(base + file); await p.waitForSelector('#answer strong'); return p; };
  const configs = ['step-down', 'step-up', 'reverse', 'delta-delta', 'single-3w', 'single-2w', 'bank-wye', 'bank-delta'];
  try {
    for (const width of [320, 360, 390, 430, 768, 1280]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
      const c = await room({ viewport: { width, height: 800 } }); await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await open(c, 'transformer-install.html');
      for (const id of configs) { await p.selectOption('#f-config', id); await p.evaluate(() => document.querySelectorAll('details.stage').forEach(d => { d.open = true; })); const where = `${id} ${width} ${theme}`;
        assert.equal(await p.locator('#answer.error').count(), 0, where); assert.ok(await p.evaluate(w => document.documentElement.scrollWidth <= w, width), where + ' scrolls sideways');
        assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main button, main input:not([type=checkbox]), main select, main summary, main label.check')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 30).map(e => e.id || e.textContent)), [], where + ' small target');
        assert.deepEqual(await p.evaluate(() => { const s = document.querySelector('#picture svg'), b = s.viewBox.baseVal, all = [...s.querySelectorAll('text')].map(t => ({ t: t.textContent, x: t.getBBox() })), out = all.filter(({ x }) => x.x < 0 || x.x + x.width > b.width || x.y + x.height > b.height).map(a => 'cut ' + a.t); all.forEach((a, i) => all.slice(i + 1).forEach(q => { if (a.x.x < q.x.x + q.x.width && q.x.x < a.x.x + a.x.width && a.x.y + 3 < q.x.y + q.x.height - 3 && q.x.y + 3 < a.x.y + a.x.height - 3) out.push(a.t + ' over ' + q.t); })); return out; }), [], where + ' picture');
        if (shots && width === 390 && theme === 'daylight') await p.screenshot({ path: path.join(shots, 'install-' + id + '.png') }); }
      if (shots && width === 390) { await p.selectOption('#f-config', 'step-down'); await p.locator('#stepCard').screenshot({ path: path.join(shots, 'install-steps-' + theme + '.png') }); }
      if (shots && width === 1280) await p.screenshot({ path: path.join(shots, 'install-wide-' + theme + '.png') });
      await c.close();
    }
    const c = await room(), p = await open(c, 'transformer-install.html'), text = s => p.locator(s).innerText();
    assert.match(await text('#answer'), /75 kVA, 600 V to 120\/208 V/); assert.match(await text('#tiles'), /90 A[\s\S]*Up to 250 A/); assert.match(await text('#count'), /^0 of/);
    await p.check('[data-step=plan-permit]'); assert.match(await text('#count'), /^1 of/); assert.match(await text('#nextStep'), /Read the nameplate/);
    // A changed voltage is another transformer: its list starts empty, and going back finds the old ticks.
    await p.fill('#f-pv', '480'); assert.match(await text('#count'), /^0 of/); await p.fill('#f-pv', '600'); assert.match(await text('#count'), /^1 of/); await p.reload(); await p.waitForSelector('#answer strong'); assert.match(await text('#count'), /^1 of/);
    await p.fill('#f-pv', ''); assert.match(await text('#answer'), /Enter the supply voltage/); assert.equal(await p.locator('#stepCard').isVisible(), false); await p.fill('#f-pv', '600');
    // Typed values stay when the connection changes.
    await p.fill('#f-kva', '45'); await p.selectOption('#f-config', 'step-up'); assert.match(await text('#answer'), /steps up/); assert.equal(await p.inputValue('#f-kva'), '45'); await p.selectOption('#f-config', 'step-down');
    await p.click('#go'); assert.equal(await p.evaluate(() => document.activeElement.id), 's-plan-permit');
    await p.locator('[data-stage=power] summary').click(); for (const [k, v] of Object.entries({ ab: 190, bc: 191, ca: 190 })) await p.fill('#r-' + k, String(v)); assert.match(await text('#verdict'), /Out of line: A to B \(−8\.7%\)[\s\S]*taps/); for (const [k, v] of Object.entries({ ab: 208, bc: 208, ca: 208, an: 120, bn: 120, cn: 120, ag: 120, bg: 120, cg: 120, ng: 0 })) await p.fill('#r-' + k, String(v)); assert.match(await text('#verdict'), /All readings are within 5%/);
    // Saved with its ticks, then opened again.
    await p.check('[data-step=power-read]'); await p.locator('#ewbKeep>summary').click(); await p.click('[data-keep=save]'); assert.match(await text('#ewbKeep .keep-say'), /^Saved/); await p.click('#clear'); assert.match(await text('#count'), /^0 of/); await p.locator('.keep-list summary').click(); await p.locator('.keep-list button', { hasText: 'Open' }).click(); assert.match(await text('#count'), /^1 of/); assert.equal(await p.inputValue('#r-ab'), '208');
    // From the calculators.
    const l = await open(c, 'transformer-loads.html'); await l.click('#installLink'); await l.waitForSelector('#f-config'); assert.match(await l.locator('#answer').innerText(), /75 kVA, 600 V to 120\/208 V/); await p.reload(); await p.waitForSelector('#answer strong'); assert.match(await text('#answer'), /^45 kVA/, 'a handed-over size does not replace the page’s own');
    const b = await open(c, 'transformer-connections.html'); assert.equal(await b.locator('a[href*=transformer-install]').count(), 0, 'no link at 7200 V'); await b.fill('#f-hv', '600'); await b.click('a[href*=transformer-install]'); await b.waitForSelector('#f-config'); assert.equal(await b.inputValue('#f-config'), 'single-3w');
    assert.deepEqual(problems, []); console.log('Transformer installation: 8 connections at 6 widths in 4 themes, ticks, readings, saving and links verified.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
