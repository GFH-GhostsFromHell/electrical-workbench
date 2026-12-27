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
test('the page uses only packaged files', () => { const h = fs.readFileSync(path.join(dir, 'one-line.html'), 'utf8'); for (const m of h.matchAll(/(?:src|href)="\/([\w-]+\.(?:js|css))/g)) assert.ok(fs.existsSync(path.join(dir, m[1])), m[1]); for (const f of ['one-line-studies.js', 'one-line-reports.js', 'one-line.js', 'one-line-engine.js', 'one-line-exchange.js', 'one-line-etap.js', 'one-line-panels.js', 'one-line-takeoff.js']) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /fetch\(|XMLHttpRequest/); });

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

// ---- panels and transformer sizing -------------------------------------------------------------------------------
const L = E.panels, panelOf = d => d.items.find(i => i.type === 'panel'), ckt = (v, p, kind, extra) => { const i = {}; L.add(i, kind, v, p, E.wireOhms, extra); return L.work(i, v, p, E.wireOhms).rows[0]; };
test('branch circuits get the breaker and wire worked by hand', () => {
  let q = ckt(208, 3, 'recept', { qty: 12 }); near(q.amps, 12); assert.deepEqual([q.breaker, q.size, q.poles], [15, '14 AWG', 1]);
  q = ckt(208, 3, 'light', { qty: 12 }); near(q.need, 15); assert.equal(q.breaker, 15); q = ckt(208, 3, 'light', { qty: 13 }); assert.deepEqual([q.breaker, q.size, q.notes.length], [20, '12 AWG', 0]); // 13 / 0.8 = 16.25 A
  q = ckt(208, 3, 'recept', { qty: 14 }); assert.deepEqual([q.breaker, q.notes.length], [20, 0]); q = ckt(208, 3, 'recept', { qty: 17 }); assert.match(q.notes[0], /usual 16 on a 20 A/); q = ckt(208, 3, 'recept', { qty: 13, breaker: 15 }); assert.match(q.notes[0], /usual 12 on a 15 A/);
  q = ckt(208, 3, 'ev'); assert.deepEqual([q.breaker, q.size, q.poles], [40, '8 AWG', 2]); near(q.va, 6656); // 32 / 0.8 = 40 A
  q = ckt(240, 1, 'range'); assert.equal(q.breaker, 40); near(q.need, 33.33, .01); near(q.amps, 50); q = ckt(240, 1, 'range', { each: 16 }); near(q.need, 40, .01); // 8 kW + 40 % of 4 kW
  q = ckt(600, 3, 'heat', { each: 30 }); near(q.amps, 28.87, .01); assert.deepEqual([q.breaker, q.size, q.poles], [40, '8 AWG', 3]); near(q.need, 36.08, .01);
  q = ckt(208, 3, 'motor', { each: 14 }); assert.deepEqual([q.breaker, q.size], [35, '12 AWG']); // 17.5 A of wire, breaker at or under 35 A
  q = ckt(208, 3, 'other', { each: 28, unit: 'A', material: 'aluminum' }); assert.deepEqual([q.breaker, q.size], [30, '8 AWG']);
  q = ckt(208, 3, 'recept', { qty: 12, breaker: 10 }); assert.match(q.notes[0], /too small/); q = ckt(208, 3, 'recept', { qty: 20, size: '14 AWG' }); assert.ok(q.notes.some(n => /#14 is too small/.test(n)));
});
test('a long branch circuit gets larger wire until the drop is 3 %', () => {
  const q = ckt(208, 3, 'recept', { qty: 12, lenM: 60 }), feet = 60 / .3048, drop = cm => 2 * 12 * (12.9 * feet / cm * .95 + .00005 * feet * Math.sqrt(1 - .95 ** 2)) / 120.09 * 100;
  assert.equal(q.size, '8 AWG'); assert.ok(q.upsized); near(q.drop, drop(16510), .01); assert.ok(drop(10380) > 3);
});
test('panel spaces set the phase, and balancing evens them out', () => {
  const i = {}; for (let n = 0; n < 6; n++) L.add(i, 'recept', 208, 3, E.wireOhms); let w = L.work(i, 208, 3, E.wireOhms); assert.deepEqual(w.rows.map(q => q.slots[0]).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]); near(w.unbalance, 0);
  const at = s => { const c = {}; L.add(c, 'other', 208, 3, E.wireOhms, { poles: 2 }); c.circuits[0].slot = s; return L.work(c, 208, 3, E.wireOhms); }; assert.deepEqual([at(1), at(3), at(5), at(2)].map(q => q.rows[0].on.join()), ['0,1', '1,2', '2,0', '0,1']); assert.deepEqual([at(1), at(3), at(5)].map(q => q.pairs.findIndex(v => v > 0)), [0, 1, 2]);
  i.circuits.forEach((c, n) => { c.slot = 1 + n * 6; c.qty = 12; }); assert.ok(L.work(i, 208, 3, E.wireOhms).unbalance > 190); L.balance(i, 208, 3, E.wireOhms); near(L.work(i, 208, 3, E.wireOhms).unbalance, 0);
  i.circuits[1].slot = i.circuits[0].slot; assert.ok(L.work(i, 208, 3, E.wireOhms).rows[1].notes.some(n => /share a space/.test(n)));
  const one = {}; L.add(one, 'heat', 240, 1, E.wireOhms, { poles: 3 }); w = L.work(one, 240, 1, E.wireOhms); assert.equal(w.rows[0].poles, 2); assert.equal(w.np, 2);
});
test('dwelling demand is the residential worksheet', () => {
  const d = E.templates.house.make(), i = panelOf(d), w = S.apply(d).items[i.id].panel, calc = require(path.join(dir, 'offline-calculators.js')).calculate('service/residential', { groundArea: 140, rangeKw: 12, roomHeatKw: 6, acKw: 16 * 240 * .9 / 1000, otherOver1500Kw: 8, evseKw: 7.68, voltage: 240 });
  near(w.dwelling.calculatedDemandW, calc.calculatedDemandW, .1); near(w.va * w.pf, calc.calculatedDemandW, .1); assert.equal(w.continuous, false); i.area = null; assert.match(S.apply(d).items[i.id].panel.notes[0], /living area/);
});
test('a transformer is sized from the panel below it, with growth, or from the panel rating', () => {
  const d = E.templates.panel.make(), t = tagged(d, 'T1'), lp = panelOf(d), r = E.calculate(d), x = r.items[t.id]; near(x.needKva, Math.sqrt(3) * .208 * x.outAmps, .001); near(x.spareKva, x.needKva * 1.25, .001); assert.equal(x.suggestedKva, 75);
  // Power is conserved through the transformer, and each phase is the vector sum of its circuits.
  near(r.items[t.id].kw, r.items[lp.id].kw, 1e-6); near(x.kva, x.panel === undefined ? r.items[lp.id].kva : 0, 1e-6);
  assert.equal(r.items[tagged(d, 'CB-LP').id].suggested, 225); assert.equal(r.wires[d.wires.at(-1).id].size, '4/0 AWG'); // held to the panel rating, and the wire matches it
  assert.equal(r.items[tagged(d, 'Main').id].suggested, r.items[tagged(d, 'CB-T1').id].suggested);
  delete lp.circuits; const e = E.calculate(d).items[t.id]; assert.equal(e.guessed.amps, 225); near(e.spareKva, Math.sqrt(3) * .208 * 180, .001); assert.equal(e.rating, 75);
  const one = E.build('a', [['U', null, 'utility', { volts: 208 }], ['P', 'U', 'panel', { rating: 100 }]]); L.add(panelOf(one), 'recept', 208, 3, E.wireOhms, { qty: 12 }); const y = E.calculate(one).items[tagged(one, 'U').id]; near(y.phases[0], 12, .01); near(y.phases[1], 0); near(y.phases[2], 0);
  const up = E.build('b', [['U', null, 'utility', { volts: 600 }], ['T', 'U', 'transformer', { volts: 208 }], ['P', 'T', 'panel', {}]]); L.add(panelOf(up), 'recept', 208, 3, E.wireOhms, { qty: 12 }); const p = E.calculate(up).items[tagged(up, 'T').id].phases.sort((a, b) => a - b); near(p[0], 0); near(p[1], p[2], 1e-9); near(p[2], 12 * 120.09 / 600, .01); // one secondary phase shows on two delta primary phases
});
test('panel circuits survive saving, Excel and the ETAP totals', async () => {
  for (const k of ['panel', 'house']) { const d = E.templates[k].make(), i = panelOf(d); i.circuits[0].name = 'Shop <b>'; i.circuits[1].lenM = 22; const c = E.clean(JSON.parse(JSON.stringify(d))); assert.deepEqual(panelOf(c).circuits, i.circuits); const b = (await X.open(X.toWorkbook(d), 'a.xlsx')).drawing; assert.deepEqual(panelOf(b).circuits, i.circuits); assert.equal(panelOf(b).method, i.method);
    const f = S.apply(d).flow, g = S.apply(P.fromXml(P.toXml(d).text).drawing).flow, name = E.tag(i); near(g.buses.find(z => z.name === name).mag, f.buses.find(z => z.name === name).mag, .02); assert.ok(!L.face(S.apply(d).items[i.id].panel, '<x>', 200).includes('<b>')); }
  assert.deepEqual(L.clean([{ kind: 'x' }, null, { kind: 'light', slot: 999, qty: -4, demand: 'a' }]).map(c => [c.slot, c.qty, c.demand]), [[null, 0, 100]]);
});

test('a panel shows its own circuits plus what is drawn below it, on the busiest phase', () => {
  const d = E.build('a', [['U', null, 'utility', { volts: 208, faultKA: 20 }], ['P', 'U', 'panel', { rating: 200, amps: 50, pf: .9 }], ['B', 'P', 'breaker', {}], ['X', 'B', 'load', { amps: 30, pf: .9 }]]); near(S.apply(d).items[panelOf(d).id].amps, 80, .01);
  const e = E.templates.panel.make(), r = S.apply(e), q = E.calculate(e), id = panelOf(e).id, v = r.items[id].mag / 100; near(r.items[id].amps, q.items[id].amps, q.items[id].amps * .001); near(r.items[tagged(e, 'T1').id].outAmps, q.items[id].amps, q.items[id].amps * .002); assert.ok(v > .97);
});
// ---- raceways, fault ratings, starting and materials ---------------------------------------------------------------
const K = require(path.join(dir, 'one-line-takeoff.js'));
test('raceway areas are the ones in the conduit fill tool', () => {
  const page = fs.readFileSync(path.join(dir, 'conduit-fill.html'), 'utf8'), read = k => JSON.parse(new RegExp('const ' + k + '=(\\{.*?\\});').exec(page)[1]);
  assert.deepEqual(K.WIRE, read('wirePresets')); assert.deepEqual(K.RACEWAY, read('raceways')); assert.match(page, /n===1\?53:n===2\?31:40/);
});
test('a feeder raceway is picked from its conductors', () => {
  const d = E.templates.panel.make(), w = d.wires.at(-1), x = () => E.calculate(d).wires[w.id]; w.raceway = 'EMT'; let q = K.fill(w, x()); assert.equal(x().size, '4/0 AWG'); near(q.area, 621); assert.deepEqual([q.count, q.limit, q.trade], [3, 40, '53 (2 in)']); near(q.percent, 621 / 2132 * 100, .001);
  w.neutral = true; w.bond = '4 AWG'; q = K.fill(w, x()); near(q.area, 207 * 4 + 52.5); assert.deepEqual([q.count, q.trade], [5, '63 (2-1/2 in)']); w.size = '600 kcmil'; assert.match(K.fill(w, x()).why, /No area is listed/);
});
test('a correction factor makes the wire larger and is kept everywhere', async () => {
  const d = E.templates.panel.make(), w = d.wires.at(-1), x = () => E.calculate(d).wires[w.id]; w.factor = .8; assert.equal(x().size, '300 kcmil'); near(x().ampacity, 285 * .8); w.size = '4/0 AWG'; assert.ok(E.calculate(d).issues.some(i => /4\/0 AWG is good for 184 A/.test(i.text)));
  Object.assign(w, { raceway: 'EMT', neutral: true, bond: '4 AWG', size: '' }); const i = panelOf(d); i.circuits[0].factor = .7; const keep = q => { const z = q.wires.at(-1); return [z.factor, z.raceway, z.neutral, z.bond, panelOf(q).circuits[0].factor]; };
  assert.deepEqual(keep(E.clean(JSON.parse(JSON.stringify(d)))), keep(d)); assert.deepEqual(keep((await X.open(X.toWorkbook(d), 'a.xlsx')).drawing), keep(d));
  assert.equal(ckt(208, 3, 'recept', { qty: 14, factor: .7 }).size, '10 AWG'); // 25 x 0.7 = 17.5 A is under the 20 A breaker, 35 x 0.7 = 24.5 A is not
});
test('motor starting equals a series impedance worked by hand', () => {
  const d = E.build('m', [['U', null, 'utility', { volts: 600, faultKA: 10, xr: 10 }], ['MCC', 'U', 'mcc', {}], ['CB', 'MCC', 'breaker', {}], ['M', 'CB', 'motor', { fla: 200, start: 6 }, { lenM: 60, size: '350 kcmil' }]]), q = S.motorStart(d).rows[0], ft = 60 / .3048;
  // The supply bus is held at 100 %, so only the cable is in series with the locked rotor.
  const zm = 600 / Math.sqrt(3) / 1200, m = [zm * .25, zm * Math.sqrt(1 - .0625)], z = [12.9 * ft / 350000, .00005 * ft], v = 100 * zm / Math.hypot(m[0] + z[0], m[1] + z[1]); near(q.volts, v, .01); near(q.amps, 1200 * v / 100, .1); near(q.torque, v * v / 100, .02); assert.equal(q.low, false);
  tagged(d, 'M').fla = 2000; assert.ok(S.motorStart(d).rows[0].low); const c = S.motorStart(E.templates.mcc.make()), p2 = c.rows.find(o => o.name === 'Pump 2'); assert.equal(p2.drive, 'VFD-1'); assert.equal(c.rows.find(o => o.name === 'Pump 1').other.name, 'MCC-1'); const own = S.motorStart(E.templates.plant.make()).rows.find(o => o.name === 'Mtr2'); assert.equal(own.other.name, 'Bus4'); near(own.other.mag, own.volts, 1e-9); assert.ok(own.lowBus);
});
test('fault ratings go to the next standard, and the material list adds up', () => {
  assert.deepEqual([9.9, 10, 10.1, 22.4, 201].map(v => K.rating(v, 600)), [10, 10, 14, 25, null]); assert.equal(K.rating(5, 4160), null);
  const d = E.templates.panel.make(), w = d.wires.at(-1); Object.assign(w, { raceway: 'EMT', bond: '4 AWG', neutral: true, lenM: 10 }); panelOf(d).circuits[0].lenM = 20; panelOf(d).circuits[1].lenM = 20; d.study.waste = 10; const q = K.materials(E, d, S.apply(d)), of = (g, i) => q.rows.find(o => o.group === g && o.item.includes(i));
  near(of('Feeder conductors', '#4/0 copper').qty, 44, 1e-9); near(of('Feeder conductors', '#4 copper bond').qty, 11, 1e-9); near(of('Raceway', 'EMT').qty, 11, 1e-9); near(of('Branch circuit runs', '2 × #12 copper').qty, 44, 1e-9); assert.equal(of('Panel breakers', '15 A, 1-pole').qty, 16); assert.ok(of('Transformers', '75 kVA, 600 to 208 V, three-phase')); assert.ok(q.gaps.some(g => /no length/.test(g)));
  assert.equal(K.amount({ qty: 11, unit: 'm' }, 'ft'), 37); const text = K.csv({ rows: [{ group: '=A', item: 'x "y"', qty: 2, unit: 'each' }] }, 'm'); assert.match(text, /"'=A","x ""y""","2","each"/);
});
test('an opened file never has a number changed or dropped', async () => {
  const bytes = s => new TextEncoder().encode(s), Etap = require(path.join(dir, 'one-line-etap.js')), by = (o, t) => o.drawing.items.find(i => i.tag === t);
  for (const row of fs.readFileSync(path.join(__dirname, '../resources/number-entry-cases.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#'))) {
    const [, typed, point, comma] = /^\[(.*)\]\|(.*)\|(.*)$/.exec(row), text = JSON.parse('"' + typed + '"'), want = v => v === 'refused' ? null : Number(v); assert.equal(Etap.amount(text), want(point), typed); assert.equal(Etap.amount(text, true), want(comma), typed + ' (comma)');
  }
  const motors = v => X.fromSheets({ Motors: [['ID', 'Bus', 'HP', 'kV'], ['M1', 'MCC', v, .6]] }), tx = (kva, z = 5) => X.fromSheets({ Transformers: [['ID', 'From Bus', 'To Bus', 'Prim kV', 'Sec kV', 'kVA', '%Z'], ['T1', 'A', 'B', 13.8, .6, kva, z]] });
  for (const [v, hp] of [['1,500', 1500], ['1 500', 1500], ['7 1/2', 7.5], ['7-1/2 HP', 7.5], ['50 hp', 50], ['1/2', .5], ['0,75', .75]]) assert.equal(by(motors(v), 'M1').hp, hp, v);
  for (const v of ['12,5', '40 kW', '1.2.3', '10-20', '<5', '1/0']) assert.throws(() => motors(v), e => e.message.includes('Motors sheet, M1, HP "' + v + '"'), v);
  for (const v of ['N/A', 'TBD', '-', null]) assert.equal(by(motors(v), 'M1').hp, null, String(v));
  assert.equal(by(tx('1,500 kVA', '5.75 %'), 'T1').kva, 1500); assert.equal(by(tx('1,500 kVA', '5.75 %'), 'T1').z, 5.75); assert.throws(() => tx('12,5', '5,75'), /2 numbers .*kVA "12,5"; .*%Z "5,75"/);
  assert.throws(() => X.fromSheets({ Grid: [['ID', 'Bus', 'kV'], ['U1', 'A', '480 V']] }), /kV "480 V"/); // this was 480 000 V
  const cable = (len, unit, size = '4/0') => X.fromSheets({ Cable: [['ID', 'From Bus', 'To Bus', 'Length', 'Unit', 'Size'], ['C1', 'A', 'B', len, unit, size]] }), metres = o => o.drawing.wires.find(w => w.lenM).lenM;
  near(metres(cable('1,200', 'ft')), 365.76, .001); near(metres(cable('30 m', null)), 30, .001); near(metres(cable(.5, 'km')), 500, .001); near(metres(cable('100 ft', null)), 30.48, .001); assert.throws(() => cable('30 m', 'ft'), /Length "30 m"/);
  const odd = cable(30, 'm', '35 mm2'); assert.equal(odd.drawing.wires.find(w => w.lenM).size, ''); assert.ok(odd.notes.some(n => /35 mm2/.test(n))); assert.ok(!cable(30, 'm').notes.some(n => /Wire size/.test(n)));
  assert.equal(by(X.fromSheets({ Capacitor: [['ID', 'Bus', 'Mvar'], ['C1', 'A', .5]] }), 'C1').kvar, 500);
  assert.equal(by(X.fromSheets({ Load: [['ID', 'Bus', 'kVA', '% Constant kVA'], ['L1', 'A', 50, '80%']] }), 'L1').cp, 80);
  const euro = await X.open(bytes('Load ID;Bus;kVA;kV\r\nL1;A;12,470;0,6\r\n'), 'a.csv'); assert.equal(by(euro, 'L1').kva, 12.47); assert.ok(euro.notes.some(n => /decimal sign: "12,470" as 12.47/.test(n)));
  await assert.rejects(X.open(bytes('Load ID,Bus,kVA\r\nL1,A,"12,5"\r\n'), 'a.csv'), /L1, kVA "12,5"/);
  const shop = E.templates.shop.make(), S = X.toSheets(shop), pnl = shop.items.find(i => i.type === 'panel'); S.Circuits = [['Panel ID', 'Circuit', 'Circuit Kind', 'Space', 'Poles', 'Quantity', 'Each'], [pnl.tag, 'Heater', 'other', 1, 2, 1, '12,5']]; assert.throws(() => X.fromSheets(S), /Heater, Each "12,5"/);
  const xml = Etap.toXml(shop).text, hit = /(<XFORM2W [^>]*?AnsiMVA=")([\d.]+)"/.exec(xml); assert.ok(hit); assert.throws(() => Etap.fromXml(xml.replace(hit[0], hit[1] + '12,5"')), /AnsiMVA "12,5"/); assert.ok(Etap.fromXml(xml).drawing.items.length);
});

test('a copy keeps every value and wire, with new names, and gives the same answers', () => {
  const d = E.templates.industrial.make(), motor = d.items.find(i => i.type === 'motor'), ids = E.circuit(d, motor.id), before = JSON.stringify(d), was = E.calculate(d);
  assert.ok(ids.length >= 2 && ids.every(k => !E.TYPES[d.items.find(i => i.id === k).type].bar), 'The circuit stops at the bar');
  const c = E.pick(d, ids), made = E.put(d, c, 600, 0); assert.equal(c.feeds.length, 1); assert.equal(c.roots.length, 1); E.wire(d, c.feeds[0].from, made.get(c.feeds[0].item).id, E.copyWire(c.feeds[0].wire));
  const now = E.calculate(d), copy = made.get(motor.id); assert.notEqual(copy.tag, motor.tag); assert.equal(new Set(d.items.map(i => i.tag)).size, d.items.length); assert.equal(new Set([...d.items, ...d.wires].map(i => i.id)).size, d.items.length + d.wires.length);
  near(now.items[copy.id].amps, was.items[motor.id].amps, 1e-9); for (const [k, v] of Object.entries(motor)) if (!['id', 'tag', 'x', 'y'].includes(k)) assert.deepEqual(copy[k], v, k);
  const bar = d.items.find(i => i.id === c.feeds[0].from); assert.ok(now.items[bar.id].amps > was.items[bar.id].amps); assert.equal(JSON.stringify({ ...d, items: d.items.slice(0, -ids.length), wires: d.wires.slice(0, JSON.parse(before).wires.length) }), before, 'The original is not touched');
});
test('names of copies count on from the original', () => {
  const d = E.blank(), a = (type, tag) => E.item(d, type, 0, 0, { tag }), copy = i => [...E.put(d, E.pick(d, [i.id]), 0, 0).values()][0].tag;
  a('motor', 'M3'); assert.equal(copy(a('motor', 'M2')), 'M4'); assert.equal(copy(a('panel', 'LP-09')), 'LP-10'); assert.equal(copy(a('motor', 'Booster')), 'Booster 2'); assert.equal(copy(a('load', '')), 'LD1');
});
test('a drawing never grows past what it can open again', () => {
  const d = E.blank(); for (let k = 0; k < 300; k++) E.item(d, 'load', k * 150, 0); const c = E.pick(d, d.items.map(i => i.id)); assert.throws(() => E.put(d, c, 0, 200), /500 items/); assert.equal(d.items.length, 300); assert.ok(E.clean(d));
});
