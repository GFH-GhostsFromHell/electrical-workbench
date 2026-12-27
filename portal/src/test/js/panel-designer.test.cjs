'use strict';
// Panel and branch circuit designer: arithmetic worked by hand, checks, saving and exchange. Numbers in the brief are the issue numbers in docs/PANEL_BRANCH_CIRCUIT_DESIGNER_ROADMAP.md.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../../main/resources/static'), at = f => require(path.join(dir, f)), E = at('one-line-engine.js'), X = at('one-line-exchange.js'), S = at('one-line-studies.js'), K = at('one-line-takeoff.js'), M = at('one-line-model.js'), RULES = at('one-line-rules.js'), A = at('ai-assist-engine.js'), etap = at('one-line-etap.js'), P = E.panels, B = P.branch;
const near = (a, b, t = .01, m) => assert.ok(Math.abs(a - b) <= t, (m || '') + ' ' + a + ' is not ' + b), wye = [208, 3, E.wireOhms], split = [240, 1, E.wireOhms], work = (i, v) => P.work(i, ...v), said = (w, re, level) => w.checks.some(q => re.test(q.text) && (!level || q.level === level));
const make = (v, list, extra) => { const i = { rating: 225, spaces: 42, ...extra }; for (const [kind, props] of list) P.add(i, kind, ...v, props); return i; };
const load = (amps, more) => ['other', { poles: 1, qty: 1, each: amps, unit: 'A', cont: false, ...more }];
const clone = o => JSON.parse(JSON.stringify(o));

