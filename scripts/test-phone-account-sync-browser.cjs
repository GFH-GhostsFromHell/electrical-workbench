'use strict';
// Work saved in a worksheet packed in a phone app reaches the account and comes back on another phone. The app side is a stand-in that refuses what the apps refuse;
// the account is a small copy of AccountSyncResource's rules. Needs Playwright (PLAYWRIGHT_MODULE or CHROME_BIN if needed).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const repo = path.join(__dirname, '..'), root = path.join(repo, 'portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }, HOST = 'https://u-0a1b.appassets.androidplatform.net';
const kotlin = fs.readFileSync(path.join(repo, 'android-client/app/src/main/java/com/gfh/electricalworkbench/WorksheetAccount.kt'), 'utf8'), buckets = [.../WORKSHEET_SYNC_BUCKETS = setOf\(([^)]+)\)/.exec(kotlin)[1].matchAll(/"(\w+)"/g)].map(m => m[1]);
assert.deepEqual([...require(path.join(root, 'saved-records.js')).APP_SYNC].sort(), [...buckets].sort(), 'the pages and the Android app do not agree on what may sync');
// The App Store edition is on its own branch until it is merged.
const swift = path.join(repo, 'ios-client/ElectricalWorkbench/AppStorePolicy.swift'); if (fs.existsSync(swift) && /syncBuckets/.test(fs.readFileSync(swift, 'utf8'))) assert.deepEqual([.../syncBuckets: Set<String> = \[([^\]]+)\]/.exec(fs.readFileSync(swift, 'utf8'))[1].matchAll(/"(\w+)"/g)].map(m => m[1]).sort(), [...buckets].sort(), 'the iPhone app does not agree on what may sync');

