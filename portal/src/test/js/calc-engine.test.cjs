'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dir = path.resolve(__dirname, '../../main/resources/static'), X = require(path.join(dir, 'calc-modules.js')), calc = require(path.join(dir, 'offline-calculators.js')), S = require(path.join(dir, 'splitter-planner.js')), T = require(path.join(dir, 'transformer-loads.js')), { circuitReview } = require(path.join(dir, 'circuit-review-math.js')), E = require(path.join(dir, 'one-line-engine.js'));
const job = X.job('motor-circuit'), near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, a + ' is not ' + b);
const PANEL = { flcA: 27, volts: 600, branchM: 40, panelKA: 18 }, FULL = { flcA: 52, volts: 208, branchM: 60, supply: 'transformer', primaryV: 600, othersA: [12, 8], feederM: 15, zPct: 4 };
const done = v => { const r = X.solve(job, v); assert.equal(r.status, 'done', JSON.stringify([r.errors, r.missing])); return Object.fromEntries(Object.entries(r.steps).map(([k, s]) => [k, s.outputs])); };

test('a motor from a panel, worked by hand', () => {
  const o = done(PANEL);
  // 27 × 1.25 = 33.75 A of wire. 27 × 1.75 = 47.25, so 45 A fuses. 27 × 1.15 = 31.05 A.
  assert.equal(o.motor.wireNeedA, 33.75); assert.equal(o.motor.deviceA, 45); assert.equal(o.motor.overloadA, 31.05); assert.equal(o.branch.size, '10 AWG');
  // √3 × 12.9 × 27 × (40 ÷ 0.3048) ÷ 10380
  near(o.branch.dropV, Math.sqrt(3) * 12.9 * 27 * (40 / .3048) / 10380, 1e-4); near(o.branch.dropPct, 1.2712, 1e-3);
  near(o.fault.panelKA, 18 + 4 * 27 / 1000, 1e-6); assert.equal(o.fault.totalDropPct, null); assert.equal(o.transformer, null);
});
test('a motor, its feeder and a transformer, worked by hand', () => {
  const o = done(FULL);
  assert.equal(o.group.needA, 85); assert.equal(o.group.runningA, 72); assert.equal(o.group.deviceMaxA, 110); // 52 × 1.25 + 20; 52 × 1.75 + 20 = 111
  assert.equal(o.transformer.kva, 45); near(o.transformer.needKva, Math.sqrt(3) * 208 * 85 / 1000); // 30.6 kVA
  assert.equal(o.protection.secondaryDeviceA, 150); assert.equal(o.feederDevice.deviceA, 110);
  assert.ok(o.feeder.ampacityA >= 156.13, 'the secondary conductor rule sets the feeder wire'); assert.equal(o.branch.larger, true); assert.ok(o.branch.dropPct <= 3);
  // At the transformer 45 kVA and 4% give 3.12 kA. Wire takes some away and the motors add 0.288 kA.
  assert.ok(o.fault.panelKA < 45000 / (Math.sqrt(3) * 208) / .04 / 1000 + .288 && o.fault.panelKA > 2.9); assert.ok(o.fault.motorKA < o.fault.panelKA);
});
test('every step gives the same answer as the calculator it stands for', () => {
  let n = 0;
  for (const flcA of [1.4, 4.8, 9.6, 14, 21, 27, 40, 52, 65, 96, 124, 180, 240]) for (const volts of [208, 480, 600]) for (const device of ['fuse', 'breaker', 'fast']) for (const metal of ['copper', 'aluminum']) for (const failsToStart of [false, true]) {
    const o = done({ ...FULL, flcA, volts, device, metal, failsToStart, branchM: 5, feederM: 5 }), e = S.equipment({ type: 'motor', amps: flcA, duty: 1.25, protect: device, fails: failsToStart }, 0, { volts, phases: 3, metal, factor: 1 }), [, factor] = S.MOTOR[device];
    assert.equal(o.motor.deviceA, e.device); assert.equal(o.wire.size, e.wire.size); near(o.motor.wireNeedA, e.need, .01);
    const g = calc.calculate('multi-motor-detailed', { motors: [flcA, 12, 8].map(flc => ({ flc, continuous: true, branchOcpdFactor: factor })) }); assert.equal(o.group.needA, g.splitterSupplyAmpacityA); assert.equal(o.group.deviceMaxA, g.feederOcpdStandardMaximumA);
    const t = T.calculate({ three: true, pv: 600, sv: volts, spare: 0, loads: [{ name: 'x', type: 'General', qty: 1, load: g.splitterSupplyAmpacityA, unit: 'A', pf: 1, demand: 100, cont: false }] }); assert.equal(o.transformer.kva, t.pick);
    const p = calc.calculate('transformer', { kva: t.pick, primaryVoltage: 600, secondaryVoltage: volts, phases: 3 }); assert.equal(o.protection.primaryDeviceA, p.primaryOcpdStandardA);
    const row = calc.tables[metal].find(q => q[0] === o.branch.size); if (row) { const c = circuitReview({ loadA: flcA, designMultiplier: 1.25, voltageV: volts, phases: 3, oneWayLengthM: 5, circularMils: E.area(row[0]), kOhmCircularMilPerFoot: E.KOHM[metal], terminalColumnAmpacityA: row[1], terminalC: 75, insulationC: 90, ambientFactor: 1, groupingFactor: 1, selectedOcpdA: flcA * 1.25, maxVoltageDropPercent: 3 }); near(o.branch.dropPct, c.voltageDropPercent, 1e-9); }
    n++;
  }
  assert.equal(n, 468);
});
test('the fault step matches the same circuit drawn on the one-line', () => {
  const o = done(FULL), d = E.blank('x'), add = (type, p) => E.item(d, type, 0, 0, p), m = add('motor', { fla: 52 }), bus = add('bus', {}), cb = add('breaker', { rating: 90 }), tx = add('transformer', { volts: 208, phase: 3, kva: 45, z: 4 }), u = add('utility', { volts: 600, faultKA: null });
  E.wire(d, u.id, tx.id); E.wire(d, tx.id, bus.id, { lenM: 15, size: o.feeder.size, sets: 1 }); E.wire(d, bus.id, cb.id); E.wire(d, cb.id, m.id, { lenM: 60, size: o.branch.size, sets: 1 }); for (const fla of [12, 8]) E.wire(d, bus.id, add('motor', { fla }).id);
  const r = E.calculate(d); near(o.fault.panelKA, r.items[cb.id].faultKA); near(o.fault.motorKA, r.items[m.id].faultKA); near(o.fault.totalDropPct, r.items[m.id].drop); near(o.fault.startDipPct, r.items[m.id].startDip);
});
const LOAD = { loadA: 32, continuous: true, volts: 208, branchM: 35, panelKA: 14, raceway: 'Rigid metal conduit' }, loads = X.job('load-circuit'), load = v => { const r = X.solve(loads, { ...LOAD, ...v }); assert.equal(r.status, 'done', JSON.stringify([r.errors, r.missing])); return r; };
test('a load circuit, worked by hand', () => {
  const s = load({}).steps; assert.equal(s.load.outputs.needA, 40); assert.equal(s.load.outputs.deviceA, 40); assert.equal(s.load.outputs.size, '8 AWG'); // 32 × 1.25 = 40 A; 10 AWG carries 35 A
  near(s.branch.outputs.dropV, Math.sqrt(3) * 12.9 * 32 * (35 / .3048) / 16510, 1e-4); near(s.branch.outputs.dropPct, 2.384, .01);
  // Three hots and a bond counted the same size: 4 × 28.2 = 112.8 mm². 40% of 354 is 141.6, of 202 is 80.8.
  assert.equal(s.conduit.outputs.trade, '21 (3/4 in)'); near(s.conduit.outputs.fillPct, 112.8 / 354 * 100, .01); near(s.fault.outputs.panelKA, 14, 1e-6); assert.ok(s.fault.outputs.loadKA < 14);
  assert.equal(load({ continuous: false }).steps.load.outputs.deviceA, 35);
});
test('the load job agrees with the calculators and holds small wire to its breaker', () => {
  const K = require(path.join(dir, 'one-line-takeoff.js'));
  for (const loadA of [5, 12, 16, 20, 24, 30, 48, 80, 120, 200, 380, 600]) for (const phases of [1, 3]) for (const continuous of [true, false]) for (const metal of ['copper', 'aluminum']) for (const type of Object.keys(K.RACEWAY)) {
    const s = load({ loadA, phases, continuous, metal, raceway: type, branchM: 3 }).steps, e = S.equipment({ type: 'load', amps: loadA, continuous, disc: 'breaker' }, 0, { volts: 208, phases, metal, factor: 1 }); assert.equal(s.load.outputs.size, e.wire.size); assert.equal(s.load.outputs.deviceA, e.device);
    const one = s.branch.outputs.size.replace(/^\d+ × /, ''), r = K.run(Array(phases === 1 ? 3 : 4).fill(one), type); assert.equal(s.conduit.outputs.trade, r ? r.trade : null);
    if (metal === 'copper' && one === '14 AWG') assert.ok(e.device <= 15); if (metal === 'copper' && one === '12 AWG') assert.ok(e.device <= 20); if (metal === 'copper' && one === '10 AWG') assert.ok(e.device <= 30);
  }
});
test('steps that were not asked for are skipped and said so', () => {
  const r = load({ panelKA: null, raceway: null }); assert.equal(r.steps.fault.status, 'skipped'); assert.equal(r.steps.conduit.status, 'skipped'); assert.ok(r.notes.some(n => /not entered, so the interrupting rating is not checked/.test(n.text)));
  assert.equal(X.solve(loads, { ...LOAD, panelKA: -1 }).status, 'error'); assert.deepEqual(X.solve(loads, { ...LOAD, continuous: null }).missing.map(m => m.input), ['continuous']);
  const big = load({ loadA: 370, continuous: false, branchM: 5 }); assert.ok(big.steps.conduit.outputs.runs === big.steps.load.outputs.sets);
  const none = load({ loadA: 375, continuous: false, branchM: 5, volts: 600 }); if (none.steps.branch.outputs.size === '500 kcmil') assert.ok(none.notes.some(n => /No wire area is listed for 500 kcmil/.test(n.text)));
  assert.ok(load({ ratedKA: 10 }).notes.some(n => n.level === 'bad' && /rated 10 kA/.test(n.text)));
});
test('invalid optional inputs cannot mark a circuit complete or enable copying', () => {
  // Without available fault current the optional fault step skips. An invalid
  // interrupting rating still has to be reported, not treated as a complete job.
  const v = { ...LOAD, panelKA: null, raceway: 'none' };
  const good = X.solve(loads, v);
  assert.equal(good.complete, true);
  assert.equal(good.steps.fault.status, 'skipped');
  for (const ratedKA of [-1, 0, 301, NaN]) {
    const bad = X.solve(loads, { ...v, ratedKA }, good);
    assert.equal(bad.steps.fault.status, 'skipped');
    assert.equal(bad.status, 'error');
    assert.equal(bad.complete, false);
    assert.ok(bad.errors.length > 0);
    const fixed = X.solve(loads, { ...v, ratedKA: 10 }, bad);
    assert.equal(fixed.status, 'done');
    assert.equal(fixed.complete, true);
    assert.equal(fixed.codeComplianceVerified, false);
  }
});
test('nothing blank is taken as zero, and later steps wait', () => {
  const r = X.solve(job, { flcA: 52, volts: 208, supply: 'transformer' }); assert.equal(r.status, 'needs'); assert.equal(r.complete, false);
  assert.deepEqual(r.missing.map(m => m.input).sort(), ['branchM', 'feederM', 'primaryV', 'zPct']); assert.equal(r.steps.motor.status, 'done'); assert.equal(r.steps.feederDevice.status, 'waiting'); assert.deepEqual(r.steps.feederWire.waiting, ['protection']); assert.equal(r.steps.fault.outputs, null);
  assert.deepEqual(X.solve(job, {}).missing.map(m => m.input).sort(), ['branchM', 'flcA', 'panelKA', 'volts']);
  assert.deepEqual(X.solve(job, { ...PANEL, panelKA: null }).missing.map(m => m.input), ['panelKA']);
});
test('a wrong entry stops the steps that use it, in plain words', () => {
  for (const [v, words] of [[{ flcA: 0 }, /more than 0/], [{ flcA: -5 }, /more than 0/], [{ flcA: NaN }, /as one number/], [{ flcA: '27' }, /as one number/], [{ metal: 'gold' }, /Choose wire metal/], [{ branchM: 1e6 }, /or less/], [{ branchM: 9000 }, /No listed wire keeps the drop/], [{ supply: 'transformer', othersA: [5, NaN] }, /as one number/]]) { const r = X.solve(job, { ...PANEL, ...v }); assert.equal(r.status, 'error', JSON.stringify(v)); assert.match(r.errors.join(' '), words); assert.equal(r.complete, false); }
  assert.throws(() => X.solve(job, { amps: 3 }), /not an input/);
});
test('a change reruns only what depends on it', () => {
  const a = X.solve(job, FULL), same = X.solve(job, FULL, a), b = X.solve(job, { ...FULL, feederM: 30 }, a); assert.deepEqual(same.ran, []); assert.deepEqual(b.ran, ['feeder', 'fault']);
  const strip = r => JSON.stringify({ ...r, ran: 0, reused: 0 }); assert.equal(strip(b), strip(X.solve(job, { ...FULL, feederM: 30 }))); assert.equal(strip(same), strip(a));
  // Back to an answer that failed in between: nothing stale comes back.
  const broken = X.solve(job, { ...FULL, flcA: null }, a); assert.equal(broken.steps.transformer.outputs, null); assert.equal(strip(X.solve(job, FULL, broken)), strip(a));
});
test('assumptions, sources and the unverified status always travel with the answer', () => {
  const r = X.solve(job, { ...FULL, raceway: 'Rigid PVC conduit' }); assert.equal(r.codeComplianceVerified, false); assert.equal(r.unverified.length, 9); assert.ok(r.assumed.some(a => a.step === 'motor' && a.input === 'wireFactor' && a.value === 1.25)); assert.ok(r.assumed.every(a => a.why));
  assert.ok(!X.solve(job, { ...FULL, overloadFactor: 1.25 }).assumed.some(a => a.input === 'overloadFactor'));
  for (const m of X.describe()) { assert.ok(m.source && m.reference && m.status && !m.run, m.id); const file = m.source.split(',')[0]; assert.ok(fs.existsSync(path.join(dir, file)), file); }
});
test('things that do not fit are said out loud', () => {
  const says = (v, level, words) => assert.ok(X.solve(job, { ...FULL, ...v }).notes.some(n => n.level === level && words.test(n.text)), String(words));
  says({ ratedKA: 1 }, 'bad', /rated 1 kA/); says({ branchM: 60 }, 'info', /6 AWG carries the load, but 4 AWG/); says({ othersA: [], flcA: 28, device: 'breaker' }, 'warn', /may trip first/); says({ branchLimit: 5, branchM: 100, feederLimit: 5 }, 'bad', /total voltage drop/); says({ failsToStart: true }, 'warn', /one size over/);
  assert.ok(!X.solve(job, { ...FULL, ratedKA: 10 }).notes.some(n => n.level === 'bad'));
});
test('a badly built job is refused before it runs', () => {
  const step = (id, module, i) => ({ id, name: id, module, in: i }), wire = { metal: { value: 'copper' } }, bad = (steps, inputs, words) => assert.throws(() => X.plan({ id: 'x', inputs, steps }), words), a = { amps: { type: 'number', label: 'a', unit: 'A' }, m: { type: 'number', label: 'm', unit: 'm' } };
  bad([step('a', 'wire-size', { ampsA: '@m', ...wire })], a, /is in A but/); bad([step('a', 'nope', {})], a, /no calculation module/); bad([step('a', 'wire-size', { ampsA: '@zzz', ...wire })], a, /not a job input/); bad([step('a', 'wire-size', wire)], a, /does not say where ampsA/); bad([step('a', 'wire-size', { ampsA: 'b.ampacityA', ...wire }), step('b', 'wire-size', { ampsA: 'a.ampacityA', ...wire })], a, /circle/); bad([step('a', 'wire-size', { ampsA: '@amps', ...wire }), step('a', 'wire-size', { ampsA: '@amps', ...wire })], a, /two steps/);
  bad([step('a', 'wire-size', { ampsA: '@amps', metal: { value: 'gold' } })], a, /wire metal/); assert.throws(() => X.define({ ...X.module('wire-size') }), /already defined/); assert.throws(() => X.module('__proto__'), /no calculation module/);
  // Steps may be listed in any order.
  assert.deepEqual(X.plan({ id: 'x', inputs: a, steps: [step('b', 'wire-size', { ampsA: 'a.ampacityA', ...wire }), step('a', 'wire-size', { ampsA: '@amps', ...wire })] }).order, ['a', 'b']);
});
test('the page loads every file the engine needs, in order, and gives the same answer there', () => {
  const html = fs.readFileSync(path.join(dir, 'complete-circuit.html'), 'utf8'), files = [...html.matchAll(/<script defer src="\/([^"?]+)/g)].map(m => m[1]).filter(f => !/^(complete-circuit|saved-records|ai-assist)/.test(f)), g = { document: { getElementById: () => null }, location: { protocol: 'https:', hostname: 'x' }, navigator: { userAgent: '' } }; g.window = g; vm.createContext(g);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), g, { filename: f });
  assert.equal(JSON.stringify(g.EWBCalcEngine.solve(g.EWBCalcEngine.job('motor-circuit'), FULL).steps), JSON.stringify(X.solve(job, FULL).steps));
  const lighting = {fixture:'manual', rows:6, columns:4, length:20, width:12, voltage:347, breaker:20, watts:40, pf:.95, mode:'backbone', sideLimit:3, wiring:'chain'};
  assert.equal(JSON.stringify(g.EWBCalcEngine.solve(g.EWBCalcEngine.job('lighting-layout'),lighting).steps),JSON.stringify(X.solve(X.job('lighting-layout'),lighting).steps));

  const root = path.resolve(__dirname, '../../../..'), lists = ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'portal/src/main/resources/static/field-tools-sw.js'].map(p => fs.readFileSync(path.join(root, p), 'utf8'));
  for (const f of [...files, 'complete-circuit.js', 'complete-circuit.html', 'saved-records.js']) for (const list of lists) assert.ok(list.includes(f), f);
});

