/* Opens the packed lightning page from a file in WebKit with the real map services, and says what loaded.
   A service outage is not a fault in the app, so the build does not depend on this. */
'use strict';
const path = require('node:path'), { pathToFileURL } = require('node:url'), pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
  const b = await pw.webkit.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), seen = {}, notes = new Set(), at = pathToFileURL(path.join(__dirname, '../ios-client/GeneratedWorksheets/lightning.html')).href;
  try {
    p.on('response', r => { const u = new URL(r.url()); if (/^https/.test(u.protocol)) { const k = u.host + ' ' + r.status() + ' allow-origin=' + (r.headers()['access-control-allow-origin'] || 'none'); seen[k] = (seen[k] || 0) + 1; } });
    p.on('requestfailed', r => /^https/.test(r.url()) && notes.add(new URL(r.url()).host + ' failed: ' + r.failure().errorText)); p.on('console', m => m.type() === 'error' && notes.add(m.text().slice(0, 200)));
    await p.goto(at); await p.evaluate(() => localStorage.setItem('ewb.lightning.site.v1', '{"lat":43.65,"lon":-79.38,"name":"Toronto","radius":30}')); await p.goto(at + '?timer=app'); await p.reload(); await p.waitForTimeout(25000);
    const towns = await p.evaluate(async () => { try { return (await fetch('https://geolocator.api.geo.ca/?lang=en&keys=geonames&q=Barrie*', { credentials: 'omit' })).status; } catch (e) { return String(e); } });
    console.log(seen, [...notes], 'place search:', towns); console.log(await p.innerText('body')); if (towns !== 200 || !Object.keys(seen).some(k => k.startsWith('geo.weather.gc.ca 200'))) process.exitCode = 1;
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