test('1: three balanced 15 A linear loads leave no current in the neutral', () => {
  const i = make(wye, [load(15), load(15), load(15)]); assert.equal(P.share(i, i.circuits, ...wye), 'N1'); const w = work(i, wye), g = w.groups[0]; near(g.amps, 0, 1e-9); near(w.neutral.amps, 0, 1e-9); assert.deepEqual([...g.legs].sort(), [0, 1, 2]); assert.ok(!w.checks.some(q => q.level === 'bad'), JSON.stringify(w.checks));
});
test('2: two 15 A loads on different phases of a wye put 15 A in the neutral', () => {
  const i = make(wye, [load(15), load(15)]); P.share(i, i.circuits, ...wye); const w = work(i, wye); near(w.groups[0].amps, 15, 1e-9); assert.ok(said(w, /current-carrying/, 'info'));
});
test('3: 12, 8 and 10 A give 3.46 A, and the brief’s formula agrees over many mixes', () => {
  const i = make(wye, [load(12), load(8), load(10)]); P.share(i, i.circuits, ...wye); near(work(i, wye).groups[0].amps, 3.464, .001);
  for (let a = 0; a <= 20; a += 4) for (let b = 0; b <= 20; b += 5) for (let c = 0; c <= 20; c += 3) near(B.neutral([[a, 0], [b, -120], [c, 120]].map(([amps, angle]) => ({ amps, angle, pf: .87 }))).amps, Math.sqrt(a * a + b * b + c * c - a * b - b * c - c * a), 1e-9);
  // Different power factors: 10 A at 1.0 on A and 10 A at 0.5 lagging on B. By hand: 10 + 10 at -180 = 0.
  near(B.neutral([{ amps: 10, angle: 0, pf: 1 }, { amps: 10, angle: -120, pf: .5 }]).amps, 0, 1e-9);
});
test('4: split-phase shared neutral carries the difference', () => {
  const i = make(split, [load(15), load(15)]); P.share(i, i.circuits, ...split); near(work(i, split).groups[0].amps, 0, 1e-9); i.circuits[1].each = 9; near(work(i, split).groups[0].amps, 6, 1e-9);
  // Two hots of a 208 V wye are 120 degrees apart, not 180.
  const j = make([208, 1, E.wireOhms], [load(15), load(15)]); P.share(j, j.circuits, 208, 1, E.wireOhms); near(P.work(j, 208, 1, E.wireOhms).groups[0].amps, 15, 1e-9);
});
test('5: circuits on the same phase cannot share a neutral', () => {
  const i = make(wye, [load(12), load(10)]); P.share(i, i.circuits, ...wye); i.circuits[0].slot = 1; i.circuits[1].slot = 7; const w = work(i, wye); near(w.groups[0].amps, 22, 1e-9); assert.ok(said(w, /same phase.*22 A on the neutral/, 'bad'));
  assert.throws(() => P.share(make(wye, [load(1), load(1), load(1), load(1)]), i.circuits.concat(i.circuits), ...wye), /2 or 3 circuits/); const one = make([120, 1, E.wireOhms], [load(5), load(5)]); assert.throws(() => P.share(one, one.circuits, 120, 1, E.wireOhms), /one hot leg/);
});
test('6: electronic loads heat a balanced neutral', () => {
  const i = make(wye, [load(12, { third: 60 }), load(12, { third: 60 }), load(12, { third: 60 })]); P.share(i, i.circuits, ...wye); const w = work(i, wye), g = w.groups[0], base = 12 / Math.sqrt(1.36);
  near(g.fundamental, 0, 1e-9); near(g.third, 3 * .6 * base, 1e-9); near(g.amps, 18.522, .001); assert.ok(said(w, /third-harmonic/, 'warn')); assert.ok(said(w, /Neutral N1 carries 18.5 A, more than the 15 A/, 'bad'));
  const s = make(split, [load(12, { third: 60 }), load(12, { third: 60 })]); P.share(s, s.circuits, ...split); near(work(s, split).groups[0].amps, 0, 1e-9, 'Third harmonics cancel on 120/240 V');
});
test('7: multi-pole breakers keep to one side, and must fit', () => {
  const i = make(wye, [['heat', { poles: 3 }]], { spaces: 12 }); const c = i.circuits[0]; c.slot = 11; assert.ok(said(work(i, wye), /3-pole breaker in space 11 runs past space 12/, 'bad')); assert.equal(P.move(i, c, 9, 208, 3), 'It would run past the end of the panel.'); assert.equal(c.slot, 11);
  assert.equal(P.move(i, c, 7, 208, 3), null); assert.deepEqual(work(i, wye).rows[0].slots, [7, 9, 11]); assert.deepEqual([...work(i, wye).rows[0].on].sort(), [0, 1, 2]);
  const j = make(wye, [load(5), load(5)]); P.share(j, j.circuits, ...wye); j.circuits[1].slot = j.circuits[0].slot + 4; assert.ok(said(work(j, wye), /not side by side/, 'bad'));
});
test('8: bus and main breaker overload', () => {
  const i = make(wye, [['heat', { poles: 3, qty: 1, each: 120, unit: 'A', cont: false }]], { rating: 100, mainType: 'breaker', mainA: 100 }), w = work(i, wye); near(w.topLine, 120, 1e-6); assert.ok(said(w, /over the 100 A bus/, 'bad')); assert.ok(said(w, /over the 100 A main breaker/, 'bad')); i.mainA = 125; assert.ok(said(work(i, wye), /main breaker is larger/, 'bad'));
});
test('9 and 16: a breaker must be one the panel takes, in a space that takes it', () => {
  const i = make(wye, [load(5, { model: 'QO' })], { accepts: 'BR, BRN' }); assert.ok(said(work(i, wye), /not on the list this panel takes/, 'bad')); i.circuits[0].model = 'br'; assert.ok(!said(work(i, wye), /not on the list/));
  Object.assign(i, { maker: 'Maker A', accepts: '' }); i.circuits[0].maker = 'Maker B'; assert.ok(said(work(i, wye), /needs proof/, 'bad'));
  const t = make(wye, [load(5, { slot: 1, half: 'a', type: 'tandem' }), load(5, { slot: 1, half: 'b', type: 'tandem' })]); let w = work(t, wye); assert.ok(!w.rows.some(q => q.clash)); assert.equal(w.used, 1); assert.deepEqual(w.rows.map(q => q.on), [[0], [0]], 'Both halves are on one phase'); assert.ok(said(w, /only where the panel label allows/, 'warn'));
  t.tandem = '17-24'; assert.ok(said(work(t, wye), /does not take tandem or quad breakers in space 1/, 'bad')); t.circuits.forEach(c => { c.slot = 19; }); assert.ok(!said(work(t, wye), /tandem/)); t.tandem = 'none'; assert.ok(said(work(t, wye), /does not take/, 'bad')); t.circuits[1].half = 'a'; assert.ok(work(t, wye).rows[1].clash);
  // Quad: the inner and outer pairs are each a two-pole circuit across two phases, in two spaces.
  const q = make(split, [['water', { slot: 2, half: 'in', type: 'quad' }], ['dryer', { slot: 2, half: 'out', type: 'quad' }]], { tandem: 'all' }); w = work(q, split); assert.equal(w.used, 2); assert.ok(!w.rows.some(z => z.clash)); assert.ok(!w.checks.some(z => z.level === 'bad'), JSON.stringify(w.checks)); assert.deepEqual(w.rows.map(z => z.on.join()), ['0,1', '0,1']);
  t.maxCircuits = 1; assert.ok(said(work(t, wye), /over the 1 circuits/, 'bad'));
  const v = make([600, 3, E.wireOhms], [load(5, { volts: '120/240' })]); assert.ok(said(P.work(v, 600, 3, E.wireOhms), /not rated for this 600 V panel/, 'bad')); v.circuits[0].volts = '347/600'; assert.ok(!said(P.work(v, 600, 3, E.wireOhms), /not rated/));
});
test('the order of the bus can be set for panels that are not A, B, C', () => {
  const i = make(wye, [load(5, { slot: 1 }), load(5, { slot: 3 }), load(5, { slot: 5 })], { busOrder: 'CBA' }); assert.deepEqual(work(i, wye).rows.map(q => q.on[0]), [2, 1, 0]);
});
test('10: branched circuit, voltage drop length by length', () => {
  // Panel - 20 m - box. Box - 10 m - 5 A receptacle, and box - 15 m - 7 A receptacle. #12 copper, unity power factor.
  const i = make(wye, [['other', { poles: 1, size: '12 AWG' }]]), c = i.circuits[0], j = B.addPoint(i, 'jbox', { on: [c.id], lenM: 20 }), a = B.addPoint(i, 'recept', { on: [c.id], from: j.id, lenM: 10, each: 5, pf: 1 }), b = B.addPoint(i, 'recept', { on: [c.id], from: j.id, lenM: 15, each: 7, pf: 1 });
  let w = work(i, wye); const ohm = 12.9 / 6530 / .3048, near2 = (p, volts) => near(w.flow.get(p.id).volts, volts, .003); assert.equal(w.rows[0].amps, 12); near2(a, 208 / Math.sqrt(3) - 2 * ohm * (20 * 12 + 10 * 5)); near2(b, 208 / Math.sqrt(3) - 2 * ohm * (20 * 12 + 15 * 7)); near(w.rows[0].drop, w.flow.get(b.id).drop, 1e-9);
  const seg = p => B.rms(w.flow.get(p.id).I.get('h:' + c.id + ':0')); near(seg(j), 12, 1e-9); near(seg(a), 5, 1e-9); near(seg(b), 7, 1e-9, 'The whole load is not in every length');
  j.lenM = null; w = work(i, wye); assert.equal(w.rows[0].drop, null, 'A missing length is not zero'); assert.equal(w.flow.get(b.id).drop, null); assert.ok(said(w, /lengths are missing/, 'info'));
  j.lenM = 20; c.size = ''; b.lenM = 60; w = work(i, wye); assert.ok(w.rows[0].drop <= 3.0001 && w.rows[0].upsized);
});
test('a shared neutral lowers the drop while both circuits run, but the wire is sized without that help', () => {
  const i = make(split, [['other', { poles: 1, size: '14 AWG' }], ['other', { poles: 1, size: '14 AWG' }]]); P.share(i, i.circuits, ...split); const pts = i.circuits.map(c => B.addPoint(i, 'appliance', { on: [c.id], lenM: 20, each: 10, unit: 'A', pf: 1 })), w = work(i, split), ohm = 12.9 / 4110 / .3048;
  near(w.flow.get(pts[0].id).volts, 120 - ohm * 20 * 10 * 2, .01); // two runs from the panel: each has its own neutral wire until they join
  const j = B.addPoint(i, 'jbox', { on: i.circuits.map(c => c.id), lenM: 20 }); pts.forEach(p => { p.from = j.id; p.lenM = 0.001; }); const z = work(i, split); near(z.flow.get(pts[0].id).volts, 120 - ohm * 20 * 10, .01, 'Nothing flows in the neutral, so only the hot drops'); near(z.rows[0].drop, ohm * 20 * 10 * 2 / 120 * 100, .02);
});
test('a box drawn on a shared run does not wipe the typed loads, and phase amps are vector sums', () => {
  const i = make(wye, [load(10), load(10), load(10)]); P.share(i, i.circuits, ...wye); const [a, b, c] = i.circuits.map(q => q.id), j = B.addPoint(i, 'jbox', { on: [a, b, c], lenM: 10 }); B.addPoint(i, 'recept', { on: [a], from: j.id, lenM: 5, each: 6, pf: .95 }); P.sync(i, 208, 3); const w = work(i, wye); assert.deepEqual(w.rows.map(q => Math.round(q.amps)), [6, 10, 10]); near(w.groups[0].amps, 4, 1e-6); assert.ok(said(w, /not in the drawn wires/, 'info')); assert.equal(P.runs(i, w).length, 2);
  // One 32 A two-pole load on 208 V puts 32 A in each of its two phases, not 208 × 32 / 2 / 120 = 27.7 A.
  const k = make(wye, [['ev', {}]]), z = work(k, wye); assert.deepEqual(z.line.map(q => Math.round(q * 1e6) / 1e6).sort(), [0, 32, 32]);
});
test('split receptacles, two-pole and three-pole loads take the right conductors', () => {
  const i = make(split, [['recept', { poles: 2, breaker: 15 }]]), c = i.circuits[0], p = B.addPoint(i, 'split', { on: [c.id], each: 8, lenM: 5, pf: 1 }); let w = work(i, split); near(w.rows[0].amps, 8, 1e-9); near(w.rows[0].va, 1920, 1e-6); near(w.neutral.amps, 0, 1e-9); assert.equal(P.runs(i, w)[0].wires, 3, 'Two hots and one neutral');
  const j = make(wye, [['other', { poles: 2 }], ['motor', { poles: 3 }]]); B.addPoint(j, 'heater', { on: [j.circuits[0].id], each: 2080, lenM: 5 }); B.addPoint(j, 'motor', { on: [j.circuits[1].id], each: 10, lenM: 5 }); w = work(j, wye); near(w.rows[0].amps, 10, 1e-9); near(w.rows[0].va, 2080, 1e-6); near(w.rows[1].va, Math.sqrt(3) * 2080, 1e-6); assert.deepEqual(P.runs(j, w).map(r => r.wires), [2, 3]);
  const k = make(wye, [['recept', {}], ['recept', {}]]); B.addPoint(k, 'split', { on: k.circuits.map(q => q.id), each: 6, lenM: 5, pf: 1 }); assert.ok(said(work(k, wye), /do not share a neutral/, 'bad')); P.share(k, k.circuits, ...wye, ''); assert.ok(said(work(k, wye), /needs one handle/, 'bad'), 'A split receptacle needs one handle'); k.circuits.forEach(q => { q.tie = 'handle'; }); assert.ok(!work(k, wye).checks.some(q => q.level === 'bad')); near(work(k, wye).groups[0].amps, 6, 1e-9);
  const s = make(wye, [['recept', {}]]); B.addPoint(s, 'split', { on: [s.circuits[0].id] }); assert.ok(said(work(s, wye), /both halves on one hot/, 'warn'));
});
test('17: rule checks on shared neutrals and receptacles', () => {
  const pair = (kind, tie, extra) => { const i = make(wye, [[kind, { ...extra }], [kind, { ...extra }]]); i.circuits.forEach(c => { c.poles = 1; }); P.share(i, i.circuits, ...wye, tie); return work(i, wye); };
  assert.ok(said(pair('light', ''), /Separate handles are allowed/, 'info')); assert.ok(said(pair('recept', ''), /Separate handles are allowed/, 'info')); assert.ok(said(pair('other', ''), /needs one handle/, 'bad')); assert.ok(!said(pair('other', 'common'), /handle/));
  for (const type of ['gfci', 'afci', 'dual']) assert.ok(said(pair('recept', 'common', { type }), /cannot share a neutral/, 'bad'));
  const i = make(wye, [['recept', { breaker: 20 }]]), c = i.circuits[0], p = B.addPoint(i, 'recept', { on: [c.id] }); assert.ok(said(work(i, wye), /rated 15 A but its breaker is 20 A.*T-slot/, 'bad')); p.type = 'tslot'; assert.ok(!said(work(i, wye), /rated 15 A/));
  const h = make(split, [['recept', { poles: 2, breaker: 15 }]]), r = B.addPoint(h, 'recept', { on: [h.circuits[0].id] }); assert.ok(said(work(h, split), /125 V device but would get 240 V/, 'bad')); r.type = 'split'; assert.ok(!said(work(h, split), /125 V/)); r.type = 'recept'; h.circuits[0].poles = 1; assert.ok(!said(work(h, split), /125 V/)); assert.ok(said(P.work(h, 600, 3, E.wireOhms), /would get 346.4 V/, 'bad'));
  p.qty = 17; assert.ok(work(i, wye).rows[0].notes.some(n => /17 outlets/.test(n)));
  const g = make(wye, [['recept', {}], ['recept', {}]]); P.share(g, g.circuits, ...wye); const [x, y] = g.circuits.map(q => q.id), f = B.addPoint(g, 'gfci', { on: [x] }); B.addPoint(g, 'recept', { on: [y], from: f.id }); assert.ok(said(work(g, wye), /through its load side/, 'bad')); assert.ok(said(work(g, wye), /pigtail/, 'info'));
  const n = make(wye, [load(5)], { wires: '3' }); assert.ok(said(work(n, wye), /no neutral/, 'bad')); assert.ok(said(P.work(make([240, 3, E.wireOhms], [load(5)]), 240, 3, E.wireOhms), /Measure before/, 'warn'));
  // An open neutral puts unlike loads in series: 240 V across 12 A and 4 A loads leaves the small one with 180 V.
  const o = B.openNeutral([{ amps: 12, angle: 0, pf: 1 }, { amps: 4, angle: 180, pf: 1 }], 120); near(o[0].volts, 60, 1e-9); near(o[1].volts, 180, 1e-9);
});
test('every rule used by a check is in the registry, with its status and nothing marked verified', () => {
  const src = fs.readFileSync(path.join(dir, 'one-line-panels.js'), 'utf8'), used = new Set([...src.matchAll(/, '(\w+)'(?:, g\.id)?\)/g)].map(m => m[1]).filter(k => RULES.get(k))); assert.ok(used.size >= 8, [...used].join()); for (const r of RULES.LIST) { assert.equal(r.edition, 'CSA C22.1:24'); assert.ok(RULES.STATUS[r.status], r.id); for (const k of ['jurisdiction', 'topic', 'applies', 'does', 'exceptions', 'source']) assert.ok(r[k], r.id + ' ' + k); assert.equal(r.rule === null, r.status === 'verify'); }
  const i = make(wye, [['other', { poles: 1 }], ['other', { poles: 1 }]]); P.share(i, i.circuits, ...wye, ''); for (const q of work(i, wye).checks) if (q.rule) assert.ok(RULES.get(q.rule), q.rule);
});
test('balancing keeps shared neutrals whole, locked circuits put, and can be previewed', () => {
  const i = make(wye, [load(12), load(8), load(10), load(16), load(15), load(3), ['heat', { poles: 3 }], ['ac', {}]]); P.share(i, i.circuits.slice(0, 3), ...wye); const lock = i.circuits[3]; lock.locked = true; lock.slot = 14; i.circuits[4].slot = 20; i.circuits[5].slot = 26; const before = JSON.stringify(i), got = P.plan(i, ...wye); assert.equal(JSON.stringify(i), before, 'A preview changes nothing'); assert.ok(got.moves.length); assert.ok(got.after.unbalance <= got.before.unbalance);
  P.balance(i, ...wye); const w = work(i, wye), g = w.groups[0]; assert.equal(new Set(g.legs).size, 3); const s = i.circuits.slice(0, 3).map(c => c.slot).sort((a, b) => a - b); assert.deepEqual([s[1] - s[0], s[2] - s[1]], [2, 2]); assert.equal(lock.slot, 14); assert.ok(!w.rows.some(q => q.clash)); assert.deepEqual(i.circuits.map(c => c.slot), got.slots); assert.ok(i.circuits.every(c => c.slot <= 42));
  assert.match(P.move(i, lock, 2, 208, 3), /locked/); const t = i.circuits[0], was = i.circuits.slice(0, 3).map(c => c.slot); const free = [31, 33, 35, 37].find(x => !w.rows.some(q => q.slots.some(z => z >= x && z <= x + 4 && z % 2)) && x - t.slot); if (free) { const by = free - Math.min(...was); if (!P.move(i, t, t.slot + by, 208, 3)) assert.deepEqual(i.circuits.slice(0, 3).map((c, n) => c.slot - was[n]), [by, by, by], 'The group moves together'); }
});
test('editing the wiring keeps it connected and refuses loops', () => {
  const i = make(wye, [['recept', {}], ['recept', {}]]), [c, e] = i.circuits, a = B.addPoint(i, 'recept', { on: [c.id], lenM: 5 }), b = B.addPoint(i, 'recept', { on: [c.id], from: a.id, lenM: 3 }), j = B.insertBefore(i, 'jbox', b); assert.equal(b.from, j.id); assert.equal(j.from, a.id); assert.equal(j.lenM, 3); assert.equal(B.rewire(i, a.id, b.id), false); assert.equal(B.rewire(i, b.id, null), true); B.rewire(i, b.id, j.id); b.lenM = 4;
  B.removePoint(i, j.id); assert.equal(b.from, a.id); assert.equal(b.lenM, 7); B.copyWiring(i, c.id, e.id); assert.equal(B.served(i, e.id).length, 2); near(work(i, wye).rows[1].amps, 2, 1e-9); P.remove(i, c); assert.ok(i.points.every(p => p.on[0] === e.id)); P.remove(i, e); assert.equal(i.points, undefined); assert.equal(i.circuits, undefined);
  const bad = B.clean([{ id: 'x', type: 'recept', on: ['c'], from: 'y' }, { id: 'y', type: 'recept', on: ['c'], from: 'x' }, { id: 'z', type: 'nope', on: ['c'] }, { id: 'q', type: 'light', on: ['gone'] }, null], [{ id: 'c' }]); assert.equal(bad.length, 2); assert.ok(bad.some(p => p.from === null));
});

