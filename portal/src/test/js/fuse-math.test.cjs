'use strict';
// Expected answers below were worked out by hand from the class limits listed in docs/FUSE_BREAKER_TYPE.md.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const S = path.join(__dirname, '../../main/resources/static'), F = require(path.join(S, 'fuse-math.js')), root = path.resolve(__dirname, '../../../..');
const ask = o => ({ amps: 60, system: '347/600', ka: 25, job: 'general', sized: 'td', overload: 'yes', holder: 'new', poles: '3', ...o });
const picks = o => F.fuses(ask(o)).picks.map(r => r.id), judged = (id, o) => F.judge(F.byId(id), ask(o));

test('a motor gets a time-delay class that limits fault current', () => {
  const r = F.fuses(ask({ job: 'motor' })); assert.deepEqual(r.picks.map(p => p.id), ['J', 'RK1', 'RK5']); assert.ok(r.picks.every(p => p.speed === 'td'));
  assert.equal(judged('T', { job: 'motor' }).status, 'no', 'Class T has no time delay');
});
test('a size worked out for one fuse speed never recommends the other speed', () => {
  for (const amps of [15, 60, 400, 1200]) for (const sized of ['td', 'fast']) for (const p of F.fuses(ask({ job: 'motor', sized, amps })).picks) assert.equal(p.speed, sized, p.id);
  assert.equal(judged('RK5', { job: 'motor', sized: 'fast' }).status, 'no');
});
test('Class H is never a sure pick above 10 kA or when fault current is unknown', () => {
  assert.equal(judged('H', { ka: 10 }).status, 'ok'); assert.equal(judged('H', { ka: 10.1 }).status, 'no'); assert.equal(judged('H', { ka: null }).status, 'check'); assert.equal(judged('K5', { ka: 50 }).status, 'ok'); assert.equal(judged('K5', { ka: 51 }).status, 'no');
  assert.ok(!picks({ ka: null }).includes('H'));
});
test('Class C is only offered for a motor with separate overload protection', () => {
  for (const job of ['general', 'service', 'heat', 'transformer', 'drive']) assert.equal(judged('C', { job }).status, 'no', job);
  assert.equal(judged('C', { job: 'motor' }).status, 'ok'); assert.equal(judged('C', { job: 'motor', overload: 'no' }).status, 'no'); assert.deepEqual(picks({ job: 'motor', overload: 'no', holder: 'C' }), []);
});
test('amp and voltage limits hold on both sides of each boundary', () => {
  assert.equal(judged('J', { amps: 600 }).status, 'ok'); assert.equal(judged('J', { amps: 601 }).status, 'no'); assert.equal(judged('L', { amps: 600 }).status, 'no'); assert.equal(judged('L', { amps: 601 }).status, 'ok'); assert.equal(judged('L', { amps: 6000 }).status, 'ok');
  assert.equal(judged('CC', { amps: 30 }).status, 'ok'); assert.equal(judged('CC', { amps: 31 }).status, 'no');
  assert.equal(judged('T', { amps: 1200 }).status, 'no'); assert.equal(judged('T', { amps: 1200, system: '120/208' }).volts, 300);
  assert.equal(judged('G', { amps: 20 }).status, 'ok'); assert.equal(judged('G', { amps: 25 }).status, 'no'); assert.equal(judged('G', { amps: 25, system: '480' }).status, 'ok');
  assert.equal(judged('RK1', { system: '120/240' }).volts, 250); assert.equal(judged('RK1', { system: '480' }).volts, 600);
});
test('plug fuses stop at 30 A and 150 V to ground', () => {
  assert.equal(judged('plug', { amps: 30, system: '120/240', ka: 5 }).status, 'ok'); assert.equal(judged('plug', { amps: 31, system: '120/240', ka: 5 }).status, 'no'); assert.equal(judged('plug', { amps: 15, system: '240', ka: 5 }).status, 'no'); assert.equal(judged('plug', { amps: 15, ka: 5 }).status, 'no');
});
test('only what fits an existing holder is offered', () => {
  assert.deepEqual(picks({ holder: 'old' }), ['RK1', 'RK5']); assert.deepEqual(picks({ holder: 'R' }), ['RK1', 'RK5']); assert.deepEqual(picks({ holder: 'J' }), ['J']); assert.deepEqual(picks({ holder: 'CC' }), []);
});
test('drawn sizes match the case the fuse goes in', () => {
  assert.equal(judged('J', { amps: 60 }).caseA, 60); assert.equal(judged('J', { amps: 61 }).caseA, 100); assert.deepEqual(judged('J', { amps: 60 }).dims, [2.38, 1.06]); assert.deepEqual(judged('RK1', { amps: 60 }).dims, [5.5, 1.06]); assert.deepEqual(judged('RK5', { amps: 60, system: '120/240' }).dims, [3, .81]);
  for (const c of F.CLASSES) for (const v of Object.values(c.body)) { const d = Object.values(v); for (let i = 1; i < d.length; i++) assert.ok(d[i][0] >= d[i - 1][0], c.id + ' gets shorter'); }
});
test('bad entries are refused, and a blank fault current is not a pass', () => {
  for (const o of [{ amps: 0 }, { amps: -1 }, { amps: 6001 }, { ka: 0 }, { ka: -5 }, { ka: 22000 }, { system: '' }]) { assert.throws(() => F.fuses(ask(o)), undefined, JSON.stringify(o)); assert.throws(() => F.breaker(ask(o)), undefined, JSON.stringify(o)); }
  const b = F.breaker(ask({ ka: null })); assert.equal(b.known, false); assert.equal(b.mark, null);
});
test('breakers get the next marked rating, the right voltage mark and poles', () => {
  assert.equal(F.breaker(ask({ ka: 10 })).mark, 10); assert.equal(F.breaker(ask({ ka: 10.5 })).mark, 14); assert.throws(() => F.breaker(ask({ ka: 201 })));
  assert.equal(F.breaker(ask()).slash, '600Y/347 V'); assert.equal(F.breaker(ask({ system: '600' })).slash, null);
  assert.throws(() => F.breaker(ask({ system: '600', poles: '1' }))); assert.throws(() => F.breaker(ask({ system: '120/240', poles: '3' }))); assert.throws(() => F.breaker(ask({ system: '120', poles: '2' })));
  assert.equal(F.breaker(ask({ job: 'motor', sized: 'inst' })).type, 'inst'); assert.equal(F.breaker(ask({ job: 'general', sized: 'inst' })).type, 'inverse');
});
test('every app carries the page and the panel', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), A = 'android-client/app/src/main/java/com/gfh/electricalworkbench/';
  for (const f of ['fuse-selector.html', 'fuse-selector.js', 'fuse-math.js', 'device-viewer.js']) { assert.ok(read('android-client/app/build.gradle.kts').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/PreviewPolicy.cs').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/Workbench.WindowsPreview.csproj').includes('/' + f + ';'), f); assert.ok(fs.readFileSync(path.join(S, 'field-tools-sw.js'), 'utf8').includes(`'/${f}'`), f); }
  assert.ok(read(A + 'MobileWorkbenchActivity.kt').includes('"/fuse-selector.html"')); for (const f of ['fuse-math.js', 'device-viewer.js']) assert.ok(read('ios-client/project.yml').match(new RegExp('(static|GeneratedWorksheets)/' + f.replace('.', '\\.') + '\n')), f);
});
const fuse = (id, o) => { const q = ask(o); return F.fusePart(F.judge(F.byId(id), q), q.amps)?.part ?? null; }, plug = (amps, system, poles, panel, ka) => F.breakerPart(F.breaker({ amps, system, poles, ka, job: 'general', sized: 'inverse' }), amps, ka, panel);
test('a fuse part follows its class, speed, voltage and size', () => {
  assert.equal(fuse('J', { job: 'motor' }), 'LPJ-60SP'); assert.equal(fuse('J', { job: 'motor', sized: 'fast' }), 'JKS-60'); assert.equal(fuse('RK1', { job: 'motor' }), 'LPS-RK-60SP'); assert.equal(fuse('RK5', { job: 'motor', system: '240' }), 'FRN-R-60'); assert.equal(fuse('RK5', { job: 'motor' }), 'FRS-R-60');
  assert.equal(fuse('CC', { amps: 30, job: 'motor' }), 'LP-CC-30'); assert.equal(fuse('T', { amps: 700, system: '240' }), 'JJN-700'); assert.equal(fuse('L', { amps: 1200, job: 'motor' }), 'KRP-C-1200SP');
});
test('no fuse part where the class fails, or the size is not in the maker’s list', () => {
  assert.equal(fuse('J', { amps: 800 }), null); assert.equal(fuse('CC', {}), null); assert.equal(fuse('T', { amps: 700 }), null, 'JJS skips 700 A'); assert.equal(fuse('J', { amps: 65 }), null); assert.equal(fuse('H', { ka: null }), null, 'Only if the fault current is low'); assert.equal(fuse('G', {}), null);
});
test('a breaker part matches the panel, poles, size and fault current', () => {
  assert.equal(plug(40, '120/240', '2', 'BR').part.part, 'BR240'); assert.equal(plug(15, '120', '1', 'QO').part.part, 'QO115'); assert.equal(plug(100, '120/208', '3', 'Q', 8).part.part, 'Q3100'); assert.equal(plug(40, '120/240', '2', 'QO', 18).part.part, 'QO240VH'); assert.equal(plug(40, '120/240', '2', 'BR', 22).part.part, 'BRH240'); assert.equal(plug(40, '120/240', '2', 'Q', 42).part.part, 'Q240HH');
  assert.equal(plug(45, '120', '1', 'BR').part.part, 'BRH145', 'BR has no one-pole 45 A at 10 kA');
});
test('a breaker the maker does not list is refused, and never guessed', () => {
  assert.match(plug(60, '120', '1', 'HOM').why, /lists no one-pole 60 A/); assert.match(plug(30, '120/208', '3', 'HOM').why, /lists no three-pole/); assert.match(plug(110, '120/240', '2', 'BR').why, /lists no two-pole 110 A/); assert.match(plug(35, '120/240', '2', 'Q').why, /lists no/); assert.match(plug(40, '120/240', '2', 'HOM', 14).why, /rated for 14 kA/);
  assert.equal(plug(40, '120/240', '2', ''), null); assert.equal(plug(40, '240', '2', 'QO'), null, 'No grounded neutral'); assert.equal(plug(40, '347/600', '3', 'QO'), null); assert.equal(plug(150, '120/240', '2', 'QO'), null);
  assert.equal(F.breakerPart(F.breaker({ amps: 40, system: '120/208', poles: '3', job: 'motor', sized: 'inst' }), 40, null, 'QO'), null);
  for (const p of F.PANELS) for (const r of p.rows) for (const s of r.sizes.filter(Boolean)) { const l = s.split(' ').map(Number); assert.ok(l.every((a, i) => a >= 15 && a <= 125 && (!i || a > l[i - 1])), p.id); }
});
const guard = (protect, amps, poles, panel, { ka = null, system = '120/240' } = {}) => F.breakerPart(F.breaker({ amps, system, poles, ka, job: 'general', sized: 'inverse' }), amps, ka, panel, protect);
test('GFCI, AFCI and combined breakers, by panel', () => {
  for (const [kind, amps, poles, panel, part, bar] of [['gfci', 20, '1', 'BR', 'BRN120GFC', 'BRP120GFC'], ['gfci', 50, '2', 'BR', 'BRN250GF', ''], ['afci', 15, '1', 'BR', 'BRN115AFC', 'BRP115AFC'], ['afci', 15, '2', 'BR', 'BRL215CAF', ''], ['dual', 20, '1', 'BR', 'BRN120DFC', 'BRP120DFC'],
    ['gfci', 50, '2', 'QO', 'QO250GFI', ''], ['gfci', 60, '2', 'QO', 'QO260GF', 'QO260PGF'], ['afci', 20, '1', 'QO', 'QO120CAFI', 'QO120PAF'], ['dual', 15, '1', 'QO', 'QO115DF', 'QO115PAFGF'], ['gfci', 20, '1', 'HOM', 'HOM120GFI', 'HOM120PGFI'], ['afci', 15, '1', 'HOM', 'HOM115CAFI', 'HOM115PAF'], ['dual', 20, '1', 'HOM', 'HOM120DF', 'HOM120PAFGF'],
    ['gfci', 20, '1', 'Q', 'QF120A', 'QF120AN'], ['gfci', 30, '2', 'Q', 'Q230GF', 'Q230GFN'], ['gfci', 50, '2', 'Q', 'QF250A', ''], ['afci', 20, '1', 'Q', 'QA120AFC', 'QA120AFCN'], ['dual', 15, '1', 'Q', 'Q115DF', 'Q115DFN']]) { const g = guard(kind, amps, poles, panel); assert.equal(g.part?.part, part, part); assert.equal(g.part.bar, bar, part + ' bar'); }
  assert.equal(guard('gfci', 20, '1', 'BR', { ka: 18 }).part.part, 'BRHN120GF'); assert.equal(guard('gfci', 30, '2', 'BR', { ka: 22 }).part.part, 'GFTCBH230'); assert.equal(guard('dual', 20, '1', 'QO', { ka: 14 }).part.part, 'QO120VHDF'); assert.equal(guard('gfci', 50, '3', 'QO', { system: '120/208' }).part.part, 'QO350GFI');
});
test('a protected breaker that is not listed is refused, never swapped for a standard one', () => {
  assert.match(guard('dual', 40, '2', 'QO').why, /lists no two-pole 40 A AFCI and GFCI breaker/); assert.match(guard('gfci', 60, '2', 'HOM').why, /lists no two-pole 60 A GFCI/); assert.match(guard('dual', 15, '1', 'QO', { ka: 14 }).why, /rated for 14 kA/); assert.match(guard('gfci', 25, '1', 'Q').why, /lists no/);
  assert.match(guard('afci', 15, '1', 'HOM', { ka: 8 }).why, /does not state the interrupting rating/); assert.equal(guard('afci', 15, '1', 'HOM').part.ka, null); assert.match(guard('gfci', 30, '2', 'QO', { system: '120/208' }).why, /marked 120\/240 V/); assert.equal(guard('tandem', 15, '1', 'QO'), null);
  const all = Object.values(F.PROTECTED).flatMap(p => Object.values(p).flat()), nums = s => s ? s.split(' ').map(Number) : []; for (const r of all) for (const s of [...r.sizes, r.bar?.[2] || '', r.bar?.[3] || '']) assert.ok(nums(s).every((a, i, l) => a >= 15 && a <= 60 && (!i || a > l[i - 1])));
  for (const r of all) if (r.bar) for (const i of [1, 2]) for (const a of nums(r.bar[i + 1])) assert.ok(nums(r.sizes[i]).includes(a), 'A plug-on neutral part needs its pigtail twin');
});
