'use strict';
// Burial depth, motor starter, strut rack, generator, transformer, pull box and safety pages: pictures to tap, sections that open, and how far a phone scrolls.
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const top = path.join(__dirname, '..'), root = path.join(top, 'portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const at = new URL(q.url, 'http://x').pathname, f = path.join(root, path.basename(at)); if (at.startsWith('/api/') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
// Page, and the most phone screens (390 x 844) it may take before anything is opened, with room for other fonts. Before: 3.9, 5.4, 5.4, 3.1, 3.5, 2.2, 4.8. The pull box page kept its length.
const PAGES = { 'burial-depth.html': 2.5, 'motor-starter-selector.html': 3.6, 'strut-rack-builder.html': 3.4, 'power-design.html#generator': 2.1, 'guided-calculators.html?tool=xfmr': 3, 'pull-box-calcs.html': 2.6, 'health-safety.html': 2.3 };
const SIZES = [[320, 640], [360, 740], [390, 844], [430, 932], [844, 390], [768, 1024], [1024, 768], [1366, 768]];
const kotlin = fs.readFileSync(path.join(top, 'android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWebStyle.kt'), 'utf8'), swift = fs.readFileSync(path.join(top, 'ios-client/ElectricalWorkbench/PortalBrowser.swift'), 'utf8');
const APPS = { Android: /val css = """([\s\S]*?)"""/.exec(kotlin)[1], iPhone: /style\.textContent = `([\s\S]*?)`;/.exec(swift)[1] }, windows = fs.readFileSync(path.join(top, 'windows-client-preview/Pages/page-fixes.js'), 'utf8');
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  const open = async (at, [width, height] = [390, 844], theme = 'daylight', before) => { const c = await browser.newContext({ viewport: { width, height }, hasTouch: true }); await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); if (before) await c.addInitScript(before); const p = await c.newPage(); p.bad = []; p.on('pageerror', e => p.bad.push(String(e))); await p.goto(base + at); await p.waitForTimeout(150); return p; };
  const done = async p => { assert.deepEqual(p.bad, []); await p.context().close(); };
  const sound = async (p, at) => {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 1, `${at} is ${wide} px wider than the screen`);
    assert.deepEqual(await p.locator('.ewb-tiles > button').evaluateAll(all => all.filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < 44 || b.scrollWidth > b.clientWidth + 1); }).map(b => b.innerText)), [], at + ': every picture is big enough to tap and its words fit');
  };
  try {
    for (const at of Object.keys(PAGES)) { for (const size of SIZES) { const p = await open(at, size); await sound(p, `${at} ${size}`); await done(p); } for (const theme of ['midnight', 'workshop', 'contrast']) { const p = await open(at, [360, 740], theme); await sound(p, `${at} ${theme}`); await done(p); } }
    for (const [at, most] of Object.entries(PAGES)) { const p = await open(at), screens = await p.evaluate(() => document.documentElement.scrollHeight / 844); assert.ok(screens <= most, `${at} is ${screens.toFixed(1)} screens, over ${most}`); assert.ok(await p.locator('body > header:visible, header nav:visible').count() <= 1, at + ' has one bar'); await done(p); }

    // The style each phone app adds keeps short fields in pairs, and nothing runs off the side.
    for (const [app, css] of Object.entries(APPS)) for (const width of [320, 390]) for (const at of ['guided-calculators.html?tool=xfmr', 'calculators.html?section=s28&tab=0', 'motor-starter-selector.html', 'conduit-fill.html', 'pull-box-calcs.html']) {
      const p = await open(at, [width, 800]); await p.addStyleTag({ content: css }); await p.waitForTimeout(80); await sound(p, `${app} ${width} ${at}`);
      const columns = await p.locator('.fields:visible').evaluateAll(all => all.map(e => getComputedStyle(e).gridTemplateColumns.split(' ').length)); assert.ok(columns.every(n => n === 2), `${app} ${width} ${at} pairs its fields: ${columns}`); await done(p);
    }
    // Windows, on a touch screen and in a narrow window.
    for (const size of [[1366, 768], [1024, 768], [700, 900]]) for (const at of Object.keys(PAGES)) { const p = await open(at, size, 'daylight', windows); await sound(p, `Windows ${size} ${at}`); await done(p); }

    // Burial: the picture is drawn to the scale of its own numbers and follows them.
    let p = await open('burial-depth.html'); const see = await p.locator('#diagram').boundingBox(); assert.ok(see.y + see.height < 844, 'the answer and the trench are on the first screen');
    const drawn = () => p.evaluate(() => { const need = document.querySelector('#diagram path.d').getAttribute('d'), top = Number(/V([\d.]+)/.exec(need)[1]) - 44, pipe = document.querySelector('#diagram circle[stroke]'); return { cover: top, across: Number(pipe.getAttribute('r')) * 2 }; });
    let d = await drawn(); assert.ok(Math.abs(d.cover / 450 - 172 / 588) < .001); assert.ok(Math.abs(d.across / 63 - 172 / 588) < .001, 'the conduit is at the same scale as its depth');
    await p.locator('.ewb-tiles button', { hasText: 'Driveway' }).click(); assert.equal(await p.locator('#area').inputValue(), 'vehicular'); assert.equal(await p.locator('#requiredCover').innerText(), '600 mm'); d = await drawn(); assert.ok(Math.abs(d.cover / 600 - 172 / 738) < .001);
    await p.locator('.ewb-tiles button', { hasText: 'No armour' }).focus(); await p.keyboard.press('Enter'); assert.equal(await p.locator('#requiredCover').innerText(), '900 mm'); assert.equal(await p.locator('.ewb-tiles button[aria-pressed=true]').count(), 2);
    await p.locator('#diagram [data-go=diameter]').focus(); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => document.activeElement.id), 'diameter');
    await p.locator('#plannedCover').fill('450'); assert.match(await p.locator('#status').innerText(), /less than/); assert.match(await p.locator('#diagram').textContent(), /Yours 450/); assert.match(await p.locator('#alerts').innerText(), /Do not proceed/);
    await p.locator('#diameter').fill(''); assert.equal(await p.locator('#diagram *').count(), 0, 'no old picture beside a missing number'); assert.equal(await p.locator('#requiredCover').innerText(), '—');
    await p.locator('#reset').click(); assert.equal(await p.locator('#requiredCover').innerText(), '450 mm'); assert.equal(await p.locator('.ewb-tiles button[aria-pressed=true]').first().innerText(), 'In conduit', 'a reset moves the pictures too');
    await p.locator('#siteFold > summary').click(); await p.locator('#owner').selectOption('utility'); assert.match(await p.locator('#siteNow').innerText(), /Utility/); assert.match(await p.locator('#flag').innerText(), /Utility engineering review/); await done(p);
    for (const [cover, planned, across] of [[5000, '', '1'], ['', '6000', '20'], ['', '10', '900'], ['300', '460', '300']]) for (const width of [320, 390]) { // labels stay inside the picture
      p = await open('burial-depth.html', [width, 800]); await p.locator('#approvedMinimum').fill(String(cover)); await p.locator('#plannedCover').fill(planned); await p.locator('#diameter').fill(across);
      assert.deepEqual(await p.locator('#diagram text').evaluateAll(all => all.filter(t => { const b = t.getBBox(); return b.x < 0 || b.y < 0 || b.x + b.width > 360 || b.y + b.height > 227; }).map(t => t.textContent)), [], `${cover}/${planned}/${across}`); await done(p);
    }

    // Motor: what is closed says what it holds, opens when something in it is wrong, and gives the same answer.
    p = await open('motor-starter-selector.html'); assert.match(await p.locator('#dutyNow').innerText(), /2 starts\/h.*8 s.*100%/); assert.equal(await p.locator('#startsHour').isVisible(), false);
    await p.locator('.ewb-tiles button', { hasText: 'Vary speed' }).click(); await p.locator('#calculate').click(); assert.match(await p.locator('#recommendations').innerText(), /VFD|variable/i); assert.ok(await p.locator('#warnings').isVisible());
    await p.locator('#save').click(); await p.locator('#reset').click(); await p.waitForTimeout(30); assert.equal(await p.locator('.ewb-tiles button[aria-pressed=true]').innerText(), 'Just start'); await p.locator('#calculate').click(); await p.locator('#restore').click(); assert.equal(await p.locator('.ewb-tiles button[aria-pressed=true]').innerText(), 'Vary speed', 'a saved draft moves the pictures');
    await p.locator('#startsHour').evaluate(e => { e.value = '0'; }); await p.locator('#calculate').click(); assert.ok(await p.locator('#errors').isVisible()); assert.ok(await p.locator('#startsHour').isVisible(), 'the section with the mistake opens'); await done(p);

    // Rack: the footing pictures follow the mounting, and the warnings are never closed.
    p = await open('strut-rack-builder.html'); assert.ok(await p.locator('#warnings li').first().isVisible()); assert.equal(await p.locator('#cutBody').isVisible(), false); await p.locator('summary', { hasText: 'Cut list' }).click(); assert.ok(await p.locator('#cutBody').isVisible());
    await p.locator('.ewb-tiles button', { hasText: 'Base plates' }).click(); assert.match(await p.locator('#hardwareBody').textContent(), /plate/i); await p.locator('.ewb-tiles button', { hasText: 'On the wall' }).click(); assert.equal(await p.locator('.ewb-tiles:visible').count(), 1); await done(p);
    p = await open('strut-rack-builder.html', [1366, 768]); assert.ok(await p.locator('#cutBody').isVisible(), 'a wide screen shows the lists'); await done(p);

    // Generator: a blank optional rating is said to be unverified, in a section that starts closed.
    p = await open('power-design.html#generator'); for (const [n, v] of Object.entries({ kw: 8, kva: 9, starting: 14, ratedKw: 18, ratedKva: 18, ats: 200, normal: 150 })) await p.locator(`#standby [name=${n}]`).fill(String(v)); assert.match(await p.locator('#standby details').first().innerText(), /not verified/); await p.locator('#standby button').click(); assert.match(await p.locator('#standby-out').innerText(), /37\.5/); assert.match(await p.locator('#standby-out').innerText(), /starting rating: not verified.*ATS fault rating: not verified/i);
    await p.locator('#standby details > summary').click(); for (const [n, v] of Object.entries({ startRating: 20, fault: 22, wcr: 10 })) await p.locator(`#standby [name=${n}]`).fill(String(v)); await p.locator('[name=protectionMatched]').check(); await p.locator('#standby button').click(); assert.match(await p.locator('#standby-out').innerText(), /starting rating: within the entered rating.*ATS fault rating: EXCEEDED/i, 'a fault current over the switch rating is said'); await done(p);
    console.log('Field pictures, closed sections and scrolling passed.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
