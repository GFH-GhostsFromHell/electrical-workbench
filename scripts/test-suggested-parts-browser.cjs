/* The suggested box in a real browser: picks, reasons for no pick, the copy text, marking, the hand-off to Find a Part, and layout. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN, args: ['--no-sandbox'] } : {}), problems = [];
  const open = async (width, theme = 'daylight', url = '/pull-box-calcs.html') => { const c = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }); await c.addInitScript(t => { localStorage.setItem('ewb.theme.v1', t); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } } }); }, theme); const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(base + url); await p.waitForTimeout(150); return p; };
  try {
    let p = await open(390); const answer = () => p.locator('#boxAnswer').innerText(), set = list => p.evaluate(l => { items = l.map(([wall, trade, col = 1, row = 1], i) => ({ wall, trade, col, row, fabId: 900 + i, fabDia: '', fabEnv: '' })); renderEntries(); draw2d(); calculate(); }, list);
    assert.match(await answer(), /CS18126[\s\S]*Turn it on its side: 18 in wide, 12 in high/); assert.match(await p.innerText('#quickBox'), /18 × 12 × 6 in, CS18126/);
    await p.click('#quickBox'); assert.ok(await p.locator('#suggestedBox').evaluate(e => e.getBoundingClientRect().top < innerHeight));
    await p.click('[data-box=CS18186]'); assert.match(await answer(), /Manufacturing CS18186/); assert.equal(await p.evaluate(() => document.activeElement.dataset.box), 'CS18186', 'The keyboard keeps its place');
    await p.evaluate(() => copyResults()); assert.match(await p.evaluate(() => window.copied || ''), /Suggested box: Hammond Manufacturing CS18186, 18 × 18 × 6 in[\s\S]*Check before you buy/);
    await p.click('#boxAnswer summary'); await p.click('#boxUse'); assert.deepEqual(await p.evaluate(() => ['fabW', 'fabH', 'fabD'].map(i => Math.round(+document.getElementById(i).value))), [457, 457, 152]);
    await p.selectOption('#unit', 'in'); assert.match(await answer(), /CS18186|CS18126/); await p.selectOption('#unit', 'mm');
    await p.selectOption('#boxPlace', 'rain'); assert.match(await answer(), /C3R18186ESCNK[\s\S]*Type 3R/); await p.selectOption('#boxPlace', 'corrosive'); assert.match(await answer(), /No Type 4X box in this list is big enough\. Ask a supplier/); assert.ok(await p.locator('#quickBox').isHidden()); await p.selectOption('#boxPlace', 'dry');
    /* The box is never smaller than the worksheet's own minimum, or than the fittings need. */
    for (const list of [[['Left', 53], ['Right', 53]], [['Left', 53], ['Left', 53, 2], ['Right', 53], ['Right', 53, 2], ['Right', 41, 3]], [['Top', 103], ['Bottom', 103]], [['Left', 27], ['Left', 27, 1, 2], ['Right', 27], ['Right', 27, 1, 2]]]) {
      await set(list); const r = await p.evaluate(() => suggested && { need: fittingRoom(), code: { W: dimensions.x, H: dimensions.y, D: dimensions.z }, inside: suggested.inside }); if (r) for (const k of ['W', 'H', 'D']) assert.ok(r.inside[k] >= r.need[k] && !(r.inside[k] < r.code[k]), JSON.stringify({ list, r }));
    }
    await set([['Left', 53], ['Right', 53]]); const small = await p.evaluate(() => suggested.part); await p.evaluate(() => { items.forEach(e => e.fabEnv = 200); fabRender(); }); assert.notEqual(await p.evaluate(() => suggested.part), small, 'Bigger fittings need a bigger box');
    await set([['Left', 53]]); assert.match(await answer(), /Add the entries/); await set([['Left', 155], ['Right', 155]]); assert.match(await answer(), /big enough|CS36/);
    await p.selectOption('#mode', 'Junction / splice review'); assert.match(await answer(), /room for the splices/); assert.ok(await p.locator('#quickBox').isHidden());
    p = await open(390); await p.click('#boxFind'); await p.waitForSelector('#found:not([hidden])'); assert.equal(await p.inputValue('#part'), 'CS18126'); assert.equal(await p.inputValue('#maker'), 'Hammond Manufacturing'); assert.match(await p.innerText('#found'), /18 × 12 × 6 in[\s\S]*Type 1/); assert.match(await p.locator('#finds a').first().getAttribute('href'), /hammfg\.com/);
    p = await open(390, 'daylight', '/part-finder.html#part=' + encodeURIComponent('<img src=x onerror=boom()>') + '&name=' + encodeURIComponent('<b>x</b>')); assert.equal(await p.locator('#found img, #answer b').count(), 0, 'Handed-over words are never run');
    p = await open(390, 'daylight', '/part-finder.html'); assert.ok(await p.locator('#found').isHidden());
    for (const width of [320, 390, 844, 1440]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
      p = await open(width, theme); const bad = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#suggestedBox :is(a,button,select,summary),#quickBox')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.textContent.slice(0, 30)) }));
      assert.ok(bad.wide <= 0, `${width} ${theme} is ${bad.wide} px too wide`); assert.deepEqual(bad.small, []);
      if (process.env.AXE_MODULE) { await p.addScriptTag({ path: process.env.AXE_MODULE }); const v = await p.evaluate(() => axe.run('#suggestedBox, #fieldQuickResult', { runOnly: ['wcag2a', 'wcag2aa'] }).then(r => r.violations.map(x => x.id + ': ' + x.nodes.map(n => n.target).join(' ')))); assert.deepEqual(v, [], `${width} ${theme}`); }
      if (out) { await p.addStyleTag({ content: '#fieldQuickResult{position:static!important}' }); await p.locator('#suggestedBox').screenshot({ path: path.join(out, `suggested-${width}-${theme}.png`) }); } await p.context().close();
    }
    assert.deepEqual(problems, []); console.log('PASS: suggested box picks, reasons, copy text, marking, Find a Part hand-off, 4 widths in 4 themes.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
