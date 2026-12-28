'use strict';
// A week of hours must survive closing the page, on the website and in the store editions, without being uploaded.
// Needs Playwright (PLAYWRIGHT_MODULE or CHROME_BIN if needed). SHOTS=folder keeps screenshots.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const KEY = 'ewb.timesheets.weeks.v1';

(async () => {
  let user = ''; const calls = [];
  const server = http.createServer((q, r) => {
    const url = q.url.split('?')[0]; calls.push(q.method + ' ' + url);
    if (url === '/api/profile' && user) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ username: user })); }
    if (url.startsWith('/api/')) { r.writeHead(401); return r.end(); }
    const f = path.join(root, path.basename(url)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), errors = [], site = `http://127.0.0.1:${server.address().port}`;
  const shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true }); };
  const newPage = async at => {
    // 9 pm Thursday in Toronto is already Friday in UTC.
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-CA', timezoneId: 'America/Toronto', acceptDownloads: true, serviceWorkers: 'block' }), p = await c.newPage();
    p.said = []; p.yes = true; p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => { p.said.push(d.message()); p.yes ? d.accept() : d.dismiss(); }); await p.clock.setFixedTime(new Date(at || '2026-12-25T02:00:00Z')); return p;
  };
  const open = async (p, url) => { await p.goto('about:blank'); await p.goto(url + '/worker-timesheets.html'); await p.locator('#keepWeek:enabled').waitFor(); };
  const hours = (p, day, col = 0) => p.locator('#days tr').nth(day).locator('input').nth(col), text = (p, s) => p.locator(s).innerText(), save = p => p.click('#keepWeek');
  const stored = (p, key = KEY) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), key);
  try {
    const p = await newPage(); await open(p, site);
    assert.equal(await p.inputValue('#week'), '2026-12-21'); assert.match(await text(p, '#days tr:first-child'), /Mon.*Dec.*21|Mon.*21.*Dec/);
    assert.equal(await p.locator('#ocr').isVisible(), false); assert.equal(await p.locator('#save').isVisible(), false, 'account storage is off, so its buttons are not offered');
    await p.fill('#employer', 'Volt Co'); await p.fill('#project', '=Plant'); await p.fill('#rate', '40.5'); await p.fill('#notes', 'late start Tuesday'); await hours(p, 0).fill('8.33'); await hours(p, 1).fill('10'); await hours(p, 1, 1).fill('7.5');
    assert.match(await text(p, '#weekTotal'), /18\.33 h worked · 7\.50 h apprentice/); assert.match(await text(p, '#weekStatus'), /Not saved yet/); await save(p); assert.match(await text(p, '#weekStatus'), /^Saved on this device/); await shot(p, 'timesheet-390');
    // Closing the page and coming back the next day opens the same week, ready for more hours.
    await open(p, site); assert.match(await text(p, '#weekStatus'), /Opened this week/); assert.deepEqual([await p.inputValue('#employer'), await p.inputValue('#project'), await p.inputValue('#rate'), await p.inputValue('#notes'), await hours(p, 0).inputValue(), await hours(p, 1, 1).inputValue()], ['Volt Co', '=Plant', '40.5', 'late start Tuesday', '8.33', '7.5']);
    // The sheet for the employer holds hours, never pay or notes, and goes away when an hour changes.
    await p.evaluate(() => { window.print = () => { window.printed = (window.printed || 0) + 1; }; }); await p.click('#printEmployer'); assert.equal(await p.evaluate(() => window.printed), undefined, 'printed before the hours were checked');
    await p.check('#reviewed'); await p.click('#printEmployer'); assert.equal(await p.evaluate(() => window.printed), 1);
    await p.emulateMedia({ media: 'print' }); const sheet = await text(p, 'body'); assert.match(sheet, /Employer: Volt Co[^]*Project \/ site: =Plant[^]*Week starting 2026-12-21[^]*8\.33[^]*Week total/); assert.doesNotMatch(sheet, /40\.5|late start|\$|earnings|Download/i); await shot(p, 'timesheet-print'); await p.emulateMedia({ media: null });
    await hours(p, 2).fill('7'); assert.equal(await p.locator('body.sheet-ready').count(), 0);
    await hours(p, 2).fill('8'); await p.check('#reviewed'); await save(p); let rows = await stored(p); assert.equal(rows.length, 1); assert.deepEqual(rows[0].summary.days.map(d => d.workedMinutes), [500, 600, 480, 0, 0, 0, 0]); assert.equal(rows[0].summary.reviewed, true);
    // Moving a saved week to another date and back empties the days on screen. Saving then must not wipe the saved hours without asking.
    const move = async date => { await p.fill('#week', date); await p.locator('#week').dispatchEvent('change'); };
    p.said.length = 0; await move('2026-12-28'); await move('2026-12-21'); assert.equal(await hours(p, 0).inputValue(), '0'); p.yes = false; await save(p); assert.match(p.said.pop() || 'saved without asking', /already saved with 26\.33 h.*Replace it with the 0\.00 h/); assert.deepEqual(await stored(p), rows); p.yes = true;
    await p.locator('#weeks button', { hasText: 'Open' }).first().click(); assert.equal(await hours(p, 0).inputValue(), '8.33');
    // An entry the page cannot read is named, not turned into 0 by moving the week.
    await hours(p, 3).fill(''); await hours(p, 3).pressSequentially('8e'); await move('2026-12-22'); assert.equal(await p.inputValue('#week'), '2026-12-21'); assert.match(await text(p, '#weekStatus'), /2026-12-24 worked hours/); await hours(p, 3).fill('0');
    // Refused entries change nothing.
    await hours(p, 3).fill('25'); await save(p); assert.match(await text(p, '#weekStatus'), /^Not saved\. Check hours/); assert.deepEqual(await stored(p), rows); await hours(p, 3).fill('0');
    p.yes = false; await p.click('#nextWeek'); assert.match(p.said.pop(), /not saved/); assert.equal(await p.inputValue('#week'), '2026-12-21'); p.yes = true;
    // The next week keeps the employer and rate, never hours, notes or pay statement amounts.
    await p.fill('#paidBase', '900'); await save(p); await p.click('#nextWeek'); assert.deepEqual([await p.inputValue('#week'), await p.inputValue('#employer'), await p.inputValue('#rate'), await p.inputValue('#notes'), await p.inputValue('#paidBase'), await hours(p, 0).inputValue(), await p.isChecked('#reviewed')], ['2026-12-28', 'Volt Co', '40.5', '', '', '0', false]);
    await hours(p, 0).fill('9'); await save(p); assert.equal((await stored(p)).length, 2); assert.match(await text(p, '#weeksTotal'), /2 weeks · 35\.33 h worked · 7\.50 h/);
    // Moving a week that has hours asks first. The same employer and week is never saved twice without asking.
    p.yes = false; await hours(p, 0).fill('6'); await p.fill('#week', '2026-12-21'); await p.locator('#week').dispatchEvent('change'); assert.match(p.said.pop(), /will be cleared/); assert.equal(await p.inputValue('#week'), '2026-12-28'); assert.equal(await hours(p, 0).inputValue(), '6');
    p.yes = true; await p.fill('#week', '2026-12-21'); await p.locator('#week').dispatchEvent('change'); assert.equal(await p.inputValue('#week'), '2026-12-21'); p.said.length = 0; p.yes = false; await hours(p, 0).fill('1'); await save(p); assert.match(p.said.pop(), /already saved with 26\.33 h/); assert.match(await text(p, '#weekStatus'), /was not changed/); assert.equal((await stored(p)).length, 2);
    // Hours only in the file for all weeks, and no formula can run in a spreadsheet.
    const wait = p.waitForEvent('download'); await p.click('#weeksCsv'); const csv = fs.readFileSync(await (await wait).path(), 'utf8'); assert.equal(csv.split('\r\n').length, 15); assert.match(csv, /"'=Plant","2026-12-21","8\.33"/); assert.doesNotMatch(csv, /40\.5|late start|900/);
    // A saved list that cannot be read is left alone.
    const good = await p.evaluate(k => localStorage.getItem(k), KEY); await p.evaluate(k => localStorage.setItem(k, '{bad'), KEY); await open(p, site); assert.match(await text(p, '#weeks'), /could not be read/); await save(p); assert.match(await text(p, '#weekStatus'), /^Not saved/); assert.equal(await p.evaluate(k => localStorage.getItem(k), KEY), '{bad');
    await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(JSON.parse(v).concat({ id: 'x', summary: {} }))), [KEY, good]); p.yes = true; await open(p, site); assert.match(await text(p, '#weeks'), /1 saved week\(s\) could not be read/); assert.equal(await p.locator('#weeks article').count(), 2);
    for (const width of [320, 390, 430, 768, 1280]) { await p.setViewportSize({ width, height: 844 }); const bad = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('main button,summary')].filter(e => e.checkVisibility() && e.offsetHeight < 44).map(e => e.id || e.textContent) })); assert.ok(bad.over <= 0 && !bad.small.length, width + ' ' + JSON.stringify(bad)); }
    await shot(p, 'timesheet-1280');
    await p.locator('#weeks button', { hasText: 'Delete' }).first().click(); assert.deepEqual((await stored(p)).map(r => r.id === 'x' || r.summary.week), ['2026-12-21', true]);
    // Another person signing in on the same browser does not see these weeks.
    user = 'Second'; await open(p, site); assert.match(await text(p, '#weeks'), /None yet/); assert.equal(await p.inputValue('#employer'), ''); await p.fill('#employer', 'Other'); await save(p); assert.equal((await stored(p, KEY + '.Second')).length, 1); assert.equal((await stored(p)).length, 2); user = '';
    await open(p, site); assert.doesNotMatch(await text(p, '#weeks'), /Other/);
    assert.deepEqual(calls.filter(c => !c.startsWith('GET ')), [], 'no hours may leave the device');
    // Three weeks later the page starts on the current work week.
    await p.clock.setFixedTime(new Date('2027-01-15T15:00:00Z')); await open(p, site); assert.equal(await p.inputValue('#week'), '2027-01-11'); assert.equal(await p.inputValue('#employer'), 'Volt Co'); assert.equal(await hours(p, 0).inputValue(), '0');

    // The wrong first day, corrected after saving: the same days must not be kept, or counted, in two weeks.
    const q = await newPage(), shift = async date => { await q.fill('#week', date); await q.locator('#week').dispatchEvent('change'); }; await open(q, site); await q.fill('#employer', 'Volt Co'); await hours(q, 0).fill('8'); await save(q); const monday = await stored(q);
    await shift('2026-12-20'); assert.equal(await hours(q, 1).inputValue(), '8'); q.yes = false; await save(q); assert.match(q.said.pop() || 'saved without asking', /Dec.* is already saved with 8\.00 h.*same days.*Replace it with the 8\.00 h/); assert.match(await text(q, '#weekStatus'), /was not changed/); assert.deepEqual(await stored(q), monday);
    q.yes = true; await save(q); assert.deepEqual((await stored(q)).map(r => r.summary.week), ['2026-12-20']); assert.match(await text(q, '#weeksTotal'), /1 week · 8\.00 h worked/); await open(q, site); assert.equal(await q.inputValue('#week'), '2026-12-20'); assert.equal(await hours(q, 1).inputValue(), '8');
    // Hours that replacing would drop are named. A week that shares days without sharing hours is kept.
    await hours(q, 0).fill('4'); await save(q); await shift('2026-12-21'); q.said.length = 0; q.yes = false; await save(q); assert.match(q.said.pop() || 'saved without asking', /Not on this screen, and removed: .*20.* 4\.00 h/); q.yes = true;
    await hours(q, 0).fill('0'); await hours(q, 6).fill('5'); q.said.length = 0; await save(q); assert.deepEqual(q.said, []); assert.equal((await stored(q)).length, 2); assert.match(await text(q, '#weeksTotal'), /17\.00 h worked/);

    // The Google Play edition: page served from the app, nothing asked of the account service.
    const host = 'https://u-0a1b.appassets.androidplatform.net', asked = [], app = await newPage(), activity = fs.readFileSync(path.join(__dirname, '../android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), 'utf8');
    const pages = [...activity.match(/PLAY_LOCAL_WEB_PATHS = setOf\(([^)]+)\)/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]); assert.ok(pages.includes('/worker-timesheets.html'));
    await app.context().route('**/*', r => { const u = new URL(r.request().url()), f = path.join(root, path.basename(u.pathname)); asked.push(u.href); return u.origin === host && fs.existsSync(f) ? r.fulfill({ contentType: types[path.extname(f)], body: fs.readFileSync(f) }) : r.fulfill({ status: 404 }); });
    await app.addInitScript(list => { window.EWBPages = list; window.EWBFiles = { save() {}, print() {}, open() {} }; }, pages); await app.addInitScript(fs.readFileSync(path.join(root, 'app-output.js'), 'utf8'));
    await open(app, host); await app.fill('#employer', 'Volt Co'); await hours(app, 0).fill('8'); await save(app); await open(app, host); assert.equal(await hours(app, 0).inputValue(), '8'); await shot(app, 'timesheet-play');
    assert.deepEqual(asked.filter(u => u.includes('/api/') || !u.startsWith(host)), []);
    assert.deepEqual(errors, []); console.log('Timesheet weeks passed: saved, reopened, moved, refused and kept apart by account, with nothing uploaded.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
