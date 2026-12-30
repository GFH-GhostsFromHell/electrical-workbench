'use strict';
// The website keeps the same worksheets for offline use as the phone apps pack.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../../..'), pages = path.join(root, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), sw = fs.readFileSync(path.join(pages, 'field-tools-sw.js'), 'utf8');
const ASSETS = vm.runInNewContext(sw.split('self.addEventListener')[0] + ';ASSETS', { fetch() {}, URL }), listed = new Set(ASSETS);
// 8 MB of lettering data for reading photos. It is fetched when a photo is read.
const TOO_LARGE = ['text-reader-core.js', 'text-reader-english.js'];
// Routes on a plan are Tier 3 and up. The website's offline copy is shared by every account on the device, so these are never in it.
const BY_TIER = [...read('portal/src/main/java/com/example/remoteportal/web/PlanRouteFilesController.java').match(/FILES=Set\.of\(([^)]*)\)/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
test('files given by tier are never kept, and are every route file there is', () => {
  assert.deepEqual([...BY_TIER].sort(), fs.readdirSync(pages).filter(f => f.startsWith('plan-route')).sort());
  for (const f of BY_TIER) assert.ok(!listed.has('/' + f), f);
});
test('every page and script the Android app packs is also kept by the website', () => {
  const gradle = read('android-client/app/build.gradle.kts'), from = gradle.indexOf('val offlineBenderAssets'), packed = [...gradle.slice(from, gradle.indexOf('into(layout', from)).matchAll(/"([a-z0-9-]+\.(?:html|js|css|json))"/g)].map(m => m[1]);
  assert.ok(packed.length > 120); assert.deepEqual(packed.filter(f => !TOO_LARGE.includes(f) && !BY_TIER.includes(f) && !listed.has('/' + f)), []);
});
test('a kept page has every script and style it asks for, and each file exists', () => {
  assert.equal(listed.size, ASSETS.length, 'listed twice');
  for (const a of ASSETS) { const f = path.join(pages, a); assert.ok(fs.existsSync(f), a); if (!a.endsWith('.html')) continue; for (const m of fs.readFileSync(f, 'utf8').matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']\/?([^"':?#]+\.(?:js|css|svg))/g)) assert.ok(listed.has('/' + m[1]) || BY_TIER.includes(m[1]), a + ' needs ' + m[1]); }
});
test('pages the portal gives by plan, account pages and answers from the server are never kept', () => {
  const java = path.join(root, 'portal/src/main/java/com/example/remoteportal/web'), served = fs.readdirSync(java).flatMap(f => [...fs.readFileSync(path.join(java, f), 'utf8').matchAll(/@GetMapping\([^)]*\)/g)].flatMap(m => [...m[0].matchAll(/"(\/[a-z-]+\.html)"/g)].map(x => x[1]))).filter(p => p !== '/calculators.html');
  assert.ok(served.includes('/engineering-power.html') && served.includes('/installation-route.html'));
  for (const p of served) assert.ok(!listed.has(p), p);
  for (const p of ['/account.html', '/account-records.html', '/account-management.html', '/trade-credentials.html', '/project-calculations.html', '/chatgpt.html', '/device-security.html']) assert.ok(!listed.has(p), p); assert.ok(ASSETS.every(a => !a.startsWith('/api/')));
});
test('the start page, the dashboard and the older pages all switch it on', () => { for (const f of ['start.html', 'portal.html', 'field-suite.html', 'troubleshooting-kb.html']) assert.match(fs.readFileSync(path.join(pages, f), 'utf8'), /serviceWorker\.register\('\/field-tools-sw\.js'\)/, f); });
test('the Android app never keeps a website copy of the pages it packs', async () => {
  for (const f of ['start.html', 'portal.html', 'field-suite.html', 'troubleshooting-kb.html']) {
    const line = fs.readFileSync(path.join(pages, f), 'utf8').split('\n').find(l => l.startsWith("if('serviceWorker' in navigator")), run = userAgent => { const did = []; new Function('navigator', 'location', line)({ userAgent, serviceWorker: { register: u => { did.push(u); return Promise.resolve(); }, getRegistrations: () => Promise.resolve([{ unregister: () => did.push('removed') }]) } }, { protocol: 'https:', hostname: 'electricalworkbench.ca' }); return new Promise(ok => setTimeout(() => ok(did), 5)); };
    assert.deepEqual(await run('Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'), ['removed'], f);
    assert.deepEqual(await run('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'), ['/field-tools-sw.js'], f);
  }
});
