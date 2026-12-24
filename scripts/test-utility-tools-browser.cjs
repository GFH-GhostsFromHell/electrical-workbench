'use strict';
// Real browser check of the powerline and utility tools. Needs Playwright (set PLAYWRIGHT_MODULE if it is not installed locally).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const pages = ['conductor-weight', 'sag-tension', 'pole-guy', 'transformer-taps', 'transformer-connections', 'service-voltage'];
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), problems = [];
  const open = async (context, name) => { const p = await context.newPage(); p.on('pageerror', e => problems.push(name + ': ' + e.message)); await p.goto(base + name + '.html'); return p; };
  try {
    let shown = 0;
    for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) for (const [width, height] of [[320, 700], [360, 740], [390, 844], [430, 932], [844, 390], [1280, 800]]) {
      const c = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }); await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme);
      for (const name of pages) {
        const p = await open(c, name), r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#utility-tool :is(button,select,input:not([type=checkbox]),summary)')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).length, bottom: document.getElementById('answer').getBoundingClientRect().bottom, unnamed: [...document.querySelectorAll('input,select')].filter(e => !e.labels.length).length, error: document.getElementById('answer').classList.contains('error'), selected: [...document.querySelectorAll('.seg')].filter(s => s.offsetParent).every(s => { const [a, b] = ['true', 'false'].map(v => getComputedStyle(s.querySelector(`[aria-pressed=${v}]`)).backgroundColor); return a !== b; }) }));
        const where = [name, theme, width].join(' '); assert.ok(r.over <= 0, where + ' scrolls sideways'); assert.equal(r.small, 0, where + ' small targets'); assert.equal(r.unnamed, 0, where + ' unnamed inputs'); assert.ok(r.bottom < height, where + ' answer below the fold'); assert.ok(!r.error && r.selected, where + ' starting state'); shown++;
        if (out && width === 390 && theme !== 'contrast') await p.screenshot({ path: path.join(out, `${name}-${theme}.png`), fullPage: true }); await p.close();
      }
      await c.close();
    }
    // Phones use wider fonts than desktop browsers, so repeat the narrowest size with one.
    const wide = await browser.newContext({ viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' });
    for (const name of pages) { const p = await open(wide, name); await p.addStyleTag({ content: '*{font-family:"DejaVu Sans",Verdana,sans-serif!important}' }); const r = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.getElementById('extra').scrollWidth - document.getElementById('extra').clientWidth]); assert.deepEqual(r.map(x => Math.max(0, x)), [0, 0], name + ' is too wide with a wide font'); await p.close(); }
    await wide.close();
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), answer = p => p.locator('#answer').innerText();
    let p = await open(c, 'conductor-weight'); await p.click('[data-units=imperial]'); assert.match(await answer(p), /^40\.25 lb/);
    await p.fill('#f-count', '3'); assert.match(await answer(p), /^120\.75 lb/); await p.selectOption('#f-conductor', 'cu-1/0'); await p.fill('#f-count', '1'); await p.fill('#f-a', '250'); await p.fill('#f-b', '200'); assert.match(await answer(p), /^72 lb/);
    await p.fill('#f-a', ''); assert.match(await answer(p), /Enter span A/); assert.equal(await p.locator('#tiles').innerText(), ''); assert.ok(await p.locator('#copy').isDisabled()); await p.fill('#f-a', '-5'); assert.match(await answer(p), /cannot be negative/); await p.fill('#f-a', '250');
    await p.fill('#f-mass', '.5'); assert.equal(await p.inputValue('#f-conductor'), 'custom'); await p.reload(); assert.equal(await p.inputValue('#f-mass'), '.5'); await p.click('[data-units=metric]'); assert.equal(await p.inputValue('#f-a'), '76.2'); await p.close();
    p = await open(c, 'sag-tension'); const cold = await answer(p); await p.click('#more summary'); await p.fill('#f-t2', '50'); assert.match(await answer(p), /Enter the conductor area/); await p.fill('#f-area', '99.3'); await p.fill('#f-mod', '79'); await p.fill('#f-alpha', '19.1'); assert.equal(await answer(p), cold); assert.match(await p.locator('#tiles').innerText(), /Sag after change/); await p.close();
    p = await open(c, 'pole-guy'); await p.selectOption('#f-type', 'dead'); assert.equal(await p.locator('#f-angle').count(), 0); await p.locator('#f-strength').pressSequentially('100'); assert.equal(await p.inputValue('#f-strength'), '100'); assert.match(await answer(p), /design factor/i); await p.fill('#f-factor', '2'); assert.match(await p.locator('#tiles').innerText(), /of allowed/); await p.close();
    p = await open(c, 'transformer-taps'); await p.click('[data-tap="2.5"]'); assert.match(await answer(p), /\+2\.5%/); await p.focus('[data-tap="-2.5"]'); await p.keyboard.press('Enter'); assert.match(await answer(p), /−2\.5%/); assert.equal(await p.evaluate(() => document.activeElement.dataset.tap), '-2.5'); await p.close();
    p = await open(c, 'transformer-connections'); await p.click('[data-bush=X1]'); await p.click('[data-bush=X4]'); assert.match(await answer(p), /Short circuit/); await p.click('[data-set=parallel]'); assert.match(await answer(p), /^120 V/);
    await p.click('[data-mode=bank]'); assert.match(await answer(p), /^207\.8 V \/ 120 V/); await p.selectOption('#f-conn', 'delta-delta'); await p.check('#f-rev'); assert.match(await answer(p), /Short circuit/); assert.match(await p.locator('#tiles').innerText(), /240 V/);
    await p.click('[data-mode=parallel]'); assert.match(await answer(p), /50 kVA\s+possible, once/); for (const id of ['okPol', 'okShift', 'okSeq']) await p.check('#f-' + id); assert.match(await answer(p), /usable/); await p.close();
    p = await open(c, 'service-voltage'); assert.match(await answer(p), /7\.2 kV/); await p.fill('#f-pf', '1.2'); assert.match(await answer(p), /Power factor/); await p.close();
    assert.deepEqual(problems, []); console.log(`Utility tools passed: ${shown} page, theme and size combinations plus input, unit, error, saved-state and simulator checks.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
