'use strict';
// Work saved to a project must open again with every value it was saved with, as a copy: the saved record itself never changes.
// Needs Playwright (PLAYWRIGHT_MODULE or CHROME_BIN if needed). SHOTS=folder keeps screenshots.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.STATIC_ROOT || path.join(__dirname, '../portal/src/main/resources/static')), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const KEY = 'ew.fieldSuite.projects.v1';

(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [];
  // 9 pm in Toronto is already the next day in UTC.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-CA', timezoneId: 'America/Toronto', serviceWorkers: 'block' });
  const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message)); let accept = true; const asked = []; p.on('dialog', d => { asked.push(d.message()); accept ? d.accept() : d.dismiss(); });
  await p.clock.setFixedTime(new Date('2026-12-25T02:00:00Z'));
  const go = async hash => { await p.goto('about:blank'); await p.goto(`http://127.0.0.1:${server.address().port}/field-suite.html#${hash}`); };
  const stored = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY), text = s => p.locator(s).innerText();
  const openFrom = async view => { await p.locator(`${view} .saved-list summary`).click(); await p.locator(`${view} [data-open]`).first().click(); };
  const shot = async name => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true }); };
  try {
    await go('projects'); await p.fill('#projectName', 'Site B <pump>'); await p.click('#createProject');

    // A quote with its own rates, opened after the page was closed.
    await go('quote'); assert.equal(await p.locator('#view-quote .saved-list').isVisible(), false);
    const rates = { quoteCustomer: 'ACME "west"', quoteRate: '97.5', quoteMarkup: '12.5', quoteTax: '5', quoteContingency: '0' };
    for (const [id, v] of Object.entries(rates)) await p.fill('#' + id, v);
    await p.locator('[data-col=desc]').first().fill('<b>Cable</b> & tray'); await p.locator('[data-col=qty]').first().fill('7.25');
    const total = await text('#quoteTotals'); await p.click('#saveQuote'); assert.match(await text('#view-quote'), /Saved to Site B <pump>\./);
    const first = JSON.stringify((await stored())[0].records[0]);
    await go('quote'); assert.match(await text('#view-quote .saved-list summary'), /Saved quotes in Site B <pump> \(1\)/); await openFrom('#view-quote');
    for (const [id, v] of Object.entries(rates)) assert.equal(await p.inputValue('#' + id), v);
    assert.equal(await text('#quoteTotals'), total); assert.equal(await p.locator('[data-col=desc]').first().inputValue(), '<b>Cable</b> & tray');
    // The time is the reader's own, not UTC.
    assert.match(await text('#openedNote'), /Opened ACME "west" \(saved Dec\.? 24, 2026, 9:00.p\.m\.\)\. Saving adds a new record; the saved one is not changed\.$/); assert.deepEqual(asked, []);
    await shot('quote-390');

    // Unsaved changes are asked about, and refusing keeps them.
    await p.locator('[data-col=cost]').first().fill('9'); accept = false; await p.locator('#view-quote [data-open]').first().click();
    assert.match(asked[0], /not saved/); assert.equal(await p.locator('[data-col=cost]').first().inputValue(), '9');
    accept = true; await p.clock.setFixedTime(new Date('2026-12-25T02:05:00Z')); await p.click('#saveQuote');
    let records = (await stored())[0].records; assert.equal(records.length, 2); assert.equal(JSON.stringify(records[1]), first, 'the saved quote must not change');

    // Quotes saved by an earlier version have no rates. A damaged or missing number is never filled in.
    await p.evaluate(k => { const a = JSON.parse(localStorage.getItem(k)), old = (id, title, items, totals) => ({ id, kind: 'Quote', title, summary: '', created: '2026-12-20T15:00:00Z', payload: { items, totals, customer: title } });
      a[0].records = [
        old('q1', 'Old', [{ desc: 'EMT', qty: 30, cost: 4.5, hours: .15 }, { desc: 'Box', qty: 4, cost: 28, hours: 1.1 }], { materials: 247, marked: 296.4, hours: 8.9, labour: 756.5, subtotal: 1105.545, tax: 143.72085, total: 1249.26585 }),
        old('q2', 'Labour free', [{ desc: 'EMT', qty: 10, cost: 5, hours: 0 }], { materials: 50, marked: 60, hours: 0, labour: 0, subtotal: 63, tax: 8.19, total: 71.19 }),
        old('q3', 'Blank cost', [{ desc: 'EMT', qty: 10, cost: null, hours: 1 }, { desc: '"><img src=x onerror=window.bad=1>', qty: '"><img src=x onerror=window.bad=1>', cost: 1, hours: 1 }], { materials: 0, marked: 0, hours: 10, labour: 850, subtotal: 892.5, tax: 116.025, total: 1008.525 }),
        old('q4', 'No lines', null, {}), { id: 'c1', kind: 'Calculation', title: 'Pasted', created: 'x', payload: { result: '1' } }];
      localStorage.setItem(k, JSON.stringify(a)); }, KEY);
    await go('projects'); const row = title => p.locator('#historyList .check', { hasText: title }).locator('[data-open]');
    assert.equal(await row('Pasted').count(), 0); await shot('projects-390');
    await row('Old').click(); assert.equal(await p.locator('#view-quote').isVisible(), true); assert.match(await text('#quoteTotals'), /ESTIMATED TOTAL: \$1,249\.27/); assert.match(await text('#openedNote'), /worked out from its totals\. Check them\.$/);
    assert.deepEqual(await p.evaluate(() => ['quoteRate', 'quoteMarkup', 'quoteTax', 'quoteContingency'].map(i => document.getElementById(i).value)), ['85', '20', '13', '5']);
    await go('projects'); await row('Labour free').click(); assert.equal(await p.inputValue('#quoteRate'), ''); assert.match(await text('#quoteTotals'), /^Check rates/); assert.match(await text('#openedNote'), /saved with a total of \$71\.19/);
    await go('projects'); await row('Blank cost').click(); assert.match(await text('#quoteTotals'), /^Line 1 \(EMT\): enter the unit cost/); assert.equal(await p.locator('[data-col=qty]').nth(1).inputValue(), '');
    asked.length = 0; const before = await p.inputValue('#quoteCustomer'); await p.locator('#view-quote .saved-list summary').click(); await p.locator('#view-quote [data-open=q4]').click(); assert.match(asked[0], /cannot be opened.*Nothing on the screen was changed/); assert.equal(await p.inputValue('#quoteCustomer'), before);

    // Takeoff, with and without the waste allowance older versions left out.
    await go('blueprint'); await p.fill('#manualRun', '12.5'); await p.fill('#runQuantity', '3'); await p.click('#addRun'); await p.fill('#wastePct', '7'); const takeoff = await text('#takeoffSummary'); await p.click('#saveTakeoff');
    await go('blueprint'); await openFrom('#view-blueprint'); assert.equal(await text('#takeoffSummary'), takeoff); assert.equal(await p.locator('#takeoffRows tr').count(), 1);
    await p.evaluate(k => { const a = JSON.parse(localStorage.getItem(k)); a[0].records[0].payload = a[0].records[0].payload.runs; localStorage.setItem(k, JSON.stringify(a)); }, KEY);
    await go('blueprint'); await openFrom('#view-blueprint'); assert.match(await text('#openedNote'), /waste allowance was not saved/); assert.match(await text('#takeoffSummary'), /Enter the waste allowance/);

    // Commissioning record: the date starts as today here, and every check and reading returns.
    await go('commission'); assert.equal(await p.inputValue('#commissionDate'), '2026-12-24');
    const fields = { commissionAsset: 'MCC-01', commissionInspector: 'B. Smith', commissionDate: '2026-11-02', commissionPermit: 'WO 55', commissionNotes: 'Megger 500 V\n>200 MΩ' };
    for (const [id, v] of Object.entries(fields)) await p.fill('#' + id, v); await p.selectOption('#test0', 'Pass'); await p.selectOption('#test5', 'Fail'); await p.selectOption('#test10', 'N/A'); await p.click('#saveCommission');
    await go('commission'); await p.selectOption('#test3', 'Pass'); await openFrom('#view-commission');
    for (const [id, v] of Object.entries(fields)) assert.equal(await p.inputValue('#' + id), v);
    assert.deepEqual(await p.evaluate(() => [0, 3, 5, 10].map(i => document.getElementById('test' + i).value)), ['Pass', 'Not checked', 'Fail', 'N/A'], 'a check left on the screen must not carry into the opened record');
    await p.evaluate(k => { const a = JSON.parse(localStorage.getItem(k)); a[0].records[0].payload.checks[0] = { name: 'Retired check', status: 'Fail' }; localStorage.setItem(k, JSON.stringify(a)); }, KEY);
    await go('commission'); await openFrom('#view-commission'); assert.match(await text('#openedNote'), /not on this screen: Retired check: Fail\./); await shot('commission-390');

    // Nameplate and the older sketch.
    await go('capture'); await p.selectOption('#photoType', 'Transformer'); await p.fill('#photoTag', 'TX-1'); await p.fill('#photoVoltage', '600 V'); await p.click('#saveNameplate');
    await go('capture'); await openFrom('#view-capture'); assert.deepEqual([await p.inputValue('#photoType'), await p.inputValue('#photoTag'), await p.inputValue('#photoVoltage')], ['Transformer', 'TX-1', '600 V']);
    await go('sld'); await p.fill('#sldName', 'UT-1'); await p.click('#addSld'); await p.click('#saveSld'); await go('sld'); await openFrom('#view-sld'); assert.match(await text('#sldStatus'), /^1 components/);

    await go('quote'); await p.locator('#view-quote .saved-list summary').click();
    for (const width of [320, 390, 430, 768, 1280]) {
      await p.setViewportSize({ width, height: 844 }); const box = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('[data-open]')].filter(e => e.checkVisibility() && (e.offsetHeight < 44 || e.getBoundingClientRect().right > innerWidth)).length }));
      assert.ok(box.over <= 0 && !box.small, `${width}px: the saved list runs off the screen or is too small to press`);
    }
    await p.locator('#view-quote [data-open]').first().click(); await shot('quote-1280');
    // The store editions: the page has no account service, so it asks for none and says where the work is kept.
    const store = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-CA' }), calls = [], host = 'https://u-0a1b.appassets.androidplatform.net';
    await store.addInitScript(() => { window.webkit = { messageHandlers: { ewbFiles: { postMessage() {} }, ewbPrint: { postMessage() {} } } }; });
    await store.addInitScript(fs.readFileSync(path.join(root, 'app-output.js'), 'utf8'));
    await store.route('**/*', r => { const u = new URL(r.request().url()), f = path.join(root, path.basename(u.pathname)); calls.push(u.host + u.pathname); return u.origin === host && fs.existsSync(f) ? r.fulfill({ contentType: types[path.extname(f)], body: fs.readFileSync(f) }) : r.fulfill({ status: 404 }); });
    const s = await store.newPage(), said = []; s.on('pageerror', e => errors.push(e.message)); s.on('dialog', d => { said.push(d.message()); d.accept(); });
    await s.goto(host + '/field-suite.html#quote'); await s.locator('[data-col=cost]').first().fill('6'); const price = await s.locator('#quoteTotals').innerText();
    // No project yet: saving leads to Projects, and the way back keeps the quote.
    await s.click('#saveQuote'); assert.match(said[0], /project first/); await s.click('#createProject'); assert.match(said[1], /project name/); await s.fill('#projectName', 'Phone job'); await s.click('#createProject');
    assert.equal(await s.locator('#connection').innerText(), 'Saved on this device only'); assert.match(await s.locator('#projectStorage').textContent(), /not uploaded, and removing the app removes them/);
    await s.locator('#view-quote').waitFor({ timeout: 3000 }); assert.match(await s.locator('#view-quote').innerText(), /Not saved yet/); assert.equal(await s.locator('#quoteTotals').innerText(), price); await s.click('#saveQuote');
    await s.goto('about:blank'); await s.goto(host + '/field-suite.html#projects'); await s.locator('#historyList [data-open]').click(); assert.equal(await s.locator('#quoteTotals').innerText(), price);
    await s.click('header a[href="#projects"]'); await s.locator('#view-projects').waitFor({ timeout: 3000 });
    // The iPhone app asks before it uses the camera (NSCameraUsageDescription), so drawings and nameplates take pictures there too.
    for (const view of ['blueprint', 'capture']) { await s.goto('about:blank'); await s.goto(host + '/field-suite.html#' + view); assert.equal(await s.locator('input[type=file]:visible').count() > 0, true, view); }
    assert.deepEqual(calls.filter(x => x.includes('/api/') || !x.startsWith('u-0a1b')), []); await store.close();
    assert.equal(await p.evaluate(() => window.bad), undefined); assert.deepEqual(errors, []);
    console.log('Saved work passed: quotes, takeoffs, commissioning records, nameplates and sketches open again as they were saved.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
