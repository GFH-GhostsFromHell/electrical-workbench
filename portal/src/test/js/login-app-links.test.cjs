'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), read = f => fs.readFileSync(path.join(S, f), 'utf8');
test('the sign-in and downloads pages offer each app, and never a dead App Store link', () => {
  for (const f of ['index.html', 'downloads.html']) { const h = read(f); assert.equal(h.split('https://play.google.com/store/apps/details?id=com.gfh.electricalworkbench"').length, 2, f); assert.match(h, /id="iphoneApp" class="soon"/); assert.ok(!/href="https:\/\/apps\.apple\.com/.test(h), f); }
  assert.match(read('index.html'), /href="\/downloads\.html"><svg/); assert.match(read('downloads.html'), /releases\/windows\/download/);
});
test('the scripts on both pages parse, and hide the links inside the apps', () => {
  const vm = require('node:vm');
  for (const f of ['index.html', 'downloads.html']) for (const [, code] of read(f).matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(code), f);
  const hide = /\(\(\)=>\{const u=navigator\.userAgent[^\n]*/.exec(read('index.html'))[0];
  for (const [userAgent, hidden] of [['Mozilla/5.0 (Linux; Android 15; wv) Chrome/140', true], ['Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148', true], ['Mozilla/5.0 (iPhone) AppleWebKit/605 Version/26 Mobile/15E148 Safari/604.1', false], ['Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36', false]]) { const box = { hidden: false }; vm.runInNewContext(hide, { navigator: { userAgent }, document: { getElementById: () => box } }); assert.equal(box.hidden, hidden, userAgent); }
});
