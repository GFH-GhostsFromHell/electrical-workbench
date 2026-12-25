'use strict';
// Circuit sizing, box fill and motors: the answer shows beside the inputs, follows them, and never disagrees with the full calculation.
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const calc = require(path.join(root, 'offline-calculators.js')), { SMALL } = require(path.join(root, 'one-line-panels.js'));
const server = http.createServer((q, r) => { const at = new URL(q.url, 'http://x').pathname; if (at.startsWith('/api/')) return q.socket.destroy(); const f = path.join(root, path.basename(at)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  const open = async (at, width = 390, theme = 'daylight') => { const c = await browser.newContext({ viewport: { width, height: 844 } }); await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.bad = []; p.on('pageerror', e => p.bad.push(String(e))); await p.goto(base + at); await p.waitForTimeout(150); return p; };
  const done = async p => { assert.deepEqual(p.bad, []); await p.context().close(); };
  const fits = async (p, at) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), at + ' is wider than the screen');
  const shown = async (p, sel, at) => { const b = await p.locator(sel).boundingBox(); assert.ok(b && b.y >= 0 && b.y + b.height <= 845, at + ': the answer is on screen without scrolling'); };
  try {
    for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) for (const width of [320, 390, 1200]) {
      const at = `${theme} ${width}`; let p = await open('/circuit-sizing.html', width, theme); await fits(p, at + ' circuit'); if (width < 900) await shown(p, '#liveAnswer', at + ' circuit'); await done(p);
      p = await open('/box-fill.html', width, theme); await fits(p, at + ' box'); await shown(p, '#summary', at + ' box'); await done(p);
      p = await open('/calculators.html?section=s28&tab=0', width, theme); await fits(p, at + ' motor'); if (width < 900) await shown(p, '#s28 .pane.active .live-bar', at + ' motor'); await done(p);
    }

    // Circuit. 40 A x 125% = 50 A; 8 AWG copper is 50 A in the app's list. Drop = 1.732 x 12.9 x 40 x 131.23 / 16510 = 7.1 V.
    let p = await open('/circuit-sizing.html'); const say = () => p.locator('#liveAnswer').innerText(), y = () => p.evaluate(() => scrollY);
    assert.match(await say(), /^Example:/); await p.locator('#loadA').fill('40'); assert.doesNotMatch(await say(), /Example/); assert.equal(await y(), 0, 'typing does not move the page');
    await p.locator('#wireSuggest').click(); assert.equal(await p.locator('#wirePick').inputValue(), '8 AWG'); assert.match(await say(), /50 A[\s\S]*1\.18%/); assert.match(await p.locator('#result').textContent(), /7\.10 V \(1\.18%\)/);
    await p.locator('#wirePick').selectOption('10 AWG'); assert.match(await say(), /Wire is too small/); await p.locator('#wirePick').selectOption('8 AWG');
    await p.locator('#oneWayLengthM').fill('400'); assert.match(await say(), /Too much voltage drop/); await p.locator('#wireSuggest').click(); assert.match(await say(), /Numbers fit/); assert.equal(await p.locator('#wirePick').inputValue(), '2 AWG');
    await p.locator('#loadA').fill(''); assert.doesNotMatch(await say(), /fit/i); assert.equal(await p.locator('#answerFacts li').count(), 0, 'no old answer beside a missing input');
    // A small wire never passes on its table value alone.
    await p.locator('#loadA').fill('12'); await p.locator('#oneWayLengthM').fill('10'); await p.locator('#selectedOcpdA').fill('20'); await p.locator('#wirePick').selectOption('14 AWG'); assert.match(await say(), /Check the breaker/); assert.match(await p.locator('#answerFacts').innerText(), /above the app’s 15 A limit/); assert.match(await p.locator('#result').textContent(), /small-wire breaker limit.*EXCEEDED/); await p.locator('#wireSuggest').click(); assert.equal(await p.locator('#wirePick').inputValue(), '12 AWG'); assert.equal(SMALL.copper['14 AWG'], 15);
    // The app has 75°C values only.
    await p.locator('#wireValues summary').click(); await p.locator('#terminalC').selectOption('60'); assert.equal(await p.locator('#terminalColumnAmpacityA').inputValue(), ''); assert.equal(await p.locator('#wirePick').inputValue(), 'own'); assert.doesNotMatch(await say(), /fit/i); await p.locator('#terminalColumnAmpacityA').fill('20'); assert.match(await say(), /Numbers fit/);
    await p.locator('#wireMetal').selectOption('aluminum'); await p.locator('#wirePick').selectOption('6 AWG'); for (const [id, v] of [['terminalColumnAmpacityA', '50'], ['circularMils', '26240'], ['kOhmCircularMilPerFoot', '21.2'], ['terminalC', '75'], ['tableReference', 'Table 4']]) assert.equal(await p.locator('#' + id).inputValue(), v, id);
    await p.locator('#ambientFactor').fill('0.8'); assert.match(await say(), /40 A/); assert.equal(await p.locator('#wirePick').inputValue(), '6 AWG');
    // Saved work comes back with the same wire, and is not shown as a new answer.
    await p.locator('.field-project summary').click(); await p.locator('#saveWorksheet').click(); await p.locator('#wirePick').selectOption('2 AWG'); await p.locator('#loadWorksheet').click(); assert.equal(await p.locator('#wireMetal').inputValue(), 'aluminum'); assert.equal(await p.locator('#wirePick').inputValue(), '6 AWG'); assert.match(await say(), /Saved answer/); await done(p);

    // Box: 4 x 24.6 + 2 x 24.6 = 147.6 mL, leaving 196.5, which is 7 more #14.
    p = await open('/box-fill.html'); const box = () => p.locator('#summary').innerText(); assert.match(await box(), /147\.6 \/ 344\.1 mL/); assert.match(await box(), /room for 7 more #14/); assert.equal(await p.locator('#contentsList button').count(), 2);
    for (let i = 0; i < 7; i++) await p.locator('#quickPlus').click(); assert.match(await box(), /fits[\s\S]*room for 0 more/); await p.locator('#quickPlus').click(); assert.match(await box(), /exceeded[\s\S]*bigger box/i); assert.ok(await p.locator('#summary.over').count());
    await p.locator('#model').selectOption({ label: '4 in square, 2⅛ in deep · 52171K-CRT' }); assert.match(await box(), /fits/); await p.locator('#contentsList button', { hasText: 'device strap' }).click(); assert.equal(await p.locator('#quickKind').inputValue(), 'devices'); await done(p);

    // Every motor worksheet: the live numbers are the ones the button reports.
    const agree = async (p, tab, keys) => { const pane = p.locator('#s28 .pane.active'), live = (await pane.locator('.live-grid b').allTextContents()).map(parseFloat); await pane.locator('.btn').click(); await p.waitForTimeout(250); const full = await pane.locator('.result').textContent(); for (const [i, k] of keys.entries()) { const m = new RegExp('^' + k + ': ([\\d.]+)$', 'm').exec(full); assert.ok(m, tab + ' ' + k + '\n' + full.slice(0, 900)); assert.equal(live[i], Number(m[1]), tab + ' ' + k); } };
    const sheets = [['ac_flc', ['Required Conductor Ampacity A', 'Branch Ocpd Standard A', 'Overload Setting A', 'Disconnect Minimum A']], ['dc_flc', ['Required Conductor Ampacity A', 'Branch Ocpd Standard A', 'Overload Setting A', 'Disconnect Minimum A']], ['mm1_flc', ['Splitter Supply Ampacity A', 'Feeder Ocpd Standard Maximum A']], ['mt_flc', ['Minimum Tap Ampacity A', 'Motor Branch Minimum Ampacity A']], ['ref_rla', ['Conductor Ampacity A', 'Normal Common Ocpd A', 'Relay Overload A']], ['rn_rla', ['Minimum Circuit Ampacity A', 'Ocpd Standard A', 'Overload Worksheet A']], ['rg1_rla', ['Minimum Supply Ampacity A', 'Selected Maximum Ocpd A', 'Group Disconnect Minimum Current A']]];
    for (const [tab, [first, keys]] of sheets.entries()) { p = await open('/calculators.html?section=s28&tab=' + tab); const pane = p.locator('#s28 .pane.active'); assert.match(await pane.locator('.live-head').innerText(), /Example/); await p.locator('#' + first).fill('61'); assert.equal(await pane.locator('.live-head').innerText(), 'Your answer'); await agree(p, tab, keys.map(k => k)); await p.locator('#' + first).fill('-5'); assert.equal(await pane.locator('.live-grid b').count(), 0, 'no old answer for a bad entry'); assert.equal(await p.locator('#' + first).inputValue(), '-5'); assert.equal(await p.locator('.ewb-entry-error').count(), 0, 'not marked wrong while typing'); await done(p); }
    p = await open('/calculators.html?section=s28&tab=0'); assert.ok(!await p.locator('#ac_lrc').isVisible()); await p.locator('#ac_device').selectOption({ index: 4 }); assert.ok(await p.locator('#ac_lrc').isVisible()); assert.match(await p.locator('#s28 .pane.active .live-head').innerText(), /locked-rotor current/i); await p.locator('#ac_lrc').fill('200'); assert.match(await p.locator('#s28 .pane.active .live-grid').innerText(), /42\.5 A/); await done(p);
    p = await open('/calculators.html?section=s28&tab=3'); assert.ok(!await p.locator('#mt_rating').isVisible()); await p.locator('#mt_duty').selectOption('Periodic'); assert.ok(await p.locator('#mt_rating').isVisible()); await p.locator('#mt_len').selectOption('Custom length'); assert.ok(await p.locator('#mt_custom').isVisible()); await done(p);
    assert.equal(calc.calculate('motor', { flc: 34, conductorFactor: 1.25 }).requiredConductorAmpacityA, 42.5);
    console.log('Answers beside the inputs passed: circuit, box and 7 motor worksheets, 3 widths, 4 themes.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
