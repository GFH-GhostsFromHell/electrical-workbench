'use strict';
/* A script that opens another packed page must use an address the iPhone app's link rules accept. Otherwise the tap does nothing. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), policy = fs.readFileSync(path.join(root, 'ios-client/ElectricalWorkbench/AppStorePolicy.swift'), 'utf8');
const rule = policy.match(/static let route = "(.+)"/), packed = new Set(JSON.parse(fs.readFileSync(path.join(root, 'docs/ios-packed-files.json'), 'utf8')).files);
test('every page a packed script opens is an address the iPhone app accepts', { skip: !rule && 'this branch does not hold the App Store link rules' }, () => {
  const route = new RegExp(rule[1].replace(/\\\\/g, '\\')), seen = [];
  for (const f of packed) { if (!/\.(js|html)$/.test(f) || !fs.existsSync(path.join(dir, f))) continue; for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/location(?:\.href)?\s*=\s*['"](\/[a-z0-9-]+\.html[^'"$]*)['"]\s*;/g)) if (packed.has(m[1].slice(1).split(/[?#]/)[0])) seen.push([f, m[1]]); }
  assert.ok(seen.some(([, a]) => a.includes('?from=')), 'the check still finds the links it was written for'); assert.deepEqual(seen.filter(([, a]) => !route.test(a)), []);
});
