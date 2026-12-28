/* Opens the iPhone app's packed worksheets from files, as the app does, in WebKit (the iPhone's engine) and Chromium.
   Run prepare-ios-worksheets.py first. BROWSERS=webkit,chromium. The app side of the two portal services is a stand-in. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../ios-client/GeneratedWorksheets'), page = f => pathToFileURL(path.join(dir, f.split(/[?#]/)[0])).href + (/[?#].*/.exec(f) || [''])[0];
const scan = path.join(__dirname, 'fixtures-plan-g4.pdf'), photo = path.join(__dirname, 'fixtures-plan-jp2.pdf'), swift = fs.readFileSync(path.join(__dirname, '../ios-client/ElectricalWorkbench/WorksheetPortalBridge.swift'), 'utf8'), MAPS = ['geo.weather.gc.ca', 'maps-cartes.services.geo.ca', 'tiles.maps.eox.at', 'geolocator.api.geo.ca'];
// The made-up label the website's Find a Part test draws, so both read the same picture.
const drawLabel = eval(/const draw = ([\s\S]*?\n\});?\n/.exec(fs.readFileSync(path.join(__dirname, 'test-part-finder-browser.cjs'), 'utf8'))[1]);
// The very script the app adds, with a stand-in for its answer.
const paths = [...swift.matchAll(/"(\/api\/[^"]+)": Service/g)].map(m => JSON.stringify(m[1])).sort().join(','), shim = /addUserScript\(WKUserScript\(source: """\n([\s\S]*?)"""/.exec(swift)[1].replace('\\(paths)', paths);
const answer = { '/api/public/news/electrical': { status: 'ok', polledAt: '2026-12-25T12:00:00Z', items: [{ title: 'Bulletin one', url: 'https://esasafe.com/a', type: 'OESC Bulletin', severity: 'info', severityColor: '#2563eb', dateLabel: 'Dec 1', summary: 'Text' }, { title: 'Bad link', url: 'https://evil.example/a' }] } };
const dark = p => p.evaluate(() => { const k = document.getElementById('ptCanvas'), d = k.getContext('2d').getImageData(0, 0, k.width, k.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] < 200) n++; return n; });
setTimeout(() => { console.error('Stopped: a page never answered.'); process.exit(1); }, 480000).unref();
(async () => {
  for (const name of (process.env.BROWSERS || 'webkit,chromium').split(',')) {
    const browser = await pw[name].launch(name === 'chromium' && process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [], asked = [];
    try {
      const c = await browser.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(a => { window.sent = []; window.workers = []; const Usual = window.Worker; window.Worker = class extends Usual { constructor(...a) { super(...a); const n = { spoke: 0 }; window.workers.push(n); this.addEventListener('message', () => n.spoke++); } }; const h = { ewbPortal: { postMessage: async m => { window.sent.push(m); if (a[m.path]) return { status: 200, body: JSON.stringify(a[m.path]) }; return { status: 400, body: JSON.stringify({ message: 'Planner said no.' }) }; } } }; if (window.webkit?.messageHandlers) return; window.webkit = { messageHandlers: h }; }, answer); await c.addInitScript({ content: shim });
      await c.route(/^https?:/, r => { asked.push(r.request().url()); r.abort(); });
      const open = async f => { console.log(name, f); const p = await c.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => problems.push(`${f}: ${e.message}`)); await p.goto(page(f)); return p; };

      // Code updates come through the app, and links outside the official site are still dropped.
      let p = await open('news.html'); await p.waitForSelector('#feed .item'); assert.equal(await p.locator('#feed .item').count(), 1); assert.match(await p.innerText('#feed'), /Bulletin one/); assert.deepEqual(await p.evaluate(() => window.sent.map(m => m.path)), ['/api/public/news/electrical']); await p.close();

      // Count symbols: a scanned plan needs the reader, its worker and the fax decoder, all from memory.
      p = await open('plan-takeoff.html'); await p.setInputFiles('#ptFile', scan); await p.waitForFunction(() => document.getElementById('ptBusy').hidden && (!document.getElementById('ptSide').hidden || document.querySelector('#ptDialog[open]'))); assert.equal(await p.locator('#ptDialog[open]').count(), 0, 'The plan did not open: ' + await p.locator('#ptDialog').innerText());
      const ink = await dark(p); assert.ok(ink > 300, 'The scan is blank: ' + ink); assert.ok(await p.evaluate(() => window.workers.some(w => w.spoke > 1)), 'The PDF reader is not using its worker, so big plans would freeze the screen'); await p.close();

      // The other picture format scanners use has its own decoder.
      p = await open('installation-route.html'); await p.click('#openDrawing'); let last = ''; for (const plan of [scan, photo, scan, photo]) { await p.setInputFiles('#pdfFile', plan); await p.waitForFunction(was => { const i = document.querySelector('#pdfDrawing image'), now = i && i.getAttribute('href'); return now && now !== was && /^Page 1 of 1/.test(document.getElementById('pdfStatus').textContent); }, last); last = await p.locator('#pdfDrawing image').getAttribute('href'); } await p.close();
      p = await open('plan-takeoff.html'); await p.setInputFiles('#ptFile', photo); await p.waitForFunction(() => document.getElementById('ptBusy').hidden && (!document.getElementById('ptSide').hidden || document.querySelector('#ptDialog[open]'))); assert.equal(await p.locator('#ptDialog[open]').count(), 0); assert.ok(await dark(p) > 300, 'The JPEG 2000 scan is blank'); await p.close();

      // Conduit planner: its plan opens, its page fits, and the portal's own words are shown.
      p = await open('installation-route.html'); await p.click('#sample'); await p.click('[data-tab=results]'); if (!await p.isVisible('#calculate')) await p.click('[data-tab=route]'); if (await p.locator('#confirmed').count()) await p.locator('#confirmed').check({ force: true }); await p.locator('#calculate').click({ force: true }); await p.waitForFunction(() => window.sent.length > 0); assert.equal(await p.evaluate(() => window.sent[0].path), '/api/installation-route/revit-draft'); await p.waitForFunction(() => /Planner said no/.test(document.body.innerText)); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.close();
      p = await open('installation-route.html'); await p.click('#openDrawing'); await p.setInputFiles('#pdfFile', scan); await p.waitForFunction(() => !document.getElementById('pdfPage').disabled && !document.getElementById('pdfCropControls').hidden); assert.match(await p.locator('#pdfPage').innerText(), /Page 1 of 1/); await p.close();

      // Lettering in a standard font is not stored in the plan, and the phone's own fonts must stand in for it.
      const text = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 800 500]/Resources<</Font<</F 4 0 R>>>>/Contents 5 0 R>>endobj 4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj 5 0 obj<</Length 44>>stream\nBT /F 60 Tf 60 220 Td (PANEL A ROOM 1) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>');
      p = await open('installation-route.html'); await p.click('#openDrawing'); await p.setInputFiles('#pdfFile', { name: 'text.pdf', mimeType: 'application/pdf', buffer: text }); await p.waitForFunction(() => document.querySelector('#pdfDrawing image')); const letters = await p.evaluate(async () => { const i = new Image(); const ready = new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(Error('The picture did not load')); setTimeout(() => no(Error('The picture took too long')), 20000); }); i.src = document.querySelector('#pdfDrawing image').getAttribute('href'); await ready; const k = document.createElement('canvas'); k.width = i.naturalWidth; k.height = i.naturalHeight; const c = k.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, k.width, k.height).data; let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j] < 100) n++; return n; }); assert.ok(letters > 5000, 'The lettering is missing: ' + letters); await p.close();

      // A one-line and a panel schedule are read from a photo and from a PDF. The reader runs beside the page, from memory, so the screen stays live.
      const at = path.join(__dirname, 'drawing-fixtures'), shots = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1100, height: 1400 } }), shot = await shots.newPage(); await shot.setContent('<style>body{margin:0}</style>' + fs.readFileSync(path.join(at, 'one-line-simple.svg'), 'utf8')); const lines = await shot.screenshot(); await shot.goto('about:blank'); await shot.setViewportSize({ width: 1320, height: 640 }); await shot.setContent(fs.readFileSync(path.join(at, 'panel-grid.html'), 'utf8')); const table = await shot.screenshot(); await shots.close();
      const read = async (p, file) => { await p.setInputFiles('dialog.dr [data-in=camera]', file); await p.waitForSelector('dialog.dr .dr-foot:not([hidden])'); await p.evaluate(() => { window.gap = 0; let was = performance.now(); setInterval(() => { const now = performance.now(); window.gap = Math.max(window.gap, now - was); was = now; }, 50); }); await p.click('dialog.dr [data-a=next]'); await p.waitForFunction(() => !document.querySelector('.dr-side').hidden || document.querySelector('.dr-busy').hidden, null, { timeout: 180000 }); assert.ok(await p.locator('.dr-side').isVisible(), await p.locator('.dr-hint').innerText()); };
      p = await open('one-line.html'); await p.click('[data-start=picture]'); await read(p, { name: 'photo.png', mimeType: 'image/png', buffer: lines }); assert.ok(await p.evaluate(() => window.workers.some(w => w.spoke > 1)), 'The text reader is not using its worker, so the screen would freeze'); await p.click('dialog.dr [data-a=next]'); await p.waitForSelector('dialog.dr', { state: 'detached' }); const drawn = await p.evaluate(() => [__ewbOneLine.drawing.items.length, __ewbOneLine.drawing.wires.length]); console.log(name, 'one-line from a photo', drawn, 'longest pause', Math.round(await p.evaluate(() => window.gap)) + ' ms'); assert.ok(drawn[0] >= 11 && drawn[1] >= 10, String(drawn)); await p.close();
      p = await open('one-line.html?read=panel'); await read(p, { name: 'photo.png', mimeType: 'image/png', buffer: table }); assert.ok(await p.locator('.dr-ckt[data-n]').count() >= 12); await p.close();
      p = await open('one-line.html?read=panel'); await p.setInputFiles('dialog.dr [data-in=file]', { name: 'text.pdf', mimeType: 'application/pdf', buffer: text }); await p.waitForSelector('dialog.dr .dr-foot:not([hidden])'); await p.close();
      // An Excel workbook opens again. Its parts are packed the way Excel packs them.
      p = await open('one-line.html'); assert.equal(await p.evaluate(async () => { const bytes = new TextEncoder().encode('<a>' + 'one-line '.repeat(500)), z = new CompressionStream('deflate-raw'), w = z.writable.getWriter(); w.write(bytes); w.close(); const r = z.readable.getReader(), all = []; for (;;) { const { done, value } = await r.read(); if (done) break; all.push(...value); } const raw = new Uint8Array(all), name = new TextEncoder().encode('xl/workbook.xml'), u = (n, k) => Array.from({ length: k }, (_, i) => n >>> 8 * i & 255); const local = [...u(0x04034b50, 4), ...u(20, 2), 0, 0, 8, 0, 0, 0, 0, 0, ...u(0, 4), ...u(raw.length, 4), ...u(bytes.length, 4), ...u(name.length, 2), 0, 0, ...name, ...raw], dir = [...u(0x02014b50, 4), ...u(20, 2), ...u(20, 2), 0, 0, 8, 0, 0, 0, 0, 0, ...u(0, 4), ...u(raw.length, 4), ...u(bytes.length, 4), ...u(name.length, 2), 0, 0, 0, 0, 0, 0, 0, 0, ...u(0, 4), ...u(0, 4), ...name], end = [...u(0x06054b50, 4), 0, 0, 0, 0, 1, 0, 1, 0, ...u(dir.length, 4), ...u(local.length, 4), 0, 0]; try { await EWBOneLineExchange.readWorkbook(new Uint8Array([...local, ...dir, ...end])); return 'opened'; } catch (e) { return e.message; } }), 'opened'); await p.close();
      // Without a worker the page reads it by itself instead of failing.
      p = await open('one-line.html?read=panel'); await p.evaluate(() => { window.Worker = undefined; }); await read(p, { name: 'photo.png', mimeType: 'image/png', buffer: table }); assert.ok(await p.locator('.dr-ckt[data-n]').count() >= 12); await p.close();

      // The room is highlighted on a photo, and the phone may take that photo from the page.
      p = await open('installation-route.html'); await p.setInputFiles('#calPhoto', { name: 'photo.png', mimeType: 'image/png', buffer: lines }); await p.waitForSelector('#pdfDrawing image'); await p.click('#pdfUse'); await p.fill('#calDistance', '6'); await p.waitForFunction(() => /From the drawing: 6\.000/.test(document.getElementById('calStatus').textContent)); await p.close();
      p = await open('plan-takeoff.html'); await p.evaluate(() => EWBDrawingRead.open({ kind: 'plan', done: f => { window.got = f.size; } })); await p.setInputFiles('dialog.dr [data-in=camera]', { name: 'photo.png', mimeType: 'image/png', buffer: lines }); await p.waitForSelector('dialog.dr .dr-foot:not([hidden])'); await p.click('dialog.dr [data-a=next]'); await p.waitForFunction(() => window.got > 1000); await p.close();
      p = await open('fire-alarm.html'); assert.ok((await p.innerText('body')).length > 200); await p.close();

      // Lightning asks only the four map services, and never the portal.
      assert.ok(!asked.length, 'A page used the network: ' + asked[0]); p = await open('lightning.html'); await p.evaluate(() => localStorage.setItem('ewb.lightning.site.v1', '{"lat":43.65,"lon":-79.38,"name":"Toronto","radius":30}')); await p.close(); p = await open('lightning.html?timer=app'); await p.waitForTimeout(3000);
      const hosts = new Set(asked.map(a => new URL(a).host)); assert.ok(hosts.has(MAPS[0]) && hosts.has(MAPS[1]), 'The map never asked for pictures: ' + [...hosts]); for (const h of hosts) assert.ok(MAPS.includes(h), h); assert.ok(await p.locator('#locate').isHidden()); await p.close();

      // Drawing takeoff takes a picture, and the two learning tools open.
      p = await open('field-suite.html#blueprint'); assert.ok(await p.isVisible('#drawingFile')); await p.close();
      for (const [f, at] of [['field-suite.html#controls', '#view-controls'], ['field-suite.html#code', '#view-code'], ['transformer-loads.html', '#answer strong'], ['home-circuits.html', '#picture svg'], ['splitter-planner.html', '#picture svg'], ['calculation-report.html', '#report h1']]) { p = await open(f); assert.ok(await p.isVisible(at), f); await p.close(); }
      // Every tool that sizes a fuse or breaker draws it, from the packed files alone.
      for (const f of ['calculators.html?section=s28&tab=0', 'calculators.html?section=s26&tab=0', 'circuit-sizing.html', 'home-circuits.html', 'transformer-loads.html', 'motor-starter-selector.html', 'advanced-calculations.html?tool=hvac&focus=heating']) { p = await open(f); await p.locator('.device-panel svg').filter({ visible: true }).first().waitFor(); assert.match(await p.locator('.device-panel').filter({ visible: true }).first().innerText(), /\d A (Class|inverse-time)/, f); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), f + ' is too wide'); await p.close(); }
      for (const [f, at] of [['receptacle-selector.html', '#utility-tool svg'], ['power-quality.html', '#utility-tool']]) { p = await open(f); await p.locator(at).first().waitFor(); assert.ok((await p.innerText('body')).length > 200, f); await p.close(); }
      // A load page hands its load to the one-line drawing. The app itself turns that link into the packed page.
      p = await open('calculators.html?section=s42&tab=0'); await p.locator('.tap-panel .tp-go').filter({ visible: true }).first().click({ noWaitAfter: true }); await p.waitForTimeout(500); await p.goto(page('one-line.html')); assert.deepEqual(await p.evaluate(() => __ewbOneLine.drawing.items.filter(i => i.type === 'splitter' || /welder/i.test(i.tag + i.kind)).length > 1), true); await p.close();
      // Save, leave and come back. The phone has no account project, so the calculation is kept here and listed in the report.
      p = await open('box-fill.html'); await p.click('#ewbKeep > summary'); await p.click('[data-keep=save]'); assert.match(await p.innerText('.keep-say'), /^Saved/); await p.reload(); assert.match(await p.innerText('#ewbKeep > summary'), /1 saved/); await p.close();
      p = await open('calculators.html?section=s28&tab=0'); const keep = p.getByRole('button', { name: 'Save this calculation' }).first(); if (!await keep.isVisible().catch(() => false)) await p.locator('.section.active button:visible', { hasText: /Calculate/ }).first().click(); await keep.click(); await p.getByRole('button', { name: 'Save on this device' }).click(); await p.getByText('Saved on this device. It can go').waitFor(); await p.close();
      p = await open('calculation-report.html'); await p.getByText('Circuit designs (2)').waitFor(); await p.close();
      p = await open('equipment-checks.html#harness'); assert.equal(await p.innerText('#formTitle'), 'Full-body harness check'); await p.close();
      // Find a Part reads the barcode and the words of a photo with both readers started from memory.
      p = await open('part-finder.html'); const quiet = asked.length, label = await p.evaluate(drawLabel, { rows: [['EATON', 60, 110, 80], ['CIRCUIT BREAKER', 60, 200, 60], ['CAT. NO. BR230', 60, 290, 60], ['120/240V  30A  2 POLE  10KA', 60, 380, 52]], upc: '036000291452' });
      await p.setInputFiles('#fileIn', { name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(label.split(',')[1], 'base64') }); await p.waitForTimeout(50); await p.waitForFunction(() => document.getElementById('busy').hidden);
      assert.match(await p.innerText('#answer'), /Circuit breaker/); assert.equal(await p.inputValue('#part'), 'BR230'); assert.match(await p.innerText('#tiles'), /036000291452/);
      // Links are built on the phone. Nothing is sent, and only the two approved sites are offered, until one is pressed.
      const sites = await p.locator('#finds a, #openAsk').evaluateAll(a => a.map(e => new URL(e.href).host)); assert.ok(sites.includes('www.google.com'), 'No search link'); assert.deepEqual([...new Set(sites)].filter(s => !['www.google.com', 'chatgpt.com'].includes(s)), []);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'Find a Part is too wide'); assert.equal(asked.length, quiet, 'Find a Part used the network'); await p.close();
      // AI Assist carries values from one packed page to the next. The app itself turns that link into the packed page.
      p = await open('circuit-sizing.html'); const assist = p.locator('#ewb-assist'), more = assist.locator('#more'); for (const [id, v] of Object.entries({ loadA: 20, voltageV: 240, phases: 1, oneWayLengthM: 15, selectedOcpdA: 30 })) await p.locator('#' + id).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(v));
      await assist.locator('#expand').click(); await p.waitForFunction(() => window.EWBFlow && document.querySelector('#ewb-assist').shadowRoot.querySelector('#where').textContent && EWBCircuitReviewDraft()); await assist.locator('#next').click(); await more.getByRole('button', { name: /Bonding Conductor/ }).first().click(); await more.getByRole('button', { name: 'Open and review' }).click({ noWaitAfter: true }); await p.waitForTimeout(500);
      await p.goto(page('power-design.html#bond')); await more.locator('button.main').waitFor(); assert.equal(await p.locator('#bonding [name=ocpd]').inputValue(), '', 'nothing is filled before a yes'); await more.getByRole('button', { name: 'Use these values' }).click(); await p.waitForFunction(() => document.querySelector('#bonding [name=ocpd]').value === '30'); await p.close();
      // Panel designer must work from packaged file URLs, not just from the live portal.
      const requestsBeforePanel = asked.length;
      p = await open('one-line.html?panel=new');
      await p.selectOption('#olSys', '1');
      await p.selectOption('#olSpaces', '24');
      await p.locator('[data-make]').click();
      await p.locator('#pdRoot').waitFor({ state: 'visible' });
      await p.locator('#pdLib [data-lib="b:n3"]').click();
      const panelState = () => p.evaluate(() => {
        const i = window.__ewbOneLine.drawing.items.find(q => q.type === 'panel');
        return { id: i.id, circuits: i.circuits.map(q => q.id) };
      });
      const savedPanel = await panelState();
      assert.equal(savedPanel.circuits.length, 3, 'Three shared-neutral breakers must be added');
      // Opened from the tool list, Back returns there. The app turns that address into its own list. Opened again, the saved panel is offered first.
      assert.match(await p.innerText('#pdRoot .pd-back'), /Tools/); assert.match(await p.locator('a.ol-back').evaluate(a => a.href), /\/start\.html/, 'Back must return to the tool list');
      await p.locator('#pdRoot .pd-back').click({ noWaitAfter: true });
      await p.waitForTimeout(300); await p.goto(page('one-line.html?panel=new'));
      await p.locator('.ol-panels button').first().click();
      await p.locator('#pdRoot').waitFor({ state: 'visible' });
      assert.deepEqual(await panelState(), savedPanel, 'Reopening the panel must retain its circuit identities');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'Panel designer exceeds phone viewport');
      assert.equal(asked.length, requestsBeforePanel, 'Packed panel designer used the network');
      await p.close();
      // The main breaker check counts the panel below: 60 A + 130 A = 190 A on a 100 A main. The words must reach the packed page.
      p = await open('one-line.html');
      assert.match(await p.evaluate(() => { const E = window.EWBOneLine, P = window.EWBPanels, d = E.blank('T'), u = E.item(d, 'utility', 0, 0, { volts: 208, phase: 3 }), a = E.item(d, 'panel', 0, 0, { spaces: 24, rating: 225, mainType: 'breaker', mainA: 100, tag: 'MDP' }), b = E.item(d, 'panel', 0, 0, { spaces: 24, rating: 225, tag: 'SUB' }), c = E.item(d, 'breaker', 0, 0, { rating: 200 }); E.wire(d, u.id, a.id); E.wire(d, a.id, c.id); E.wire(d, c.id, b.id); for (const [i, each] of [[a, 60], [b, 130]]) P.add(i, 'other', 208, 3, E.wireOhms, { poles: 3, qty: 1, each, unit: 'A', cont: false }); E.syncPanelFeeders(d); return E.calculate(d).issues.map(q => q.level + ' ' + q.text).join('\n'); }), /bad MDP carries 190 A with the equipment it feeds, over its 100 A main breaker/);
      await p.close();
      // Complete Circuit: opened on the motor job, worked out and kept without the network.
      const beforeCircuit = asked.length; p = await open('complete-circuit.html#motor'); await p.waitForSelector('#answer strong'); assert.equal(await p.getAttribute('[data-mode=motor]', 'aria-pressed'), 'true');
      for (const [k, v] of Object.entries({ flcA: '27', volts: '600', branchM: '40', panelKA: '18' })) await p.fill('#f-' + k, v); assert.match(await p.innerText('#answer'), /45 A fuses, 10 AWG copper[^]*Not Code verified/);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'Complete Circuit is too wide'); await p.reload(); await p.waitForSelector('#answer strong'); assert.match(await p.innerText('#answer'), /45 A fuses/); assert.equal(asked.length, beforeCircuit, 'Packed Complete Circuit used the network'); await p.close();
      assert.deepEqual(problems.filter(x => !/lightning/.test(x) || !/fetch|load|network/i.test(x)), []); console.log(name + ': packed iPhone worksheets passed.');
    } finally { await browser.close(); }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