/** Transformer, panel and mixed circuits, everything the designer can draw. */
function full() {
  const d = E.build('Shop & "yard"', [['U', null, 'utility', { volts: 600, faultKA: 18 }], ['CB1', 'U', 'breaker', {}], ['T1', 'CB1', 'transformer', { volts: 208 }, { lenM: 10 }], ['CB2', 'T1', 'breaker', {}], ['LP', 'CB2', 'panel', { rating: 225, spaces: 42, maker: 'Generic', tandem: '17-24', mainType: 'breaker', mainA: 225, neutralA: 225, busOrder: 'ABC', feedThru: true, hz: 60, place: '=Room 1' }, { lenM: 5, size: '4/0 AWG' }]]), i = d.items.find(q => q.type === 'panel');
  for (const [k, p] of [['recept', { type: 'std' }], ['recept', {}], ['recept', {}], ['light', { third: 30, pf: .92, kaic: 10, model: 'X1', volts: '120/208', trip: 'Thermal-magnetic' }], ['heat', {}], ['ev', { locked: true }], ['other', { poles: 1, slot: 19, half: 'a', type: 'tandem' }]]) P.add(i, k, ...wye, p); P.share(i, i.circuits.slice(0, 3), ...wye); i.circuits = P.clean(i.circuits);
  const on = i.circuits.slice(0, 3).map(c => c.id), j = B.addPoint(i, 'jbox', { on, lenM: 12 }); on.forEach((id, n) => { const p = B.addPoint(i, 'recept', { on: [id], from: j.id, lenM: 3 + n, each: 4 }); B.addPoint(i, 'recept', { on: [id], from: p.id, lenM: 2, each: 4 - n, name: 'End ' + n }); }); P.sync(i, 208, 3); d.unit = 'm'; return d;
}
test('11 and 12: the panel feeds the transformer above it, and edits show there at once', () => {
  const d = full(), i = d.items.find(q => q.type === 'panel'), t = d.items.find(q => q.type === 'transformer'), one = S.apply(d), kva = one.items[t.id].kva; assert.ok(one.items[i.id].panel.rows[0].amps > 7.9); near(kva, one.items[i.id].kva, .02 * kva); P.add(i, 'heat', ...wye, { each: 12 }); const two = S.apply(d); near(two.items[t.id].kw - one.items[t.id].kw, 12, .4); assert.ok(two.items[t.id].suggestedKva >= one.items[t.id].suggestedKva);
  P.share(i, [i.circuits[0], i.circuits[1]], ...wye); i.circuits[1].slot = i.circuits[0].slot + 6; assert.ok(S.apply(d).issues.some(q => q.id === i.id && /same phase/.test(q.text)), 'Panel faults show in the drawing’s checks'); i.circuits[3].kaic = 1; assert.ok(S.apply(d).issues.some(q => /its breaker can interrupt 1 kA/.test(q.text)));
});
test('13: the schedule names the neutral and the half space', () => {
  const d = full(), i = d.items.find(q => q.type === 'panel'), rows = P.schedule(work(i, wye), 'm'); assert.equal(rows.filter(q => /neutral N1/.test(q[1])).length, 3); assert.ok(rows.some(q => q[0] === '19 upper' && /1P T/.test(q[6]))); assert.equal(rows[0].length, P.HEAD.length); assert.ok(P.face(work(i, wye), 'LP', 225).includes('data-ckt="6"'));
});
test('14: saving, copying and Excel keep every connection', async () => {
  const d = full(), i = d.items.find(q => q.type === 'panel'), again = E.clean(clone(d)), j = again.items.find(q => q.type === 'panel'); assert.deepEqual(j.circuits, i.circuits); assert.deepEqual(j.points, i.points); assert.deepEqual(again.wires, d.wires); for (const k of ['maker', 'tandem', 'mainA', 'feedThru', 'place']) assert.equal(j[k], i[k]);
  const x = (await X.open(X.toWorkbook(d), 'a.xlsx')).drawing.items.find(q => q.type === 'panel'); assert.deepEqual(x.circuits, i.circuits); assert.deepEqual(x.points, i.points); for (const k of ['maker', 'tandem', 'mainA', 'neutralA', 'feedThru', 'place', 'busOrder']) assert.equal(x[k], i[k], k);
  const two = clone(d), made = E.put(two, E.pick(two, [i.id]), 300, 0).get(i.id); assert.deepEqual(made.points, i.points); made.circuits[0].name = 'Changed'; assert.notEqual(i.circuits[0].name, 'Changed');
  // A drawing saved before this version opens with its circuits, ids are added and nothing else changes.
  const old = clone(E.templates.panel.make()), p = old.items.find(q => q.type === 'panel'); for (const c of p.circuits) delete c.id; for (const k of ['maker', 'hz', 'tandem', 'view', 'mainA']) delete p[k]; const up = E.clean(old), q = up.items.find(z => z.type === 'panel'); assert.ok(q.circuits.every(c => c.id)); assert.deepEqual(q.circuits.map(({ id, ...c }) => c), p.circuits); const was = E.templates.panel.make(); near(S.apply(up).items[q.id].kva, S.apply(was).items[was.items.find(z => z.type === 'panel').id].kva, 1e-6);
});
test('15: the exchange model opens again with nothing lost', async () => {
  for (const d of [full(), ...['industrial', 'standby', 'mcc', 'house', 'plant', 'transmission'].map(k => E.templates[k].make())]) {
    const m = clone(M.build(d, S.apply(d))), back = (await X.open(new TextEncoder().encode(JSON.stringify(m)), 'a.json')).drawing, was = E.clean(clone(d)); assert.deepEqual(back.items, was.items, d.name); assert.deepEqual(back.wires, was.wires); assert.deepEqual(back.study, was.study); assert.equal(back.unit, was.unit);
    const ids = new Set([...m.buses, ...m.panels, ...m.utilities, ...m.generators, ...m.transformers, ...m.protectionDevices, ...m.motors, ...m.loads, ...m.capacitors, ...m.overheadLines].map(q => q.id)); assert.equal(ids.size, d.items.length); assert.ok(m.connections.every(j => ids.has(j.from) && ids.has(j.to))); assert.ok(!JSON.stringify(m.panels).includes('"x":'), 'Positions are kept apart from the electrical model');
  }
  const z = full(), m = M.build(z, S.apply(z)); assert.equal(m.sharedNeutrals[0].circuits.length, 3); assert.ok(M.table(m, 'equipment').includes('Yes')); for (const k of Object.keys(M.TABLES)) assert.ok(M.table(m, k).split('\r\n').length > 3, k); assert.ok(M.csv([['=1+1', -4]]).includes('"\'=1+1","-4"')); assert.throws(() => M.read({ schema: 'x' }), /not an Electrical Workbench exchange/);
  const e = etap.fromXml(etap.toXml(full()).text).drawing; assert.ok(e.items.length >= full().items.length - 1, 'The ETAP file still opens');
});
test('material list counts a shared neutral once and the devices drawn', () => {
  const d = full(), i = d.items.find(q => q.type === 'panel'), r = S.apply(d), q = K.materials(E, d, r), of = item => q.rows.find(z => z.item === item); d.study.waste = 0; near(K.materials(E, d, r).rows.find(z => z.group === 'Branch circuit runs' && /^4 ×/.test(z.item)).qty, 12, 1e-9); assert.equal(of('Duplex receptacle').qty, 6); assert.ok(q.rows.some(z => /half of a tandem/.test(z.item)));
  const x = K.run(['12 AWG', '12 AWG', '12 AWG', '12 AWG', '12 AWG'], 'EMT'); assert.equal(x.trade, '16 (1/2 in)'); near(x.area, 58, 1e-9); assert.equal(K.run(['x'], 'EMT'), null); assert.ok(i.circuits.length);
});
test('plain requests are read, and never guessed', () => {
  const q = A.panelRequest; assert.deepEqual(q('Create three 15 A receptacle circuits sharing a neutral.'), { do: 'add', kind: 'recept', count: 3, breaker: 15, poles: null, shared: true, ambiguous: false }); assert.deepEqual([q('add 6 lighting circuits').count, q('add a 40 amp two-pole range circuit').poles, q('add a 40 amp two-pole range circuit').breaker, q('add a 40 amp two-pole range circuit').count], [6, 2, 40, 1]);
  for (const [t, k] of [['Balance this panel.', 'balance'], ['Determine whether this panel is overloaded.', 'loading'], ['Explain why these circuits share a neutral.', 'explain'], ['Explain why this breaker configuration is invalid.', 'checks'], ['Show which CEC rules apply.', 'rules'], ['Generate a preliminary material list.', 'materials'], ['Size the feeder supplying this panel.', 'feeder'], ['Select an appropriate transformer.', 'transformer'], ['Recommend the next calculation.', 'next'], ['Add this panel to my single-line diagram.', 'oneline']]) assert.equal(q(t)?.do, k, t); assert.equal(q('sing me a song'), null); assert.equal(q(''), null); assert.equal(q('add 500 lights'), null);
});

