'use strict';
// Every circuit must do exactly what its written steps say, and every hidden fault must be possible to find.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), root = path.resolve(__dirname, '../../../..'), R = require(path.join(S, 'relay-trainer-engine.js'));
const get = id => R.CIRCUITS.find(c => c.id === id), on = (s, ids) => assert.deepEqual(R.lit(s).sort(), [...ids].sort());
const tap = (s, id) => { R.move(s, id, true); R.move(s, id, false); };

for (const c of R.CIRCUITS) test(c.name + ': each step ends as written', () => { const s = R.begin(c); for (const [say, doing, want] of c.steps) { R.act(s, doing); assert.ok(!s.chatter, say); assert.deepEqual(R.lit(s).sort(), [...want].sort(), say); } });
test('every device and relay is really on its ladder', () => {
  for (const c of R.CIRCUITS) { const loads = R.loadsOf(c).map(l => l.id), parts = R.partsOf(c), used = new Set(parts.map(p => p.part.d)), known = new Set([...loads, ...c.inputs.map(i => i.id)]);
    assert.equal(new Set(loads).size, loads.length, c.id); for (const i of c.inputs) { assert.ok(used.has(i.id), c.id + ' ' + i.id); assert.ok(parts.filter(p => p.part.d === i.id).every(p => !!p.part.nc === !!i.nc), c.id + ' ' + i.id + ' contact type'); } for (const d of used) assert.ok(known.has(d), c.id + ' ' + d);
    for (const l of R.loadsOf(c)) if (l.type === 'relay' || l.type === 'timer') assert.ok(used.has(l.id), c.id + ' uses ' + l.id); }
});
test('each hidden fault changes something in the walk-through, on a wire or a load', () => {
  for (const c of R.CIRCUITS) { assert.ok(c.faults.length > 1); for (const f of c.faults) {
    assert.ok(R.partsOf(c).some(p => p.id === f[0]) ? ['open', 'closed'].includes(f[1]) : R.loadsOf(c).some(l => l.id === f[0]) && f[1] === 'coil', c.id + ' ' + f);
    const good = R.begin(c), bad = R.begin(c, f), look = s => [...s.hot].sort((a, b) => a - b).join() + '|' + R.lit(s); let seen = look(good) !== look(bad);
    for (const [, doing] of c.steps) for (const d of doing) { R.act(good, [d]); R.act(bad, [d]); seen ||= look(good) !== look(bad); } assert.ok(seen, c.id + ' ' + f); } }
});
test('the alarm loop is supervised: any opening sounds it, and it does not latch', () => { for (const d of ['DOOR', 'WIN', 'SW1']) { const s = R.begin(get('loop')); R.move(s, d); on(s, ['R1', 'R2']); R.move(s, d); on(s, ['CR1', 'G']); } });
test('the latching alarm cannot be reset while the door is open', () => { const s = R.begin(get('latch')); tap(s, 'RESET'); on(s, ['CR1']); R.move(s, 'DOOR'); R.move(s, 'RESET', true); on(s, []); R.move(s, 'RESET', false); on(s, ['CR2', 'R']); });
test('two hands: every way of having one hand off keeps it stopped', () => { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (const en of [0, 1]) { const s = R.begin(get('hands')); if (en) tap(s, 'EN'); R.move(s, 'RUNA', a); R.move(s, 'RUNB', b); assert.equal(s.on.CR2, !!(a && b && en)); } });
test('low water: reset with the water still low brings the alarm and the bell back', () => { const s = R.begin(get('water')); R.move(s, 'FS'); tap(s, 'ACK'); tap(s, 'RESET'); on(s, ['CR1', 'R1', 'R2']); });
test('start in order: of the six orders, only 1-2-3 starts everything', () => { for (const o of [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]) { const s = R.begin(get('order')); o.forEach(i => tap(s, 'PB' + i)); assert.equal(s.on.CR3, o.join() === '1,2,3', o.join()); } });
test('tank: pump and drain are never on together, whatever is done', () => { const c = get('tank'), s = R.begin(c); let seed = 7; for (let i = 0; i < 400; i++) { seed = seed * 16807 % 2147483647; R.move(s, c.inputs[seed % 4].id); assert.ok(!(s.on.P1 && s.on.SV1)); assert.ok(!s.chatter); } });
test('the on-delay timer needs its full time, and starts over when it loses power', () => {
  const s = R.begin(get('lube')); R.move(s, 'PS1'); R.wait(s, 4.9); assert.equal(s.on.M3, false); assert.equal(R.running(s).length, 1); R.wait(s, .1); assert.equal(s.on.M3, true); assert.equal(R.running(s).length, 0);
  R.move(s, 'OL2'); assert.equal(s.on.M3, false, 'opens at once'); R.move(s, 'OL2'); assert.equal(s.on.M3, false); R.wait(s, 4.9); assert.equal(s.on.M3, false); R.wait(s, .2); assert.equal(s.on.M3, true);
});
test('power can flow backwards through a parallel branch, and a buzzer circuit is caught', () => {
  const back = { inputs: [], rungs: [{ net: [{ d: 'X', nc: true }], loads: [{ type: 'relay', id: 'X' }] }] }; assert.equal(R.begin(back).chatter, true);
  const c = get('latch'), s = R.begin(c); R.move(s, 'SW2'); R.move(s, 'SW1'); const e = R.compile(c)[0].edges; assert.ok(s.hot.has(e.find(x => x.part.d === 'DOOR').a), 'fed back from the bypass');
  assert.throws(() => R.move(s, 'NOPE'));
});
test('the trainer is in every app and says it is for learning', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), files = ['relay-trainer.html', 'relay-trainer.js', 'relay-trainer-engine.js', 'relay-trainer.css'];
  for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'portal/src/main/resources/static/field-tools-sw.js']) for (const x of files) assert.ok(read(f).includes(x), f + ' ' + x);
  assert.match(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), /"\/relay-trainer\.html"/); assert.match(read('ios-client/ElectricalWorkbench/WorkbenchTools.swift'), /\/relay-trainer\.html/);
  assert.match(read('portal/src/main/resources/static/relay-trainer.js'), /For learning\./); assert.match(get('hands').why.join(' '), /listed safety relay/);
});
