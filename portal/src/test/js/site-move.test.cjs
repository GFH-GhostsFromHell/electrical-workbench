'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const move = require('../../main/resources/static/site-move.js');
const root = path.join(__dirname, '../../../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
function store(start = {}, room = Infinity) { const m = new Map(Object.entries(start)); return { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.has(k) ? m.get(k) : null, setItem(k, v) { if (v.length > room) throw Error('full'); m.set(k, v); }, all: () => Object.fromEntries(m) }; }
const J = JSON.stringify;

test('collects this app\'s work, not other keys or one-time hand-offs', () => {
  const got = move.collect(store({ 'ewb.oneLine.v1': '1', 'ew.fieldSuite.projects.v1': '2', electricalWorkbenchPracticeDrafts: '3', 'ewb.oneLine.add.v1': 'x', 'ewb.panel.clip.v1': 'x', 'ewb.planTakeoff.handoff': 'x', 'ewb.assist.request': 'x', [move.DONE]: 'x', other: 'x' }));
  assert.deepEqual(Object.keys(got).sort(), ['electricalWorkbenchPracticeDrafts', 'ew.fieldSuite.projects.v1', 'ewb.oneLine.v1']);
});
test('adds what is missing and keeps what is already at the new address', () => {
  const s = store({ 'ewb.units.v1': 'new' });
  assert.deepEqual(move.merge(s, { 'ewb.units.v1': 'old', 'ewb.strutRack.project.v1': 'rack', evil: 'x' }), { added: 1, joined: 0, kept: 1, failed: 0 });
  assert.deepEqual(s.all(), { 'ewb.units.v1': 'new', 'ewb.strutRack.project.v1': 'rack' });
});
test('one-line drawings from both addresses are kept, and the newer copy of the same drawing wins', () => {
  const s = store({ 'ewb.oneLine.v1': J({ current: 'b', drawings: { b: { id: 'b', v: 2 } } }) });
  move.merge(s, { 'ewb.oneLine.v1': J({ current: 'a', drawings: { a: { id: 'a' }, b: { id: 'b', v: 1 } } }) });
  assert.deepEqual(JSON.parse(s.all()['ewb.oneLine.v1']), { current: 'b', drawings: { b: { id: 'b', v: 2 }, a: { id: 'a' } } });
});
test('saved lists are joined by record, and running it twice changes nothing', () => {
  const s = store({ 'ew.fieldSuite.projects.v1': J([{ _syncId: '1', n: 'new' }]) }), old = { 'ew.fieldSuite.projects.v1': J([{ _syncId: '1', n: 'old' }, { _syncId: '2' }, { n: 'no id' }]) };
  move.merge(s, old); const once = J(s.all());
  assert.deepEqual(JSON.parse(s.all()['ew.fieldSuite.projects.v1']), [{ _syncId: '1', n: 'new' }, { _syncId: '2' }, { n: 'no id' }]);
  assert.equal(move.merge(s, old).joined, 0); assert.equal(J(s.all()), once);
});
test('a sync marker is never written without its records, or the server would see a deletion', () => {
  const s = store({}, 10);
  const r = move.merge(s, { 'ewb.sync.v1.projects': '{}', 'ew.fieldSuite.projects.v1': J([{ _syncId: '1', long: 'too long' }]) });
  assert.equal(r.failed, 2); assert.deepEqual(s.all(), {});
});
test('unreadable or unexpected input changes nothing', () => { const s = store({ 'ewb.oneLine.v1': '{broken' }); for (const bad of [null, [], 'x', { 'ewb.oneLine.v1': J({ drawings: {} }), 'ewb.a.v1': 5 }]) move.merge(s, bad); assert.deepEqual(s.all(), { 'ewb.oneLine.v1': '{broken' }); });
test('every app and the server name the same two addresses', () => {
  const files = ['portal/src/main/java/com/example/remoteportal/service/ProductionOrigins.java', 'android-client/app/build.gradle.kts', 'ios-client/ElectricalWorkbench/PortalBrowser.swift', 'windows-client-preview/OnlinePolicy.cs'];
  for (const f of files) for (const address of [move.NEW, move.OLD]) assert.ok(read(f).includes(new URL(address).host), f + ' does not name ' + address);
  for (const f of ['android-client/app/build.gradle.kts', 'ios-client/project.yml', 'windows-client-preview/Workbench.WindowsPreview.csproj']) assert.ok(read(f).includes('site-move.js'), f + ' does not package site-move.js');
  // One place per app: no other source file may spell out a production address.
  const allowed = new Set(files.concat('windows-client-preview/SmokeTests/OnlineTests.cs')), stray = [];
  // Search engines need the full address in the head of a public page. Those tags may hold it, only the server's own, and nothing else on the page may.
  const publicPage = /\/static\/(index|tools\/[a-z-]+)\.html$/, searchTags = /<link rel="canonical"[^>]*>|<meta property="og:(?:url|image)"[^>]*>|<script type="application\/ld\+json">.*?<\/script>/g;
  const outsideSearchTags = p => !publicPage.test(p) ? read(p) : read(p).replace(searchTags, tag => { for (const [host] of tag.matchAll(/https:\/\/[^/"]+/g)) assert.ok([move.NEW, 'https://schema.org'].includes(host), p + ' tells search engines ' + host); return ''; });
  const walk = d => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) { if (!/\/(build|bin|obj|test|\.gradle)$/.test(p)) walk(p); } else if (/\.(java|kt|swift|cs|js|html)$/.test(p) && !allowed.has(p) && !p.endsWith('/site-move.js') && /https:\/\/(www\.)?(electricalworkbench\.ca|remote-javafx-portal\.onrender\.com)/.test(outsideSearchTags(p))) stray.push(p); } };
  ['portal/src/main', 'android-client/app/src/main', 'ios-client/ElectricalWorkbench', 'windows-client-preview'].forEach(walk);
  assert.deepEqual(stray, []);
});
test('each app gives a slow device a second, longer try before a page can open', () => {
  for (const [f, tries] of [['windows-client-preview/SiteMove.cs', /First = TimeSpan\.FromSeconds\((\d+)\), Second = TimeSpan\.FromSeconds\((\d+)\)/], ['android-client/app/src/main/java/com/gfh/electricalworkbench/SiteMove.kt', /WAITS_MS = listOf\((\d+)_000L, (\d+)_000L\)/], ['ios-client/ElectricalWorkbench/SiteMove.swift', /waits: \[UInt64\] = \[(\d+), (\d+)\]/]]) {
    const [, first, second] = tries.exec(read(f)) || []; assert.ok(Number(first) >= 6 && Number(second) >= 2 * Number(first), f + ': ' + first + ' s, then ' + second + ' s');
  }
});
