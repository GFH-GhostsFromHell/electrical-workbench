'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { PAGES, render } = require('../../../../scripts/generate-public-tool-pages.cjs');
const root = path.join(__dirname, '../../../..'), stat = path.join(root, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const text = slug => { const p = PAGES.find(x => x.slug === slug); return p.ex.flat().join('\n'); };
const has = (slug, ...parts) => parts.forEach(p => assert.ok(text(slug).includes(p), slug + ' does not say ' + p));

test('the pages in the repository are the generated ones, and the server lists each', () => {
  const site = read('portal/src/main/java/com/example/remoteportal/service/PublicSite.java'), made = render(path.join(stat, 'tools'));
  for (const [f, html] of Object.entries(made)) assert.equal(fs.readFileSync(path.join(stat, 'tools', f), 'utf8'), html, f + ': run the generator');
  assert.deepEqual(fs.readdirSync(path.join(stat, 'tools')).filter(f => f.endsWith('.html')).sort(), Object.keys(made).sort());
  for (const p of PAGES) assert.ok(site.includes('"/tools/' + p.slug + '"'), p.slug);
  assert.equal((site.match(/"\/tools\/[a-z-]+"/g) || []).length, PAGES.length);
});
test('search engines get a unique title and description of a useful length, and links lead somewhere', () => {
  const titles = new Set(), descs = new Set(), slugs = new Set(PAGES.map(p => p.slug));
  for (const p of PAGES) {
    assert.ok(p.title.length <= 62, p.title); assert.ok(p.desc.length >= 100 && p.desc.length <= 170, p.slug + ' ' + p.desc.length);
    titles.add(p.title); descs.add(p.desc);
    p.more.forEach(s => assert.ok(slugs.has(s) && s !== p.slug, s));
    assert.ok(fs.existsSync(path.join(stat, p.tool.split(/[?#]/)[0])), p.tool); assert.ok(p.alt.length > 30);
    assert.ok(fs.statSync(path.join(stat, 'tools', p.img + '.webp')).size < 90000, p.img);
  }
  assert.equal(titles.size, PAGES.length); assert.equal(descs.size, PAGES.length);
});
test('every tool named is one that every plan can open, because the pages say it is free', () => {
  const free = read('portal/src/main/resources/static/field-tools-sw.js');
  for (const p of PAGES) assert.ok(free.includes("'" + p.tool.split(/[?#]/)[0] + "'"), p.tool);
});
test('the worked examples are right', () => {
  const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, a + ' is not ' + b), rad = Math.PI / 180, r3 = 1.732;
  near(1.625 / Math.sin(30 * rad), 3.25, 1e-9); near(1.625 * (1 / Math.sin(30 * rad) - 1 / Math.tan(30 * rad)), 0.435, 0.0006); near(0.435, 7 / 16, 1 / 32); has('conduit-bending-calculator', '3.25 in', '0.268', '0.435 in');
  near(r3 * 40 * 0.04 * 1.014, 2.81, 0.005); near(2.81 / 600 * 100, 0.47, 0.005); has('voltage-drop-calculator', '2.81 V', '0.47%');
  near(98.4 + 49.2, 147.6, 1e-9); near(344.1 - 147.6, 196.5, 1e-9); has('box-fill-calculator', '147.6 mL', '196.5 mL');
  near(3 * 11.6 + 15.7, 50.5, 1e-9); near(Math.PI * 26.2 ** 2 / 4, 539, 0.5); near(50.5 / 539 * 100, 9.37, 0.005); has('conduit-fill-calculator', '9.37%');
  assert.equal(8 * 53, 424); near(424 / 25.4, 16.69, 0.005); has('pull-box-sizing-calculator', '424 mm', '16.69 in');
  near(34 * 1.25, 42.5, 1e-9); near(34 * 1.75, 59.5, 1e-9); near(34 * 1.15, 39.1, 1e-9); has('motor-circuit-calculator', '42.5 A', '59.5 A', '39.1 A');
  near(75000 / (r3 * 600), 72.2, 0.05); near(75000 / (r3 * 208), 208.2, 0.05); near(208.2 / 0.03, 6940, 1); has('transformer-sizing-calculator', '72.2 A', '208.2 A', '6,940 A');
  assert.equal(24000 / 240, 100); has('service-size-calculator', '100 A'); assert.equal(32 * 240, 7680); assert.equal(32 * 1.25, 40); has('ev-charger-circuit-calculator', '7680 W', '40 A');
  assert.equal(450 + 63 + 75, 588); has('underground-cable-depth-calculator', '588 mm'); near(24.3 + 27.2 + 19.5, 71, 1e-9); has('one-line-diagram-tool', '71.0 A');
});
test('search engines get one address, a picture, where the page sits, and no link to follow into the sign-in', () => {
  const site = 'https://electricalworkbench.ca', made = render(path.join(stat, 'tools'));
  const data = html => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  const pages = { '/': fs.readFileSync(path.join(stat, 'index.html'), 'utf8'), '/tools': made['index.html'] };
  for (const p of PAGES) pages['/tools/' + p.slug] = made[p.slug + '.html'];
  for (const [at, html] of Object.entries(pages)) {
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)[1], site + at); assert.ok(html.includes('max-snippet:-1,max-image-preview:large'), at);
    const picture = html.match(/property="og:image" content="([^"]+)"/)[1]; assert.ok(picture.startsWith(site + '/tools/') && fs.existsSync(path.join(stat, picture.slice(site.length))), picture);
    if (at !== '/') { const steps = data(html).itemListElement; assert.equal(steps[steps.length - 1].item, site + at); assert.equal(steps[0].item, site + '/'); }
    // Google asks for ratings with an app listing. There are none, so none may be claimed.
    assert.ok(!/SoftwareApplication|WebApplication|aggregateRating/.test(html), at);
  }
  for (const p of PAGES) assert.match(made[p.slug + '.html'], /<a rel="nofollow" href="[^"]+">I have an account/);
  const home = pages['/'], linked = [...home.matchAll(/href="\/tools\/([a-z-]+)"/g)].map(m => m[1]);
  assert.equal(data(home)['@graph'][0].name, 'Electrical Workbench');
  assert.ok(linked.length >= 6 && linked.every(s => PAGES.some(p => p.slug === s)), linked.join());
  assert.ok(home.match(/<title>(.*?)<\/title>/)[1].length <= 60); const d = home.match(/name="description" content="([^"]+)"/)[1].length; assert.ok(d >= 100 && d <= 170, d);
});
