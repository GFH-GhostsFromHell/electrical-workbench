/* A whole circuit in plain words: read, asked about, worked out on a copy, filled in, undone, and carried from another calculator. Nothing changes before a yes. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [];
  const open = async (page = '/complete-circuit.html', width = 390, theme) => { const c = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }); c.setDefaultTimeout(10000); if (theme) await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme); const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(base + page); return p; };
  const say = async (p, words) => { if (!await p.locator('#ask').isVisible()) await p.click('#expand'); await p.fill('#ask', words); await p.click('#go'); await p.waitForFunction(() => document.getElementById('ewb-assist').shadowRoot.getElementById('say').textContent); };
  const panel = p => p.locator('#panel').innerText(), answer = p => p.locator('#answer').innerText(), tap = (p, name) => p.locator('#more').getByRole('button', { name, exact: true }).click();
  try {
    const p = await open(); await p.waitForSelector('#answer strong');
    // The phase and the kind of load were not said, so both are asked and nothing can be filled in yet.
    await say(p, '32 A load, 208 V, 35 m away'); assert.match(await panel(p), /Load current \(A\)|32/); assert.match(await panel(p), /Three-phase or single-phase\?/); assert.match(await panel(p), /Is it a continuous load\?/); assert.equal(await p.locator('#more').getByRole('button', { name: 'Fill in', exact: true }).count(), 0); assert.match(await answer(p), /Enter the load/);
    await tap(p, 'Three-phase'); await tap(p, 'Yes, or not sure'); assert.match(await panel(p), /This would give\s+40 A fuse or breaker, 8 AWG copper/); assert.match(await panel(p), /Not said, so set to/); assert.match(await answer(p), /Enter the load/);
    await tap(p, 'Fill in'); assert.match(await answer(p), /40 A fuse or breaker, 8 AWG copper/); assert.equal(await p.inputValue('#f-branchM'), '35');
    // The same answer as typing it.
    const typed = await open(); await typed.fill('#f-loadA', '32'); await typed.fill('#f-volts', '208'); await typed.fill('#f-branchM', '35'); await typed.selectOption('#f-continuous', 'yes'); assert.equal(await answer(typed), await answer(p)); assert.equal(await typed.locator('#proof').textContent(), await p.locator('#proof').textContent());
    // A follow-up keeps the rest and says so. Undo puts it back, but not over newer work.
    await say(p, 'make it 80 m, aluminum'); assert.match(await panel(p), /Already on the page[^]*32/); await tap(p, 'Fill in'); assert.equal(await p.inputValue('#f-branchM'), '80'); assert.equal(await p.inputValue('#f-metal'), 'aluminum'); await tap(p, 'Undo'); assert.equal(await p.inputValue('#f-branchM'), '35'); assert.equal(await p.inputValue('#f-metal'), 'copper');
    await say(p, 'make it 50 m'); await p.fill('#f-loadA', '30'); await tap(p, 'Fill in'); assert.match(await panel(p), /The page changed/); assert.equal(await p.inputValue('#f-branchM'), '35');
    await say(p, 'make it 60 m'); await tap(p, 'Fill in'); await p.fill('#f-loadA', '31'); await tap(p, 'Undo'); assert.match(await panel(p), /overwrite newer work/); assert.equal(await p.inputValue('#f-loadA'), '31');
    // A length in feet moves the page to feet.
    await say(p, 'make it 200 ft'); await tap(p, 'Fill in'); assert.equal(await p.inputValue('#f-unit'), 'ft'); assert.equal(await p.inputValue('#f-branchM'), '200');
    // Changing the job starts it clean: the load's values do not follow.
    await say(p, '52 A motor, 3 phase, new transformer from 600 V to 208 V, 4%Z, feeder 10 m, 40 m to the motor, other motors 12 A and 8 A'); assert.doesNotMatch(await panel(p), /Already on the page/); assert.match(await panel(p), /90 A fuses, 6 AWG copper/); await tap(p, 'Fill in'); assert.equal(await p.getAttribute('[data-mode=transformer]', 'aria-pressed'), 'true'); assert.equal(await p.inputValue('#f-othersA'), '12, 8'); assert.match(await p.locator('#picture').innerText(), /45 kVA/);
    // Horsepower is not turned into amps, a bad value is refused, and other equipment is sent elsewhere.
    const q = await open(); await say(q, '10 hp pump 575 V 3 phase 60 m'); assert.match(await panel(q), /nameplate/); assert.match(await panel(q), /Still needed: motor full-load current/); await say(q, '30 A motor 9000 V 3 phase 20 m'); assert.match(await panel(q), /Cannot work it out/); assert.equal(await q.locator('#more').getByRole('button', { name: 'Fill in', exact: true }).count(), 0);
    await say(q, '40 A fire pump 600 V 20 m'); assert.match(await panel(q), /its own rules/); await say(q, '30 A, 208 V, 20 m'); assert.match(await panel(q), /What does it feed\?/); await tap(q, 'A motor'); assert.match(await panel(q), /Three-phase or single-phase/); assert.match(await answer(q), /Enter the load/);
    // From another calculator the words are carried over and read again there.
    const o = await open('/circuit-sizing.html'); await say(o, '32 A load, 208 V, 3 phase, continuous, 35 m away'); await o.locator('#whole button').click(); await o.waitForURL(/complete-circuit/); await o.waitForFunction(() => /This would give/.test(document.getElementById('ewb-assist')?.shadowRoot.getElementById('more').textContent)); assert.match(await panel(o), /40 A fuse or breaker/); assert.match(await answer(o), /Enter the load/);
    const u = await open('/circuit-sizing.html'); await say(u, 'voltage 600 V'); assert.equal(await u.locator('#whole').count(), 0);
    for (const width of [320, 390, 768]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
      const v = await open('/complete-circuit.html', width, theme); await say(v, '32 A load, 208 V, 35 m away, 60 A breaker, EMT'); assert.ok(await v.evaluate(w => document.documentElement.scrollWidth <= w, width), width + ' ' + theme + ' scrolls sideways'); assert.deepEqual(await v.evaluate(() => [...document.getElementById('ewb-assist').shadowRoot.querySelectorAll('#more button')].filter(e => e.getBoundingClientRect().height < 43.5).map(e => e.textContent)), []);
      await tap(v, 'Three-phase'); await tap(v, 'No'); if (out && width === 390) await v.locator('#ewb-assist').screenshot({ path: path.join(out, `circuit-words-${theme}.png`) }); await v.context().close();
    }
    assert.deepEqual(problems, []); console.log('A circuit in words passed in the browser.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
