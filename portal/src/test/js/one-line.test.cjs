'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test');
const dir = path.join(__dirname, '../../main/resources/static'), E = require(path.join(dir, 'one-line-engine.js')), X = require(path.join(dir, 'one-line-exchange.js'));
const near = (a, b, tol = .1) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);
const run = d => { const r = E.calculate(d); return { r, item: t => r.items[d.items.find(i => i.tag === t).id], wire: t => r.wires[d.wires.find(w => w.tag === t).id] }; };

test('industrial layout gives the hand-worked values', () => {
  const d = E.templates.industrial.make(), { r, item, wire } = run(d);
  assert.deepEqual(['TX1', 'TX2', 'TX3'].map(t => item(t).rating), [750, 150, 75]);
  near(item('TX1').fullPrimary, 27.06); near(item('TX1').fullSecondary, 721.7); near(item('TX2').fullPrimary, 144.3); near(item('TX3').fullPrimary, 125); near(item('TX3').fullSecondary, 312.5);
  for (const [w, a] of [['i', 65], ['j', 33.75], ['k', 86.8], ['l', 35], ['h', 185.55]]) near(wire(w).need, a, .01);
  assert.deepEqual(['CB-M1', 'CB-M2', 'CB-M3', 'CB-M4'].map(t => item(t).suggested), [150, 40, 100, 70]);
  near(item('TX1').outFaultKA, 28.8675, .001); // same as the System Designer fixture: 721.7 A / 2.5 %
  near(item('TX2').needKva, 146.5); near(item('TX3').needKva, 54.55); // 54.72 when power factor is ignored
  assert.equal(r.issues.some(i => i.level === 'bad'), false);
  assert.equal(wire('a').size, undefined, 'no low-voltage conductor is offered at 16 kV');
});
test('point-to-point faults agree with an independent calculation', () => {
  const d = E.blank(), u = E.item(d, 'utility', 0, 0, { volts: 600, faultKA: 20, xr: 10 }), b = E.item(d, 'bus', 0, 0), t = E.item(d, 'transformer', 0, 0, { volts: 208, kva: 75, z: 5, xr: 3 }), l = E.item(d, 'panel', 0, 0, { amps: 10 });
  E.wire(d, u.id, b.id, { lenM: 30.48, size: '1/0 AWG' }); E.wire(d, b.id, t.id); E.wire(d, t.id, l.id);
  const zs = 600 / Math.sqrt(3) / 20000, k = Math.hypot(1, 10), R = zs / k + 12.9 * 100 / 105600, Xo = zs / k * 10 + .005, r = E.calculate(d);
  near(r.items[b.id].faultKA, 600 / Math.sqrt(3) / Math.hypot(R, Xo) / 1000, .001);
  const q = (208 / 600) ** 2, zt = .05 * 208 * 208 / 75000, m = Math.hypot(1, 3); near(r.items[l.id].faultKA, 208 / Math.sqrt(3) / Math.hypot(R * q + zt / m, Xo * q + zt / m * 3) / 1000, .001);
});
test('single-phase loads are put on the highest phase, not averaged', () => {
  const d = E.blank(), u = E.item(d, 'utility', 0, 0, { volts: 600 }), b = E.item(d, 'bus', 0, 0); E.wire(d, u.id, b.id);
  const add = p => E.wire(d, b.id, E.item(d, 'load', 0, 0, { amps: 100, pf: 1, phase: 1, pair: p }).id); add('AB'); near(E.calculate(d).items[u.id].amps, 100); add('BC'); near(E.calculate(d).items[u.id].amps, 173.2);
  add('CA'); const x = E.calculate(d).items[u.id]; near(x.amps, 173.2); near(Math.min(...x.phases), 173.2); near(x.kva, 180);
});
test('open devices, loops and wires drawn backwards', () => {
  const d = E.templates.standby.make(), g = d.items.find(i => i.tag === 'Emergency'), n = d.items.find(i => i.tag === 'Normal'); assert.equal(E.calculate(d).issues.filter(i => i.level === 'bad').length, 0);
  g.open = false; assert.match(E.calculate(d).issues[0].text, /more than one closed path/); n.open = true; const r = E.calculate(d); assert.equal(r.issues.filter(i => i.level === 'bad').length, 0); near(r.items[d.items.find(i => i.type === 'generator').id].amps, 70.6);
  for (const w of d.wires) [w.from, w.to] = [w.to, w.from]; near(E.calculate(d).items[d.items.find(i => i.type === 'generator').id].amps, 70.6);
});
test('problems are reported', () => {
  const d = E.templates.shop.make(), set = (t, p) => Object.assign(d.items.find(i => i.tag === t), p); set('TX1', { kva: 15 }); set('Main', { rating: 60, kaic: 10 }); d.wires.find(w => w.to === d.items.find(i => i.tag === 'Compressor').id).size = '14 AWG'; E.item(d, 'motor', 0, 0);
  const text = E.calculate(d).issues.map(i => i.text).join('\n'); for (const m of [/TX1 is overloaded/, /Main is rated 60 A but carries/, /Main can interrupt 10 kA/, /14 AWG is good for 20 A/, /M1 is not connected to a supply/]) assert.match(text, m);
  assert.deepEqual(E.calculate(E.blank()).issues, []);
});
test('ETAP workbook comes back as the same drawing, and its element sheets alone give the same loads', async () => {
  const sum = d => { const r = E.calculate(d); return d.items.map(i => { const x = r.items[i.id]; return [i.tag, i.type, x.live, E.fmt(x.amps), E.fmt(x.faultKA), E.fmt(x.drop), x.suggested ?? null, x.rating ?? null].join(); }).sort(); };
  for (const k of ['industrial', 'shop', 'standby']) {
    const d = E.templates[k].make(); d.items.forEach(i => { i.x -= 400; i.y -= 200; }); const back = await X.open(X.toWorkbook(d), k + '.xlsx'); assert.deepEqual(sum(back.drawing), sum(d)); assert.deepEqual(back.drawing.items.map(i => [i.tag, i.x, i.y].join()).sort(), d.items.map(i => [i.tag, i.x, i.y].join()).sort()); assert.deepEqual(back.notes, []);
    const s = X.toSheets(d); for (const q of ['Drawing', 'Panels', 'Protection']) delete s[q]; const e = X.fromSheets(s, 'etap').drawing, source = q => { const r = E.calculate(q); return Math.max(...q.items.filter(i => E.TYPES[i.type].source).map(i => r.items[i.id].amps)); }; near(source(e), source(d), .01);
  }
  assert.deepEqual(X.toSheets(E.templates.industrial.make())['2-Winding Transformer'][0].slice(0, 7), ['Transformer ID', 'Primary Bus', 'Secondary Bus', 'Prim kV', 'Sec kV', 'kVA', '%Z']);
});
test('spreadsheets with other headings and no supply open', () => {
  const { drawing: d, notes } = X.fromSheets({ BUS: [['Project X'], ['ID', 'Nominal kV'], ['MCC-1', .6], ['SWGR', '4.16'], ['PP-1', .208]], XFMR2W: [['ID', 'From Bus', 'To Bus', 'Prim. kV', 'Sec. kV', 'Rated MVA', '% Z'], ['T1', 'SWGR', 'MCC-1', 4.16, .6, 1, 5.75]], CABLE: [['ID', 'From Bus', 'To Bus', 'Length', 'Unit', 'Size'], ['C1', 'MCC-1', 'P-101', 50, 'm', '#2']], INDMOTOR: [['ID', 'Bus', 'HP', '% PF', '% Eff'], ['P-101', 'MCC-1', 50, 85, 93]], LUMPEDLOAD: [['ID', 'Bus', 'kVA', 'PF'], ['L1', 'MCC-1', '100', .9]] }, 'x');
  const r = E.calculate(d), of = t => r.items[d.items.find(i => i.tag === t).id]; assert.equal(of('SWGR').v, 4160); assert.equal(of('T1').rating, 1000); near(of('L1').amps, 96.2); near(of('P-101').amps, 50 * 746 / (Math.sqrt(3) * 600 * .85 * .93)); assert.ok(notes.some(n => /no supply/.test(n))); assert.equal(d.unit, 'm');
});
test('CSV, saved drawings and System Designer projects open; other files are refused with a reason', async () => {
  const bytes = s => new TextEncoder().encode(s), c = await X.open(bytes('Cable ID,From Bus,To Bus,Length,Size\r\n"C,1",MDP,LP1,"1,200",4/0\r\n'), 'a.csv'); assert.equal(c.drawing.wires.find(w => w.tag === 'C,1').size, '4/0 AWG'); near(c.drawing.wires.find(w => w.lenM).lenM, 365.76);
  const d = E.templates.shop.make(), again = (await X.open(bytes(JSON.stringify(d)), 'a.json')).drawing; assert.equal(again.items.length, d.items.length);
  const old = E.clean({ schema: 1, nodes: [{ id: 's', parent: null, type: 'source', label: 'S', voltage: 600, phase: 3 }, { id: 'f', parent: 's', type: 'feeder', label: 'F', length: 100, runs: 2 }, { id: 'm', parent: 'f', type: 'motor', label: 'M', amps: 20, duty: 1.25, oc: 2.5, continuous: true }] }); assert.equal(old.items.length, 2); near(old.wires[0].lenM, 30.48); assert.equal(old.wires[0].sets, 2);
  for (const [b, m] of [[bytes('{"schema":"other"}'), /not a one-line/], [bytes('{bad'), /damaged/], [bytes('hello'), /No equipment/], [new Uint8Array([0xD0, 0xCF, 1]), /ETAP project file/], [new Uint8Array([0x50, 0x4B, 3, 4, 9]), /not an Excel/]]) await assert.rejects(X.open(b, 'x'), m);
  assert.throws(() => E.clean({ schema: 'ewb.one-line.v1', items: [{ id: 'a', type: '__proto__' }], wires: [] }), /cannot read/);
  d.items[1].tag = d.items[0].tag; assert.throws(() => X.toWorkbook(d), /both named/);
});
test('the page uses only packaged files', () => { const h = fs.readFileSync(path.join(dir, 'one-line.html'), 'utf8'); for (const m of h.matchAll(/(?:src|href)="\/([\w-]+\.(?:js|css))/g)) assert.ok(fs.existsSync(path.join(dir, m[1])), m[1]); for (const f of ['one-line-studies.js', 'one-line-reports.js', 'one-line.js', 'one-line-engine.js', 'one-line-exchange.js', 'one-line-etap.js']) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /fetch\(|XMLHttpRequest/); });

// ---- studies ----
const S = require(path.join(dir, 'one-line-studies.js')), tagged = (d, t) => d.items.find(i => i.tag === t), at = (f, t) => f.buses.find(b => b.name === t);
test('load flow equals a printed ETAP 19.5 report for a looped two-source system', () => {
  const d = E.templates.transmission.make(), f = S.loadFlow(d); assert.ok(f.ok); const half = .0005001;
  // Bus, % magnitude, angle, then generation or load in MW and Mvar, as printed.
  for (const [b, mag, ang] of [['Bus1', 100, 0], ['Bus2', 96.824, -3.1], ['Bus3', 95.445, -4.1], ['Bus4', 95.445, -4.1], ['Bus5', 96.942, -3], ['Bus6', 100, 0], ['Bus8', 93.21, -6.7]]) { near(at(f, b).mag, mag, half); near(at(f, b).ang, ang, .0501); }
  for (const [b, p, q] of [['Bus1', 79.554, 50.981], ['Bus6', 57.938, 36.789]]) { near(at(f, b).gen[0], p, half); near(at(f, b).gen[1], q, half); } near(at(f, 'Bus8').load[0], 136.839, half); near(at(f, 'Bus8').load[1], 66.274, half);
  for (const [a, b, p, q, amp] of [['Bus2', 'Bus4', 39.777, 22.589, 79.1], ['Bus2', 'Bus1', -79.554, -45.178, 158.1], ['Bus3', 'Bus2', -39.595, -21.576, 79.1], ['Bus3', 'Bus5', -28.825, -15.552, 57.4], ['Bus5', 'Bus4', 28.969, 16.353, 57.4], ['Bus5', 'Bus6', -57.938, -32.707, 114.9]]) { const w = at(f, a).flows.find(x => f.buses[x.to].name === b); near(w.s[0], p, half); near(w.s[1], q, half); near(w.amps, amp, .0501); }
  tagged(d, 'CB-T4').open = true; const g = S.loadFlow(d); near(at(g, 'Bus2').mag, 96.67, .005); near(at(g, 'Bus5').mag, 96.79, .005); near(g.load[0], 125.728, .001); near(g.load[1], 60.893, .001);
});
test('three-phase, line-line and line-ground faults equal the printed ETAP report', () => {
  const b = S.shortCircuit(E.templates.transmission.make()).buses.find(x => x.name === 'Bus8'); near(b.three, 8.735, .0015); near(b.ll, 7.49, .0015); near(b.lg, 11.758, .0015);
  for (const f of b.from) { near(f.three, 4.367, .0015); near(f.lg, 5.879, .0015); near(f.v, 20.88, .01); }
});
test('plant load flow stays within a quarter percent of ETAP with inferred motor data', () => {
  const d = E.templates.plant.make(), check = want => { const f = S.loadFlow(d); assert.ok(f.ok); for (const [b, v] of Object.entries(want)) near(at(f, b).mag, v, .25); }; check({ Bus2: 93.85, Bus4: 91.57, Bus7: 91.43, Bus9: 90.6 }); assert.equal(S.alerts(d, S.loadFlow(d)).length, 5);
  tagged(d, 'T1').tap = 2.5; for (const [b, q] of [['Bus2', 400], ['Bus4', 200], ['Bus8', 200], ['Bus7', 100], ['Bus9', 100]]) E.wire(d, tagged(d, b).id, E.item(d, 'capacitor', 0, 0, { kvar: q }).id);
  check({ Bus2: 98.912, Bus4: 98.974, Bus8: 98.721, Bus7: 98.755, Bus9: 100.075 }); assert.deepEqual(S.alerts(d, S.loadFlow(d)).map(a => a.device + a.what), ['T6Overload']);
  tagged(d, 'T6').kva = 140; check({ Bus2: 98.92, Bus4: 99.128, Bus8: 98.896, Bus7: 98.956, Bus9: 99.906 }); assert.equal(S.alerts(d, S.loadFlow(d)).length, 0);
});
test('capacitor banks bring the plant inside its limits, and the yearly sum adds up', () => {
  const d = E.templates.plant.make(), n = d.items.length, r = S.placeCapacitors(d, ['Bus2', 'Bus4', 'Bus7', 'Bus8', 'Bus9'].map(t => tagged(d, t).id)); assert.ok(r.ok && r.met); assert.equal(d.items.length, n); for (const b of r.after.buses.filter(b => b.bar && b.kind !== 'swing')) assert.ok(b.mag >= 98 && b.mag <= 102, b.name);
  near(r.years.at(-1).sum, 10 * (r.saving - r.yearly) - r.buy - r.install, .01); assert.equal(S.placeCapacitors(d, []).ok, false);
});
test('feeder faults, relay times and starting settings match the worked protection assignment', () => {
  const d = E.templates.feeder.make(), c = S.coordination(d), p = k => c.points.find(q => q.at === k); for (const [k, a] of [[0, 20046.88], [1, 4922.71], [2, 2749.6], [3, 1905.2], [4, 1457.18], [5, 1179.64], [7, 854.15], [8, 750.58]]) assert.ok(Math.abs(p(k).amps / a - 1) < .0005, k + ' km ' + p(k).amps);
  near(p(6).amps, 4800 / Math.sqrt(3) / Math.hypot(6 * .277, .06 * 2.304 + 6 * .352), .5); // 990.6 A; the assignment's 900.86 A does not follow from its own impedances
  near(p(0).times[0].t, .5987, .0005); near(p(1).times[0].t, .929, .001); near(S.relayTime({ curve: 'U4', pickup: 600, dial: 4 }, 854.15), 4 * (.0352 + 5.67 / ((854.15 / 600) ** 2 - 1)), 1e-9); assert.equal(p(4).times[1], null); assert.equal(S.relayTime({ curve: 'U3', pickup: 600, dial: 6 }, 600), null);
  near(c.transformers[0].fla, 1202.81); near(c.transformers[1].fla, 90.2); assert.equal(c.margins[0].ok, true); const s = t => { const q = S.suggestRelay(d, tagged(d, t)); return [q.pickup, q.inst, q.instB]; }; assert.deepEqual(s('F1'), [600, 3937, 2914]); assert.deepEqual(s('F1R1'), [600, 4350, 2200]);
});
test('studies agree with the quick radial estimate where both apply', () => {
  const d = { ...E.templates.shop.make(), motorFault: false }, a = E.calculate(d), b = S.apply(d); for (const i of d.items.filter(i => i.type !== 'utility')) { near(b.items[i.id].faultKA, a.items[i.id].faultKA, .005); near(b.items[i.id].drop, a.items[i.id].drop, .15); }
});
test('hopeless and odd systems give a reason, not a number', () => {
  const d = E.templates.shop.make(); tagged(d, 'Unit heater').kw = 9000; Object.assign(d.wires.find(w => w.to === tagged(d, 'Unit heater').id), { size: '8 AWG', sets: 1 }); const r = S.apply(d); assert.equal(r.flow.ok, false); assert.ok(r.issues.some(i => /no solution/.test(i.text)));
  assert.equal(S.apply(E.blank()).flow.buses.length, 0); const g = E.blank(), u = E.item(g, 'generator', 0, 0, { mode: 'mvar', mw: .1 }), l = E.item(g, 'load', 0, 0, { kva: 50 }); E.wire(g, u.id, l.id); const q = S.loadFlow(g); assert.ok(q.ok && q.notes.some(n => /balances/.test(n.text)));
});
test('transfer switch feeds from one side at a time', () => {
  const d = E.blank(), a = E.item(d, 'utility', 0, 0), g = E.item(d, 'generator', 0, 0, { kva: 100 }), s = E.item(d, 'ats', 0, 0), l = E.item(d, 'load', 0, 0, { amps: 50 }); E.wire(d, a.id, s.id); E.wire(d, g.id, s.id); E.wire(d, s.id, l.id);
  const amps = i => S.apply(d).items[i.id].amps; near(amps(a), 50); near(amps(g), 0); s.position = 'emergency'; near(amps(a), 0); near(amps(g), 50); s.position = 'off'; assert.equal(S.apply(d).items[l.id].live, false);
});
test('new equipment, relay settings and study limits survive the ETAP workbook and saved files', async () => {
  const sig = d => d.items.map(({ id, notes, ...o }) => JSON.stringify(Object.fromEntries(Object.entries(o).sort()))).sort();
  for (const k of ['mcc', 'plant', 'transmission', 'feeder']) { const d = E.templates[k].make(), b = await X.open(X.toWorkbook(d), 'a.xlsx'); assert.deepEqual(sig(b.drawing), sig(d), k); assert.deepEqual(b.drawing.study, d.study); assert.deepEqual(b.notes, []); assert.deepEqual(sig(E.clean(JSON.parse(JSON.stringify(d)))), sig(d));
    const s = X.toSheets(d); for (const q of ['Drawing', 'Panels', 'Protection', 'Settings']) delete s[q]; const e = S.loadFlow(X.fromSheets(s, 'etap').drawing), f = S.loadFlow(d); for (const b2 of f.buses.filter(x => x.bar)) near(at(e, b2.name).mag, b2.mag, .001); }
  assert.ok(['Transmission Line', 'Static Load', 'Settings', 'Report Load Flow', 'Report Short Circuit'].every(q => q in X.toSheets(E.templates.transmission.make())));
});
test('revisions are kept, and damaged ones are dropped', () => {
  const d = E.templates.shop.make(); d.revisions = [{ name: 'Revision 1', at: 1, items: d.items, wires: d.wires }, { name: 'bad', items: [{ type: 'x' }], wires: [] }]; const c = E.clean(JSON.parse(JSON.stringify(d))); assert.deepEqual(c.revisions.map(r => r.name), ['Revision 1']); assert.equal(c.revisions[0].items.length, d.items.length);
});
test('one-line results agree with the app\'s separate calculators', () => {
  const calc = require(path.join(dir, 'offline-calculators.js')), html = fs.readFileSync(path.join(dir, 'circuit-sizing.html'), 'utf8'), k = Number(/id="kOhmCircularMilPerFoot"[^>]*value="([\d.]+)"/.exec(html)[1]);
  const cm = 26240, z = E.wireOhms({ lenM: 100 * E.FT, material: 'copper' }, '6 AWG', 1); near(z.re, k * 100 / cm, 1e-9); // same K factor as Circuit Sizing
  const d = E.templates.feeder.make(), t = d.items.find(i => i.tag === 'T1'), one = calc.calculate('transformer', { kva: 10000, primaryVoltage: 44000, secondaryVoltage: 4800, phases: 3 }); near(S.coordination(d).transformers[0].fla, one.secondaryCurrentA, .01); near(E.calculate(d).items[t.id].fullPrimary, one.primaryCurrentA, .01);
  const c = E.blank(), u = E.item(c, 'utility', 0, 0, { volts: 600 }), b = E.item(c, 'bus', 0, 0), l = E.item(c, 'load', 0, 0, { kw: 100, pf: .8 }), q = calc.calculate('capacitor-bank', { kw: 100, existingPf: .8, targetPf: .95, voltage: 600 }), cap = E.item(c, 'capacitor', 0, 0, { kvar: q.requiredKvar }); E.wire(c, u.id, b.id); E.wire(c, b.id, l.id); E.wire(c, b.id, cap.id);
  const r = S.apply(c); near(r.items[u.id].pf, .95, .0001); near(r.items[cap.id].amps, q.capacitorCurrentA, .01);
});

// ---- ETAP 19.0.1 ------------------------------------------------------------------------------------------------
// These drawings were exported by this app, imported into ETAP 19.0.1 with DataX > Import XML and solved there on 2026-12-24.
const P = require(path.join(dir, 'one-line-etap.js'));
test('load flow equals ETAP 19.0.1 for the exported examples', () => {
  const etap = { transmission: { Bus2: 96.824, Bus5: 96.942, Bus4: 95.445, Bus8: 93.21, Bus3: 95.445 }, plant: { Bus2: 93.851, Bus4: 91.667, Bus8: 91.381, Bus7: 91.548, Bus9: 90.711 }, mcc: { 'SWGR-1': 98.861, 'MCC-1': 97.582 }, feeder: { 'Station bus': 99.833, Customer: 91.844 }, shop: { 'Panel A': 98.489 } };
  for (const [k, want] of Object.entries(etap)) { const f = S.apply(E.templates[k].make()).flow; for (const [name, v] of Object.entries(want)) near(f.buses.find(b => b.name === name).mag, v, .0011); }
});
test('short circuit equals ETAP 19.0.1 with motors running and taps off nominal', () => {
  const row = (d, n) => { const b = S.apply(d).short.buses.find(q => q.name === n); return [b.three, b.ll, b.lg, b.llg]; }, same = (a, b, tol) => a.forEach((x, i) => assert.ok(Math.abs(x / b[i] - 1) < tol, a + ' vs ' + b));
  same(row(E.templates.mcc.make(), 'MCC-1'), [13.338, 11.551, 14.306, 13.888], .001); same(row(E.templates.mcc.make(), 'SWGR-1'), [6.799, 5.888, 6.845, 6.829], .001);
  same(row(E.templates.shop.make(), 'Splitter'), [18.107, 15.681, 18.071, 18.088], .001); same(row(E.templates.shop.make(), 'Panel A'), [2.826, 2.447, 2.809, 2.872], .001); same(row(E.templates.feeder.make(), 'Customer'), [.751, .65, .456, .673], .003);
  // A second supply, a voltage-controlled generator and taps of -2.5 % and +2.5 %.
  const d = E.build('Taps', [['Grid', null, 'utility', { volts: 13800, faultKA: 20, xr: 15, faultLG: 18 }], ['MV', 'Grid', 'bus', {}], ['TA', 'MV', 'transformer', { volts: 4160, kva: 3000, z: 6, xr: 9, tap: -2.5, tapS: 2.5 }], ['B4', 'TA', 'bus', {}], ['Cap', 'B4', 'capacitor', { kvar: 600 }], ['LA', 'B4', 'load', { kva: 1500, pf: .8, cp: 30 }]]), g = E.item(d, 'generator', 0, 0, { tag: 'GV', volts: 13800, kva: 5000, xd: 16, mode: 'voltage', mw: 1.5 }); E.wire(d, g.id, tagged(d, 'MV').id);
  near(S.apply(d).flow.buses.find(b => b.name === 'B4').mag, 104.209, .0011);
});
test('an ETAP file keeps every connection ETAP needs', () => {
  for (const k of Object.keys(E.templates)) { if (k === 'blank') continue; const { els, joins } = P.toNetwork(E.templates[k].make()), pins = new Set();
    assert.equal(new Set(els.map(e => e.id.toUpperCase())).size, els.length); assert.ok(els.every(e => e.id.length <= 25));
    for (const [a, b] of joins) { assert.ok(!(a[0].bus && b[0].bus), k + ': two buses joined directly'); for (const [e, n] of [a, b]) { const q = e.n + ':' + n; assert.ok(!pins.has(q), k + ': ' + e.id + ' pin ' + n + ' used twice'); pins.add(q); } } }
  const d = E.blank(), a = E.item(d, 'bus', 0, 0), b = E.item(d, 'bus', 100, 0); E.wire(d, a.id, b.id); assert.equal(P.toNetwork(d).els.filter(e => e.kind === 'SINGLESWITCH').length, 1);
  assert.throws(() => P.toXml(E.blank()), /empty/); b.tag = a.tag; assert.throws(() => P.toXml(d), /both named/);
});
test('ETAP XML comes back with the same voltages and faults', async () => {
  for (const k of ['transmission', 'plant', 'mcc', 'feeder', 'shop', 'standby']) { const d = E.templates[k].make(), t = P.toXml(d).text, b = await X.open(new TextEncoder().encode(t), 'x.xml'), f = S.apply(d), g = S.apply(b.drawing); assert.deepEqual(b.notes, []);
    if (['plant', 'shop', 'transmission'].includes(k)) assert.equal(b.drawing.items.length - b.drawing.items.filter(i => / load$/.test(i.tag)).length, d.items.length, k);
    for (const q of f.flow.buses.filter(q => q.bar)) near(g.flow.buses.find(z => z.name === q.name).mag, q.mag, .001); for (const q of f.short.buses.filter(q => q.bar)) assert.ok(Math.abs(g.short.buses.find(z => z.name === q.name).three / q.three - 1) < .001, k); E.clean(JSON.parse(JSON.stringify(b.drawing))); }
});
test('ETAP equipment this app does not draw is reported, not guessed', async () => {
  const el = (t, id, n, a = '') => `<${t} ID="${id}" IID="${n}" LocX_D2D="${n * 100}" LocY_D2D="${n * 100}" ${a}/>`, on = (a, p, b, q) => { const [A, i] = a.split('/'), [B, j] = b.split('/'); return `<CONNECT FromElement="${A}" FromIID="${i}" FromPin="${p}" ToElement="${B}" ToIID="${j}" ToPin="${q}"/>`; };
  const doc = c => new TextEncoder().encode('<?xml version="1.0"?><PDE Flat="1" ProjectName="T &amp; D"><COMPONENTS>' + c[0] + '</COMPONENTS><CONNECTIONS>' + c[1] + '</CONNECTIONS></PDE>');
  const { drawing: d, notes } = await X.open(doc([el('UTIL', 'U', 1, 'KV="13.8" ThreePhase="500000" OnePhase="500000" ThreePhaseXoverR="12"') + el('CXFORM', 'CT', 2) + el('HVCB', 'CB', 3, 'PdeStatus="Closed" Contin="1200"') + el('BUS', 'B', 4, 'ContinuousAmp="1200"') + el('CABLE', 'C9', 5, 'LengthValue="1000" CableLengthUnit="0" CabSize="4/0" PhaseValue="1" OhmsPerLengthValue="1000" RPosValue="0.5" XPosValue="0.5"') + el('BUS', 'B2', 6) + el('XFORM3W', 'T3', 7, 'PrimkV="13.8" SeckV="4.16" TerkV="0.6" PrimkVA="2000" SeckVA="1500" TerkVA="500" PSPosZ="6" PTPosZ="7"') + el('BUS', 'S', 8) + el('BUS', 'T', 9) + el('WTGEN', 'W', 10) + el('INDMOTOR', 'Off', 11, 'InService="false"'),
    on('CXFORM/2', 0, 'UTIL/1', 0) + on('CXFORM/2', 1, 'HVCB/3', 0) + on('HVCB/3', 1, 'BUS/4', 0) + on('CABLE/5', 0, 'BUS/4', 1) + on('CABLE/5', 1, 'BUS/6', 0) + on('XFORM3W/7', 0, 'BUS/4', 2) + on('XFORM3W/7', 1, 'BUS/8', 0) + on('XFORM3W/7', 2, 'BUS/9', 0) + on('WTGEN/10', 0, 'BUS/4', 3)]), 'x.xml');
  assert.equal(d.name, 'T & D'); assert.equal(tagged(d, 'C9').type, 'line'); near(tagged(d, 'C9').r, .5, 1e-6); near(tagged(d, 'U').faultKA, 20.92, .01);
  const f = S.apply(d).flow; assert.ok(f.ok); for (const [n, v] of [['B', 13.8], ['B2', 13.8], ['S', 4.16], ['T', .6]]) near(f.buses.find(b => b.name === n).kv, v, 1e-6);
  for (const w of [/three windings/, /exact ohms/, /wind turbine/, /Out of service.*Off/]) assert.ok(notes.some(n => w.test(n)), String(w));
  await assert.rejects(X.open(new TextEncoder().encode('<?xml version="1.0"?><html/>'), 'a.xml'), /not an ETAP one-line/);
});
