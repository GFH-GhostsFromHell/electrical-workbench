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
test('the page uses only packaged files', () => { const h = fs.readFileSync(path.join(dir, 'one-line.html'), 'utf8'); for (const m of h.matchAll(/(?:src|href)="\/([\w-]+\.(?:js|css))/g)) assert.ok(fs.existsSync(path.join(dir, m[1])), m[1]); for (const f of ['one-line.js', 'one-line-engine.js', 'one-line-exchange.js']) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /fetch\(|XMLHttpRequest/); });
