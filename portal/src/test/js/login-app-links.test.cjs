'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const repo = path.resolve(__dirname, '../../../..'), staticDir = path.join(repo, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(staticDir, f), 'utf8');
const packageId = fs.readFileSync(path.join(repo, 'scripts/publish-play-internal.py'), 'utf8').match(/^PACKAGE = "([^"]+)"/m)[1];
test('public app links use the actual Play publishing package and preserve Windows installer routes', () => {
  const play = 'https://play.google.com/store/apps/details?id=' + packageId;
  // Google Play answers "not found" to everyone except signed-in testers, so the only
  // store link sits beside the note that says so. The sign-in page leads to the tester form.
  assert.equal(read('downloads.html').split(play + '"').length, 2);
  assert.match(read('downloads.html'), /id="androidNote"[^>]*>[^<]*internal testing[^<]*<a id="androidSignUp" href="\/testers\.html#android">[^<]*<\/a>[^<]*not found/);
  assert.ok(!read('index.html').includes('play.google.com'));
  assert.match(read('index.html'), /<a href="\/testers\.html#android">/);
  assert.match(read('downloads.html'), /<a id="android" /);
  for (const f of ['index.html', 'downloads.html']) {
    const h = read(f);
    assert.match(h, /<a id="iphoneApp" href="\/testers\.html#iphone">/);
    assert.ok(!/href="https:\/\/apps\.apple\.com/.test(h), f);
    assert.match(h, /data-app-downloads hidden/);
  }
  assert.match(read('index.html'), /id="appDownloadsCompact"[^>]+hidden> · <a href="\/downloads\.html">Get apps<\/a>/);
  assert.match(read('index.html'), /@media\(max-width:820px\)\{\.apps\{display:none\}\.app-download-compact\{display:inline\}\}/);
  assert.match(read('downloads.html'), /href="\/api\/public\/releases\/windows\/download"/);
  assert.match(read('downloads.html'), /href="\/api\/public\/releases\/windows\/download\?arch=arm64"/);
});
test('scripts parse and installer/store links are hidden by default in embedded WebViews', () => {
  const cases = [
    ['Mozilla/5.0 (Linux; Android 15; wv) Chrome/140', 5, true],
    ['Mozilla/5.0 (Linux; Android 15) Chrome/140 ElectricalWorkbenchApp/Android', 5, true],
    ['Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148', 5, true],
    ['Mozilla/5.0 (Macintosh) AppleWebKit/605 Mobile/15E148', 5, true],
    ['Mozilla/5.0 (iPhone) AppleWebKit/605 Version/26 Mobile/15E148 Safari/604.1', 5, false],
    ['Mozilla/5.0 (Macintosh) AppleWebKit/605 Version/26 Safari/604.1', 5, false],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36', 0, false]
  ];
  for (const f of ['index.html', 'downloads.html']) {
    const h=read(f);
    for (const [, code] of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(code), f);
    const script = /\(\(\)=>\{const u=navigator\.userAgent[^\n]*/.exec(h)[0];
    for (const [userAgent, maxTouchPoints, hidden] of cases) {
      const boxes = [{ hidden: true }, { hidden: true }];
      vm.runInNewContext(script, { navigator:{ userAgent,maxTouchPoints }, document:{ querySelectorAll: () => boxes } });
      assert.ok(boxes.every(box => box.hidden === hidden), userAgent);
    }
  }
});
