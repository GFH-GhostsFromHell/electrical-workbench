'use strict';
// One-line on a phone, with the style the Android app adds to every tool page. Buttons keep whole words on one line and nothing covers the ways to start.
// Needs Playwright (set PLAYWRIGHT_MODULE if needed).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const top = path.join(__dirname, '..'), root = path.join(top, 'portal/src/main/resources/static'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const style = /val css = """([\s\S]*?)"""/.exec(fs.readFileSync(path.join(top, 'android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWebStyle.kt'), 'utf8'))[1];
/** Shown buttons that wrap in the bars, and pairs of controls on the drawing that touch. */
const faults = () => {
  const shown = q => [...document.querySelectorAll(q)].filter(e => e.checkVisibility({ visibilityProperty: true })), name = e => e.textContent.trim(), out = [];
  for (const e of shown('.ol-top button,.ol-modes button,.ol-undo button,.ol-zoom button')) { const r = document.createRange(); r.selectNodeContents(e); if (new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1) out.push('wraps: ' + name(e)); const b = e.getBoundingClientRect(); if (b.left < 0 || b.right > innerWidth) out.push('off screen: ' + name(e)); }
  const bars = shown('.ol-modes,.ol-undo button,.ol-zoom,.ol-empty'); for (const [i, a] of bars.entries()) for (const b of bars.slice(i + 1)) { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom) out.push('overlap: ' + (a.id || a.className || name(a)) + ' / ' + (b.id || b.className || name(b))); }
  return out;
};
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(new URL(q.url, 'http://x').pathname)); if (!types[path.extname(f)] || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)]); r.end(fs.readFileSync(f)); }).listen(0);
  const browser = await chromium.launch();
  for (const [width, height] of [[320, 560], [360, 633], [390, 700], [430, 780], [700, 360]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true }), at = `${width}x${height} `, errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/one-line.html`); await page.addStyleTag({ content: style });
    assert.deepEqual(await page.evaluate(faults), [], at + 'start');
    const starts = page.locator('#olStarts button'); await starts.last().scrollIntoViewIfNeeded(); await starts.last().click({ trial: true }); await page.locator('#olStarts [data-start=industrial]').click();
    assert.deepEqual(await page.evaluate(faults), [], at + 'drawing');
    await page.locator('#olClear').click(); const yes = page.locator('dialog[open] button.ol-danger,dialog[open] button.ol-main'); if (await yes.count()) await yes.first().click();
    await page.locator('#olEmpty').waitFor({ state: 'visible' }); assert.deepEqual(await page.evaluate(faults), [], at + 'cleared');
    await page.locator('#olUndo').click(); await page.locator('#olEmpty').waitFor({ state: 'hidden' }); assert.deepEqual(errors, [], at + 'errors'); await page.close();
  }
  await browser.close(); server.close(); console.log('One-line phone layout passed: whole words, no overlaps, start, clear and undo at five sizes.');
})().catch(e => { console.error(e); process.exit(1); });
