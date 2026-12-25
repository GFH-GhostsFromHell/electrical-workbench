'use strict';
// Presses every calculate button on the CEC, guided and specialist worksheets, and types a bad and a grouped number into each field.
// A bad entry must be refused by name, and "1,234" must give the same answer as 1234.
// Needs Playwright (set PLAYWRIGHT_MODULE or CHROME_BIN if needed).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.STATIC_ROOT || path.join(__dirname, '../portal/src/main/resources/static')), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const pages = { 'calculators.html?section=s4': '.workspace', 'guided-calculators.html?tool=xfmr': '.module', 'advanced-calculations.html?tool=ground': '.card' };

const check = async scopeName => {
  const problems = [], defaults = {}; let fields = 0, buttons = 0;
  const run = async (button, out) => { button.click(); for (let i = 0; i < 200 && (i < 1 || /^Calculating/.test(out.textContent)); i++) await new Promise(r => setTimeout(r, 0)); return out.textContent; };
  for (const scope of document.querySelectorAll(scopeName)) for (const button of scope.querySelectorAll('button.btn[onclick]')) {
    if (/copyOut|saveOut|practiceOut|preset\(/.test(button.getAttribute('onclick'))) continue;
    const out = scope.querySelector('.result,.out'); if (!out) { problems.push('no result box: ' + button.textContent); continue; }
    const name = out.id, usual = await run(button, out); buttons++; defaults[name] = usual;
    if (/^(Check inputs|Calculation failed)/.test(usual)) { problems.push(`${name}: its own example is refused: ${usual}`); continue; }
    for (const field of scope.querySelectorAll('input:not([type=checkbox]):not([type=search])')) {
      const label = field.labels[0]?.textContent.trim(), was = field.value, set = async v => { field.value = v; return run(button, out); };
      if (['Occupancy', 'Cable description'].includes(label)) continue; // these take words
      const used = [await set('7'), await set('1234')].some(t => t !== usual), bad = await set('12abc'), told = field.nextElementSibling?.matches('.ewb-entry-error');
      if (used && !/^(Check inputs|Calculation failed): /.test(bad)) { if (field.type !== 'number' || was) problems.push(`${name} ${label}: "12abc" gave ${bad.slice(0, 60)}`); }
      else if (used && !bad.includes(label)) problems.push(`${name} ${label}: not named in "${bad.slice(0, 80)}"`);
      if (used && field.type !== 'number' && !told) problems.push(`${name} ${label}: no reason under the field`);
      if (field.type !== 'number') { const plain = await set('1234'), grouped = await set('1,234'); if (plain !== grouped) problems.push(`${name} ${label}: "1,234" is not read as 1234`); }
      if (/Infinity|NaN/.test(await set('0'))) problems.push(`${name} ${label}: zero gives ${out.textContent.match(/.{0,30}(?:Infinity|NaN)/)[0]}`);
      field.value = was; fields++;
    }
    if (await run(button, out) !== usual || scope.querySelector('.ewb-entry-error')) problems.push(name + ': the example no longer gives the same answer');
  }
  return { problems, fields, buttons, defaults };
};
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [], defaults = {}; let fields = 0, buttons = 0;
  try {
    // The installed apps' address, so the packaged arithmetic answers.
    const context = await browser.newContext({ userAgent: 'Test ElectricalWorkbenchApp/1', viewport: { width: 390, height: 844 }, locale: 'en-CA' });
    for (const [address, scope] of Object.entries(pages)) {
      const p = await context.newPage(); p.on('pageerror', e => problems.push(address + ': ' + e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/${address}`); await p.waitForFunction(() => window.EWBResults);
      const r = await p.evaluate(check, scope); assert.ok(r.buttons > 8 && r.fields > 40, `${address}: only ${r.buttons} buttons and ${r.fields} fields`);
      problems.push(...r.problems.map(x => address.split('?')[0] + ' ' + x)); defaults[address] = r.defaults; fields += r.fields; buttons += r.buttons; await p.close();
    }
    if (process.env.DEFAULTS_FILE) fs.writeFileSync(process.env.DEFAULTS_FILE, JSON.stringify(defaults, null, 1));
    assert.deepEqual(problems, []); console.log(`Number entry passed: ${fields} fields behind ${buttons} calculate buttons.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
