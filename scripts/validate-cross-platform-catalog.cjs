'use strict';
/**
 * Source-level catalog reachability, not an assertion of equivalent calculations,
 * offline execution, entitlements, or installed application behavior.
 * The release/ios-remaining-tools branch additionally checks App Store policy.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const exists = file => fs.existsSync(path.join(root, file));
const androidRoot = 'android-client/app/src/main/java/com/gfh/electricalworkbench/';
const iosRoot = 'ios-client/ElectricalWorkbench/';
const page = route => route.split(/[?#]/)[0];
const strings = source => new Set([...source.matchAll(/"([^"]+)"/g)].map(m => m[1]));
function block(source, start, end) {
  const i = source.indexOf(start);
  assert.ok(i >= 0, 'Missing source declaration: ' + start);
  const j = source.indexOf(end, i + start.length);
  assert.ok(j >= 0, 'Incomplete source declaration: ' + start);
  return source.slice(i + start.length, j);
}
function exactOrException(tool, actual, exceptions, platform) {
  assert.equal(actual, exceptions[tool.id] ?? tool.path,
    platform + ': ' + tool.id + ' selected a different route');
  return actual;
}
function validate({iosOnly = false, requireStore = false} = {}) {
  const catalog = JSON.parse(read('portal/src/main/resources/static/tool-directory.json'));
  assert.ok(catalog.length > 0, 'Empty catalog');
  assert.equal(new Set(catalog.map(t => t.id)).size, catalog.length, 'Duplicate canonical tool IDs');
  const total = catalog.length;
  if (!iosOnly) {
    const finder = read(androidRoot + 'MobileToolFinder.kt');
    const activity = read(androidRoot + 'MobileWorkbenchActivity.kt');
    const gradle = read('android-client/app/build.gradle.kts');
    const aliases = new Map([...block(finder, 'val aliases=mapOf(', ')').matchAll(/"([^"]+)"\s*to\s*"([^"]+)"/g)].map(m => [m[1], m[2]]));
    const native = new Map([...finder.matchAll(/MobileTask\("([^"]+)",\s*"[^"]*",\s*"[^"]*",\s*"[^"]*",\s*"[^"]*",\s*"([^"]+)"/g)].map(m => [m[1], m[2]]));
    assert.ok(native.size >= 20 && aliases.size >= 10, 'Android task declaration parsing changed');
    const bundled = strings(block(activity, 'PLAY_LOCAL_WEB_PATHS = setOf(', ')'));
    const projects = strings(block(activity, 'PLAY_PROJECT_ROUTES = setOf(', ')'));
    const assets = strings(block(gradle, 'val offlineBenderAssets', 'into(layout.buildDirectory'));
    const planner = block(read(androidRoot + 'ConduitPlannerWebPolicy.kt'), 'PLAY_CONDUIT_ROUTE_PATH = "', '"');
    const exceptions = {
      'calc-voltage': 'native:circuit', 'calc-transformer': 'native:transformer',
      relay: 'native:relay', power: 'native:power', fault: 'native:fault',
      takeoff: 'native:blueprint', commission: 'native:commission',
      nameplates: 'native:nameplate', projects: 'native:projects'
    };
    let local = 0, adapted = 0, online = 0;
    for (const tool of catalog) {
      const destination = exactOrException(tool, native.get(aliases.get(tool.id) || tool.id) || tool.path, exceptions, 'Android');
      if (destination.startsWith('native:')) {
        assert.ok(finder.includes('"' + destination + '"->'), 'Missing native handler: ' + destination);
        adapted++;
      } else if (destination === planner || destination === '/news.html') {
        online++;
      } else {
        assert.ok(bundled.has(page(destination)), 'Play route missing: ' + destination);
        assert.ok(assets.has(page(destination).slice(1)), 'Android asset missing: ' + destination);
        assert.ok(page(destination) !== '/field-suite.html' || projects.has(destination), 'Unreviewed Play project route: ' + destination);
        local++;
      }
    }
    console.log('Android: ' + total + '/' + total + ' catalog routes (' + local + ' packaged, ' + adapted + ' native adapters, ' + online + ' online/special).');
    const policy = read('windows-client-preview/PreviewPolicy.cs');
    const windows = new Map([...policy.matchAll(/new Tool\("([^"]+)", "[^"]+", "[^"]*", "([^"]+)", "[^"]+"(?:, "([^"]*)")?(?:, "([^"]*)")?\)/g)].map(m => [m[1], '/' + m[2] + (m[3] || '') + (m[4] || '')]));
    for (const tool of catalog) exactOrException(tool, windows.get(tool.id), {}, 'Windows');
    console.log('Windows: ' + total + '/' + total + ' exact catalog routes.');
  }
  const finder = read(iosRoot + 'WorkbenchTools.swift');
  const aliases = new Map([...block(finder, 'let aliases = [', ']').matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g)].map(m => [m[1], m[2]]));
  const entries = new Map([...finder.matchAll(/\.init\(id: "([^"]+)"[^\n]+path: ("[^"]+"|nil)\)/g)].map(m => [m[1], m[2] === 'nil' ? 'native:' + m[1] : m[2].slice(1, -1)]));
  assert.ok(entries.size >= 20 && aliases.size >= 10, 'iOS task declaration parsing changed');
  const exceptions = {
    'bender-calibrate': 'native:bender-calibrate',
    'calc-voltage': 'native:conductor-drop', relay: 'native:relay',
    fault: 'native:fault', commission: 'native:jobsite', nameplates: 'native:jobsite',
    projects: '/account-records.html'
  };
  const storeFile = iosRoot + 'AppStorePolicy.swift';
  if (requireStore) assert.ok(exists(storeFile), 'Expected App Store release policy');
  // The App Store edition keeps a native stand-down timer, not a second web timer.
  if (exists(storeFile)) exceptions['lightning-tracker'] = '/lightning.html?timer=app';
  let store = null, bundled, allowedProjects, power, nativeIDs, resources, worksheetRoute;
  if (exists(storeFile)) {
    store = read(storeFile);
    bundled = strings(block(store, 'bundledPaths: Set<String> = [', ']'));
    allowedProjects = strings(block(store, 'projectRoutes: Set<String> = [', ']'));
    power = block(store, 'static let powerPath = "', '"');
    nativeIDs = strings(block(finder, 'let nativeIDs: Set<String> = [', ']'));
    resources = read('ios-client/project.yml');
    const pattern = store.match(/private static let route = ("[^"\n]+")/);
    assert.ok(pattern, 'Missing App Store worksheet route pattern');
    worksheetRoute = new RegExp(JSON.parse(pattern[1]));
  }
  // Left out of the App Store edition on purpose. Find a Part opens www.google.com and chatgpt.com, which the owner has not approved for this app. The app hides tools that are not on its list.
  const notInStore = new Set(['part-finder']);
  let iosCount = 0, leftOut = 0;
  for (const tool of catalog) {
    const id = aliases.get(tool.id) || tool.id;
    const destination = exactOrException(tool, entries.get(id) || tool.path, exceptions, 'iOS');
    if (destination.startsWith('native:') || destination === '/account-records.html') {
      assert.ok(finder.includes('case "' + id + '":'), 'Missing iOS native handler: ' + id);
    }
    if (store && notInStore.has(tool.id)) { assert.ok(!bundled.has(tool.path) && !nativeIDs.has(id), 'Left out of the App Store edition but listed: ' + tool.id); leftOut++; continue; }
    if (store) {
      if (destination.startsWith('native:') || destination === '/account-records.html') {
        assert.ok(nativeIDs.has(id), 'Native tool is hidden by App Store policy: ' + id);
      } else if (destination !== power) {
        // Native IDs such as bender and pull-box can still open a bundled WebView.
        // Check their assets too; only true native adapters skip the resource check.
        assert.ok(worksheetRoute.test(destination), 'iOS route syntax rejected: ' + destination);
        assert.ok(bundled.has(page(destination)), 'App Store worksheet missing: ' + destination);
        assert.ok(resources.includes('GeneratedWorksheets' + page(destination)), 'iOS bundle resource missing: ' + destination);
        assert.ok(page(destination) !== '/field-suite.html' || allowedProjects.has(destination) || nativeIDs.has(id), 'Unreviewed iOS project route: ' + destination);
      }
    }
    iosCount++;
  }
  console.log('iOS: ' + iosCount + '/' + total + ' routes' + (store ? ' checked against App Store route and resource policy' + (leftOut ? ', ' + leftOut + ' left out on purpose.' : '.') : ' mapped (main/development; App Store release branch must be checked separately).'));
}
module.exports = {validate};
if (require.main === module) validate({iosOnly: process.argv.includes('--ios-only'), requireStore: process.argv.includes('--require-store')});
