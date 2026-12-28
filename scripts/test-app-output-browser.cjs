'use strict';
// Presses the real Export and Print buttons with app-output.js added the way the Android, JavaFX and iPhone apps add it.
// Needs Playwright (set PLAYWRIGHT_MODULE or CHROME_BIN if needed). The save and print windows themselves belong to each device.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const script = fs.readFileSync(path.join(root, 'app-output.js'), 'utf8');
// The iPhone package adds this policy to every page, so nothing here may depend on fetch().
// No app packs the website's offline worker, so it is kept out here too: the policy below would stop it reading pages.
const policy = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'none'; object-src 'none'; frame-src 'none'";
const press = text => p => p.evaluate(t => [...document.querySelectorAll('button')].find(b => b.id === t || b.textContent.trim().startsWith(t)).click(), text);
const jobs = [
  // page, what to do first, export button, file it makes, words in the file, print button
  ['strut-rack-builder', p => p.click('summary:has-text("Save or export")'), 'downloadCsv', /\.csv$/, /[a-z]/i, 'print'],
  ['strut-rack-builder', p => p.click('summary:has-text("Save or export")'), 'downloadJson', /\.json$/, /^\{/, null],
  ['burial-depth', null, 'csv', /^burial-depth-planning\.csv$/, /,/, 'print'],
  ['soil-resistivity', press('example'), 'export', /^soil-resistivity-survey\.csv$/, /,/, null],
  ['panel-load-balancing', press('example'), 'export', /^panel-schedule\.txt$/, /./, null],
  ['motor-starter-selector', press('calculate'), 'export', /^motor-starter-drive-selection\.json$/, /^\{/, 'print'],
  ['receptacle-planner', press('Calculate layout'), 'room-export', /^receptacle-plan\.json$/, /^\{/, 'room-print'],
  ['service-mast-planner', press('Calculate installation pl'), 'mast-export', /^mast-planning-record\.json$/, /^\{/, 'mast-print'],
  ['field-suite.html#quote', null, 'exportQuote', /^electrical-quote\.csv$/, /TOTAL/, 'printQuote'],
  ['field-suite.html#projects', async p => { await p.fill('#projectName', 'Site B'); await press('createProject')(p); }, 'exportProjects', /^electrical-workbench-projects\.json$/, /Site B/, null],
  ['troubleshooting-kb', async p => { await p.fill('#caseAsset', 'Pump P-102'); await press('saveCase')(p); }, 'exportCases', /^electrical-workbench-troubleshooting-cases\.json$/, /Pump P-102/, 'printCase'],
  ['health-safety', async p => { await p.click('#inspection summary'); await p.fill('#asset', 'Harness 12'); }, 'export', /^safety-inspection\.json$/, /Harness 12/, 'printInspection'],
  ['health-safety', async p => { await p.click('#plan summary'); await p.fill('#hazards', 'Open edge'); }, 'planExport', /^safety-planning\.json$/, /Open edge/, 'printPlan'],
];
const apps = {
  android: () => { window.got = []; window.EWBFiles = { save: (name, mime, data) => got.push({ name, mime, data }), print: title => got.push({ title }) }; },
  iphone: () => { window.got = []; const to = f => ({ postMessage: f }); Object.defineProperty(window, 'webkit', { value: { messageHandlers: { ewbFiles: to(x => got.push(x)), ewbPrint: to(title => got.push({ title })), ewbLink: to(at => (window.sent = window.sent || []).push(at)) } } }); },
};
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain', 'content-security-policy': policy }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  let checked = 0;
  try {
    for (const [app, bridge] of Object.entries(apps)) {
      const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }); await c.addInitScript(bridge);
      // iPhone adds the file before the page's own code, the others after the page has loaded.
      if (app === 'iphone') await c.addInitScript(script);
      for (const [name, first, save, file, words, print] of jobs) {
        const where = `${app} ${name} ${save}`, p = await c.newPage(); let downloads = 0; p.on('download', () => downloads++); p.on('dialog', d => { console.error(where + ' said: ' + d.message()); d.dismiss(); });
        await p.goto(base + (name.includes('.html') ? name : name + '.html')); if (app !== 'iphone') await p.evaluate(script);
        if (first) await first(p);
        await press(save)(p); await p.waitForFunction(() => got.length > 0, null, { timeout: 5000 }).catch(() => assert.fail(where + ' saved nothing'));
        const saved = await p.evaluate(() => got.shift()); assert.match(saved.name, file, where); assert.match(Buffer.from(saved.data, 'base64').toString('utf8'), words, where); checked++;
        if (print) {
          await press(print)(p); const asked = await p.evaluate(() => got.shift()); assert.ok(asked && asked.title, where + ' did not ask to print'); checked++;
          if (name === 'health-safety') { await p.emulateMedia({ media: 'print' }); assert.deepEqual(await p.evaluate(() => [...document.body.children].filter(x => x.getClientRects().length && x.innerText.trim()).map(x => x.id)), ['report'], where + ' prints only the report'); assert.match(await p.locator('#report').innerText(), words); await p.emulateMedia({ media: 'screen' }); assert.ok(await p.locator('main').isVisible()); assert.ok(await p.locator('#report').isHidden()); }
        }
        assert.equal(await p.locator('[data-browser-only]:visible').count(), 0, where); await p.waitForTimeout(50); assert.equal(downloads, 0, where + ' also started a browser download'); await p.close();
      }
      await c.close();
    }
    // A link to another website: opened by the device, or the address is shown when the app may not open it. The worksheet stays.
    const outside = "a[href^='http']", pages = fs.readdirSync(root).filter(f => f.endsWith('.html') && /href=["']https:/.test(fs.readFileSync(path.join(root, f), 'utf8')) && !/^(index|downloads|chatgpt|news|support|cec-reference-status)\.html$/.test(f)); let links = 0;
    for (const [app, bridge] of Object.entries({ iphone: apps.iphone, refused: () => { window.EWBFiles = { open: () => false }; }, desktop: () => { window.EWBFiles = { open: at => { (window.sent = window.sent || []).push(at); return true; } }; } })) {
      const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 320, height: 640 } }); await c.addInitScript(bridge); if (app === 'iphone') await c.addInitScript(script);
      for (const name of pages) {
        const p = await c.newPage(), where = `${app} ${name}`; let left = 0; c.on('page', () => left++); await p.goto(base + name); if (app !== 'iphone') await p.evaluate(script);
        const hrefs = await p.$$eval(outside, a => a.map(x => x.href)); assert.ok(hrefs.length, where);
        for (let i = 0; i < hrefs.length; i++) {
          await p.evaluate(([s, i]) => document.querySelectorAll(s)[i].click(), [outside, i]);
          if (app !== 'refused') assert.equal(await p.evaluate(() => sent.pop()), hrefs[i], where);
          else {
            const box = p.locator('dialog[aria-label="Website link"]'); assert.equal(await box.locator('textarea').inputValue(), hrefs[i], where);
            const at = await box.boundingBox(); assert.ok(at.x >= 0 && at.x + at.width <= 320 && at.y >= 0 && at.y + at.height <= 640, where + ' address window leaves the screen');
            for (const b of await box.locator('button').all()) assert.ok((await b.boundingBox()).height >= 44, where);
            await box.getByText('Copy address').click(); assert.equal(await box.locator('#said').innerText(), 'Copied.', where);
            await box.getByText('Close').click(); await box.waitFor({ state: 'detached', timeout: 5000 });
          }
          links++;
        }
        if (app === 'iphone') for (const at of ['http://esasafe.com/', 'https://esasafe.com.evil.invalid/', 'https://a@esasafe.com/', 'https://esasafe.com:8443/', 'https://checkout.stripe.com/']) {
          await p.evaluate(at => { const a = document.createElement('a'); a.href = at; document.body.append(a); a.click(); a.remove(); }, at);
          assert.equal(await p.locator('dialog[aria-label="Website link"] textarea').inputValue(), at, where); assert.equal(await p.evaluate(() => sent.length), 0, where + ' opened ' + at); await p.keyboard.press('Escape'); await p.locator('dialog[aria-label="Website link"]').waitFor({ state: 'detached' });
        }
        assert.equal(p.url(), base + name, where + ' was replaced'); assert.equal(left, 0, where + ' opened a window'); await p.close(); c.removeAllListeners('page');
      }
      await c.close();
    }
    // The troubleshooting guide copies its text in a browser and in a packaged page, which has no navigator.clipboard on iPhone.
    for (const packaged of [false, true]) {
      const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); await p.goto(base + 'troubleshooting-kb.html');
      if (packaged) await p.evaluate(() => { window.realClipboard = navigator.clipboard; Object.defineProperty(navigator, 'clipboard', { value: undefined }); });
      for (const [button, said, words] of [['copySteps', /^Procedure copied/, /^Three-phase motor fails to start\nSymptom: [^]+\n1\. Safety/], ['prepareAi', /AI prompt copied/, /DIAGNOSTIC STEPS: 1\. [^\n]+\n2\. /]]) {
        await press(button)(p); await p.waitForFunction(() => document.getElementById('caseStatus').textContent); assert.match(await p.innerText('#caseStatus'), said, `${button} packaged: ${packaged}`);
        const text = await p.evaluate(() => (window.realClipboard || navigator.clipboard).readText()); assert.match(text, words, button); assert.ok(!text.includes('\\n'), button + ' copies a stray backslash');
        await p.evaluate(() => { document.getElementById('caseStatus').textContent = ''; }); checked++;
      }
      await c.close();
    }
    // A store edition: every link that shows opens a worksheet it holds or goes back to its tool list. Nothing is a dead tap.
    const repo = path.resolve(__dirname, '..'), list = (file, start) => fs.readFileSync(path.join(repo, file), 'utf8').match(start)?.[1].match(/\/[a-z0-9-]+\.html/g);
    const editions = { play: list('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt', /PLAY_LOCAL_WEB_PATHS = setOf\(([^)]+)\)/) };
    // Only on the iPhone release branches until they are merged.
    const iphone = fs.existsSync(path.join(repo, 'ios-client/ElectricalWorkbench/WorksheetFileSharing.swift')) && list('ios-client/ElectricalWorkbench/AppStorePolicy.swift', /bundledPaths: Set<String> = \[([^\]]+)\]/);
    editions.iphone = iphone || editions.play;
    const home = ['/start.html', '/calculator-center.html', '/portal.html']; let kept = 0, hidden = 0;
    for (const [app, held] of Object.entries(editions)) {
      assert.ok(held.length > 30, app); const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), setup = `window.EWBPages=${JSON.stringify(held)};${script}`; if (app === 'iphone') await c.addInitScript(setup);
      for (const name of held) {
        const p = await c.newPage(), where = app + ' ' + name; await p.goto(base.slice(0, -1) + name + (name === '/field-suite.html' ? '#quote' : ''));
        if (name === '/field-workflows.html') {
          await p.locator('.job').first().click();
          for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
            await p.evaluate(t => { document.documentElement.dataset.ewbTheme = t; }, theme);
            const [ink, paper] = await p.locator('a.action.primary').evaluate(x => [getComputedStyle(x).color, getComputedStyle(x).backgroundColor].map(c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(n => (n /= 255) <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }));
            assert.ok((Math.max(ink, paper) + .05) / (Math.min(ink, paper) + .05) >= 4.5, `${where} Open calculator cannot be read in ${theme}`);
          }
        }
        const look = () => p.$$eval('a[href]', a => a.filter(x => x.host === location.host && x.pathname !== location.pathname && !x.hasAttribute('download')).map(x => ({ to: x.pathname, shown: getComputedStyle(x).display !== 'none' })));
        let before = null; if (app !== 'iphone') { before = await look(); await p.evaluate(setup); }
        const seen = await look();
        for (const [i, x] of seen.entries()) { if (before && (held.includes(x.to) || home.includes(x.to))) assert.equal(x.shown, before[i].shown, `${where} hides ${x.to}`); if (x.shown) { assert.ok(held.includes(x.to) || home.includes(x.to), `${where} shows a link to ${x.to}, which is not in the app`); kept++; } else hidden++; }
        await p.close();
      }
      await c.close();
    }
    assert.ok(hidden > 0);
    // The website keeps its normal downloads, and does not load this file.
    const p = await (await browser.newContext()).newPage(); await p.goto(base + 'health-safety.html'); await p.click('#records summary'); assert.ok(await p.locator('#offlineCopy').isVisible()); await p.click('#inspection summary'); await p.fill('#asset', 'Harness 12');
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#export')]); assert.equal(file.suggestedFilename(), 'safety-inspection.json');
    console.log(`App output passed: ${checked} export, print and copy buttons on ${new Set(jobs.map(j => j[0])).size} worksheets, ${links} reference links, ${kept} links between worksheets (${hidden} to pages outside the store editions hidden), plus the website's own download.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
