'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), at = f => require(path.join(dir, f)), E = at('one-line-engine.js'), S = at('one-line-studies.js'), Y = at('one-line-standby.js'), G = at('generator-install-engine.js'), X = at('one-line-exchange.js'), M = at('one-line-model.js'), K = at('one-line-takeoff.js');
const near = (a, b, e = .05) => assert.ok(Math.abs(a - b) <= e, a + ' is not ' + b), of = (d, t) => d.items.find(i => i.tag === t), row = (d, id, t) => Y.study(d).rows.find(r => r.id === id && (!t || r.tag === t)), state = (d, id, t) => row(d, id, t)?.state;
/** Utility and generator at 240 V, one-phase, each through a breaker and the switch to a bus with a 20 A heater and a 16 A motor that locks at 80 A. */
function site(change = () => {}) {
  const d = E.blank(), I = (type, p) => E.item(d, type, 0, 0, p), u = I('utility', { tag: 'U', volts: 240, phase: 1, faultKA: 10 }), m = I('breaker', { tag: 'Main', rating: 100 }), a = I('ats', { tag: 'ATS', rating: 100, neut: 'solid', wcr: 22 }), b = I('bus', { tag: 'Bus' }), g = I('generator', { tag: 'Gen', volts: 240, phase: 1, kva: 14, kw: 12, startKva: 26, mark: 'floating' }), c = I('breaker', { tag: 'GCB', rating: 60 }), h = I('load', { tag: 'Heat', amps: 20, pf: 1 }), q = I('motor', { tag: 'AC', fla: 16, pf: 1, start: 5 });
  for (const [x, y] of [[u, m], [m, a], [g, c], [c, a], [a, b], [b, h], [b, q]]) E.wire(d, x.id, y.id); change(d, { u, m, a, b, g, c, h, q }); return d;
}
test('load and hardest start worked by hand, and equal to the separate generator tool', () => {
  // 20 A + 16 A at 240 V = 8.64 kW. With 20% spare, 10.37. Start: 4.8 + 80 × 240 = 24 kVA.
  const L = Y.study(site()).gens[0].load, own = G.load(G.SYSTEMS[0], [{ hookup: 'll', amps: 20 }, { hookup: 'll', amps: 16, motor: true, lra: 80 }], 20); near(L.kw, 8.64, .001); near(L.needKw, 10.368, .001); near(L.startKva, 24, .001); near(L.amps, 36, .01); near(L.needKw, own.needKw, .001); near(L.startKva, own.startKva, .001); assert.equal(L.biggest, 'AC');
});
test('a right design has nothing to fix, and each wrong value is caught', () => {
  const s = Y.study(site()); assert.deepEqual([...new Set(s.rows.map(r => r.state))], ['ok']); assert.deepEqual(s.rows.map(r => r.id), ['kw', 'kva', 'start', 'breaker', 'ats', 'fault', 'neutral']);
  const set = (t, p) => site(d => Object.assign(of(d, t), p)); assert.equal(state(set('Gen', { kw: 10 }), 'kw'), 'fix'); assert.equal(state(set('Gen', { kva: 10 }), 'kva'), 'fix'); assert.equal(state(set('Gen', { startKva: 23 }), 'start'), 'fix'); assert.equal(state(set('Gen', { mark: 'bonded' }), 'neutral'), 'fix'); assert.equal(state(set('ATS', { neut: 'switched' }), 'neutral'), 'fix'); assert.equal(state(set('ATS', { rating: 60 }), 'ats'), 'fix'); assert.equal(state(set('ATS', { wcr: 5 }), 'fault'), 'fix'); assert.equal(state(set('GCB', { rating: 30 }), 'breaker'), 'fix'); assert.equal(state(set('GCB', { rating: 40 }), 'breaker'), 'look');
  for (const [t, p, id] of [['Gen', { kw: null }, 'kw'], ['Gen', { startKva: null }, 'start'], ['Gen', { mark: '' }, 'neutral'], ['ATS', { neut: '' }, 'neutral'], ['ATS', { rating: null }, 'ats'], ['ATS', { wcr: null }, 'fault'], ['GCB', { rating: null }, 'breaker'], ['Main', { rating: null }, 'ats']]) assert.equal(state(set(t, p), id), 'todo', t + ' ' + id);
  assert.equal(state(set('Heat', { amps: null }), 'missing'), 'todo'); assert.equal(row(set('Heat', { amps: null }), 'kw'), undefined, 'no answer with a load missing'); assert.equal(state(set('ATS', { serviceA: 200 }), 'ats'), 'fix', 'the service size counts');
});
test('results do not depend on where the switch sits on the drawing', () => { const a = Y.study(site()), b = Y.study(site(d => { of(d, 'ATS').position = 'emergency'; })), c = Y.study(site(d => { of(d, 'ATS').position = 'off'; })); for (const q of [b, c]) assert.deepEqual(q.rows.map(r => [r.id, r.state, r.text]), a.rows.map(r => [r.id, r.state, r.text])); });
test('locked-out loads drop off on generator power only', () => {
  const d = site(q => { of(q, 'Heat').shed = true; }), live = () => S.apply(d).items[of(d, 'Heat').id].live; near(Y.study(d).gens[0].load.kw, 3.84, .001); near(Y.study(d).switches[0].utility.amps, 36, .01); assert.equal(live(), true); of(d, 'ATS').position = 'emergency'; assert.equal(live(), false); near(S.apply(d).items[of(d, 'Gen').id].amps, 16, .1); assert.ok(!S.apply(d).issues.some(i => /Heat is not connected/.test(i.text)));
});
test('feeding back, swapped supplies, missing supplies and the wrong voltage', () => {
  const tie = open => { const d = E.templates.standby.make(); of(d, 'Emergency').open = open; return d; }; assert.equal(state(tie(true), 'backfeed'), 'look'); assert.equal(state(tie(false), 'backfeed'), 'fix'); assert.equal(row(site(), 'backfeed'), undefined);
  assert.equal(state(site(d => { const t = E.item(d, 'breaker', 0, 0, { tag: 'Bypass' }); E.wire(d, of(d, 'Main').id, t.id); E.wire(d, t.id, of(d, 'Bus').id); }), 'backfeed'), 'fix', 'a bypass around the switch');
  const d = site(); assert.ok(Y.swap(d, of(d, 'ATS').id)); assert.equal(state(d, 'swapped'), 'fix'); Y.swap(d, of(d, 'ATS').id); assert.equal(row(d, 'swapped'), undefined);
  assert.equal(state(site(q => { q.wires = q.wires.filter(w => w.from !== of(q, 'GCB').id); }), 'sides'), 'look'); assert.equal(state(site(q => { of(q, 'Gen').volts = 208; }), 'volts'), 'fix'); assert.equal(state(site(q => { of(q, 'GCB').open = true; }), 'sides'), 'look'); assert.equal(state(site(q => { of(q, 'ATS').neut = 'none'; }), 'noneutral'), 'fix'); assert.equal(state(site(q => { of(q, 'ATS').life = true; }), 'life'), 'look');
});
test('two switches on one generator: both loads count, and one neutral method', () => {
  const d = site(q => { const m = E.item(q, 'breaker', 0, 0, { tag: 'M2', rating: 60 }), a = E.item(q, 'ats', 0, 0, { tag: 'ATS2', rating: 60, neut: 'switched', wcr: 22 }), c = E.item(q, 'breaker', 0, 0, { tag: 'GCB2', rating: 30 }), l = E.item(q, 'load', 0, 0, { tag: 'Pumps', amps: 10, pf: 1 }); for (const [x, y] of [[of(q, 'U'), m], [m, a], [of(q, 'Gen'), c], [c, a], [a, l]]) E.wire(q, x.id, y.id); }); near(Y.study(d).gens[0].load.amps, 46, .1); near(Y.study(d).switches[1].outage.amps, 10, .1); assert.equal(state(d, 'mixed'), 'fix'); of(d, 'ATS2').neut = 'solid'; assert.equal(row(d, 'mixed'), undefined);
});
test('a soft start or a drive changes the hardest start', () => { near(Y.study(site(d => { of(d, 'AC').start = 2; })).gens[0].load.startKva, 4.8 + 7.68, .001); const d = site(q => { const v = E.item(q, 'vfd', 0, 0, { tag: 'VFD' }), w = q.wires.find(z => z.to === of(q, 'AC').id); w.to = v.id; E.wire(q, v.id, of(q, 'AC').id); }); assert.equal(Y.study(d).gens[0].load.startKva, null); });
test('the example is right, and drawings without standby power are untouched', () => {
  const s = Y.study(E.templates.ats.make()); assert.ok(s.rows.every(r => r.state === 'ok'), JSON.stringify(s.rows.filter(r => r.state !== 'ok'))); assert.equal(s.switches[0].poles, 4); assert.deepEqual(s.held.map(h => h.name), ['EV charger']); assert.deepEqual(E.calculate(E.templates.ats.make()).issues.filter(i => i.level === 'bad'), []);
  for (const k of ['shop', 'mcc', 'plant', 'house', 'feeder', 'transmission']) { const d = E.templates[k].make(), a = S.apply(d).issues; assert.deepEqual(Y.apply(d, S.apply(d)).issues.filter(i => i.level === 'bad').map(i => i.text), a.filter(i => i.level === 'bad').map(i => i.text), k); }
});
test('adding a generator to a panel keeps its wire, its schedule row and the supply order', () => {
  const d = E.templates.house.make(), p = d.items.find(i => i.type === 'panel'), w = d.wires.find(q => q.to === p.id); Object.assign(w, { lenM: 12, size: '3/0 AWG' }); const before = E.calculate(d).items[p.id].amps, n = Y.insert(d, p.id, { kw: 20 }), ins = d.wires.filter(q => q.to === n.ats.id);
  assert.equal(ins[1].from, n.breaker.id); assert.notEqual(ins[0].from, n.breaker.id); assert.equal(n.generator.volts, 240); assert.equal(n.generator.phase, 1); near(E.calculate(d).items[p.id].amps, before, .01); const kept = d.wires.find(q => q.to === p.id); assert.equal(kept.size, '3/0 AWG'); near(kept.lenM, 12); assert.equal(new Set(d.items.map(i => i.x + ',' + i.y)).size, d.items.length, 'nothing overlaps'); assert.match(Y.cannot(d, p.id), /already/); assert.throws(() => Y.insert(d, p.id), /already/); assert.match(Y.cannot(d, n.generator.id), /supply|Pick/);
  // A breaker in a main panel that feeds a smaller panel through a switch keeps its spaces.
  const q = E.templates.panel.make(), main = q.items.find(i => i.type === 'panel'), made = E.addFeeder(q, main, { to: 'panel', rating: 100, breaker: 60 }), slot = main.circuits.find(c => c.feeder === made.breaker.id).slot; Y.insert(q, made.panel.id); assert.equal(main.circuits.find(c => c.feeder === made.breaker.id)?.slot, slot); assert.equal(main.circuits.find(c => c.feeder === made.breaker.id).poles, made.circuit.poles);
});
test('every new value survives a saved file, the workbook and the exchange file', async () => {
  const d = E.templates.ats.make(); Object.assign(of(d, 'ATS-1'), { serviceA: 400, life: true, auto: 'manual' }); const pick = q => ['Generator', 'ATS-1', 'EV charger'].map(t => { const i = of(q, t); return ['kw', 'startKva', 'spare', 'mark', 'neut', 'wcr', 'serviceA', 'life', 'auto', 'shed'].map(k => i[k] ?? null); }); const want = pick(d);
  assert.deepEqual(pick(E.clean(JSON.parse(JSON.stringify(d)))), want); assert.deepEqual(pick((await X.open(X.toWorkbook(d), 'a.xlsx')).drawing), want); assert.deepEqual(pick(M.read(JSON.parse(JSON.stringify(M.build(d, S.apply(d)))))), want);
  assert.ok(K.materials(E, d, S.apply(d)).rows.some(r => /Transfer switch, 200 A, 4-pole/.test(r.item))); const old = JSON.parse(JSON.stringify(site())); for (const i of old.items) for (const k of ['kw', 'shed', 'neut', 'wcr', 'mark', 'spare']) delete i[k]; assert.equal(of(E.clean(old), 'Gen').spare, 20);
});
test('the job sent to the install steps gives the same answer there', () => {
  for (const make of [() => site(), E.templates.ats.make, () => { const d = E.templates.house.make(); Y.insert(d, d.items.find(i => i.type === 'panel').id, { kw: 50 }); return d; }]) { const d = make(), g = d.items.find(i => i.type === 'generator'), h = Y.handoff(d, g.id), L = Y.study(d).gens[0].load, sys = G.by(G.SYSTEMS, h.job.system), o = G.load(sys, h.job.loads.map(l => ({ ...l, qty: Number(l.qty), amps: Number(l.amps), pf: Number(l.pf), lra: l.lra ? Number(l.lra) : null })), Number(h.job.spare)); assert.ok(o.ok, o.missing.join()); near(o.kw, L.kw, L.kw * .01); near(o.startKva, L.startKva, L.startKva * .06); assert.ok(o.startKva >= L.startKva * .97); }
  const odd = site(d => { of(d, 'Gen').volts = of(d, 'U').volts = 415; }); assert.equal(Y.handoff(odd, of(odd, 'Gen').id), null);
});
test('ships in every app, and the page opens without it', () => { for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'portal/src/main/resources/static/field-tools-sw.js', 'portal/src/main/resources/static/one-line.html']) assert.ok(fs.readFileSync(path.join(root, f), 'utf8').includes('one-line-standby.js'), f); });
// ---- wire sizes around a transfer switch ----
/** Supply, meter base, 200 A main, switch and panel; generator and a 100 A breaker on the second side. 80 A of load. */
function service(change = () => {}) {
  const d = E.blank(), I = (type, tag, p) => E.item(d, type, 0, 0, { tag, ...p }), run = { raceway: 'EMT', neutral: true, bond: '6 AWG', lenM: 3 }, u = I('utility', 'U', { volts: 240, phase: 1, faultKA: 10 }), b = I('switch', 'Meter', { kind: 'meter', rating: 200 }), m = I('breaker', 'Main', { rating: 200 }), a = I('ats', 'ATS', { rating: 200, neut: 'solid' }), p = I('panel', 'Panel', { rating: 200, amps: 80 }), g = I('generator', 'Gen', { volts: 240, phase: 1, kva: 22, kw: 22 }), c = I('breaker', 'GCB', { rating: 100 });
  for (const [x, y] of [[u, b], [b, m], [m, a], [g, c], [c, a], [a, p]]) E.wire(d, x.id, y.id, { ...run }); change(d); return d;
}
const solved = d => Y.apply(d, S.apply(d)), run = (d, r, a, b) => r.wires[d.wires.find(w => w.from === of(d, a).id && w.to === of(d, b).id).id], HOPS = [['U', 'Meter'], ['Meter', 'Main'], ['Main', 'ATS'], ['ATS', 'Panel'], ['Gen', 'GCB'], ['GCB', 'ATS']];
test('a light load never shrinks the wire behind a 200 A main, through a meter base and a transfer switch', () => {
  // By hand: 200 A needs 3/0 copper (200 A, 75 °C column). 100 A needs No. 3 (100 A). Before 2027-01-01 the runs to the meter and from the switch to the panel came out as No. 4 for the 80 A load.
  const want = ['3/0 AWG', '3/0 AWG', '3/0 AWG', '3/0 AWG', '3 AWG', '3 AWG'];
  for (const position of ['normal', 'emergency', 'off']) { const d = service(q => { of(q, 'ATS').position = position; }), r = solved(d); assert.deepEqual(HOPS.map(([a, b]) => run(d, r, a, b).size), want, position); assert.deepEqual(r.issues.filter(i => i.level === 'bad' && /is good for|past the largest/.test(i.text)), []); }
});
test('the raceway is worked out on both sides, whichever side is on', () => {
  // 3 × 171 + 38 = 551 mm²: over 40% of 41 EMT (515), under 40% of 53 (853). 3 × 62 + 38 = 224: over 40% of 27 EMT (215.6), under 40% of 35 (376).
  for (const position of ['normal', 'emergency']) { const d = service(q => { of(q, 'ATS').position = position; }), r = solved(d), trade = (a, b) => K.fill(d.wires.find(w => w.from === of(d, a).id && w.to === of(d, b).id), run(d, r, a, b)).trade; assert.equal(trade('ATS', 'Panel'), '53 (2 in)'); assert.equal(trade('GCB', 'ATS'), '35 (1-1/4 in)'); const list = K.materials(E, d, r); assert.ok(list.rows.some(q => q.item === 'Meter base, 200 A, single-phase')); assert.ok(list.rows.some(q => /35 .* EMT/.test(q.item))); assert.ok(!list.gaps.some(q => /no wire size/.test(q)), list.gaps.join()); }
});
test('the wire after a transfer switch suits the larger of its two supplies', () => { const d = service(q => { of(q, 'Main').rating = 100; of(q, 'GCB').rating = 200; of(q, 'Gen').kva = 48; }), r = solved(d); assert.equal(run(d, r, 'ATS', 'Panel').size, '3/0 AWG'); assert.match(run(d, r, 'ATS', 'Panel').why, /200 A of GCB/); assert.equal(run(d, r, 'Main', 'ATS').size, '3 AWG'); });
test('a size typed too small is reported on either side', () => { for (const [a, b, amps] of [['ATS', 'Panel', 200], ['GCB', 'ATS', 100], ['U', 'Meter', 200]]) { const d = service(q => { q.wires.find(w => w.from === of(q, a).id && w.to === of(q, b).id).size = '6 AWG'; }); assert.ok(solved(d).issues.some(i => i.level === 'bad' && new RegExp('6 AWG is good for 65 A, but ' + amps + ' A is needed').test(i.text)), a + ' ' + b); } });
test('the generator wire carries the nameplate current when its breaker is smaller', () => { const d = service(q => { of(q, 'Gen').kva = 36; }); near(run(d, solved(d), 'Gen', 'GCB').need, 150, .01); });
test('a switch that is the main sets the service wire', () => { const d = service(q => { q.wires = q.wires.filter(w => w.from !== of(q, 'Meter').id && w.from !== of(q, 'Main').id); q.items = q.items.filter(i => i.tag !== 'Main'); const w = E.wire(q, of(q, 'Meter').id, of(q, 'ATS').id); q.wires.splice(q.wires.indexOf(w), 1); q.wires.unshift(w); of(q, 'ATS').serviceA = 200; }), r = solved(d); assert.equal(run(d, r, 'Meter', 'ATS').size, '3/0 AWG'); assert.equal(run(d, r, 'ATS', 'Panel').size, '3/0 AWG'); });
test('a meter base smaller than the main is caught, and it survives saving, ETAP and a spreadsheet', () => {
  const small = service(q => { of(q, 'Meter').rating = 100; }); assert.ok(solved(small).issues.some(i => i.level === 'bad' && /Meter is rated 100 A, less than the 200 A of Main/.test(i.text))); assert.ok(!solved(service()).issues.some(i => /Meter is rated/.test(i.text)));
  const back = E.clean(JSON.parse(JSON.stringify(service()))); assert.ok(E.meter(of(back, 'Meter'))); assert.equal(E.meter({ type: 'switch', kind: '' }), false); assert.match(JSON.stringify(at('one-line-etap.js').toNetwork(service(), solved(service()))), /SINGLESWITCH/);
});
test('the house example has nothing to fix and a size on every run', () => { const d = E.templates.housegen.make(), r = solved(d); assert.deepEqual(r.issues.filter(i => i.level === 'bad'), []); for (const w of d.wires) assert.ok(r.wires[w.id].size, E.wireName(d, w)); });
test('a size and length on the side that is off does not stop the studies', () => { const d = E.templates.ats.make(), w = d.wires.filter(q => q.to === of(d, 'ATS-1').id)[1]; Object.assign(w, { size: '2/0 AWG', lenM: 15 }); for (const position of ['normal', 'emergency', 'off']) { of(d, 'ATS-1').position = position; assert.equal(S.apply(d).flow !== undefined, true, position); } });
// ---- one switch that feeds two things, and a service-rated transfer switch ----
const U1 = ['U', null, 'utility', { volts: 240, phase: 1, faultKA: 10 }], LEN = { lenM: 5 };
const standby = (d, to, kva = 32, amps = 150) => { const g = E.item(d, 'generator', 900, 0, { tag: 'Gen', volts: 240, phase: 1, kva, kw: kva }), c = E.item(d, 'breaker', 900, 100, { tag: 'GCB', rating: amps }); E.wire(d, g.id, c.id, { ...LEN }); E.wire(d, c.id, of(d, to).id, { ...LEN }); return d; };
test('a switch that feeds two panels does not hide the breaker ahead of it', () => {
  // By hand: 200 A needs 3/0 copper. Before 2027-01-02 the two wires ahead of the split came out as No. 4 for 80 A of load.
  for (const type of ['ats', 'switch']) { const d = E.build('split', [U1, ['Main', 'U', 'breaker', { rating: 200 }, LEN], ['SW', 'Main', type, { rating: 200 }, LEN], ['P1', 'SW', 'panel', { rating: 200, amps: 40 }, LEN], ['P2', 'SW', 'panel', { rating: 200, amps: 40 }, LEN]]), r = solved(d); for (const w of d.wires) assert.equal(r.wires[w.id].size, '3/0 AWG', type + ' ' + E.wireName(d, w)); }
});
test('the wire to a meter base with two mains carries both', () => {
  const d = E.build('two mains', [U1, ['Meter', 'U', 'switch', { rating: 400, kind: 'meter' }, LEN], ['M1', 'Meter', 'breaker', { rating: 200 }, LEN], ['M2', 'Meter', 'breaker', { rating: 200 }, LEN], ['P1', 'M1', 'panel', { rating: 200, amps: 40 }, LEN], ['P2', 'M2', 'panel', { rating: 200, amps: 40 }, LEN]]), r = solved(d);
  near(run(d, r, 'U', 'Meter').need, 400, .01); assert.match(run(d, r, 'U', 'Meter').why, /200 A of M1 \+ 200 A of M2/); assert.equal(run(d, r, 'Meter', 'M1').size, '3/0 AWG');
});
test('feeding back: a service-rated switch straight on the utility is fine, a generator on the load side is not', () => {
  for (const meter of [true, false]) for (const side of ['ATS', 'P']) for (const position of ['normal', 'emergency']) {
    const d = standby(E.build('service', [U1, ...(meter ? [['Meter', 'U', 'switch', { rating: 200, kind: 'meter' }, LEN]] : []), ['ATS', meter ? 'Meter' : 'U', 'ats', { rating: 200, serviceA: 200, neut: 'solid', wcr: 22, position }, LEN], ['P', 'ATS', 'panel', { rating: 200, amps: 40 }, LEN]]), side), r = solved(d), name = `${meter} ${side} ${position}`;
    assert.equal(r.issues.some(i => i.level === 'bad' && /feeding back/.test(i.text)), side === 'P', name); if (side === 'ATS') { assert.ok(!r.issues.some(i => /No generator reaches/.test(i.text)), name); assert.equal(run(d, r, 'GCB', 'ATS').size, '1/0 AWG', name); }
  }
});
test('600 random drawings: no wire is smaller than the breaker ahead of it, and no size depends on where the switch sits', () => {
  let s = 7, checked = 0; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, pick = a => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 600; k++) {
    let n = 0, ats = null; const rows = [U1];
    const grow = (p, depth) => { let t = depth > 4 ? 'load' : pick(['breaker', 'breaker', 'switch', 'ats', 'panel', 'load']); if (t === 'ats' && ats) t = 'switch'; const name = t + ++n, L = { lenM: 3 + Math.floor(rnd() * 20) }; if (t === 'ats') ats = name; rows.push([name, p, t, t === 'load' ? { kw: pick([2, 5, 10, 20]), pf: 1 } : t === 'panel' ? { rating: 400, amps: pick([20, 40, 80]) } : { rating: t === 'breaker' ? pick([60, 100, 200, 400]) : 400 }, L]); if (!['load', 'panel'].includes(t)) for (let c = pick([1, 1, 2, 3]); c--;) grow(name, depth + 1); };
    grow('U', 0); const d = E.build('random', rows); if (ats) standby(d, ats, pick([10, 32, 48]), pick([60, 150, 200, 400]));
    const it = id => d.items.find(i => i.id === id), guard = id => { const i = it(id); return i.type === 'breaker' ? i.rating : ['switch', 'ats'].includes(i.type) ? Math.max(0, ...d.wires.filter(w => w.to === id).map(w => guard(w.from))) : 0; };
    const sizes = ['normal', ...(ats ? ['emergency'] : [])].map(position => { const q = JSON.parse(JSON.stringify(d)); for (const i of q.items) if (i.type === 'ats') i.position = position; const r = Y.apply(q, E.calculate(q)); return d.wires.map(w => { const x = r.wires[w.id]; if (x?.need) { checked++; assert.ok(x.ampacity + 1e-6 >= Math.max(guard(w.from), x.need), `${k} ${it(w.from).tag} > ${it(w.to).tag}: ${x.size}`); } return x?.size; }); });
    if (ats) assert.deepEqual(sizes[1], sizes[0], String(k));
  } assert.ok(checked > 3000, String(checked));
});
