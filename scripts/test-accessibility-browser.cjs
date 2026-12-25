'use strict';
// Every tool, in every theme, must be readable and usable with a keyboard or a screen reader (WCAG 2.2 A and AA, as far as axe-core can tell).
// Each page is checked as opened, with every section open, on every tab, and after its calculate buttons are pressed.
// Needs Playwright (PLAYWRIGHT_MODULE, CHROME_BIN) and axe-core (AXE_MODULE). ONLY=page,page checks part of the list.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.STATIC_ROOT || path.join(__dirname, '../portal/src/main/resources/static')), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const axe = fs.readFileSync(require.resolve(process.env.AXE_MODULE || 'axe-core/axe.min.js'), 'utf8');
const held = address => fs.existsSync(path.join(root, address.split(/[?#]/)[0]));
// The catalogue's own addresses, then the pages it does not list.
const listed = JSON.parse(fs.readFileSync(path.join(root, 'tool-directory.json'), 'utf8')).map(t => (t.href || t.url || t.path).replace(/^\//, ''));
const addresses = [...new Set([...listed.filter(held), ...fs.readdirSync(root).filter(f => f.endsWith('.html') && !listed.some(a => a.split(/[?#]/)[0] === f))])]
  .filter(a => !process.env.ONLY || process.env.ONLY.split(',').some(x => a.startsWith(x)));
const themes = (process.env.THEMES || 'daylight,midnight,workshop,contrast').split(','), width = Number(process.env.WIDTH || 390);
const tabs = '[role=tab],.tabs button,.tabs-nav button,.workspace-tabs button';
const check = () => axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }).then(r => r.violations.flatMap(v => v.nodes.map(n => {
  const c = n.any.find(x => x.id === 'color-contrast')?.data; return [v.id, n.target.join(' '), c ? `${c.contrastRatio} (${c.fgColor} on ${c.bgColor})` : ''];
})));
(async () => {
  // A dropped connection for the server's own addresses, so pages use the arithmetic they carry.
  const server = http.createServer((q, r) => { const name = q.url.split('?')[0], f = path.join(root, path.basename(name)); if (name.startsWith('/api/')) return q.socket.destroy(); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  const found = new Map(); let states = 0, opened = 0;
  try {
    for (const address of addresses) for (const theme of themes) {
      const c = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: /midnight|contrast/.test(theme) ? 'dark' : 'light', reducedMotion: 'reduce', serviceWorkers: 'block' });
      await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme);
      const p = await c.newPage(); p.on('dialog', d => d.dismiss()); let settled = false;
      // Nothing outside this folder is needed, and a pressed button must not leave the page being checked.
      await c.route('**/*', r => !r.request().url().startsWith(base) || (settled && r.request().isNavigationRequest()) ? r.fulfill({ status: 204 }) : r.continue());
      await p.goto(base + address); await p.waitForTimeout(80);
      // Some addresses only send the visitor on to a page that is already in the list.
      if (path.basename(new URL(p.url()).pathname) !== address.split(/[?#]/)[0]) { await c.close(); continue; }
      opened++; settled = true; await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' }); await p.evaluate(axe);
      const scan = async state => { states++; for (const [rule, where, detail] of await p.evaluate(check)) { const key = `${address} ${rule} ${where}`; if (!found.has(key)) found.set(key, {}); found.get(key)[theme] ??= `${detail}${state ? ' ' + state : ''}`; } };
      await scan('');
      await p.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true; });
        [...document.querySelectorAll('button,input[type=submit]')].filter(b => b.checkVisibility() && !b.disabled && !b.closest('[role=dialog]') && /^(calculate|size|check|review|example|load example|use example|try|build|convert|show|compare|add)/i.test((b.textContent || b.value).trim())).slice(0, 12).forEach(b => b.click()); });
      await p.waitForTimeout(150); await scan('after calculating');
      const count = Math.min(16, await p.evaluate(q => document.querySelectorAll(q).length, tabs));
      for (let i = 0; i < count; i++) if (await p.evaluate(([q, n]) => { const b = document.querySelectorAll(q)[n]; if (!b?.checkVisibility() || b.disabled) return false; b.click(); return true; }, [tabs, i])) { await p.waitForTimeout(40); await scan('on tab ' + (i + 1)); }
      await c.close();
    }
    const problems = [...found].map(([where, by]) => where + ' — ' + Object.entries(by).map(([t, d]) => (t + ' ' + d).trim()).join('; '));
    if (problems.length) console.error(problems.join('\n'));
    assert.equal(problems.length, 0, `${problems.length} accessibility problems`); assert.ok(opened > 0, 'no page was opened');
    console.log(`Accessibility passed: ${addresses.length} addresses in ${themes.length} themes, ${states} page states, ${width} px wide.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
