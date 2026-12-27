'use strict';
// A number field that holds something it cannot read reports the same empty value as a blank one.
// Each tool here must name that field and give no answer. Chromium allows "1e" in a number field, which stands in
// for the "1,500" or "40 A" that Safari and Firefox allow. Needs Playwright (PLAYWRIGHT_MODULE or CHROME_BIN if needed).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.STATIC_ROOT || path.join(__dirname, '../portal/src/main/resources/static')), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-CA' });
  const open = async address => { const p = await context.newPage(); p.on('pageerror', e => errors.push(address + ': ' + e.message)); p.messages = []; p.on('dialog', d => { p.messages.push(d.message()); d.accept(); }); await p.goto(`http://127.0.0.1:${server.address().port}/${address}`); return p; };
  const garble = async field => { await field.fill(''); await field.pressSequentially('1e'); assert.equal(await field.evaluate(e => e.value === '' && e.validity.badInput), true, 'the field must hold something unreadable'); };
  const text = (p, s) => p.locator(s).innerText(), openAll = p => p.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; });
  try {
    // Job quote: every line field, blank, unreadable or negative.
    let p = await open('field-suite.html#quote'); const total = await text(p, '#quoteTotals'); assert.match(total, /ESTIMATED TOTAL: \$1,249\.27/);
    for (const [key, name] of [['qty', 'quantity'], ['cost', 'unit cost'], ['hours', 'labour hours']]) {
      const field = p.locator(`#quoteRows [data-col=${key}]`).nth(1), was = await field.inputValue();
      for (const enter of [() => field.fill(''), () => garble(field), () => field.fill('-3')]) {
        await enter(); const said = await text(p, '#quoteTotals'); assert.match(said, new RegExp('^Line 2 \\(Receptacle.*enter the ' + name)); assert.doesNotMatch(said, /\$/);
        assert.equal(await field.getAttribute('aria-invalid'), 'true'); assert.equal(await p.locator('#quoteRows tr').nth(1).isVisible(), true);
        assert.equal(await p.locator('.ewb-visual-tiles').filter({ visible: true }).count(), 0, 'the old price picture must go');
      }
      p.messages.length = 0; let saved = false; p.once('download', () => { saved = true; }); await p.click('#exportQuote'); await p.click('#saveQuote'); await p.waitForTimeout(100);
      assert.equal(saved, false); assert.equal(p.messages.length, 2); assert.match(p.messages[0], /^Line 2/);
      await field.fill(was); assert.equal(await text(p, '#quoteTotals'), total); assert.equal(await p.locator('#quoteRows [aria-invalid]').count(), 0);
    }
    await p.click('#addQuoteRow'); assert.match(await text(p, '#quoteTotals'), /ESTIMATED TOTAL: \$1,249\.27\nNot priced yet: line 3 /);
    for (const width of [320, 390, 430, 768, 1280]) {
      await p.setViewportSize({ width, height: 844 });
      const box = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('#quoteRows input,#quoteRows button')].filter(e => e.getBoundingClientRect().right > innerWidth).length, desc: document.querySelector('[data-col=desc]').offsetWidth }));
      assert.ok(box.over <= 0 && !box.cut, `${width}px: the quote runs off the screen`); if (width < 760) assert.ok(box.desc > 200, `${width}px: the item name is cut off`);
    }
    // Takeoff waste allowance.
    p = await open('field-suite.html#blueprint'); await p.click('#addRun'); assert.match(await text(p, '#takeoffSummary'), /Including 10% waste: 11\.00 m/);
    await garble(p.locator('#wastePct')); assert.match(await text(p, '#takeoffSummary'), /Enter the waste allowance/); assert.doesNotMatch(await text(p, '#takeoffSummary'), /Including|incl\. waste/);
    await p.click('#takeoffToQuote'); assert.match(p.messages[0], /waste allowance/); assert.equal(await p.locator('#view-quote').isVisible(), false);
    await p.fill('#wastePct', '0'); assert.match(await text(p, '#takeoffSummary'), /Including 0% waste: 10\.00 m/);
    // Optional limits and ratings: blank is allowed, unreadable is not.
    p = await open('panel-load-balancing.html'); await p.click('#example'); await openAll(p); assert.match(await text(p, '#metrics'), /L1 entered current/);
    for (const [field, name] of [[p.locator('#limit'), 'Other verified limiting ampacity'], [p.locator('#codeKva'), 'Independent calculated dwelling demand'], [p.locator('.entry').nth(1).locator('.value').first(), 'Kitchen load · Connected input load']]) {
      const was = await field.inputValue(); await garble(field); assert.match(await text(p, 'main'), new RegExp(name.replace(/[().]/g, '\\$&') + '.*enter one number only')); assert.equal((await text(p, '#metrics')).trim(), ''); await field.fill(was); assert.match(await text(p, '#metrics'), /L1 entered current/);
    }
    p = await open('existing-service-capacity.html'); await p.selectOption('#method', 'full'); for (const [id, v] of [['before', '9600'], ['after', '14400'], ['minimum', '60']]) await p.fill('#' + id, v);
    await openAll(p); assert.match(await text(p, '#result'), /Proposed total: 60\.00 A/); await garble(p.locator('#limit')); assert.match(await text(p, '#answer'), /Other limiting equipment/); assert.equal(await p.locator('#tiles > *').count(), 0); assert.match(await text(p, '#result'), /^Invalid or missing: Other limiting equipment/);
    p = await open('wire-connector-selector.html'); await p.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); for (let i = 0; i < 2; i++) await p.locator('#gauges button').nth(1).click(); assert.match(await text(p, '#openCandidates'), /^View/);
    await garble(p.locator('#current')); await p.locator('#current').blur(); assert.match(await text(p, '#summary'), /^Required current: enter one number/); assert.equal(await p.locator('#results > *').count(), 0);
    p = await open('worker-timesheets.html'); await p.locator('#days input').first().fill('8'); assert.match(await text(p, '#result'), /Worked: 8\.00 h/);
    await garble(p.locator('#days input').nth(2)); assert.match(await text(p, '#result'), /worked hours: enter one number only/); await p.locator('#days input').nth(2).fill('7.5'); assert.match(await text(p, '#result'), /Worked: 15\.50 h/);
    await garble(p.locator('#paidRegular')); assert.match(await text(p, '#result'), /^Paid regular hours: enter one number only/);
    p = await open('motor-starter-selector.html'); await p.locator('#moreDuty > summary').click(); await garble(p.locator('#candidateAmps')); await p.locator('#selector').evaluate(f => f.requestSubmit()); assert.match(await text(p, '#errors'), /Candidate starter.*enter one number only/); assert.equal(await p.locator('#result').isVisible(), false);
    p = await open('cable-tray-planner.html'); await p.evaluate(() => { document.getElementById('angle').value = '30'; document.getElementById('radius').value = '0.6'; });
    const bend = () => p.evaluate(() => { document.getElementById('bend-calculate').click(); return document.getElementById('bend-result').hidden ? document.getElementById('bend-error').textContent : document.getElementById('bend-metrics').textContent; }); assert.match(await bend(), /Centreline arc length/);
    await p.locator('#offset').evaluate(e => { for (let n = e; n; n = n.parentElement) { n.hidden = false; if (n.tagName === 'DETAILS') n.open = true; } }); await garble(p.locator('#offset')); assert.match(await bend(), /nonnegative offset/);
    // One-line drawing: a comma groups thousands and nothing else.
    p = await open('one-line.html'); const source = fs.readFileSync(path.join(root, 'one-line.js'), 'utf8'), line = /^const typed = .*$/m.exec(source)[0];
    const read = await p.evaluate(l => { const typed = new Function(l + ';return typed')(); return ['1,500', '12,5', '1,5', '13.8', '-2.5', '\u22122.5', '1,234,567.5', '40 A', ''].map(v => String(typed(v))); }, line);
    assert.deepEqual(read, ['1500', 'NaN', 'NaN', '13.8', '-2.5', '-2.5', '1234567.5', 'NaN', 'NaN']); assert.ok(!/Number\([^;]*replace\(\/,\/g/.test(source.replace(line, '')), 'every one-line entry must use typed()');
    // Opening a spreadsheet with an unclear number names the cell and leaves the drawing alone.
    const give = csv => p.setInputFiles('#olOpen', { name: 'loads.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }), box = p.locator('dialog[open]'), drawn = () => p.locator('#olName').inputValue(), before = await drawn();
    await give('Load ID,Bus,kVA,kV\nHeater,LP1,"12,5",0.6\n'); await box.waitFor(); assert.match(await box.innerText(), /could not be opened[\s\S]*Heater, kVA "12,5"/); assert.equal(await drawn(), before);
    assert.ok(await box.evaluate(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth), 'the message must fit a phone'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/refused.png' });
    p = await open('one-line.html'); await p.setInputFiles('#olOpen', { name: 'loads.csv', mimeType: 'text/csv', buffer: Buffer.from('Load ID;Bus;kVA\nHeater;LP1;12,5\n') }); const ok = p.locator('dialog[open]'); await ok.waitFor(); assert.match(await ok.innerText(), /decimal sign: "12,5" as 12\.5/); if (process.env.SHOTS) { await p.screenshot({ path: process.env.SHOTS + '/opened.png' }); await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: process.env.SHOTS + '/opened-wide.png' }); }
    assert.deepEqual(errors, []); console.log('Unreadable numbers passed: quote, takeoff, panel balancing, service capacity, connectors, timesheets, motor starter, cable tray and one-line.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
