'use strict';
// One-line editing in a real browser: + to +, duplicate, copy and paste, several items, keyboard, phone. Needs Playwright (set PLAYWRIGHT_MODULE if needed).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }, shots = process.env.SCREENSHOT_DIR;
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(new URL(q.url, 'http://x').pathname)); if (!types[path.extname(f)] || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)]); r.end(fs.readFileSync(f)); }).listen(0);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  for (const [width, height, theme] of [[1280, 800, 'daylight'], [390, 780, 'midnight'], [320, 600, 'contrast']]) {
    const phone = width < 700, c = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' }), errors = []; await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme);
    const p = await c.newPage(), at = width + ' '; p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/one-line.html`);
    const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, `ol-${n}-${width}.png`) }); }, tap = async (x, y) => phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
    const act = k => p.locator(`#olTools [data-act=${k}]`).click(), draw = () => p.evaluate(() => { const { items, wires } = window.__ewbOneLine.drawing; return { n: items.length, w: wires.length, tags: items.map(i => i.tag), items, wires }; }), id = async tag => (await draw()).items.find(i => i.tag === tag).id;
    const plus = async tag => { const b = await p.locator(`[data-port="${await id(tag)}"] .port`).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); }, item = async tag => { const b = await p.locator(`.i[data-id="${await id(tag)}"] .sym`).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(480); };
    const load = async (items, wires = []) => { await p.setInputFiles('#olOpen', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ schema: 'ewb.one-line.v1', name: 'Test ' + Math.random(), items, wires })) }); await p.waitForFunction(n => window.__ewbOneLine.drawing.items.length === n, items.length); const ok = p.locator('dialog[open] [data-close]'); if (await ok.count()) await ok.click(); await p.click('#olFit'); };
    const T = (id, type, x, y, more) => ({ id, type, tag: id, x, y, ...more });
    await load([T('U1', 'utility', 0, 0, { volts: 600, phase: 3, faultKA: 20 }), T('MCC1', 'mcc', 0, 120, { rating: 600 }), T('CB1', 'breaker', 0, 240), T('M1', 'motor', 0, 360, { fla: 20, pf: .85, eff: .9, duty: 1.25, ocf: 2.5 })]);
    // + then +: four taps join three gaps, each end already showing its +.
    await plus('U1'); assert.match(await p.locator('#olTools').innerText(), /tap another \+/); await shot('link'); await plus('MCC1'); assert.equal((await draw()).w, 1, at + 'supply to MCC');
    await plus('MCC1'); await plus('CB1'); await plus('M1'); await plus('CB1'); let d = await draw(); assert.equal(d.w, 3); const M1 = await id('M1'), CB1 = await id('CB1');
    assert.ok(d.wires.some(w => w.from === CB1 && w.to === M1), at + 'tapping the motor first still feeds the motor'); assert.ok(await p.evaluate(k => window.__ewbOneLine.results.items[k].live, M1));
    // The item itself also finishes it, blank space cancels it, and the same + again adds something new.
    await plus('MCC1'); await act('cancel'); assert.equal(await p.locator('#olTools [data-act=cancel]').count(), 0); await plus('MCC1'); await plus('MCC1'); assert.match(await p.locator('dialog[open] h2').innerText(), /Add after MCC1/); await p.locator('dialog[open] [data-close]').click();
    // Whole circuit, duplicated twice onto the same bar.
    await item('M1'); await act('circuit'); assert.match(await p.locator('#olTools').innerText(), /2 selected/); await act('dup'); await act('dup'); if (phone) assert.ok(await p.locator('#olSide.is-folded').count(), 'The drawing gets the room'); d = await draw(); assert.deepEqual(d.tags, ['U1', 'MCC1', 'CB1', 'M1', 'CB2', 'M2', 'CB3', 'M3']); assert.equal(d.w, 7);
    assert.ok(d.items.filter(i => i.type === 'motor').every(i => i.fla === 20)); assert.equal(new Set(d.items.map(i => i.x + ',' + i.y)).size, 8, 'Nothing lands on top of something else'); const amps = await p.evaluate(() => { const o = window.__ewbOneLine; return o.results.items[o.drawing.items.find(i => i.tag === 'MCC1').id].amps; }); assert.ok(Math.abs(amps - 60) < .5, at + amps + ' A for three 20 A motors');
    const done = await p.locator('#olTools [data-act=done]').boundingBox(); assert.ok(done.x + done.width <= width, at + 'every action fits'); await p.click('#olFit'); await shot('duplicated'); await p.click('#olUndo'); assert.equal((await draw()).n, 6, 'One undo takes off one whole copy');
    // Copy into another drawing: paste on its bar is fed from there, again without choosing it a second time.
    await item('M2'); await act('circuit'); await act('copy'); await load([T('U9', 'utility', 0, 0, { volts: 600, phase: 3 }), T('SPL9', 'splitter', 0, 120)], [{ from: 'U9', to: 'SPL9' }]);
    await item('SPL9'); await act('paste'); if (await p.locator('#olTools [data-act=paste]').count()) await act('paste'); else await p.keyboard.press('Control+v'); d = await draw(); assert.equal(d.n, 6); assert.equal(d.w, 5); const bar = await id('SPL9'); assert.equal(d.wires.filter(w => w.from === bar).length, 2);
    // Several items by tapping, then delete and undo.
    await act('done'); await act('pick'); await item('U9'); await item('SPL9'); assert.match(await p.locator('#olTools').innerText(), /2 selected/); await shot('several'); await item('U9'); assert.match(await p.locator('#olTools').innerText(), /1 selected/); await item('U9'); await act('del'); assert.equal((await draw()).n, 4); await p.click('#olUndo'); d = await draw(); assert.deepEqual([d.n, d.w], [6, 5]);
    // A blank drawing offers what was copied.
    await p.click('#olClear'); await p.locator('#olPasteNew').click(); assert.equal((await draw()).n, 2); assert.equal(await p.locator('#olTools').isVisible(), true);
    const box = await p.locator('#olTools').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width + 1); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (!phone) {
      await p.keyboard.press('Escape'); await load([T('U1', 'utility', 0, 0), T('BUS1', 'bus', 0, 120), T('CB1', 'breaker', 0, 240), T('LD1', 'load', 0, 360, { amps: 10 })], [{ from: 'U1', to: 'BUS1' }, { from: 'BUS1', to: 'CB1' }, { from: 'CB1', to: 'LD1' }]);
      const mid = async tag => { const b = await p.locator(`.i[data-id="${await id(tag)}"] .sym`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, a = await mid('CB1'), b = await mid('LD1');
      // Shift-drag draws a box, dragging one moves both, Ctrl+D, Ctrl+C, Ctrl+V and Ctrl+X work.
      await p.keyboard.down('Shift'); await p.mouse.move(a[0] - 60, a[1] - 35); await p.mouse.down(); await p.mouse.move(b[0] + 30, b[1] + 40, { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Shift'); assert.match(await p.locator('#olTools').innerText(), /2 selected/);
      const y = async t => (await draw()).items.find(i => i.tag === t).y, y0 = [await y('CB1'), await y('LD1')]; await p.mouse.move(...await mid('CB1')); await p.mouse.down(); await p.mouse.move(a[0], a[1] + 30, { steps: 4 }); await p.mouse.up(); const y1 = [await y('CB1'), await y('LD1')]; assert.ok(y1[0] > y0[0]); assert.equal(y1[0] - y0[0], y1[1] - y0[1]);
      await p.keyboard.press('Control+d'); d = await draw(); assert.deepEqual([d.n, d.w], [6, 5]); await p.keyboard.press('Control+c'); await p.mouse.move(700, 600); await p.keyboard.press('Control+v'); d = await draw(); assert.deepEqual([d.n, d.w], [8, 6], 'Pasted in the open, not connected'); await p.keyboard.press('Control+x'); assert.equal((await draw()).n, 6);
      await p.keyboard.press('Control+a'); assert.match(await p.locator('#olTools').innerText(), /6 selected/); await p.keyboard.press('Escape'); await p.click('#olFit'); await item('LD1'); await p.locator('#olf-tag').fill('Heater'); await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); assert.equal((await draw()).n, 6, 'Typing in a field is left alone');
      // Pulling a + onto another + still works.
      await p.keyboard.press('Escape'); await load([T('U1', 'utility', 0, 0), T('LD1', 'load', 0, 160, { amps: 10 })]); const c1 = await p.locator(`[data-port="${await id('U1')}"] .port`).boundingBox(), c2 = await p.locator(`[data-port="${await id('LD1')}"] .port`).boundingBox(); await p.mouse.move(c1.x + 8, c1.y + 8); await p.mouse.down(); await p.mouse.move(c2.x + 8, c2.y + 8, { steps: 5 }); await p.mouse.up(); assert.equal((await draw()).w, 1);
    }
    assert.deepEqual(errors, [], at + 'errors'); await c.close();
  }
  await browser.close(); server.close(); console.log('One-line editing passed: + to +, duplicate, whole circuits, copy and paste between drawings, several items, keyboard and three screen sizes.');
})().catch(e => { console.error(e); process.exit(1); });
