'use strict';
/* Tells Bing, Yandex, Seznam, Naver and the other IndexNow members that the public pages changed. Google does not take part:
   it reads /sitemap.xml. Usage: node scripts/submit-indexnow.cjs https://electricalworkbench.ca  (needs the site to be live) */
const KEY = 'fbb3bdf0a578e932fd3f2475a05a8cbb';
(async () => {
  const site = new URL(process.argv[2] || '').origin, get = async p => { const r = await fetch(site + p, { redirect: 'manual' }); if (r.status !== 200) throw Error(p + ' answered ' + r.status); return r.text(); };
  if ((await get('/' + KEY + '.txt')).trim() !== KEY) throw Error('The key file does not hold the key.');
  const urlList = [...(await get('/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  if (!urlList.length || urlList.some(u => new URL(u).origin !== site)) throw Error('The sitemap is empty or names another site.');
  const reply = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: new URL(site).host, key: KEY, keyLocation: site + '/' + KEY + '.txt', urlList }) });
  console.log('IndexNow answered ' + reply.status + ' for ' + urlList.length + ' pages.');
  if (![200, 202].includes(reply.status)) process.exit(1);
})().catch(e => { console.error(e.message); process.exit(1); });
