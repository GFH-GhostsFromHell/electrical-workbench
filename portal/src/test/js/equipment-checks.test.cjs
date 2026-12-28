'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), E = require('../../main/resources/static/equipment-checks.js');
const at = new Date(2026, 11, 25, 22, 5), form = { asset: ' FL-7 ', operator: 'Test Worker', project: 'Site A' }, all = (id, result = 'ok') => E.itemsOf(id).map(() => ({ result }));

test('every requested machine has a list with no repeated or empty items', () => {
  for (const id of ['forklift', 'skid-steer', 'scissor-lift', 'boom-lift', 'telehandler']) assert.ok(E.machine(id), id);
  for (const m of E.MACHINES.filter(m => !m.gear)) { const items = E.itemsOf(m.id); assert.ok(items.length >= 14, m.id); assert.equal(new Set(items).size, items.length); assert.ok(items.every(Boolean)); assert.ok(items.some(i => /power lines/i.test(i)), m.id); }
});
test('a harness, a lanyard and a lifeline each have their own list', () => {
  const gear = E.MACHINES.filter(m => m.gear); assert.deepEqual(gear.map(m => m.id), ['harness', 'lanyard', 'srl']);
  for (const m of gear) { const items = E.itemsOf(m.id), text = items.join(' '); assert.ok(items.length >= 10, m.id); assert.equal(new Set(items).size, items.length); assert.match(text, /never stopped a fall/); assert.match(text, /serial number/); assert.match(text, /cuts/); assert.match(text, /burns/); assert.match(text, /lock/); assert.ok(E.isGear(m.id)); }
  assert.match(E.itemsOf('lanyard').join(' '), /Pack closed/); assert.equal(E.isGear('forklift'), false); assert.equal(E.isGear('nothing'), false);
  const r = E.build('harness', form, all('harness'), at, 'w'); assert.equal(r.equipment, 'Full-body harness'); assert.equal(r.status, 'NO DEFECTS'); assert.throws(() => E.build('harness', form, [], at, 'w'), e => e.at === 0);
  // These lists look at the gear. They never state a clearance, a length or a strength.
  assert.doesNotMatch(gear.map(m => E.itemsOf(m.id).join(' ')).join(' '), /\d\s?(?:ft|m|mm|kN|lb|kg)\b/);
});
test('the date is the local day, even in the evening', () => { const r = E.build('forklift', form, all('forklift'), at, 'w1'); assert.equal(r.date, '2026-12-25'); assert.equal(r.time, '22:05'); assert.equal(r.completedAt, at.toISOString()); assert.equal(r.asset, 'FL-7'); assert.equal(r.status, 'NO DEFECTS'); });
test('an unfinished check is refused and points at the first open item', () => { const a = all('forklift'); a[3] = {}; assert.throws(() => E.build('forklift', form, a, at, 'w1'), e => e.at === 3 && /1 item is not checked/.test(e.message)); assert.throws(() => E.build('forklift', form, [], at, 'w1'), e => e.at === 0); });
test('a defect needs words, can stop the check early, and is never reported as clear', () => {
  assert.throws(() => E.build('boom-lift', form, [{ result: 'ok' }, { result: 'defect', note: ' ' }], at, 'w1'), e => e.at === 1);
  const r = E.build('boom-lift', form, [{ result: 'ok' }, { result: 'defect', note: 'Cut tire' }], at, 'w1'); assert.equal(r.status, 'DEFECT'); assert.equal(r.checked, 2); assert.equal(r.results[1].note, 'Cut tire'); assert.equal(r.results[5].result, 'not checked');
});
test('unit, person and machine kind are required', () => { assert.throws(() => E.build('forklift', { operator: 'A' }, all('forklift'), at, 'w'), e => e.at === 'asset'); assert.throws(() => E.build('forklift', { asset: '1' }, all('forklift'), at, 'w'), e => e.at === 'operator'); assert.throws(() => E.build('other', form, all('other'), at, 'w'), e => e.at === 'kind'); });
test('the latest check of a unit wins, whatever its spacing or capitals', () => {
  const bad = E.build('forklift', form, [{ result: 'defect', note: 'Leak' }], at, 'a'), good = E.build('forklift', { ...form, asset: 'fl-7' }, all('forklift'), new Date(+at + 6e4), 'b');
  assert.deepEqual(E.units([good, bad]).map(r => r._syncId), ['b']); assert.equal(E.units([bad, { ...good, machine: 'telehandler' }]).length, 2);
});
test('the spreadsheet keeps quotes and cannot start a formula', () => { const r = E.build('forklift', { ...form, asset: '=1+1', notes: 'say "hi"' }, all('forklift'), at, 'a'), t = E.csv([r]); assert.ok(t.includes('"\'=1+1"') && t.includes('"say ""hi"""')); });
test('a full record fits the account limit', () => { const a = E.itemsOf('boom-lift').map(() => ({ result: 'defect', note: 'x'.repeat(500) })); assert.ok(JSON.stringify(E.build('boom-lift', { ...form, notes: 'y'.repeat(1000) }, a, at, 'a')).length < 64000); });
