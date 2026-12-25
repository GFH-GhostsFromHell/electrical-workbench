'use strict';
// app-output.js only helps an app that packages it, so every app that needs it must list it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), pages = 'portal/src/main/resources/static/';

test('Android and JavaFX package and start the save and print file', () => {
  assert.match(read('android-client/app/build.gradle.kts'), /"app-output\.js"/);
  assert.match(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), /open\("app-output\.js"\)/);
  assert.match(read('desktop-client/pom.xml'), /<include>app-output\.js<\/include>/);
  assert.match(read('desktop-client/src/main/java/com/example/desktop/PackagedWorksheets.java'), /WorksheetOutput\.attach\(web, .*"app-output\.js"/);
});

test('the apps accept the same kinds of files as the page side', () => {
  const kinds = s => [...s.matchAll(/["'](\w+)["']/g)].map(m => m[1]).sort();
  const page = kinds(read(pages + 'app-output.js').match(/KINDS = \[(.*?)\]/)[1]);
  assert.deepEqual(kinds(read('desktop-client/src/main/java/com/example/desktop/WorksheetOutput.java').match(/KINDS = Set\.of\((.*?)\)/)[1]), page);
  assert.deepEqual(kinds(read('android-client/app/src/main/java/com/gfh/electricalworkbench/WorksheetFiles.kt').match(/in setOf\((.*?)\)/)[1]), page);
});

test('the website does not load it, and no worksheet prints through a second window', () => {
  for (const f of fs.readdirSync(path.join(root, pages)).filter(f => /\.(html|js)$/.test(f))) {
    const code = read(pages + f);
    if (f.endsWith('.html')) assert.ok(!/<script[^>]+app-output\.js/.test(code), f);
    assert.ok(!/window\.open\(\s*['"]{2}/.test(code), f + ' opens an empty window');
  }
});

test('the store editions may open exactly the reference sites the packaged worksheets link to', () => {
  const list = text => [...text.matchAll(/["']([a-z0-9.-]+)["']/g)].map(m => m[1]).sort();
  const page = list(read(pages + 'app-output.js').match(/SITES = \[(.*?)\]/)[1]);
  assert.deepEqual(list(read('android-client/app/src/main/java/com/gfh/electricalworkbench/WorksheetFiles.kt').match(/WORKSHEET_SITES = setOf\(([^)]*)\)/)[1]), page);
  // Only on the iPhone release branches until they are merged.
  const iphone = read('ios-client/ElectricalWorkbench/PortalBrowser.swift').includes('WorksheetFileSharing') && read('ios-client/ElectricalWorkbench/AppStorePolicy.swift').match(/referenceSites: Set<String> = \[([^\]]*)\]/);
  if (iphone !== false) assert.deepEqual(list(iphone[1]), page);
  const linked = new Set(), online = /^(chatgpt|news|support|cec-reference-status)\.html$/;
  for (const f of fs.readdirSync(path.join(root, pages)).filter(f => /\.(html|js)$/.test(f) && !online.test(f)))
    for (const m of read(pages + f).matchAll(/href\s*=\s*["'`]https?:\/\/([^/"'`]+)/g)) linked.add(m[1]);
  assert.deepEqual([...linked].sort(), page);
});

test('the Google Play edition tells the worksheets which pages it holds, and packages each one', () => {
  const activity = read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), gradle = read('android-client/app/build.gradle.kts');
  assert.match(activity, /if \(BuildConfig\.PLAY_DISTRIBUTION\) worksheetPagesScript\(\) \+ it else it/);
  const held = activity.match(/PLAY_LOCAL_WEB_PATHS = setOf\(([^)]+)\)/)[1].match(/[a-z0-9-]+\.html/g);
  for (const page of held) assert.ok(gradle.includes(`"${page}"`), page);
  // Every checklist step has to open in the edition that offers the checklists.
  for (const m of read(pages + 'field-workflow-engine.js').matchAll(/"\/([a-z0-9-]+\.html)/g)) assert.ok(held.includes(m[1]), m[1]);
});
