'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), page = f => fs.readFileSync(path.join(dir, f), 'utf8');
const W = require(path.join(dir, 'ai-assist-workflows.js')), E = require(path.join(dir, 'ai-assist-engine.js')), calc = require(path.join(dir, 'offline-calculators.js')).calculate, directory = JSON.parse(page('tool-directory.json'));
const NOW = 1_000_000, motorBody = { flc: 34, conductorFactor: 1.25, overloadFactor: 1.25, ocpdFactor: 1.75, disconnectFactor: 1.15, ocpdDeviceType: 'TIME_DELAY_FUSE', motorFailsToStart: false };
const motor = (body = motorBody) => W.read('calc-motors', { data: calc('motor', body), input: body, value: id => ({ ac_hp: '20' })[id] });
const xfmr = { data: { calculator: 'GUIDED_TRANSFORMER', primaryCurrentA: '72.17', secondaryCurrentA: '208.18', requiredPrimaryAmpacityA: '90.21', requiredSecondaryAmpacityA: '260.22', primaryOcpdCalculatedA: '90.21', secondaryOcpdCalculatedA: '260.22', primaryOcpdNotAboveA: 90, secondaryOcpdNotAboveA: 250 }, input: { kva: 75, primaryVoltage: 600, secondaryVoltage: 208, phases: 3 } };
const circuit = { loadA: 40, voltageV: 600, phases: 3, lengthM: 30, designA: 50, wireAmpacityA: 65, tableAmpacityA: 65, circuitOcpdA: 50, dropPercent: 1.1, ohmPerKm: 1.61 };