test('linked three-pole feeder reserves three slots but the downstream load is counted only once', () => {
  const d=E.blank('Feeders'), src=E.item(d,'utility',0,0,{volts:208,phase:3}), a=E.item(d,'panel',0,100,{spaces:12}), cb=E.item(d,'breaker',0,200,{rating:60}), b=E.item(d,'panel',0,300,{spaces:12,tag:'Subpanel'});
  E.wire(d,src.id,a.id); E.wire(d,a.id,cb.id); E.wire(d,cb.id,b.id);
  P.add(b,'other',...wye,{poles:3,qty:1,each:20,unit:'A',cont:false});
  const original=E.calculate(d).items[src.id].kva;
  E.syncPanelFeeders(d); const row=a.circuits[0]; assert.equal(row.feeder,cb.id); assert.equal(row.breaker,60); assert.equal(row.poles,3); assert.ok(row.slot);
  const results=E.calculate(d); assert.equal(results.items[a.id].panel.used,3); near(results.items[src.id].kva,original); near(results.items[cb.id].amps,20);
  E.syncPanelFeeders(d); assert.equal(a.circuits.length,1); assert.equal(a.circuits[0].id,row.id);
  cb.rating=70; b.tag='Renamed'; E.syncPanelFeeders(d); assert.equal(row.breaker,70); assert.equal(row.name,'Feed Renamed');
  const reloaded=E.clean(d); const again=reloaded.items.find(i=>i.id===a.id).circuits[0]; assert.equal(again.feeder,cb.id); assert.equal(again.slot,row.slot);
  const model=M.build(d,E.calculate(d)); assert.equal(model.branchBreakers.find(x=>x.linkedProtectionDevice===cb.id).spaces.length,3); assert.equal(model.protectionDevices.filter(x=>x.id===cb.id).length,1);
  d.wires=d.wires.filter(w=>w.from!==cb.id); E.syncPanelFeeders(d); assert.ok(!a.circuits?.length);
});

