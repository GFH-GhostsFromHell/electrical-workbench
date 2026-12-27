'use strict';
// Saves, changes, reopens and prints every worksheet that uses worksheet-keep.js, on the website address and on the phone apps' address.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }, shots = process.env.SHOTS;
const { PAGES } = require(path.join(root, 'worksheet-keep.js'));
const HOSTS = { web: 'https://workbench.example', phone: 'https://u-0a1b.appassets.androidplatform.net', windows: 'https://ewb-preview.invalid' };
// Some fields sit on a tab that is not open, so they are set the way the page's own scripts see an edit.
const fill = async (p, values) => { for (const [q, v] of Object.entries(values)) await p.locator(q).evaluate((e, v) => { if (e.tagName === 'SELECT' && typeof v === 'object') e.selectedIndex = v.index; else e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, v); };
// start: how a person gets an answer. then: an edit that changes it. calc: the button to press again after the entries return.
const WORK = {
  'box-fill': { start: p => fill(p, { '#n14': '0', '#n12': '6', '#p12': '2' }), then: p => fill(p, { '#n14': '3', '#n12': '9' }), has: /172\.2[\s\S]*#12 count: 6/ },
  'conduit-fill': { start: async p => { await p.click('#add'); await p.click('#plusWire'); }, then: async p => { await p.reload(); await p.locator('#ewbKeep > summary').click(); await fill(p, { '#type': { index: 1 }, '#size': { index: 2 } }); }, has: /%/ },
  'pull-box-calcs': { start: p => p.evaluate(() => { document.getElementById('wall').value = 'Left'; document.getElementById('entryCommit').click(); }), then: p => fill(p, { '#mode': 'Angle pull' }), has: /Left 53 mm trade, row 1, column 1; Right[\s\S]*Left/ },
  'cable-tray-planner': { start: async p => { await fill(p, { '#length': '12', '#span': '2.4', '#stock': '3', '#width': '0.3' }); await p.click('#run-support-btn'); await fill(p, { '#clearance': '0.05', '#drop': '0.6' }); await p.click('#calculate'); }, then: async p => { await fill(p, { '#drop': '0.9' }); }, calc: '#calculate', has: /Supports: 6/ },
  'soil-resistivity': { start: p => p.click('#example'), then: p => p.click('#clear'), has: /Ω·m/ },
  'overhead-layout': { start: async p => { await fill(p, { '[name=bx]': '40' }); await p.click('#layout button'); }, then: p => fill(p, { '[name=bx]': '55' }), calc: '#layout button', has: /40\.00 m/ },
  'termination-torque': { start: async p => { await fill(p, { '[name=torque]': '10' }); await p.click('#torque-form button'); }, then: p => fill(p, { '[name=torque]': '22' }), calc: '#torque-form button', has: /88\.507/ },
  'industrial-commissioning': { start: p => p.click('#calculate'), then: async p => { await p.locator('#fields input').first().fill('77'); assert.match(await p.innerText('#result'), /Inputs changed/); }, calc: '#calculate', has: /NOT CODE VERIFIED/ },
  'service-mast-planner': { start: async p => { for (const n of await p.locator('#mast input[type=number]').all()) if (!await n.inputValue()) await n.fill('3'); await p.click('#mast button'); }, then: p => p.locator('#mast input[type=number]').first().fill('9'), calc: '#mast button', has: /m/ },
  'power-quality': { start: p => p.click('#example'), then: p => p.click('#reset'), has: /%/ },
  'conductor-weight': { start: p => p.locator('#utility-tool button[data-units=imperial]').click(), then: p => p.locator('#utility-tool button[data-units=metric]').click(), has: /lb/ }
};
// Any edit that gives another answer: a number, or the next choice in a list.
const nudge = async p => { const was = await answer(p); for (const n of await p.locator('#utility-tool .card :is(input[type=text],input[type=number],select):visible').all()) { if (await n.evaluate(e => e.tagName === 'SELECT')) { const count = await n.locator('option').count(); for (let i = 0; i < count; i++) { await n.selectOption({ index: i }); if (await answer(p) !== was) return; } } else { const v = Number(await n.inputValue()); await n.fill(String(v * 3 || 5)); if (await answer(p) !== was) return; } } };
const answer = p => p.evaluate(plan => (plan.result || []).flatMap(q => [...document.querySelectorAll(q)]).filter(n => n.checkVisibility()).map(n => n.innerText.trim()).join('|'), PAGES[p.page]);
(async () => {
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [];
  const open = async (host, options) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block', ...options }), p = await c.newPage(), cloud = new Map(); p.cloud = cloud;
    p.on('pageerror', e => errors.push(p.url() + ' ' + e.message)); p.on('dialog', d => d.accept());
    await c.addInitScript(() => { window.print = () => { window.printed = (window.printed || 0) + 1; }; });
    await c.route('**', async r => {
      const u = new URL(r.request().url()), json = v => r.fulfill({ contentType: 'application/json', body: JSON.stringify(v) });
      if (u.protocol === 'blob:' || u.protocol === 'data:') return r.continue(); if (u.origin !== HOSTS[host]) return r.abort();
      if (u.pathname.startsWith('/api/')) {
        if (host === 'phone') return r.abort(); if (u.pathname === '/api/profile') return json({ username: 'worker-a' }); const m = /^\/api\/sync\/(\w+)(\/batch)?$/.exec(u.pathname); if (!m) return json({});
        if (!m[2]) return json(m[1] === 'designReports' ? [...cloud.values()] : []); const done = r.request().postDataJSON().records.map(x => ({ ...x, revision: x.revision + 1 })); done.forEach(x => cloud.set(x.id, x)); return json({ accepted: done, conflicts: [] });
      }
      const f = path.join(root, path.basename(u.pathname)); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ contentType: types[path.extname(f)] || 'text/plain', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
    });
    return p;
  };
  try {
    for (const page of Object.keys(PAGES)) {
      const p = await open('web'), w = WORK[page] || {}; p.page = page; await p.goto(HOSTS.web + '/' + page + '.html'); await p.locator('#ewbKeep').waitFor(); await p.waitForTimeout(150);
      if (w.start) await w.start(p); await p.waitForTimeout(60); const before = await answer(p); assert.match(before, /\d/, page + ': no answer to save');
      await p.click('#ewbKeep > summary'); const boxes = p.locator('#ewbKeep .keep-fields :is(input,textarea)'); await boxes.nth(0).fill('Panel LP-3'); await boxes.nth(1).fill('Job 42'); await boxes.nth(2).fill('North wall'); await p.click('[data-keep=save]');
      assert.match(await p.innerText('.keep-say'), /^Saved\./, page + ': ' + await p.innerText('.keep-say'));
      const row = await p.evaluate(() => JSON.parse(localStorage.getItem('ewb.records.v1.designReports.worker-a') || localStorage.getItem('ewb.records.v1.designReports'))[0]);
      assert.equal(row.tool, page); assert.equal(row.title, 'Panel LP-3'); assert.equal(row.project, 'Job 42'); assert.ok(row.result.length > 60); if (w.has) assert.match(row.result, w.has, page + ': ' + row.result);
      // Print: only the sheet, with the answer, readable in black on white.
      await p.click('[data-keep=print]'); assert.equal(await p.evaluate(() => window.printed), 1); await p.emulateMedia({ media: 'print' });
      assert.deepEqual(await p.evaluate(() => [...document.body.children].filter(x => x.getClientRects().length).map(x => x.id)), ['ewbKeepSheet'], page); assert.match(await p.innerText('#ewbKeepSheet'), /Panel LP-3[\s\S]*Job 42[\s\S]*Result[\s\S]*\d[\s\S]*North wall/);
      if (shots) await p.screenshot({ path: `${shots}/print-${page}.png`, fullPage: true }); await p.emulateMedia({ media: 'screen' });
      // Change the entries, then bring the saved ones back. The same answer has to come out of the page itself.
      await (w.then || nudge)(p); await p.waitForTimeout(60); assert.notEqual(await answer(p), before, page + ': the edit did not change the answer'); assert.equal(await p.locator('#ewbKeepSheet').count(), 0, page + ': sheet left behind');
      if (!w.calc) assert.ok(true); else { await p.click('[data-keep=save]'); assert.match(await p.innerText('.keep-say'), /Finish the worksheet/, page + ': saved an old answer beside new entries'); }
      await p.locator('.keep-list summary').first().click(); await p.getByRole('button', { name: /^Open Panel LP-3/ }).click(); await p.waitForTimeout(120); assert.match(await p.innerText('.keep-say'), /^Entries are back/, page + ': ' + await p.innerText('.keep-say'));
      if (w.calc) await p.locator(w.calc).click(); await p.waitForTimeout(60); assert.equal(await answer(p), before, page + ': reopening gave another answer'); assert.doesNotMatch(row.inputs + row.result, /Midnight|Workshop/, page + ': kept the theme');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page + ': scrolls sideways'); assert.equal(await p.evaluate(() => [...document.querySelectorAll('#ewbKeep :is(button,input,textarea,summary)')].filter(n => n.checkVisibility() && n.getBoundingClientRect().height < 43.5).length), 0, page + ': small target');
      if (shots) await p.screenshot({ path: `${shots}/${page}.png`, fullPage: true });
      await p.context().close(); console.log('ok ' + page);
    }
    // A wrong or missing entry is a problem to fix, never a result to keep, whatever its message says.
    for (const page of Object.keys(PAGES)) {
      const p = await open('web', { viewport: { width: 1100, height: 900 } }), w = WORK[page] || {}; await p.goto(HOSTS.web + '/' + page + '.html'); await p.locator('#ewbKeep > summary').click(); if (w.start) await w.start(p); await p.waitForTimeout(60);
      await p.click('[data-keep=save]'); assert.match(await p.innerText('.keep-say'), /^Saved\./, page + ' on a computer screen: ' + await p.innerText('.keep-say'));
      const kept = await p.evaluate(async calc => {
        const rows = () => JSON.parse(localStorage.getItem('ewb.records.v1.designReports.worker-a') || localStorage.getItem('ewb.records.v1.designReports') || '[]'), rest = ms => new Promise(r => setTimeout(r, ms)), wrong = [], root = document.querySelector('#utility-tool') || document.querySelector('main') || document.body;
        const put = (n, v) => { n.value = v; for (const t of ['input', 'change']) n.dispatchEvent(new Event(t, { bubbles: true })); };
        for (const n of [...root.querySelectorAll('input[type=text],input[type=number],input:not([type])')].filter(n => n.checkVisibility() && !n.closest('#ewbKeep,#ewb-assist')).slice(0, 24)) for (const v of ['-5', '', '999999']) {
          const was = n.value, had = rows().length; put(n, v); if (calc) document.querySelector(calc)?.click(); await rest(15); document.querySelector('[data-keep=save]').click();
          const now = rows(); if (now.length > had) { const first = now.at(-1).result.split('\n')[0]; if (/^(?:check|enter|correct|include|use) |\b(?:must|invalid|cannot)\b/i.test(first)) wrong.push((n.id || n.name) + '=' + v + ': ' + first); } put(n, was); await rest(5);
        } return wrong;
      }, w.calc || null); assert.deepEqual(kept, [], page + ': saved a problem as a result'); await p.context().close();
    }
    {
      const p = await open('web'); await p.goto(HOSTS.web + '/box-fill.html'); await p.click('#ewbKeep > summary'); await fill(p, { '#a14': '' }); await p.click('[data-keep=print]'); assert.equal(await p.evaluate(() => window.printed || 0), 0, 'printed a problem as a result'); assert.match(await p.innerText('.keep-say'), /no result to print/); await p.context().close();
    }
    // Account sync, the calculation report and delete.
    let p = await open('web'); await p.goto(HOSTS.web + '/box-fill.html'); await p.click('#ewbKeep > summary'); await p.getByText(/Saved on this device\. Synced/).waitFor(); await p.click('[data-keep=save]'); await p.waitForFunction(() => /1 record/.test(document.querySelector('.keep-hint').textContent)); assert.equal(p.cloud.size, 1);
    await p.goto(HOSTS.web + '/calculation-report.html'); await p.getByText('Circuit designs (1)').waitFor(); assert.match(await p.innerText('#report'), /Box fill[\s\S]*mL/);
    await p.goto(HOSTS.web + '/box-fill.html'); await p.click('#ewbKeep > summary'); await p.locator('.keep-list summary').click(); await p.getByRole('button', { name: /^Delete/ }).click(); await p.waitForFunction(() => !document.querySelector('.keep-list details')); await p.waitForTimeout(300); assert.ok([...p.cloud.values()].every(r => r.deleted)); await p.context().close();
    // The phone editions: no account, saved on the phone, in the report.
    p = await open('phone'); await p.goto(HOSTS.phone + '/box-fill.html'); await p.click('#ewbKeep > summary'); await p.click('[data-keep=save]'); assert.match(await p.innerText('.keep-say'), /^Saved/); await p.reload(); assert.match(await p.innerText('#ewbKeep > summary'), /1 saved/);
    await p.goto(HOSTS.phone + '/calculators.html?section=s28&tab=0'); const save = p.getByRole('button', { name: 'Save this calculation' }).first();
    if (!await save.isVisible().catch(() => false)) await p.locator('.section.active button:visible', { hasText: /Calculate/ }).first().click(); await save.click(); await p.getByRole('textbox', { name: 'Job or project' }).fill('Pump house'); await p.getByRole('button', { name: 'Save on this device' }).click(); await p.getByText('Saved on this device. It can go').waitFor();
    await p.goto(HOSTS.phone + '/calculation-report.html'); await p.getByText('Saved calculations (1)').waitFor(); assert.match(await p.innerText('#report'), /Pump house/); await p.context().close();
    assert.deepEqual(errors, []); console.log('Save and print passed on ' + Object.keys(PAGES).length + ' worksheets.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
