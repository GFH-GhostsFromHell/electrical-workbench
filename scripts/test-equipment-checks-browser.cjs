'use strict';
// Runs the equipment checks page as a person would: phone width, reload, defect, history, account sync, and a phone app without an account connection.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }, shots = process.env.SHOTS;
let user = null, cloud = {}, calls = 0;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x').pathname, json = (v, c = 200) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(v)); };
  if (u.startsWith('/api/')) {
    calls++; if (!user) return json({}, 401); if (u === '/api/profile') return json({ username: user });
    assert.match(u, /^\/api\/sync\/equipmentChecks(\/batch)?$/); const mine = cloud[user] ||= new Map();
    if (q.method === 'GET') return json([...mine.values()]);
    let b = ''; q.on('data', x => b += x).on('end', () => { const done = JSON.parse(b).records.map(x => ({ ...x, revision: x.revision + 1 })); done.forEach(x => mine.set(x.id, x)); json({ accepted: done, conflicts: [] }); }); return;
  }
  const f = path.join(root, path.basename(u)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
});
const pick = (p, i, v) => p.locator(`#item${i} label`).filter({ has: p.locator(`input[value=${v}]`) }).click();
async function complete(p, name, unit) { await p.getByRole('button', { name }).click(); await p.fill('#asset', unit); await p.fill('#operator', 'Test Worker'); const n = await p.locator('.item').count(); for (let i = 0; i < n; i++) await pick(p, i, 'ok'); await p.click('#save'); }
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const url = `http://127.0.0.1:${server.address().port}/equipment-checks.html`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [];
  const open = async (options, theme) => { const c = await browser.newContext(options); if (theme) await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(url); return p; };
  try {
    const phone = { viewport: { width: 360, height: 780 }, acceptDownloads: true };
    let p = await open(phone); await p.getByText('Sign in to keep them').waitFor();
    if (shots) await p.screenshot({ path: shots + '/pick.png' });
    // An unfinished check is refused, and survives a reload.
    await p.getByRole('button', { name: 'Forklift' }).click(); await p.fill('#asset', 'FL-7'); await p.fill('#operator', 'Test Worker'); await pick(p, 0, 'ok'); await pick(p, 1, 'na'); if (shots) await p.screenshot({ path: shots + '/form.png' });
    await p.click('#save'); assert.match(await p.innerText('#message'), /not checked yet/);
    await p.reload(); await p.getByRole('button', { name: 'Forklift' }).click(); assert.equal(await p.inputValue('#asset'), 'FL-7'); assert.match(await p.innerText('#progress'), /^2 of/);
    // A defect needs words and may be saved early.
    await pick(p, 2, 'defect'); await p.locator('#defectHelp').waitFor(); await p.click('#save'); assert.match(await p.innerText('#message'), /what is wrong/); assert.equal(await p.evaluate(() => document.activeElement.id), 'note2');
    await p.fill('#note2', 'Left fork cracked'); if (shots) await p.screenshot({ path: shots + '/defect.png' }); await p.click('#save'); assert.match(await p.innerText('#message'), /Defect found/); assert.match(await p.innerText('#unitList'), /do not use/);
    // The next person who picks that unit is warned. A clean check clears it.
    await p.click('#checkTab'); await p.getByRole('button', { name: 'Forklift' }).click(); assert.equal(await p.locator('.item :checked').count(), 0); await p.fill('#asset', 'fl-7'); assert.match(await p.innerText('#lastCheck'), /Left fork cracked/);
    await complete(p, 'Forklift', 'FL-7'); assert.match(await p.innerText('#unitList'), /Checked today/); await p.click('#checkTab'); await complete(p, 'Boom lift', 'BL-2');
    const today = await p.evaluate(() => EWBEquipmentChecks.day(new Date())); assert.equal(await p.locator('.entry').count(), 3); assert.ok((await p.locator('.entry summary').first().innerText()).startsWith(today));
    if (shots) await p.screenshot({ path: shots + '/saved.png', fullPage: true });
    await p.selectOption('#filter', 'boom-lift'); assert.equal(await p.locator('.entry').count(), 1); await p.selectOption('#filter', '');
    const got = p.waitForEvent('download'); await p.click('#csv'); assert.match(fs.readFileSync(await (await got).path(), 'utf8'), /Left fork cracked/);
    // Print shows only that check.
    await p.evaluate(() => { window.print = () => { window.printed = true; }; }); await p.locator('.entry summary').last().click(); await p.getByRole('button', { name: 'Print or save PDF' }).click(); await p.emulateMedia({ media: 'print' });
    assert.ok(await p.evaluate(() => window.printed)); assert.deepEqual(await p.evaluate(() => [...document.body.children].filter(x => x.getClientRects().length && x.innerText.trim()).map(x => x.id)), ['report']); assert.match(await p.innerText('#report'), /Left fork cracked/); if (shots) await p.screenshot({ path: shots + '/print.png', fullPage: true }); await p.emulateMedia({ media: 'screen' });
    // Fall-protection gear opens from its own link, has no hour meter, and a defect takes it out of service.
    const gear = await open(phone); await gear.goto(url + '#harness'); await gear.reload(); assert.equal(await gear.innerText('#formTitle'), 'Full-body harness check'); assert.match(await gear.innerText('#gearHelp'), /competent safety person has not reviewed/); assert.equal(await gear.locator('#hours').isVisible(), false); assert.match(await gear.innerText('#gearHelp'), /does not check the anchor/);
    await gear.fill('#asset', 'H-12'); await gear.fill('#operator', 'Test Worker'); await pick(gear, 2, 'defect'); await gear.fill('#note2', 'Indicator open'); assert.match(await gear.innerText('#defectHelp'), /Take it out of service/); if (shots) await gear.screenshot({ path: shots + '/harness.png', fullPage: true }); await gear.click('#save'); assert.match(await gear.innerText('#message'), /take it out of service/); assert.match(await gear.innerText('#unitList'), /Full-body harness H-12[\s\S]*do not use/); await gear.click('#checkTab'); await gear.getByRole('button', { name: 'Forklift' }).click(); assert.ok(await gear.locator('#hours').isVisible()); assert.equal(await gear.locator('#gearHelp').isVisible(), false); await gear.context().close();
    // A check from an earlier day must not read as checked today, and an old draft is dropped.
    await p.evaluate(() => { const k = EWBEquipmentChecks.KEY, v = JSON.parse(localStorage.getItem(k)); v.forEach(r => { r.date = '2020-01-02'; r.completedAt = '2020-01-02T12:00:00Z'; }); localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem(k + '.draft.forklift', JSON.stringify({ day: '2020-01-02', version: 1, form: { asset: 'OLD' }, answers: [{ result: 'ok' }] })); });
    await p.reload(); await p.click('#savedTab'); assert.doesNotMatch(await p.innerText('#unitList'), /Checked today/); await p.click('#checkTab'); await p.getByRole('button', { name: 'Forklift' }).click(); assert.equal(await p.inputValue('#asset'), ''); assert.match(await p.innerText('#progress'), /^0 of/);
    // Signed-out checks move to an account only when asked, sync, and stay out of another person's account.
    user = 'worker-a'; await p.reload(); await p.getByText(/Synced 0 records/).waitFor(); await p.click('#savedTab'); assert.equal(await p.locator('.entry').count(), 0); await p.click('#adoptGo'); await p.getByText(/Synced 3 records/).waitFor(); assert.equal(cloud['worker-a'].size, 3);
    const other = await open(phone); await other.getByText(/Synced 3 records/).waitFor(); await other.click('#savedTab'); assert.equal(await other.locator('.entry').count(), 3);
    p.on('dialog', d => d.accept()); await p.locator('.entry summary').first().click(); await p.getByRole('button', { name: 'Delete' }).click(); await p.getByText(/Synced 2 records/).waitFor();
    user = 'worker-b'; await p.reload(); await p.getByText(/Synced 0 records/).waitFor(); await p.click('#savedTab'); assert.equal(await p.locator('.entry').count(), 0); assert.equal(cloud['worker-b'].size, 0);
    // Android store edition: its own address, no account requests.
    const c = await browser.newContext(phone), app = await c.newPage(); app.on('pageerror', e => errors.push(e.message)); await c.route('https://u-1.appassets.androidplatform.net/**', async r => { const res = await fetch(url.replace(/equipment.*/, new URL(r.request().url()).pathname.slice(1))); r.fulfill({ status: res.status, contentType: res.headers.get('content-type'), body: await res.text() }); });
    const before = calls; await app.goto('https://u-1.appassets.androidplatform.net/equipment-checks.html#telehandler'); assert.match(await app.innerText('#formTitle'), /Telehandler/); await app.waitForTimeout(300); assert.equal(calls, before); await complete(app, 'Telehandler', 'T1'); assert.equal(await app.locator('.entry').count(), 1);
    // Layout in every theme, small to large.
    user = null; for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) for (const width of [320, 390, 768, 1280]) {
      const t = await open({ viewport: { width, height: 800 } }, theme); await t.getByRole('button', { name: 'Telehandler' }).click(); await pick(t, 0, 'defect');
      assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${theme} ${width} scrolls sideways`);
      assert.deepEqual(await t.evaluate(() => [...document.querySelectorAll('button,.pick label,summary,.home,select,input:not([type=radio])')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 43).map(e => (e.id || e.textContent).slice(0, 30))), [], theme + width);
      if (shots && (width === 390 || width === 1280)) await t.screenshot({ path: `${shots}/${theme}-${width}.png` }); await t.context().close();
    }
    assert.deepEqual(errors, []); console.log('Equipment checks browser test passed.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