test('split-phase feeder reserves two spaces; full panel does not silently grow', () => {
  const d=E.blank('Full'), src=E.item(d,'utility',0,0,{volts:240,phase:1}), a=E.item(d,'panel',0,100,{spaces:4,amps:10}), cb=E.item(d,'breaker',0,200), b=E.item(d,'panel',0,300);
  E.wire(d,src.id,a.id); E.wire(d,a.id,cb.id); E.wire(d,cb.id,b.id);
  const before=E.calculate(d).items[a.id].amps; E.syncPanelFeeders(d); near(E.calculate(d).items[a.id].amps,before);
  assert.equal(a.circuits[0].poles,2);
  P.remove(a,a.circuits[0]); for(let i=1;i<=4;i++) P.add(a,'other',...split,{poles:1,slot:i,each:0});
  E.syncPanelFeeders(d); const row=a.circuits.find(c=>c.feeder); assert.equal(row.slot,null);
  const work=P.work(a,...split); assert.equal(work.used,4); assert.equal(work.spaces,4); assert.ok(work.rows.find(r=>r.c===row).clash);
  P.remove(a,a.circuits.find(c=>c.slot===1)); P.remove(a,a.circuits.find(c=>c.slot===3)); E.syncPanelFeeders(d); assert.equal(row.slot,1);
});