test('lighting automatic design job delegates to the worksheet and carries typed route estimates', () => {
  const L=require(path.join(dir,'lighting-control-math.js')), j=X.job('lighting-layout');
  const v={fixture:'manual',rows:6,columns:4,length:20,width:12,voltage:347,breaker:20,watts:40,pf:.95,mode:'backbone',sideLimit:3,wiring:'chain',boxLimit:2};
  const r=X.solve(j,v), o=r.steps.layout.outputs;
  assert.equal(r.status,'done'); assert.equal(r.codeComplianceVerified,false);
  assert.deepEqual(o.design,L.branchPlan(v)); assert.equal(o.fixtureCount,24); assert.equal(o.boxCount,4); assert.equal(o.circuitCount,2); assert.equal(o.emtM,17.5); assert.equal(o.cableM,40);
  assert.equal(X.module('lighting-branch-layout').outputs.cableM.unit,'m');
  assert.ok(r.notes.some(n=>n.level==='warn'&&/estimated|estimate/.test(n.text)));
  const h=X.solve(j,{...v,wiring:'home'},r); assert.equal(h.steps.layout.outputs.cableM,72); assert.deepEqual(h.ran,['layout']);
  assert.equal(X.solve(j,{...v,sideLimit:null}).status,'needs');
  assert.equal(X.solve(j,{...v,rows:3.5}).status,'error');
  assert.equal(X.solve(j,{...v,amps:30}).status,'error');
  assert.equal(X.drawing.pack(r),null); assert.equal(X.drawing.draw(r),null);
  const ordinary=X.solve(j,{...v,mode:'auto'}); assert.equal(ordinary.status,'done'); assert.equal(ordinary.steps.layout.outputs.boxCount,null);
});
