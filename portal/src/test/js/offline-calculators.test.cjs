'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test'), vm = require('node:vm');
const file = path.join(__dirname, '../../main/resources/static/offline-calculators.js'), offline = require(file);
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/calculator-parity.json'), 'utf8'));

test('offline answers equal the recorded server answers', () => {
  let answers = 0, refusals = 0;
  for (const c of cases) {
    const label = c.route + ' ' + JSON.stringify(c.request); let answer, error;
    try { answer = JSON.parse(JSON.stringify(offline.calculate(c.route, c.request))); } catch (e) { error = e.message; }
    if (c.error !== undefined) { assert.equal(error, c.error, label); refusals++; } else { assert.equal(error, undefined, label); assert.deepEqual(answer, c.answer, label); answers++; }
  }
  assert.ok(answers > 600 && refusals > 100, answers + ' answers, ' + refusals + ' refusals');
  assert.deepEqual([...new Set(cases.map(c => c.route))].sort(), [...offline.routes].sort());
});

function browser(address, agent, network) {
  const url = new URL(address), calls = [], context = { location: url, navigator: { userAgent: agent }, Response, fetch: (u, o) => { calls.push(u); return network(u, o); } };
  context.globalThis = context; vm.createContext(context); vm.runInContext(fs.readFileSync(file, 'utf8'), context); return { fetch: context.fetch, calls };
}
const post = body => ({ method: 'POST', body: JSON.stringify(body) }), motor = { flc: 20 };
test('apps never ask the server for a calculation', async () => {
  for (const [address, agent] of [['file:///app/calculators.html', ''], ['https://u-1.appassets.androidplatform.net/calculators.html', ''], ['https://ewb-preview.invalid/calculators.html', ''], ['https://portal.example/calculators.html', 'x ElectricalWorkbenchApp/1']]) {
    const b = browser(address, agent, () => Promise.reject(new TypeError('offline')));
    const r = await b.fetch('/api/calculators/motor', post(motor)); assert.equal(r.status, 200); assert.equal((await r.json()).requiredConductorAmpacityA, 25);
    const refused = await b.fetch('/api/calculators/motor', post({ flc: 0 })); assert.equal(refused.status, 400); assert.match(await refused.text(), /Motor FLC must be/);
    assert.deepEqual(b.calls, []);
  }
});
test('the website keeps the server answer and works offline only when it cannot be reached', async () => {
  const up = browser('https://portal.example/calculators.html', 'Safari', async () => new Response('no', { status: 401 }));
  assert.equal((await up.fetch('/api/calculators/motor', post(motor))).status, 401);
  const down = browser('https://portal.example/calculators.html', 'Safari', () => Promise.reject(new TypeError('Failed to fetch')));
  assert.equal((await down.fetch('/api/calculators/motor', post(motor))).status, 200);
  await assert.rejects(down.fetch('/api/sync/projects', { method: 'GET' }));
});
test('look-alike addresses are not treated as an app', async () => {
  const b = browser('https://evilappassets.androidplatform.net.example/x', 'Safari', async () => new Response('server'));
  assert.equal(await (await b.fetch('/api/calculators/motor', post(motor))).text(), 'server');
});
test('a missing connection does not send people away from the CEC calculators', () => {
  const page = fs.readFileSync(path.join(__dirname, '../../main/resources/static/calculators.html'), 'utf8');
  assert.doesNotMatch(page, /api\/profile'\)\.catch\(\(\)=>location/);
  assert.ok(page.indexOf('/offline-calculators.js') < page.indexOf('async function api('));
});


test('welder worksheet never rounds a sub-15 A maximum up to 15 A', () => {
  for (const [type, rated, at] of [['TRANSFORMER_ARC', 7.49, 7.5], ['RESISTANCE', 4.99, 5]]) {
    for (const selectedConductorAmpacity of [0, 35]) {
      const calc = a => offline.calculate('welder-worksheet', { kva: a * 600 / 1000, voltage: 600, dutyFactor: .55, type, selectedConductorAmpacity });
      const low = calc(rated);
      assert.equal(low.subrule1CommonA, null);
      assert.equal(low.startingOutcomeA, null);
      assert.equal(low.nuisanceTripMaximumA, null);
      assert.equal(calc(at).startingOutcomeA, 15);
    }
  }
  assert.equal(offline.calculate('welder-worksheet', { kva: 30, voltage: 600, dutyFactor: .55, type: 'TRANSFORMER_ARC', selectedConductorAmpacity: 35 }).startingOutcomeA, 70);
  assert.equal(offline.calculate('welder-worksheet', { ratedPrimaryCurrentA: 5, dutyFactor: .75, type: 'MOTOR_GENERATOR' }).startingOutcomeA, undefined);
});

test('a welder limit is never rounded up, on every welder path', () => {
  for (const [ratedInputA, ocpdFactor, want] of [[5, 2, null], [7.49, 2, null], [7.5, 2, 15], [36, 2, 70], [40, 2, 80], [4.99, 3, null], [5, 3, 15], [37, 3, 110]]) {
    assert.equal(offline.calculate('welder', { ratedInputA, ocpdFactor }).singleWelderOcpdStandardA, want, ratedInputA + ' A × ' + ocpdFactor);
  }
  for (let k = 1; k <= 2000; k++) for (const ocpdFactor of [2, 3]) {
    const a = k / 10, size = offline.calculate('welder', { ratedInputA: a, ocpdFactor }).singleWelderOcpdStandardA;
    assert.ok(size === null ? a * ocpdFactor < 15 : size <= a * ocpdFactor, a + ' A × ' + ocpdFactor + ' gave ' + size);
  }
  assert.throws(() => offline.calculate('welder', { ratedInputA: 10, ocpdFactor: 0 }), /positive and finite/);
  assert.throws(() => offline.calculate('welder', { ratedInputA: 100000, ocpdFactor: 3 }), /exceeds available/);
});

test('a small welder page says what is true and never shows the word null', () => {
  const { value } = require('../../main/resources/static/calculation-results.js'), root = path.join(__dirname, '../../../..');
  for (const key of ['startingOutcomeA', 'subrule1CommonA', 'singleWelderOcpdStandardA']) assert.equal(value(null, key), 'None listed');
  assert.equal(value(null, 'nuisanceTripMaximumA'), '—'); assert.equal(value(15, 'startingOutcomeA'), '15'); assert.equal(value(0, 'subrule2CommonA'), '0');
  for (const file of ['portal/src/main/resources/static/calculation-status.js', 'android-client/app/src/main/java/com/gfh/electricalworkbench/CheckStatus.kt', 'ios-client/ElectricalWorkbench/CheckStatus.swift']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8'); assert.doesNotMatch(text, /15 A shown is over/, file); assert.match(text, /The device list starts at 15 A, so under 7\.5 A input for arc/, file);
  }
});
