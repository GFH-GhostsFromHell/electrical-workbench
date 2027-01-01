'use strict';
// Printed worksheets must be dark ink on white in every theme. Browsers leave out page backgrounds, so pale text disappears on paper.
// The printout is also a record: what was entered must print, and buttons that do nothing on paper must not.
// Needs Playwright (set PLAYWRIGHT_MODULE or CHROME_BIN if needed). It checks the page as laid out for paper, not a real printer.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.STATIC_ROOT || path.join(__dirname, '../portal/src/main/resources/static')), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const pages = {
  'strut-rack-builder': null, 'burial-depth': null, 'motor-starter-selector': 'calculate', 'receptacle-planner': 'Calculate layout', 'service-mast-planner': 'Calculate installation pl', 'overhead-layout': 'Calculate',
  'panel-load-balancing': 'example', 'existing-service-capacity': null, 'electrician-calculator': null, 'soil-resistivity': 'example', 'conduit-fill': null, 'box-fill': null, 'bend-calcs': null, 'bender-calibration': null,
  'pull-box-calcs': null, 'cable-tray-planner': null, 'wire-connector-selector': null, 'termination-torque': null, 'transformer-connections': null, 'generator-install': null, 'transformer-install': null, 'transformer-taps': null, 'grounding-bonding': null, 'transformer-loads': null, 'home-circuits': null, 'splitter-planner': null, 'receptacle-selector': null, 'calculation-report': null, 'fire-alarm': null, 'fuse-selector': null, 'conductor-weight': null, 'sag-tension': null,
  'pole-guy': null, 'service-voltage': null, 'unit-conversions': null, 'power-quality': 'example', 'field-suite': null, 'troubleshooting-kb': null, 'industrial-commissioning': null, 'health-safety': null, 'equipment-checks': 'Forklift', 'worker-timesheets': null, 'guided-calculators': null, 'power-design': null,
  'circuit-sizing': 'calculate', 'one-line': null,
};
/** Every visible word that would be too pale on white paper. Buttons, and labels printed on their own colour, are left out. */
const pale = () => {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const contrast = colour => { pen.fillStyle = '#fff'; pen.fillRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1); const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return 1.05 / (.2126 * r + .7152 * g + .0722 * b + .05); };
  const spots = [...document.querySelectorAll('.ewb-assist-spot,#ewb-assist')].filter(e => e.getClientRects().length).length;
  const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let words = 0, node;
  while ((node = walk.nextNode())) {
    const e = node.parentElement; if (!node.data.trim() || !e.getClientRects().length || e.closest('button,script,style,option')) continue;
    const style = getComputedStyle(e); if (style.visibility === 'hidden') continue;
    const drawn = e.closest('svg'); if (!drawn && style.printColorAdjust === 'exact') continue;
    words++; if (contrast(drawn ? style.fill : style.color) < 4.5) found.push([e.id || e.className.baseVal || e.className || e.tagName, node.data.trim().slice(0, 30), !!drawn]);
  }
  return { words, spots, text: found.filter(x => !x[2]), labels: found.filter(x => x[2]).length };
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
// The one-line drawing and the calculation report print their own sheet. The troubleshooting guide's only fields are its search and filter.
const ownSheet = ['one-line', 'calculation-report', 'troubleshooting-kb'];
/** What the browser's own Print must put on paper. These pages also have a report of their own, or a menu made of buttons. */
const holds = { 'circuit-sizing': ['Actual load (A)', 'Ampacity at termination column', 'Arithmetic screens'], 'pull-box-calcs': ['Minimum inside', 'Left wall', 'Right wall'], 'one-line': ['My one-line', 'Nothing is drawn yet'],
  'power-design': ['No worksheet is open'], 'bend-calcs': ['No bend is open'], 'equipment-checks': ['Forklift check'] };
/** A report button prints its report alone; after the next touch of the page an ordinary print shows the worksheet again. */
async function reports(browser, base) {
  const c = await browser.newContext(), paper = async p => { await p.emulateMedia({ media: 'print' }); const s = await p.evaluate(() => document.body.innerText); await p.emulateMedia({ media: 'screen' }); return s; };
  await c.addInitScript(() => { window.print = () => { window.printed = (window.printed || 0) + 1; }; });
  for (const [name, setUp, button, own, sheet] of [
    ['circuit-sizing', async p => { await p.evaluate(() => { document.getElementById('calculate').click(); document.querySelectorAll('details').forEach(e => { e.open = true; }); }); await p.fill('#projectName', 'Print test'); await p.fill('#worksheetTitle', 'Feeder A'); await p.click('#saveWorksheet'); }, '#printSavedPdf', 'Feeder A', 'The load'],
    ['pull-box-calcs', p => p.evaluate(() => { document.getElementById('fieldFab').open = true; }), 'button[onclick="fabPrint()"]', 'PULL BOX MARKING WORKSHEET', 'Minimum inside'],
  ]) {
    const p = await c.newPage(); await p.goto(base + name + '.html'); await setUp(p); await p.click(button);
    assert.equal(await p.evaluate(() => window.printed), 1, name + ': the report button does not print'); const report = await paper(p);
    assert.ok(report.includes(own) && !report.includes(sheet), name + ': its report does not print alone');
    await p.keyboard.press('Control'); const again = await paper(p); assert.ok(again.includes(sheet) && !(name === 'pull-box-calcs' && again.includes(own)), name + ': an ordinary print still shows the old report'); await p.close();
  }
  await c.close();
}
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
        await p.evaluate(markFields); await p.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await p.emulateMedia({ media: 'print' }); await p.addStyleTag({ content: '*{transition:none!important}' }); await p.waitForTimeout(60);
        const r = await p.evaluate(pale); assert.ok(r.words > 0, name + ' prints nothing');
        if (r.spots) problems.push(`${theme} ${name}: the Assist button prints`);
        if (theme === 'daylight' && holds[name]) { const paper = await p.evaluate(() => document.body.innerText); for (const words of holds[name]) if (!paper.includes(words)) problems.push(`${name}: "${words}" is not printed`); if (press && paper.includes('Choose one on screen')) problems.push(name + ': says nothing is open'); }
        if (r.text.length) problems.push(`${theme} ${name}: ${r.text.length} of ${r.words}, such as ${JSON.stringify(r.text[0].slice(0, 2))}`);
        if (theme === 'daylight') { const x = await p.evaluate(record); if (ownSheet.includes(name)) x.lost = [];
          for (const [k, what] of [['lost', 'entered fields missing'], ['buttons', 'buttons printed'], ['hints', 'example hints wrong']]) if (x[k].length) problems.push(`${name}: ${x[k].length} ${what}: ${x[k].slice(0, 6).join(', ')}`); }
        // Drawings may put white words on dark equipment, but no more of them than in Daylight.
        if (theme === 'daylight') daylight[name] = r.labels; else if (r.labels > daylight[name]) problems.push(`${theme} ${name}: ${r.labels - daylight[name]} drawing labels turn pale`);
        checked++; await p.close();
      }
      await c.close();
    }
    await reports(browser, base); assert.deepEqual(problems, []); console.log(`Print colours and records passed: ${checked} worksheet and theme combinations.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
