/* Part Names & Pictures in a real browser: layout and contrast at phone widths in every theme, every picture, searching, sizes, lists, links and offline use. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const site = `http://127.0.0.1:${server.address().port}`, base = site + '/hardware-lookup.html', browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = []; let views = 0;
  const open = async (o = {}, theme, hash = '') => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...o }); c.setDefaultTimeout(10000); if (theme) await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(base + hash); return p; };
  const audit = width => {
    const bad = [], main = document.getElementById('utility-tool'); if (document.documentElement.scrollWidth > width) bad.push('scrolls sideways');
    for (const e of main.querySelectorAll('button,input,select,#related a')) { const r = e.getBoundingClientRect(); if (e.offsetParent && r.height < 43.5) bad.push('small ' + e.textContent.slice(0, 20)); }
    for (const e of main.querySelectorAll('button')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) bad.push('clipped ' + e.textContent.slice(0, 20));
    const rgb = c => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, g, d, a] = x.getImageData(0, 0, 1, 1).data; return { v: [r, g, d], a: a / 255 }; }, lum = v => { const [r, g, d] = v.map(c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * d; }, under = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > .9) return c.v; } return [255, 255, 255]; };
    for (const e of main.querySelectorAll('h1,h2,strong,span:not(.shot),li,p,b,small,button,select,i,#related a')) { if (!e.offsetParent || !e.textContent.trim()) continue; const x = lum(rgb(getComputedStyle(e).color).v), y = lum(under(e)); if ((Math.max(x, y) + .05) / (Math.min(x, y) + .05) < 4.5) bad.push('faint ' + e.tagName + ' ' + e.textContent.slice(0, 24)); }
    for (const e of main.querySelectorAll('.shot')) if (e.offsetParent && getComputedStyle(e).backgroundColor !== 'rgb(238, 242, 245)') bad.push('picture backing changed with the theme');
    return bad;
  };
  try {
    for (const width of [320, 360, 390, 430, 768, 1280]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
      const p = await open({ viewport: { width, height: 800 } }, theme), look = async what => { views++; assert.deepEqual(await p.evaluate(audit, width), [], `${width} ${theme} ${what}`); };
      await look('start'); await p.fill('#q', '10 3/4 emt connectors'); await look('search'); if (out && width === 390) await p.screenshot({ path: path.join(out, `hardware-${theme}.png`), fullPage: true });
      await p.fill('#q', 'LB, 4 square, zzyzx'); await look('list'); await p.click('#clear'); await p.selectOption('#group', 'fit'); await look('group'); await p.context().close();
    }
    const p = await open(), text = s => p.locator(s).innerText(), name = () => text('#answer strong');
    // One match: the picture is on the first phone screen, with nothing to tap.
    await p.fill('#q', 'mud ring'); assert.equal(await name(), 'Mud ring'); assert.equal(await p.locator('#results .part').count(), 0); assert.ok(await p.evaluate(() => { const r = document.getElementById('picture').getBoundingClientRect(); return r.bottom <= innerHeight; })); assert.match(await text('#questions'), /4-11\/16/);
    // The size typed is picked, is not asked for again, and shows what it measures.
    await p.fill('#q', '10 3/4 emt connectors'); assert.equal(await p.inputValue('#size'), '3/4'); assert.match(await text('#tiles'), /How many\s*10[^]*\.922 in\.[^]*1\.109 in\./); assert.doesNotMatch(await text('#questions'), /Trade size/); await p.selectOption('#size', ''); assert.match(await text('#questions'), /Trade size/); await p.click('#results [data-id="emt-comp-connector"]'); assert.equal(await name(), 'EMT compression connector'); assert.equal(await p.inputValue('#size'), '3/4'); await p.click('#mix [data-id="emt-set-connector"]'); assert.equal(await name(), 'EMT set-screw connector'); assert.equal(await p.inputValue('#size'), '3/4');
    await p.fill('#q', '600 volt disconnect'); assert.match(await text('#tiles'), /They said\s*600 V/); assert.equal(await p.inputValue('#size'), '');
    // A list gives a row for each. Nothing found says so and shows no part.
    await p.fill('#q', 'LB, 4 square and a mud ring'); assert.equal(await p.locator('#results h2').count(), 3); await p.click('#results [data-id="mud-ring"]'); assert.equal(await name(), 'Mud ring'); await p.fill('#q', 'zzyzx'); assert.match(await text('#results'), /Not found: zzyzx/); assert.equal(await p.locator('#work').isVisible(), false); await p.fill('#q', '<img src=x onerror=alert(1)>, lb'); assert.equal(await p.locator('#results img').count(), 0);
    // The scanner is offered only where it is installed.
    await p.click('#clear'); assert.equal(await p.locator('#scan').isVisible(), await p.evaluate(() => window.EWBAssistTools.some(t => t.id === 'part-finder')));
    { const f = await p.context().newPage(); await f.goto(site + '/part-finder.html'); assert.equal(await f.locator('a[href="/hardware-lookup.html"]').count(), 1); await f.close(); }
    // Every part opens from its group and draws inside its picture.
    await p.click('#clear'); let seen = 0; for (const g of await p.locator('#group option').evaluateAll(o => o.map(x => x.value).filter(Boolean))) {
      await p.selectOption('#group', g); for (const id of await p.locator('#results .part').evaluateAll(b => b.map(x => x.dataset.id))) {
        await p.click(`#results [data-id="${id}"]`); seen++; views++;
        assert.deepEqual(await p.evaluate(() => { const v = document.querySelector('#picture svg'), b = v.getBoundingClientRect(), n = document.querySelectorAll('#look li').length, bad = []; for (const t of v.querySelectorAll('text')) { const r = t.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1 || r.bottom > b.bottom + 2 || r.top < b.top - 2) bad.push('text cut: ' + t.textContent); } if (v.getBBox().width < 40 || !n) bad.push('empty'); if (document.documentElement.scrollWidth > 390) bad.push('scrolls sideways'); return bad; }), [], id);
      }
    }
    assert.ok(seen >= 150);
    // The address brings a search back, and a damaged one starts empty. Enter shows the part.
    await p.goto(site + '/hardware-lookup.html#q=2%20pole%20breaker'); await p.reload(); assert.equal(await name(), 'Two-pole breaker'); await p.fill('#q', 'strap'); await p.press('#q', 'Enter'); assert.ok(await p.evaluate(() => { const r = document.getElementById('result').getBoundingClientRect(); return r.top >= -1 && r.top < innerHeight / 2; })); await p.goto(site + '/terms.html'); await p.goto(base + '#q=%E0%A4%A'); assert.equal(await p.inputValue('#q'), ''); await p.context().close();
    // Installed on the phone, it works with no connection.
    const c = await browser.newContext(), w = await c.newPage(); await w.goto(base); await w.evaluate(async () => { await navigator.serviceWorker.register('/field-tools-sw.js'); await navigator.serviceWorker.ready; const n = (await caches.keys()).find(k => k.startsWith('ew-field-suite-static-')), store = await caches.open(n); for (let i = 0; i < 100 && !(await store.match('/hardware-art.js') && await store.match('/hardware-lookup.html')); i++) await new Promise(d => setTimeout(d, 100)); }); await c.setOffline(true); await w.goto(base + '?x#q=LB'); assert.equal(await w.locator('#answer strong').innerText(), 'LB conduit body'); await c.close();
    assert.deepEqual(problems, []); console.log(`Part Names & Pictures browser test passed: ${views} views, ${seen} parts, search, sizes, lists, links and offline.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; server.close(); });
