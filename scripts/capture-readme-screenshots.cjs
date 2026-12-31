/**
 * The website pictures in README.md, taken from the checked-in pages with an invented account and the pages' own examples.
 * The server here answers with sample data. No real account or project is read, and no weather is invented.
 *
 * Usage: npm install --no-save playwright@1.56.1, then node scripts/capture-readme-screenshots.cjs
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '../portal/src/main/resources/static');
const out = path.resolve(__dirname, '../docs/screenshots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm' };
const sample = {
  '/api/profile': { username: 'sample', displayName: 'Sam Sample', subscriptionTier: 'TIER_4' },
  '/api/client/bootstrap': { features: {} },
  '/api/enterprise/access': {},
  '/api/public/client-health': { status: 'UP', apiVersion: '0.5.0' }
};
const server = http.createServer((request, response) => {
  const name = request.url.split('?')[0];
  if (name.startsWith('/api/')) {
    response.statusCode = sample[name] ? 200 : 503;
    response.setHeader('content-type', 'application/json');
    return response.end(JSON.stringify(sample[name] || {}));
  }
  const file = path.join(root, name);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.statusCode = 404; return response.end(); }
  response.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  response.end(fs.readFileSync(file));
});

const press = name => async page => { await page.getByRole('button', { name }).first().click(); await page.waitForTimeout(1200); };
// Counts the lights and receptacles on the tool's own sample plan, leaving its legend out.
async function countSymbols(page) {
  const ready = () => page.waitForFunction(() => document.getElementById('ptBusy').hidden && !document.getElementById('ptSide').hidden, null, { timeout: 120000 });
  const drag = async (x1, y1, x2, y2) => { await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 5 }); await page.mouse.up(); };
  await page.click('#ptSample'); await ready(); await page.waitForTimeout(500);
  await page.mouse.click(362, 324); await page.click('[data-q=light]'); await page.click('#ptDialog .pt-main'); await page.waitForSelector('.pt-types'); await ready();
  await page.click('#ptSkip'); await drag(760, 250, 965, 366);
  await page.click('#ptPick'); await drag(347, 249, 366, 268); await page.click('[data-q=receptacle] >> nth=0'); await page.click('#ptDialog .pt-main');
  await page.waitForFunction(() => document.querySelectorAll('.pt-types li').length === 2); await ready(); await page.waitForTimeout(500);
}
const shots = [
  { page: 'index.html', file: 'login.png', visitor: true },
  { page: 'portal.html', file: 'home.png' },
  { page: 'portal.html', file: 'home-midnight.png', theme: 'midnight' },
  { page: 'start.html', file: 'tool-finder.png' },
  { page: 'bend-calcs.html', file: 'conduit-bending.png', open: press(/Obstruction offset · far bend critical/) },
  { page: 'one-line.html', file: 'one-line.png', open: press(/^Shop: 600 V/) },
  { page: 'plan-takeoff.html', file: 'plan-takeoff.png', open: countSymbols },
  { page: 'circuit-sizing.html', file: 'circuit-sizing.png' },
  { page: 'pull-box-calcs.html', file: 'pull-box-sizing.png' },
  { page: 'home-circuits.html', file: 'ev-charger.png' },
  { page: 'relay-trainer.html', file: 'relay-trainer.png' },
  { page: 'troubleshooting-kb.html', file: 'troubleshooting.png' },
  { page: 'industrial-commissioning.html', file: 'industrial-worksheets.png' }
];

server.listen(0, '127.0.0.1', async () => {
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    fs.mkdirSync(out, { recursive: true });
    browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
    for (const shot of shots) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'America/Toronto' });
      const page = await context.newPage();
      await page.route(url => url.origin !== origin && !/^(data|blob):/.test(url.href), route => route.abort());
      await page.addInitScript(({ theme, visitor }) => {
        localStorage.setItem('ewb.theme.v1', theme);
        if (!visitor) sessionStorage.setItem('ewb.sidebar.who.v1', JSON.stringify({ who: 'Sam Sample · TIER 4', team: true, admin: false }));
      }, { theme: shot.theme || 'daylight', visitor: !!shot.visitor });
      const answer = await page.goto(origin + '/' + shot.page, { waitUntil: 'load', timeout: 30000 });
      if (!answer || !answer.ok()) throw new Error('Could not load ' + shot.page);
      await page.waitForTimeout(900);
      if (shot.open) await shot.open(page);
      // The usage question covers part of the first page a visitor sees.
      await page.addStyleTag({ content: '[aria-label="Usage statistics"]{display:none!important}' });
      await page.screenshot({ path: path.join(out, shot.file), animations: 'disabled' });
      console.log('Saved ' + shot.file);
      await context.close();
    }
  } catch (error) { console.error(error); process.exitCode = 1; } finally { if (browser) await browser.close(); server.close(); }
});