test('whiteboard drafts, four receptacles, connection validation and saved positions', () => {
  const d=E.blank('Board'), i=E.item(d,'panel',0,0,{spaces:12}), c=P.add(i,'other',...wye,{poles:1,qty:0,each:0}), c2=P.add(i,'other',...wye,{poles:1,qty:0,each:0});
  const pts=Array.from({length:4},(_,j)=>B.addPoint(i,'recept',{draft:true,on:[],x:350+j*150,y:200,each:1}));
  assert.equal(P.work(i,...wye).va,0); assert.equal(P.work(i,...wye).flow.size,0);
  const draftCopy=E.clean(d).items[0]; assert.equal(draftCopy.points.length,4); assert.equal(draftCopy.points[2].x,650); assert.equal(draftCopy.points[0].draft,true);
  for(let j=0;j<4;j++) B.connectBoard(i,pts[j].id,j?{pt:pts[j-1].id}:{ckt:c.id});
  assert.deepEqual(pts.map(p=>p.from),[null,...pts.slice(0,3).map(p=>p.id)]);
  const w=P.work(i,...wye); near(w.rows[0].amps,4); near(w.rows[1].amps,0);
  assert.throws(()=>B.connectBoard(i,pts[0].id,{pt:pts[3].id}),/loops/);
  assert.throws(()=>B.connectBoard(i,pts[0].id,{ckt:c2.id}),/independent/);
  const round=E.clean(d).items[0]; assert.deepEqual(round.points.map(p=>[p.from,p.x,p.y]),pts.map(p=>[p.from,p.x,p.y]));
  assert.equal(M.read(M.build(d,E.calculate(d))).items[0].points.length,4);
  const unconnected=B.addPoint(i,'light',{draft:true,on:[],x:500,y:700}); const exportModel=M.build(d,E.calculate(d));
  assert.ok(!exportModel.branchConnections.some(w=>w.to.endsWith('/'+unconnected.id))); assert.equal(M.read(exportModel).items[0].points.at(-1).draft,true);
});