test('every step and link is a real calculator, and every input a link fills is on its page', () => {
  for (const id of Object.keys(W.STEPS)) assert.ok(directory.some(t => t.id === id), id);
  for (const f of W.FLOWS) for (const s of f.steps) assert.ok(W.STEPS[s], f.id + ' ' + s);
  const made = page('calculators.html').includes('`mm${k}_flc`') && page('calculators.html').includes('[1,2,3,4,5,6].map');
  for (const l of W.LINKS) { const html = page(directory.find(t => t.id === l.to).path.split(/[?#]/)[0].slice(1)); assert.ok(l.needs.length, l.from + ' says what is still needed');
    for (const el of [...l.map.map(m => m.el), ...(l.clear || [])]) { const name = /\[name=(\w+)\]/.exec(el), form = /^#([\w-]+) /.exec(el); if (/^#mm\d_flc$/.test(el)) assert.ok(made); else if (name) assert.ok(html.includes(`id="${form[1]}"`) && html.includes(`name="${name[1]}"`), el); else assert.ok(html.includes(`id="${el.slice(1)}"`), l.to + ' ' + el); }
    for (const m of l.map) assert.ok(W.FACTS[m.fact] || ['one', 'segment'].includes(m.fact), m.fact); }
});
test('values are read from the calculator’s own result, never worked out here', () => {
  const m = motor(); assert.deepEqual(m, { motorFlaA: 34, motorHp: 20, motorAmpacityA: 42.5, overloadA: 42.5, motorOcpdA: 50, disconnectA: 39.1, sizingFactor: 1.25 });
  const x = W.read('calc-transformer', xfmr); assert.equal(x.secondaryOcpdA, 250); assert.equal(x.primaryOcpdA, 90); assert.equal(x.secondaryAmpacityA, 260.22);
  for (const s of [{}, { data: null }, { data: { calculator: 'OTHER' }, input: {} }]) for (const id of Object.keys(W.STEPS)) assert.equal(W.read(id, s), null, id);
  assert.equal(W.read('nothing', {}), null);
});
test('a standard size above the worksheet limit is not carried', () => {
  const low = W.read('calc-transformer', { ...xfmr, data: { ...xfmr.data, primaryOcpdCalculatedA: '9.02', primaryOcpdNotAboveA: 15 } }); assert.equal(low.primaryOcpdA, undefined); assert.match(W.explain('calc-transformer', low)[0], /No standard device/);
});
test('a factor other than 100% or 125% is left for the person to choose', () => { const m = motor({ ...motorBody, conductorFactor: 1.4 }); assert.equal(m.sizingFactor, undefined); assert.equal(m.motorAmpacityA, 47.6); });
test('blank, zero, negative, text and out-of-range values are dropped, not turned into zero', () => { assert.equal(W.facts({ loadA: '', voltageV: 0, lengthM: -3, circuitOcpdA: 'abc', phases: 2, kva: Infinity }), null); assert.deepEqual(W.facts({ loadA: '1,200.5', phases: 3, name: 'Bob' }), { loadA: 1200.5, phases: 3 }); });

test('the trail holds numbers only, for one job, for a limited time', () => {
  const { trail } = W.keep(null, 'calc-motors', { ...motor(), customer: 'Private Ltd' }, undefined, NOW); assert.equal(trail.flow, 'motor'); assert.ok(!/Private/.test(JSON.stringify(trail))); assert.ok(W.validTrail(trail, NOW));
  assert.equal(W.validTrail(trail, NOW + 2 * 3600000), false); assert.equal(W.parse('{"v":1', NOW), null); assert.equal(W.parse('x'.repeat(7000), NOW), null);
  for (const change of [t => { t.note = 'x'; }, t => { t.v = 2; }, t => { t.flow = 'other'; }, t => { t.steps['calc-motors'].facts.name = 'x'; }, t => { t.steps['calc-motors'].facts.motorFlaA = '34'; }, t => { t.steps['calc-motors'].facts.motorFlaA = -1; }, t => { t.steps.evil = t.steps['calc-motors']; }, t => { t.steps['calc-motors'].used = ['evil']; }, t => { t.expires += 1; }, t => { t.open = { from: 'calc-motors', to: 'quote', until: NOW + 1 }; }, t => { t.side = 'left'; }]) { const t = structuredClone(trail); change(t); assert.equal(W.validTrail(t, NOW), false, change.toString()); }
  const other = W.keep(trail, 'calc-service', { demandA: 100, voltageV: 240, phases: 1 }, undefined, NOW).trail; assert.deepEqual(Object.keys(other.steps), ['calc-service'], 'a different job starts clean');
});
test('only linked calculators can be opened with values, and changed values name the later steps that used the old ones', () => {
  const t = W.keep(null, 'calc-motors', motor(), undefined, NOW).trail; assert.equal(W.open(t, 'calc-motors', 'quote', NOW), null); assert.ok(W.validTrail(W.open(t, 'calc-motors', 'calc-voltage', NOW), NOW));
  const u = W.used(t, 'calc-motors', 'calc-voltage'); assert.deepEqual(W.keep(u, 'calc-motors', motor(), undefined, NOW).changed, []); const again = W.keep(u, 'calc-motors', motor({ ...motorBody, flc: 40 }), undefined, NOW); assert.deepEqual(again.changed, ['calc-voltage']); assert.deepEqual(again.trail.steps['calc-motors'].used, []);
});
test('each link carries the right values to the right inputs', () => {
  const at = (from, to, f, side) => Object.fromEntries(W.lines(W.link(from, to), f, side).map(x => [x.el, x.value]));
  assert.deepEqual(at('calc-motors', 'calc-voltage', motor()), { '#loadA': '34', '#designMultiplier': '1.25' }); assert.ok(!JSON.stringify(W.lines(W.link('calc-motors', 'calc-voltage'), motor())).includes('selectedOcpdA'), 'a motor branch device never goes into the general breaker check');
  assert.deepEqual(at('calc-transformer', 'calc-voltage', W.read('calc-transformer', xfmr), 'secondary'), { '#selectedOcpdA': '250' }); assert.equal(W.lines(W.link('calc-transformer', 'calc-voltage'), W.read('calc-transformer', xfmr)).length, 2, 'both windings are offered when the side is not known');
  assert.deepEqual(at('calc-multi-motor', 'calc-voltage', { feederAmpacityA: 69, motorCount: 2 }), { '#loadA': '69', '#designMultiplier': '1' });
  assert.equal(at('calc-voltage', 'full-path-voltage-drop', circuit)['#voltage-path [name=segments]'], '30, 40, 1.61');
});
test('the wire resistance handed on gives the same drop as the circuit worksheet', () => {
  // #6 copper: 12.9 Ω·cmil/ft, 26240 cmil. By hand 12.9 / 26240 = 0.00049162 Ω/ft = 1.6129 Ω/km.
  const r = W.ohmPerKm(12.9, 26240); assert.equal(r, 1.6129); const review = require(path.join(dir, 'circuit-review-math.js')).circuitReview({ loadA: 40, designMultiplier: 1.25, freeAir: 0, voltageV: 600, phases: 3, oneWayLengthM: 30, circularMils: 26240, kOhmCircularMilPerFoot: 12.9, terminalColumnAmpacityA: 65, terminalC: 75, insulationC: 90, ambientFactor: 1, groupingFactor: 1, selectedOcpdA: 50, maxVoltageDropPercent: 3 });
  assert.ok(Math.abs(Math.sqrt(3) * 40 * r * .03 - review.voltageDropV) < .002); assert.equal(W.ohmPerKm(0, 5), null);
});
test('a link that does not fit says why', () => {
  assert.match(W.blocked(W.link('calc-voltage', 'calc-panel-load-balancing'), circuit), /120 V one-pole and 240 V two-pole/); assert.equal(W.blocked(W.link('calc-voltage', 'calc-panel-load-balancing'), { ...circuit, voltageV: 240, phases: 1 }), '');
  assert.match(W.blocked(W.link('calc-drives', 'calc-voltage'), W.read('calc-drives', { draft: { family: 'ac_induction_3', fla: '15', volts: '240', motorVolts: '230', supply: 'ac1' } })), /rated input current/);
  assert.ok(!W.next('calc-voltage', circuit, 'motor').some(n => n.link.to === 'calc-panel-load-balancing'), 'a motor circuit is not offered as an ordinary panel circuit');
  assert.equal(W.next('calc-motors', motor())[0].link.to, 'calc-voltage');
});
test('panel circuits: a load is carried in VA, and a counted run never gets a load', () => {
  assert.deepEqual(W.circuitRow({ voltageV: 240, phases: 1, loadA: 18.75, circuitOcpdA: 30 }), { type: 'double', a: { value: 4500, unit: 'VA', rating: 30 } }); assert.equal(W.circuitRow({ voltageV: 208, phases: 1, loadA: 10, circuitOcpdA: 15 }), null);
  const rows = W.takeoffRows({ outRuns: [8, 1], lightRuns: [6] }); assert.deepEqual(rows.map(r => r.name), ['Receptacles run 1 (8 devices)', 'Receptacles run 2 (1 device)', 'Lighting run 1 (6 devices)']); assert.ok(rows.every(r => r.a.value === ''));
});
test('drawing items are strict, short-lived and accepted by the drawing engine', () => {
  const line = require(path.join(dir, 'one-line-engine.js')); for (const [from, f, type] of [['calc-motors', motor(), 'motor'], ['calc-voltage', { ...circuit, phases: 1 }, 'load'], ['calc-panel-load-balancing', { panelMainA: 100, panelRatingA: 125, panelSpaces: 24 }, 'panel'], ['calc-transformer', W.read('calc-transformer', xfmr), 'transformer']]) {
    const d = W.drawing(from, f, NOW); assert.equal(d.type, type); assert.ok(W.validDrawing(d, NOW)); assert.equal(W.validDrawing(d, NOW + 300000), false); const doc = line.blank ? line.blank() : line.templates.shop.make(), i = line.item(doc, d.type, 0, 0, d.props), kept = line.clean(JSON.parse(JSON.stringify(doc))).items.find(x => x.id === i.id); for (const [k, v] of Object.entries(d.props)) assert.equal(kept[k], v, type + ' ' + k);
    for (const bad of [{ ...d, type: 'utility' }, { ...d, props: { ...d.props, notes: 'x' } }, { ...d, props: {} }, { ...d, extra: 1 }]) assert.equal(W.validDrawing(bad, NOW), false);
  } assert.equal(W.drawing('calc-service', { demandA: 5 }, NOW), null);
});
test('disagreements are found, and matching numbers raise nothing', () => {
  let t = W.keep(null, 'calc-motors', motor(), undefined, NOW).trail; assert.deepEqual(W.check('calc-voltage', { ...circuit, loadA: 34, wireAmpacityA: 50 }, t), []);
  assert.match(W.check('calc-voltage', { ...circuit, loadA: 34, wireAmpacityA: 35 }, t).join(), /carries 35 A.*asks for 42\.5 A/); assert.match(W.check('calc-voltage', { ...circuit, voltageV: 575, wireAmpacityA: 50, loadA: 34 }, t).join(), /usually 600 V/); assert.match(W.check('calc-voltage', { ...circuit, wireAmpacityA: 50, loadA: 30 }, t).join(), /motor worksheet used 34 A/);
  t = W.keep(null, 'calc-transformer', W.read('calc-transformer', xfmr), undefined, NOW).trail; t.side = 'secondary'; const said = W.check('calc-voltage', { ...circuit, voltageV: 480, loadA: 250, circuitOcpdA: 300 }, t).join(' '); for (const w of [/480 V.*208 V on the secondary/, /more than the transformer’s secondary/, /300 A device is larger than the 250 A/, /asks for 260\.22 A/]) assert.match(said, w);
  assert.deepEqual(W.check('calc-voltage', { ...circuit, voltageV: 208, loadA: 200, wireAmpacityA: 285, circuitOcpdA: 250 }, t), []);
  // √3 × 575 V × 15 A = 14.9 kVA, less than 30 hp × 0.746 = 22.38 kW.
  assert.match(W.check('calc-drives', { motorHp: 30, motorFlaA: 15, motorV: 575 }).join(), /14\.9 kVA.*22\.4 kW/); assert.deepEqual(W.check('calc-drives', { motorHp: 10, motorFlaA: 11, motorV: 575 }), []); assert.match(W.check('calc-transformer', { primaryV: 208, secondaryV: 600 }).join(), /swapped/);
});
test('explanations quote only reported numbers', () => {
  const f = motor(), text = W.explain('calc-motors', f).join(' '); for (const n of text.match(/\d+(\.\d+)?/g)) assert.ok(Object.values(f).map(String).includes(n), n); assert.deepEqual(W.explain('calc-motors', null), []);
});
test('a rule is called reviewed only if the register records it, and an outside rule number is flagged', () => {
  const register = fs.readFileSync(path.join(root, 'docs/CEC2024_CALCULATOR_VERIFICATION_REGISTER.md'), 'utf8'), read = register.split('\n').filter(l => /^Reviewed CSA C22\.1:24/.test(l)).join('\n').replace(/Rules (\d+-\d+) and (\d+-\d+)/g, 'Rule $1 Rule $2'); for (const r of W.REVIEWED) assert.ok(read.includes(r), r);
  const refs = E.workflowExtras({ id: 'calc-voltage', fields: [] }, directory).refs; assert.equal(W.refStatus(refs.find(r => r.includes('8-102'))), 'reviewed'); assert.equal(W.refStatus('Section 14 — protection'), 'pointer'); assert.equal(W.refStatus('Rule 28-204 — motor feeder'), 'pointer'); assert.equal(W.refStatus('Rules 8-104 and 99-999'), 'pointer');
  assert.deepEqual(W.unlisted('See Rule 8-102 and Rule 77-123, or Table 5C.', refs), ['77-123', 'Table 5C']);
});
test('an on-device model reads only the visible page, cut to size', () => {
  const c = { name: 'Demo', fields: [{ label: 'Load', kind: 'number', value: '34' }, { label: 'Material', group: 'Wire', kind: 'choice', value: 'cu', options: [{ value: 'cu', text: 'Copper' }] }, { label: 'Note', kind: 'number', value: '' }], results: ['Overload: 42.5 A'] };
  assert.equal(W.brief(c, 'Why?'), 'Calculator: Demo\nResults:\n- Overload: 42.5 A\nInputs:\n- Load: 34\n- Wire, Material: Copper\n- Note: blank\nQuestion: Why?');
  assert.ok(W.brief({ ...c, results: Array(400).fill('x'.repeat(100)), fields: Array(400).fill(c.fields[0]) }, 'y'.repeat(5000)).length < 6500); assert.doesNotMatch(W.brief(c, 'Why?') + W.INSIDE, /SET:/);
});
test('an amount the model made up is caught, and a repeated or rounded one is not', () => {
  const given = 'Overload: 42.5 A\nSupply: 1,200 A at 600 V\nDrop: 1.2006 %\nWire: 3 AWG';
  assert.deepEqual(W.strangers('The overload is 42.5 A, about 43 amps, on 600V. 1200 A supply. Drop 1.2%. Use 3 AWG. Check 2 things.', given), []);
  assert.deepEqual(W.strangers('Use a 60 A breaker and 6 AWG, for a 3% drop.', given), ['60 A', '6 AWG', '3%']); assert.deepEqual(W.strangers('', given), []); assert.deepEqual(W.strangers('Use 2/0 AWG, not 4/0 AWG, at 600-volt. A 0.4% drop.', 'Wire: 2/0 AWG\nSupply: 600 V\nDrop: 0.03 %'), ['4/0 AWG', '0.4%']);
});