(async () => {
  const cloud = new Map(), refused = []; let online = true;
  const account = (at, body) => {
    const m = /^\/api\/sync\/(\w+)(\/batch)?$/.exec(at); if (!m || !buckets.includes(m[1]) || !!m[2] !== !!body) { refused.push(at); return { status: 0, body: '' }; } if (!online) return { status: 0, body: '' };
    const map = cloud.get(m[1]) || cloud.set(m[1], new Map()).get(m[1]); if (!body) return { status: 200, body: JSON.stringify([...map.values()]) };
    const accepted = [], conflicts = [];
    for (const r of JSON.parse(body).records) { assert.match(r.id, /^[A-Za-z0-9_.:-]{1,128}$/); assert.ok(JSON.stringify(r.data).length <= 64000); const old = map.get(r.id); if ((old?.revision || 0) !== r.revision) { conflicts.push(old || { id: r.id, revision: 0, data: {}, deleted: true }); continue; } const now = { id: r.id, revision: r.revision + 1, data: r.data, deleted: r.deleted }; map.set(r.id, now); accepted.push(now); }
    return { status: 200, body: JSON.stringify({ accepted, conflicts }) };
  };
  const live = bucket => [...(cloud.get(bucket) || new Map()).values()].filter(r => !r.deleted).map(r => r.data);
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [], strays = [];
  const phone = async (kind, before) => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); c.setDefaultTimeout(15000);
    await c.exposeFunction('appAccount', (at, body) => account(at, body));
    // Android answers with a call into the page. iPhone answers with a promise.
    await c.addInitScript(kind === 'android' ? () => { window.EWBAccount = { send(id, at, body) { window.appAccount(at, body).then(r => window.EWBAccountReply(id, r.status, r.body)); } }; } : () => { window.EWBAccountSend = (at, body) => window.appAccount(at, body); });
    if (before) await c.addInitScript(before);
    await c.route('**/*', r => { const u = new URL(r.request().url()), f = path.join(root, path.basename(u.pathname)); if (u.pathname.startsWith('/api/sync')) strays.push(u.pathname); return u.origin === HOST && fs.existsSync(f) ? r.fulfill({ contentType: types[path.extname(f)] || 'text/plain', body: fs.readFileSync(f) }) : r.abort(); });
    const p = await c.newPage(); p.on('pageerror', e => errors.push(kind + ' ' + e.message)); p.on('dialog', d => d.accept()); p.go = at => p.goto('about:blank').then(() => p.goto(HOST + at)); return p;
  };
  const until = async (test, what) => { for (let i = 0; i < 100; i++) { if (await test()) return; await new Promise(d => setTimeout(d, 100)); } assert.fail(what); };
  try {
    for (const kind of ['android', 'iphone']) {
      cloud.clear(); online = true; const p = await phone(kind);
      // A worksheet saved on one phone is in the account, and opens on the next one.
      await p.go('/box-fill.html'); await p.click('#ewbKeep > summary'); await p.click('[data-keep=save]'); await until(() => live('designReports').length === 1, kind + ': box fill did not reach the account'); assert.equal(live('designReports')[0].tool, 'box-fill');
      const q = await phone(kind); await q.go('/box-fill.html'); await until(async () => /1 saved/.test(await q.innerText('#ewbKeep > summary')), kind + ': box fill did not arrive on the second phone');
      // With no signal it stays on the phone, says so, and goes up later.
      online = false; await q.click('#ewbKeep > summary'); await q.click('[data-keep=save]'); await until(async () => /no connection/.test(await q.innerText('#ewbKeep')), kind + ': offline is not said'); assert.equal(live('designReports').length, 1); assert.match(await q.innerText('#ewbKeep > summary'), /2 saved/);
      online = true; await q.evaluate(() => EWAccountSync.run()); await until(() => live('designReports').length === 2, kind + ': work saved with no signal never went up');
      // A calculation is saved from its own page, listed there, shown in the report on the other phone, and deleted from both.
      await p.go('/calculators.html?section=s28&tab=0'); const keep = p.getByRole('button', { name: 'Save this calculation' }).first(); if (!await keep.isVisible().catch(() => false)) await p.locator('.section.active button:visible', { hasText: /Calculate/ }).first().click();
      await keep.click(); await p.getByLabel('Job or project').first().fill('Pump house'); await p.getByRole('button', { name: 'Save on this device' }).first().click(); await until(() => live('designReports').length === 3, kind + ': the calculation did not reach the account');
      const calc = live('designReports').find(r => r.tool === 'project-calculation'); assert.equal(calc.project, 'Pump house'); assert.ok(calc.result.length > 20); assert.equal(typeof calc.inputs, 'string'); assert.equal(calc.codeComplianceVerified, false);
      await q.go('/calculation-report.html'); await q.getByText('Circuit designs (3)').waitFor(); assert.match(await q.innerText('body'), /Pump house/);
      await p.locator('.ewb-project-form details summary', { hasText: 'Pump house' }).first().click(); await p.getByRole('button', { name: /^Delete / }).first().click(); await until(() => live('designReports').length === 2, kind + ': the deletion did not reach the account'); await q.go('/calculation-report.html'); await q.getByText('Circuit designs (2)').waitFor();
      // Equipment checks and projects.
      await p.go('/equipment-checks.html'); assert.match(await p.innerText('#sync'), /Saved on this device\. |Checks are saved/); await p.evaluate(() => { const row = { _syncId: 'wcheck1', id: 'wcheck1', kind: 'forklift', asset: 'FL-7', date: '2026-12-27', status: 'OK', answers: [] }; localStorage.setItem('ewb.records.v1.equipmentChecks', JSON.stringify([row])); EWAccountSync.run(); }); await until(() => live('equipmentChecks').length === 1, kind + ': the equipment check did not reach the account');
      await p.go('/field-suite.html#projects'); await p.fill('#projectName', 'Phone job'); await p.click('#createProject'); await until(() => live('projects').some(r => r.name === 'Phone job'), kind + ': the project did not reach the account'); assert.doesNotMatch(await p.locator('#projectStorage').textContent(), /not uploaded/);
      await q.go('/field-suite.html#projects'); await until(async () => /Phone job/.test(await q.locator('#view-projects').innerHTML()), kind + ': the project did not arrive');
      await p.context().close(); await q.context().close();
      // Calculations kept by the version before this one move over once.
      cloud.clear(); const old = await phone(kind, () => { if (location.protocol === 'https:' && !localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('ewb.records.v1.calculationRecords', JSON.stringify([{ id: 'calc-old', _syncId: 'calc-old', page: '/calculators.html', title: 'Old one', rawResult: 'Motor 27 A', savedAt: '2026-12-27T10:00:00Z', inputs: {} }])); } });
      await old.go('/calculators.html?section=s28&tab=0'); assert.deepEqual(await old.evaluate(() => [localStorage.getItem('ewb.records.v1.calculationRecords'), JSON.parse(localStorage.getItem('ewb.records.v1.designReports')).map(r => r.id + ' ' + r.result)]), [null, ['calc-old Motor 27 A']]);
      await old.go('/calculators.html?section=s28&tab=0'); assert.equal(await old.evaluate(() => JSON.parse(localStorage.getItem('ewb.records.v1.designReports')).length), 1); await old.context().close();
    }
    assert.deepEqual(refused, [], 'a page asked the app for something it refuses'); assert.deepEqual(strays, [], 'a packed page tried the network itself'); assert.deepEqual(errors, []);
    console.log('Phone account sync passed on Android and iPhone: saved work goes up, comes down, waits for a signal, and is deleted everywhere.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