test('draw devices first, then attach the entire unassigned chain to a breaker', () => {
  const d=E.blank('Draft chain'), i=E.item(d,'panel',0,0,{spaces:12}), c=P.add(i,'other',...wye,{poles:1,qty:0,each:0});
  const pts=Array.from({length:4},(_,j)=>B.addPoint(i,'recept',{draft:true,on:[],x:350+j*150,y:200,each:1}));
  for(let j=1;j<4;j++) B.connectBoard(i,pts[j].id,{pt:pts[j-1].id});
  assert.equal(P.work(i,...wye).va,0); assert.throws(()=>B.connectBoard(i,pts[0].id,{pt:pts[3].id}),/loops/);
  const saved=M.read(M.build(d,E.calculate(d))).items[0]; assert.deepEqual(saved.points.map(p=>p.from),pts.map(p=>p.from)); assert.ok(saved.points.every(p=>p.draft));
  B.connectBoard(i,pts[0].id,{ckt:c.id}); assert.ok(pts.every(p=>!p.draft && p.on[0]===c.id)); near(P.work(i,...wye).rows[0].amps,4);
});

// ---- load a panel passes on to the equipment it feeds ----
// Hand check: 60 A + 130 A, three-phase, same power factor = 190 A in the main of the first panel.
const fed = ({ v = 208, p = 3, poles = 3, own = 60, down = 130, rating = 225, mainA = 100, direct = false, share = {} } = {}) => {
  const d = E.blank('Fed'), src = E.item(d, 'utility', 0, 0, { volts: v, phase: p }), a = E.item(d, 'panel', 0, 100, { spaces: 24, rating, mainType: mainA ? 'breaker' : 'lugs', mainA, tag: 'MDP', ...share }), b = E.item(d, 'panel', 0, 300, { spaces: 24, rating: 225, tag: 'SUB' });
  E.wire(d, src.id, a.id); if (direct) E.wire(d, a.id, b.id); else { const cb = E.item(d, 'breaker', 0, 200, { rating: 200 }); E.wire(d, a.id, cb.id); E.wire(d, cb.id, b.id); }
  if (own) P.add(a, 'other', v, p, E.wireOhms, { poles, qty: 1, each: own, unit: 'A', cont: false }); if (down) P.add(b, 'other', v, p, E.wireOhms, { poles, qty: 1, each: down, unit: 'A', cont: false });
  E.syncPanelFeeders(d); const r = E.calculate(d); return { a, r, x: r.items[a.id], said: r.issues.filter(q => q.id === a.id) };
};
const overMain = q => q.said.filter(z => z.level === 'bad' && /main breaker/.test(z.text));

