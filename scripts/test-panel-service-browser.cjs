'use strict';
// Panel balancing and existing service capacity as a person uses them on a phone. Needs Playwright (PLAYWRIGHT_MODULE or CHROME_BIN if needed).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [];
  try {
    for (const width of [320, 390, 1280]) {
      const c = await browser.newContext({ viewport: { width, height: 844 }, locale: 'en-CA' }), p = await c.newPage(), said = []; let yes = true; p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => { said.push(d.message()); return yes ? d.accept() : d.dismiss(); });
      const fits = async what => { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `${what} runs ${over}px off a ${width}px screen`); };
      // Panel: tap an empty space, fill it in, find it again by tapping it, and move a circuit to even the legs.
      await p.goto(base + 'panel-load-balancing.html'); assert.match(await p.innerText('#answer'), /Add your circuits/); await fits('The empty panel');
      await p.click('[data-slot="6"]'); assert.equal(await p.locator('.entry .slot').inputValue(), '6'); assert.equal(await p.evaluate(() => document.activeElement.className), 'name'); await p.keyboard.type('Range hood'); await p.locator('.entry .value').first().fill('600');
      assert.match(await p.innerText('#answer'), /L1 is 5 A heavier/); assert.match(await p.innerText('.entry > summary'), /6 · Range hood\s*15 A, 600 VA/); await p.locator('.entry > summary').click(); assert.equal(await p.locator('.entry[open]').count(), 0); await p.click('[data-slot="6"]'); assert.equal(await p.locator('.entry[open]').count(), 1);
      const spaces = () => p.locator('.panelrow').filter({ visible: true }).count(); assert.ok(await spaces() < 10); await p.click('#allRows'); assert.equal(await spaces(), 20); await p.click('#allRows'); await p.emulateMedia({ media: 'print' }); assert.equal(await spaces(), 20, 'paper shows every space'); await p.emulateMedia({ media: 'screen' });
      yes = false; await p.click('#example'); assert.equal(await p.locator('.entry').count(), 1, 'the example does not replace your circuits without asking'); yes = true; await p.click('#example'); assert.equal(await p.locator('.entry').count(), 4); assert.equal(said.length, 2); await fits('The example');
      const promised = /difference to ([\d.]+)/.exec(await p.innerText('#suggestText'))[1]; await p.click('#move'); assert.ok((await p.innerText('#answer')).includes(`is ${promised} A heavier`)); assert.match(await p.innerText('#answer'), /is now in space 4/);
      // Two circuits in one space: say so, and do not leave old numbers or a live panel behind.
      await p.click('[data-slot="2"]'); await p.locator('.entry[open] .slot').fill('3'); assert.match(await p.innerText('#answer'), /Overlapping or unavailable position/); assert.equal(await p.locator('#metrics > *').count() + await p.locator('#legs > *').count(), 0); assert.equal(await p.isDisabled('#export'), true); assert.equal(await p.locator('#layout').evaluate(e => e.inert), true); await p.locator('.entry[open] .slot').fill('2'); assert.match(await p.innerText('#answer'), /heavier/);
      // Service: nothing is answered until the readings are confirmed, then the answer follows each change.
      await p.goto(base + 'existing-service-capacity.html'); assert.match(await p.innerText('#answer'), /highest hourly use/); await p.fill('#peak', '8.4'); assert.match(await p.innerText('#answer'), /Tick the box/); assert.equal(await p.locator('#download').isVisible(), false); await p.check('#confirmed'); assert.match(await p.innerText('#answer'), /56\.3 A left/);
      await p.fill('[aria-label="Load VA"]', '7680'); assert.match(await p.innerText('#answer'), /24\.3 A left/); await p.fill('[aria-label="Load VA"]', '14000'); assert.match(await p.innerText('#answer'), /2\.1 A over/); assert.match(await p.innerText('#alerts'), /Exceeds the entered limit/); await fits('Service capacity');
      assert.equal(await p.locator('[aria-label="Factor rule"]').isVisible(), false); await p.fill('[aria-label="Demand factor percent"]', '50'); assert.equal(await p.locator('[aria-label="Factor rule"]').isVisible(), true); assert.match(await p.innerText('#answer'), /Document the demand factor rule/); await p.fill('[aria-label="Factor rule"]', 'EVEMS'); assert.match(await p.innerText('#answer'), /27\.1 A left/);
      await p.uncheck('#confirmed'); assert.equal(await p.locator('#tiles > *').count(), 0); assert.equal(await p.isDisabled('#download'), true);
      // Meter: three taps after Start are three intervals, timed to the last tap and not to Stop.
      await p.click('#showMeter'); assert.match(await p.innerText('#mdAnswer'), /3\.09 kW\s*from the example numbers/); await p.click('#mdStart'); assert.match(await p.innerText('#mdAnswer'), /Timing/); for (let i = 0; i < 3; i++) { await p.waitForTimeout(120); await p.click('#mdStart'); } await p.waitForTimeout(900); await p.click('#mdStop');
      assert.equal(await p.inputValue('#mdCount'), '3'); const seconds = Number(await p.inputValue('#mdTime')); assert.ok(seconds >= .36 && seconds < await p.evaluate(() => performance.now() / 1000) - .9, String(seconds)); assert.doesNotMatch(await p.innerText('#mdAnswer'), /example/); await fits('The meter');
      await p.reload(); assert.equal(await p.locator('#meterDemand').isVisible(), true, 'the meter link keeps working'); await c.close();
    }
    assert.deepEqual(errors, []); console.log('Panel and service pages passed on 3 screen widths.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
