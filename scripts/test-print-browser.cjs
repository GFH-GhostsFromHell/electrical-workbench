'use strict';
// Printed worksheets must be dark ink on white in every theme. Browsers leave out page backgrounds, so pale text disappears on paper.
// The printout is also a record: what was entered must print, and buttons that do nothing on paper must not.
// Needs Playwright (set PLAYWRIGHT_MODULE or CHROME_BIN if needed). It checks the page as laid out for paper, not a real printer.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.STATIC_ROOT || path.join(__dirname, '../portal/src/main/resources/static')), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const pages = {
  'strut-rack-builder': null, 'burial-depth': null, 'motor-starter-selector': 'calculate', 'receptacle-planner': 'Calculate layout', 'service-mast-planner': 'Calculate installation pl', 'overhead-layout': 'Calculate',
  'panel-load-balancing': 'example', 'existing-service-capacity': null, 'electrician-calculator': null, 'soil-resistivity': 'example', 'conduit-fill': null, 'box-fill': null, 'bend-calcs': null, 'bender-calibration': null,
  'pull-box-calcs': null, 'cable-tray-planner': null, 'wire-connector-selector': null, 'termination-torque': null, 'transformer-connections': null, 'transformer-taps': null, 'conductor-weight': null, 'sag-tension': null,
  'pole-guy': null, 'service-voltage': null, 'unit-conversions': null, 'power-quality': 'example', 'field-suite': null, 'troubleshooting-kb': null, 'industrial-commissioning': null, 'health-safety': null, 'equipment-checks': 'Forklift', 'worker-timesheets': null, 'guided-calculators': null, 'power-design': null,
};
/** Every visible word that would be too pale on white paper. Buttons, and labels printed on their own colour, are left out. */
const pale = () => {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const contrast = colour => { pen.fillStyle = '#fff'; pen.fillRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1); const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return 1.05 / (.2126 * r + .7152 * g + .0722 * b + .05); };
  const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let words = 0, node;
  while ((node = walk.nextNode())) {
    const e = node.parentElement; if (!node.data.trim() || !e.getClientRects().length || e.closest('button,script,style,option')) continue;
    const style = getComputedStyle(e); if (style.visibility === 'hidden') continue;
    const drawn = e.closest('svg'); if (!drawn && style.printColorAdjust === 'exact') continue;
    words++; if (contrast(drawn ? style.fill : style.color) < 4.5) found.push([e.id || e.className.baseVal || e.className || e.tagName, node.data.trim().slice(0, 30), !!drawn]);
  }
  return { words, text: found.filter(x => !x[2]), labels: found.filter(x => x[2]).length };
};
/** Marks each field a person can see on screen, to find it again on paper. */
const markFields = () => document.querySelectorAll('input:not([type=file],[type=range],[type=search],[type=button],[type=submit]),select,textarea').forEach(e => { if (e.checkVisibility({ visibilityProperty: true })) e.dataset.wasShown = ''; });
const record = () => {
  const shown = e => e.checkVisibility({ visibilityProperty: true }), name = e => e.id || e.name || e.textContent.trim().slice(0, 25);
  return { lost: [...document.querySelectorAll('[data-was-shown]')].filter(e => !shown(e)).map(name),
    buttons: [...document.querySelectorAll('button,input[type=file]')].filter(e => shown(e) && e.getAttribute('aria-pressed') !== 'true' && e.getAttribute('aria-selected') !== 'true' && !e.classList.contains('active')).map(name),
    // A hint printed inside an empty field reads like an entry, but a field without a label needs it as its name.
    hints: [...document.querySelectorAll('input[placeholder],textarea[placeholder]')].filter(e => shown(e) && !e.value && (getComputedStyle(e, '::placeholder').color === 'rgba(0, 0, 0, 0)') !== !!e.labels.length).map(name) };
};
// Pull box prints its own fabrication sheet. The troubleshooting guide's only fields are its search and filter.
const ownSheet = ['pull-box-calcs', 'troubleshooting-kb'];
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  const problems = [], daylight = {}; let checked = 0;
  try {
    // A dark device as well, for the worksheets that follow it.
    for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
      const c = await browser.newContext({ colorScheme: theme === 'daylight' ? 'light' : 'dark', viewport: { width: 800, height: 1000 } }); await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme);
      for (const [name, press] of Object.entries(pages)) {
        const p = await c.newPage(); p.on('dialog', d => d.dismiss()); await p.goto(base + name + '.html');
        if (press) await p.evaluate(t => [...document.querySelectorAll('button')].find(b => b.id === t || b.textContent.trim().startsWith(t)).click(), press);
        await p.evaluate(markFields); await p.emulateMedia({ media: 'print' }); await p.addStyleTag({ content: '*{transition:none!important}' }); await p.waitForTimeout(60);
        const r = await p.evaluate(pale); assert.ok(r.words > 0, name + ' prints nothing');
        if (r.text.length) problems.push(`${theme} ${name}: ${r.text.length} of ${r.words}, such as ${JSON.stringify(r.text[0].slice(0, 2))}`);
        if (theme === 'daylight') { const x = await p.evaluate(record); if (ownSheet.includes(name)) x.lost = [];
          for (const [k, what] of [['lost', 'entered fields missing'], ['buttons', 'buttons printed'], ['hints', 'example hints wrong']]) if (x[k].length) problems.push(`${name}: ${x[k].length} ${what}: ${x[k].slice(0, 6).join(', ')}`); }
        // Drawings may put white words on dark equipment, but no more of them than in Daylight.
        if (theme === 'daylight') daylight[name] = r.labels; else if (r.labels > daylight[name]) problems.push(`${theme} ${name}: ${r.labels - daylight[name]} drawing labels turn pale`);
        checked++; await p.close();
      }
      await c.close();
    }
    assert.deepEqual(problems, []); console.log(`Print colours and records passed: ${checked} worksheet and theme combinations.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