test('a main breaker overloaded by a downstream panel is reported, through a breaker or straight from the lugs', () => {
  for (const direct of [false, true]) { const q = fed({ direct }); near(q.x.amps, 190); near(q.x.panel.topLine, 60); assert.equal(q.x.through, true); assert.equal(overMain(q).length, 1); assert.match(overMain(q)[0].text, /MDP carries 190 A with the equipment it feeds, over its 100 A main breaker\./); }
  const one = fed({ v: 240, p: 1, poles: 2 }); near(one.x.amps, 190); assert.equal(overMain(one).length, 1);
  const lump = fed({ own: 0, down: 0, share: { amps: 190 }, direct: true }); near(lump.x.amps, 190); assert.equal(overMain(lump).length, 1);
});

test('the main breaker check stays quiet within the rating and never reports the same overload twice', () => {
  assert.equal(overMain(fed({ mainA: 190 })).length, 0); assert.equal(overMain(fed({ mainA: 189 })).length, 1); assert.equal(overMain(fed({ mainA: null })).length, 0);
  const both = fed({ own: 120, down: 20 }); assert.equal(overMain(both).length, 1); assert.doesNotMatch(overMain(both)[0].text, /equipment it feeds/);
  const alone = fed({ own: 60, down: 0 }); assert.equal(alone.x.through, false); assert.equal(overMain(alone).length, 0);
});

test('continuous load passed on to another panel counts toward 80% of the main breaker', () => {
  const near80 = q => q.said.filter(z => /over 80%/.test(z.text));
  assert.equal(near80(fed({ mainA: 225 })).length, 1); // 190 / 0.8 = 237.5 A
  assert.equal(near80(fed({ mainA: 250, rating: 250 })).length, 0);
  assert.equal(near80(fed({ own: 170, down: 10, mainA: 200, rating: 200 })).length, 1); // the panel's own warning is enough
});

test('a neutral rating is not passed silently when downstream neutral current is unknown', () => {
  assert.ok(fed({ share: { neutralA: 100 } }).said.some(q => /Add the neutral current of the panels it feeds/.test(q.text))); assert.ok(!fed().said.some(q => /neutral check covers/.test(q.text)));
});
