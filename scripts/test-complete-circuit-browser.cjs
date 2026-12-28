/* Complete Circuit in a real browser: phone layout, all three jobs, missing and wrong entries, and offline use. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}/complete-circuit.html`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [], asked = [];
  const open = async (o = {}, theme) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...o }); c.setDefaultTimeout(10000); if (theme) await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); p.on('request', q => { if (/\/api\//.test(q.url())) asked.push(q.url()); }); await p.goto(base); await p.waitForSelector('#answer strong'); return p; };
  try {
    for (const width of [320, 360, 390, 430, 768, 1280]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) for (const supply of ['load', 'motor', 'transformer']) {
      const p = await open({ viewport: { width, height: 800 } }, theme), where = `${supply} ${width} ${theme}`; await p.click(`[data-mode=${supply}]`); await p.click('#example'); await p.click('#more summary'); await p.click('details:has(#proof) summary');
      assert.ok(await p.evaluate(w => document.documentElement.scrollWidth <= w, width), where + ' scrolls sideways');
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main button, main input, main select, main summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.textContent)), [], where + ' has a small target');
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#picture svg')].flatMap(s => { const b = s.viewBox.baseVal; return [...s.querySelectorAll('text')].filter(t => { const x = t.getBBox(); return x.x < 0 || x.x + x.width > b.width || x.y + x.height > b.height; }).map(t => t.textContent); })), [], where + ' cuts off a label');
      if (out && width === 390) await p.screenshot({ path: path.join(out, `complete-circuit-${supply}-${theme}.png`), fullPage: true }); await p.context().close();
    }
    const p = await open(), text = s => p.locator(s).innerText(); assert.match(await text('#answer'), /Enter the load/); assert.match(await text('#preview'), /free for now/);
    await p.fill('#f-loadA', '32'); await p.fill('#f-volts', '208'); await p.fill('#f-branchM', '35'); assert.match(await text('#answer'), /Still needed: continuous load/); await p.selectOption('#f-continuous', 'yes'); assert.match(await text('#answer'), /40 A fuse or breaker, 8 AWG copper/); assert.match(await text('#alerts'), /Fault current was not entered/);
    await p.selectOption('#f-raceway', 'Rigid metal conduit'); assert.match(await text('#picture'), /3\/4 in/); await p.click('#reset'); await p.click('[data-mode=motor]'); assert.match(await text('#answer'), /Enter the motor/); assert.ok(await p.locator('#copy').isDisabled());
    await p.fill('#f-flcA', '27'); await p.fill('#f-volts', '600'); assert.match(await text('#answer'), /Still needed: run to the motor, fault current at the panel/);
    await p.fill('#f-branchM', '40'); await p.fill('#f-panelKA', '18'); assert.match(await text('#answer'), /45 A fuses, 10 AWG copper[^]*Not Code verified/); assert.ok(await p.locator('#copy').isEnabled());
    await p.selectOption('#f-unit', 'ft'); assert.equal(await p.inputValue('#f-branchM'), '131.23'); assert.match(await text('#answer'), /10 AWG copper/);
    await p.selectOption('#f-device', 'breaker'); assert.match(await text('#answer'), /60 A breaker/);
    await p.fill('#f-flcA', '2x'); assert.match(await text('#answer'), /as one number/); assert.equal(await p.locator('#tiles').innerText(), ''); assert.ok(await p.locator('#copy').isDisabled()); await p.fill('#f-flcA', '27');
    await p.click('#more summary'); await p.fill('#f-ratedKA', '10'); assert.match(await text('#alerts'), /Fix: The motor fuse or breaker is rated 10 kA/); assert.match(await text('#answer'), /Fix the items below/);
    await p.reload(); await p.waitForSelector('#answer strong'); assert.match(await text('#answer'), /60 A breaker/); // entries are kept
    await p.click('[data-mode=transformer]'); assert.match(await text('#answer'), /Still needed: transformer primary/); await p.click('#example'); assert.match(await text('#picture'), /45 kVA/); assert.match(await text('#answer'), /90 A fuses/);
    await p.fill('#f-othersA', '12, 8, x'); assert.match(await text('#answer'), /as one number/); await p.fill('#f-othersA', ''); assert.match(await text('#answer'), /90 A fuses/);
    await p.click('details:has(#proof) summary'); const proof = await text('#proof'); assert.match(proof, /Rule/); assert.match(proof, /Not verified/); assert.match(proof, /Assumed/);
    await p.click('#reset'); assert.match(await text('#answer'), /Enter the motor/);
    // Plan a job opens the right circuit, and an address with a job in it does too.
    const j = await p.context().newPage(); j.on('pageerror', e => problems.push(e.message)); await j.goto(base.replace('complete-circuit', 'field-workflows')); await j.click('a[href="/complete-circuit.html#motor"]'); await j.waitForSelector('#answer strong'); assert.equal(await j.getAttribute('[data-mode=motor]', 'aria-pressed'), 'true');
    // The transformer page still works on its own after its sizing was shared.
    const t = await p.context().newPage(); t.on('pageerror', e => problems.push(e.message)); await t.goto(base.replace('complete-circuit', 'transformer-loads')); assert.match(await t.locator('main').innerText(), /kVA/); assert.ok(await t.locator('#loads [data-k]').count() > 3);
    assert.deepEqual(problems, []); assert.deepEqual(asked.filter(u => /calculators/.test(u)), []); console.log('Complete Circuit passed in the browser.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
