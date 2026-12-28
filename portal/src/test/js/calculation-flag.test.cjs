'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), page = f => fs.readFileSync(path.join(dir, f), 'utf8');
const F = require(path.join(dir, 'calculation-flag.js')), D = require(path.join(dir, 'account-management.js'));
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const T = (id, more = {}) => F.ticket({ id, source: 'USER', platform: 'web', toolName: 'Motor', route: '/calculators.html', reason: 'Too small', inputs: [{ label: 'Current (A)', value: 25 }], results: ['Ampacity 3.1 A'], ...more });

test('failed arithmetic and impossible negatives are explained; ordinary results are left alone', () => {
  for (const bad of ['Voltage drop = NaN V', 'Fault current: Infinity A', 'Required ampacity: undefined', 'Size [object Object]', 'Primary FLA = -12.5 A', 'Demand load: −400 VA']) assert.equal(F.problems([bad]).length, 1, bad);
  for (const good of ['Voltage drop = 2.1 V', 'Range 10-20 A', 'Spare capacity: -12 A', 'Margin = -4 A', 'Difference: -3 V', 'Ambient: -10 °C', 'Reactive power: -40 kW', '- 40 A breaker', 'Nanaimo service']) assert.deepEqual(F.problems([good]), [], good);
  assert.match(F.problems(['Voltage drop = NaN V'])[0], /“Voltage drop = NaN V” contains “NaN”/);
});
test('a ticket needs reasoning, from the person or from AI Assist, and is cut to what the server takes', () => {
  assert.equal(F.ready(T('a', { reason: '  ' })), false); assert.equal(F.ready(T('a', { reason: '', findings: ['NaN'] })), true);
  const t = T('a', { reason: 'x'.repeat(3000), findings: Array(20).fill('y'.repeat(5000)), results: Array(90).fill('z'.repeat(400)), inputs: Array(100).fill({ label: 'l'.repeat(300), value: 'v'.repeat(300) }) });
  assert.deepEqual([t.reason.length, t.findings.length, t.findings[0].length, t.results.length, t.results[0].length, t.inputs.length, t.inputs[0].label.length, t.inputs[0].value.length], [2000, 12, 4000, 60, 300, 80, 160, 200]);
  const java = read('portal/src/main/java/com/example/remoteportal/web/CalculationTicketResource.java'); for (const s of ['t.reason(), 2000', 't.expected(), 500', 't.findings(), 12, 4000', 't.results(), 60, 300', 't.inputs(), 80', 'i.label(), 160', 'i.value(), 200']) assert.ok(java.includes(s), s);
  assert.match(F.words(T('a')), /Why it looks wrong: Too small[\s\S]*Current \(A\): 25[\s\S]*Ampacity 3\.1 A/);
});
test('unsent tickets wait, are not doubled, and are never dropped to make room', () => {
  const s = memory(); assert.equal(F.hold(s, T('1')), true); F.hold(s, T('1')); assert.equal(F.waiting(s).length, 1);
  for (let i = 2; i <= 20; i++) assert.equal(F.hold(s, T(String(i))), true); assert.equal(F.hold(s, T('21')), false); assert.equal(F.waiting(s).length, 20); assert.equal(F.waiting(s)[0].id, '1');
  F.drop(s, '1'); assert.equal(F.waiting(s).length, 19); s.setItem(F.KEY, '{broken'); assert.deepEqual(F.waiting(s), []);
  assert.equal(F.hold({ getItem: () => null, setItem() { throw Error('full'); } }, T('1')), false);
});
test('only a stored ticket counts as sent', async () => {
  const reply = (status, body, type = 'basic') => async () => ({ status, ok: status >= 200 && status < 300, type, json: async () => body });
  assert.deepEqual(await F.send(T('1'), reply(200, { saved: true, reference: 'CT-7' })), { state: 'sent', reference: 'CT-7' });
  assert.equal((await F.send(T('1'), reply(200, {}))).state, 'later'); assert.equal((await F.send(T('1'), reply(400))).state, 'refused');
  for (const r of [reply(401), reply(403), reply(429), reply(503), reply(0, null, 'opaqueredirect'), async () => { throw Error('offline'); }]) assert.equal((await F.send(T('1'), r)).state, 'later');
});
/* Pages in the catalogue where there is no calculated result to question. */
const WITHOUT = { 'calculation-report.html': 'it only gathers saved work', 'lightning.html': 'a live map and timer', 'equipment-checks.html': 'an inspection checklist', 'news.html': 'nothing calculated', 'part-finder.html': 'it identifies a part and calculates nothing', 'troubleshooting-kb.html': 'reading only' };
test('every calculation module can report a result, and each app carries the file', () => {
  for (const f of new Set(JSON.parse(page('tool-directory.json')).map(t => t.path.split(/[?#]/)[0].slice(1)))) {
    if (!fs.existsSync(path.join(dir, f))) continue; const has = /src="\/ai-assist\.js"|src="\/calculation-flag\.js"|support\.html\?calculation=/.test(page(f));
    assert.equal(has, !WITHOUT[f], f + (WITHOUT[f] ? ' is on the list of pages without it' : ' needs AI Assist or <script src="/calculation-flag.js" defer></script>'));
  }
  for (const f of ['engineering/engineering-power.html', 'enterprise/enterprise-system-designer.html', 'enterprise/installation-route.html']) assert.ok(read('portal/src/main/resources/' + f).includes('/calculation-flag.js'), f);
  for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'ios-client/project.yml', 'portal/src/main/resources/static/field-tools-sw.js']) assert.ok(read(f).includes('calculation-flag.js'), f);
});
test('every native calculator on Android and iPhone can report a result', () => {
  const android = 'android-client/app/src/main/java/com/gfh/electricalworkbench/', ios = 'ios-client/ElectricalWorkbench/';
  for (const [f, n] of [['IndustrialFieldActivity', 1], ['TransformerSizingActivity', 1], ['CircuitSizingActivity', 1], ['FieldSizingActivity', 2], ['ConduitFabricationMobile', 1], ['MoreWorkspaces', 4], ['SafetyWorkspace', 2]]) assert.equal(read(android + f + '.kt').split('FlagResult("').length - 1, n, f);
  for (const [f, n] of [['IndustrialFieldView', 1], ['OfflinePowerCalculatorsView', 1], ['UnifiedCircuitSizingView', 1], ['PullBoxSizingView', 1], ['FabricationView', 1], ['QuickBender', 1], ['NativeWorkspacesView', 2], ['NativeSafetyWorkspaceView', 1]]) assert.equal(read(ios + f + '.swift').split('FlagResultButton(').length - 1, n, f);
  assert.ok(read('windows-client-preview/OnlinePolicy.cs').includes('"/api/profile/calculation-tickets"'));
});
test('pages that hold personal, customer or safety records send no inputs or results', () => {
  for (const f of ['field-suite.html', 'health-safety.html', 'worker-timesheets.html']) assert.match(page(f), /src="\/calculation-flag\.js" data-context="none"/, f);
});
test('the administrator list separates open and closed tickets', () => {
  const rows = Object.keys(D.TICKET_STATUS).map(status => ({ status })); assert.deepEqual(D.tickets(rows, 'open').map(t => t.status), ['NEW', 'REVIEWING', 'CONFIRMED']); assert.deepEqual(D.tickets(rows, 'closed').map(t => t.status), ['FIXED', 'NOT_A_DEFECT']); assert.equal(D.tickets(rows, '').length, 5);
  for (const s of Object.keys(D.TICKET_STATUS)) assert.ok(read('portal/src/main/java/com/example/remoteportal/web/CalculationTicketResource.java').includes('"' + s + '"'), s);
});
