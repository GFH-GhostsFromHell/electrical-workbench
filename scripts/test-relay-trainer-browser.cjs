/* Relay Ladder Trainer in a real browser: every circuit, phone widths, themes, holding a button, the walk-through and the fault hunt. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const R = require(path.join(dir, 'relay-trainer-engine.js'));
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}/relay-trainer.html`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [];
  const open = async (id, width = 390, theme) => { const x = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' }); x.setDefaultTimeout(10000); if (theme) await x.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await x.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(base + '?circuit=' + id); await p.waitForSelector('.picture svg'); return p; };
  const now = p => p.locator('.now').innerText(), name = (c, id) => R.loadsOf(c).find(l => l.id === id).name, want = (c, on) => 'On now: ' + (R.loadsOf(c).filter(l => on.includes(l.id)).map(l => l.name).join(', ') || 'nothing');
  try {
    for (const width of [320, 390, 430, 844, 1280]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) for (const c of width === 390 || width === 320 ? R.CIRCUITS : [R.CIRCUITS[1], R.CIRCUITS[6]]) {
      const p = await open(c.id, width, theme), where = `${c.id} ${width} ${theme}`; await p.check('[data-opt=numbers]');
      assert.ok(await p.evaluate(w => document.documentElement.scrollWidth <= w, width), where + ' scrolls sideways');
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#relay-trainer button,#relay-trainer select,#relay-trainer label.tick')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 80))), [], where + ' small target');
      assert.deepEqual(await p.evaluate(() => { const all = [...document.querySelectorAll('.picture svg text')].map(t => ({ t: t.textContent, b: t.getBBox(), v: t.ownerSVGElement.viewBox.baseVal })), bad = all.filter(({ b, v }) => b.x < 0 || b.x + b.width > v.width || b.y < 0 || b.y + b.height > v.height).map(x => 'cut ' + x.t); all.forEach((a, i) => all.slice(i + 1).forEach(d => { if (Math.min(a.b.x + a.b.width, d.b.x + d.b.width) - Math.max(a.b.x, d.b.x) > 1 && Math.min(a.b.y + a.b.height, d.b.y + d.b.height) - Math.max(a.b.y, d.b.y) > 3) bad.push(a.t + ' over ' + d.t); })); return bad; }), [], where + ' text');
      if (out && (width === 390 || width === 1280) && (theme === 'daylight' || theme === 'midnight')) await p.screenshot({ path: path.join(out, `relay-${c.id}-${width}-${theme}.png`), fullPage: true });
      await p.context().close();
    }
    for (const c of R.CIRCUITS) { // On a phone every button is on screen together with the top of the ladder.
      const p = await open(c.id, 390); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.keys button')].filter(b => { const r = b.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight; }).map(b => b.textContent)), [], c.id + ' buttons in reach'); if (out) await p.screenshot({ path: path.join(out, `relay-first-screen-${c.id}.png`) }); await p.context().close(); }
    for (const c of R.CIRCUITS) { // The walk-through ends each step exactly as written.
      const p = await open(c.id);
      for (const [say, , on] of c.steps) { await p.click('[data-do=step]'); await p.waitForFunction(t => document.querySelector('.now').textContent === t, want(c, on)).catch(() => assert.fail(c.id + ': ' + say)); await p.waitForTimeout(650); assert.equal(await now(p), want(c, on), c.id + ': ' + say); }
      await p.context().close();
    }
    { const c = R.CIRCUITS[4], p = await open('order'), b = await p.locator('[data-in=PB1]').boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); assert.equal(await p.getAttribute('[data-in=PB1]', 'aria-pressed'), 'true'); await p.mouse.up(); assert.equal(await p.getAttribute('[data-in=PB1]', 'aria-pressed'), 'false'); assert.equal(await now(p), want(c, ['CR1', 'R1']), 'sealed in');
      await p.focus('[data-in=PB2]'); await p.keyboard.down('Space'); assert.equal(await p.getAttribute('[data-in=PB2]', 'aria-pressed'), 'true'); await p.keyboard.up('Space'); assert.equal(await p.getAttribute('[data-in=PB2]', 'aria-pressed'), 'false'); assert.equal(await now(p), want(c, ['CR1', 'CR2', 'R1', 'R2']), 'keyboard'); }
    { const p = await open('lube'); await p.click('[data-in=PS1]'); assert.doesNotMatch(await now(p), /Feed/); await p.waitForFunction(() => /Feed motor/.test(document.querySelector('.now').textContent), null, { timeout: 8000 }); }
    for (const c of R.CIRCUITS) { const p = await open(c.id); await p.click('[data-do=hunt]'); await p.click('[data-do=tell]'); assert.match(await p.locator('.say').innerText(), /stuck|does not work/);
      await p.click('[data-do=hunt]'); let found = false; for (const id of [...new Set([...c.faults.map(f => f[0])])]) { await p.focus(`[data-part="${id}"]`); await p.keyboard.press('Enter'); if (/Found it/.test(await p.locator('.say').innerText())) { found = true; break; } } assert.ok(found, c.id + ' fault found'); await p.context().close(); }
    { const p = await open('water'); await p.selectOption('#circuit', 'tank'); await p.goto(base); assert.equal(await p.inputValue('#circuit'), 'tank', 'remembers the circuit'); }
    assert.deepEqual(problems, []); console.log(`PASS relay ladder trainer: ${R.CIRCUITS.length} circuits, five widths, four themes`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
