'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), root = path.resolve(__dirname, '../../../..'), L = require(path.join(S, 'lighting-control-math.js')), E = require(path.join(S, 'one-line-engine.js'));
const near = (a, b, tol = .005) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);
const panel = (over = {}, loads = {}, switches = []) => { const b = { ...L.blank(over.system, over.supply), ...over }, p = L.resize(b, b.size); for (const [n, q] of Object.entries(loads)) Object.assign(p.relays[n - 1], { name: 'Zone ' + n }, q); p.switches = switches; return p; };
const texts = (r, level) => r.checks.filter(c => c.level === level).map(c => c.text).join('\n');

test('amps, phases and the feeder match a worked example', () => {
  // 1200 VA on circuit 1 (A), 1200 on 3 (B), 600 on 5 (C) at 120 V: 10, 10 and 5 A. 10 x 1.25 = 12.5, next size 15.
  const r = L.calculate(panel({ feed: 'main' }, { 1: { va: 1200, circuit: 1 }, 2: { va: 1200, circuit: 3 }, 3: { va: 600, circuit: 5 } }));
  r.phases.forEach((a, k) => near(a, [10, 10, 5][k])); near(r.kva, 3); near(r.amps, 10); near(r.need, 12.5); assert.equal(r.main, 15); assert.equal(r.used, 3); assert.equal(r.spare, 9); assert.ok(r.ok);
  const hi = L.calculate(panel({ supply: '600Y' }, { 1: { va: 3470 } })); near(hi.amps, 10);
  assert.equal(L.calculate(panel({ feed: 'main' })).main, null, 'an empty panel gets no main');
});
test('several relays on one breaker are added before the breaker is checked', () => {
  const two = va => L.calculate(panel({}, { 1: { va, circuit: 1 }, 2: { va, circuit: 1 } }));
  assert.equal(texts(two(720), 'warn').includes('Circuit 1 carries'), false); // 12 A is exactly 80% of 15 A
  assert.match(texts(two(750), 'warn'), /Circuit 1 carries 12\.5 A, over 80% of its 15 A/); assert.match(texts(two(960), 'bad'), /Circuit 1 carries 16 A on a 15 A breaker/);
  assert.match(texts(L.calculate(panel({}, { 1: { va: 100, circuit: 1, breaker: 15 }, 2: { va: 100, circuit: 1, breaker: 20 } })), 'bad'), /both 15 A and 20 A/);
});
test('a missing value is reported and never passed as zero', () => {
  assert.match(texts(L.calculate(panel({}, { 1: {} })), 'warn'), /Relay 1 has no load entered/); assert.match(texts(L.calculate(panel({}, { 1: { va: 100, breaker: null } })), 'warn'), /no breaker size, so it is not checked/);
  assert.match(texts(L.calculate(panel({ system: 'other' }, { 1: { va: 100 } })), 'warn'), /Enter the relay limit from the label/); assert.match(texts(L.calculate(panel({ system: 'other', relayA: 10 }, { 1: { va: 1500, breaker: 20 } })), 'bad'), /Its limit is 10 A/);
});
test('relay limits and voltages follow the makers’ sheets', () => {
  assert.match(texts(L.calculate(panel({}, { 1: { va: 2000, breaker: 20 } })), 'bad'), /16\.7 A\. Its limit is 16 A for LED/); assert.equal(texts(L.calculate(panel({}, { 1: { va: 2000, breaker: 30, load: 'mag' } })), 'bad').includes('Its limit'), false);
  for (const system of ['lutronGP', 'lutronLP']) assert.match(texts(L.calculate(panel({ system, supply: '600Y' }, { 1: { va: 100 } })), 'bad'), /not 347 V/); assert.ok(L.calculate(panel({ system: 'lutronXP', supply: '600Y' }, { 1: { va: 100, load: 'mag' } })).ok);
  assert.match(texts(L.calculate(panel({ system: 'ge3' }, { 1: { va: 100 } })), 'warn'), /does not clearly list LED/);
});
test('Douglas switches: relays each, switches on a relay, wire and transformer', () => {
  const on = (sw, over) => L.calculate(panel({ size: 12, ...over }, { 1: { va: 100 } }, [].concat(sw)));
  assert.ok(on({ name: 'A', relays: '1-4' }).ok); assert.match(texts(on({ name: 'A', relays: '1-5' }), 'bad'), /pulses 5 relays\. The limit is 4, or 8/); assert.ok(on({ name: 'A', relays: '1-8', rocker: true }).ok);
  assert.match(texts(on({ name: 'A', relays: '1-9', rocker: true }), 'bad'), /The limit is 8\./); assert.ok(on({ name: 'M', relays: '1-12', master: true }).ok);
  assert.ok(on({ name: 'A', relays: '1-4', lenM: 500 * .3048 }).ok); assert.match(texts(on({ name: 'A', relays: '1-4', lenM: 153 }), 'bad'), /too long to pulse 4 relays/);
  assert.match(texts(on(Array.from({ length: 7 }, (_, n) => ({ name: 'S' + n, relays: '1' }))), 'bad'), /Relay 1 has 7 switches/);
  // The maker's own example: 700 mA steady leaves 2300 mA, 6 relays at 350 mA.
  const t = on({ name: 'A', relays: '1-7', rocker: true }, { steady: 700 }); assert.equal(t.transformer.together, 6); assert.match(texts(t, 'bad'), /can pulse 6 relays at once/); assert.match(texts(on([], { steady: 1601 }), 'bad'), /all the time/);
});
test('GE and Lutron wire limits use the size of wire', () => {
  const ge = (relays, lenM, gauge) => L.calculate(panel({ system: 'ge3', gauge }, {}, [{ name: 'A', relays, lenM }]));
  assert.ok(ge('1-3', 229 - .5, 18).ok); assert.match(texts(ge('1-3', 230, 18), 'bad'), /750 ft/); assert.ok(ge('1-3', 230, 16).ok); assert.match(texts(ge('1-7', 1, 18), 'bad'), /master sequencer/);
  const lut = (linkM, gauge) => L.calculate(panel({ system: 'lutronXP', linkM, gauge })); assert.ok(lut(600, 12).ok); assert.match(texts(lut(600, 14), 'bad'), /1,400 ft/);
});
test('a remote LED driver panel: output, DC wire, circuits and DALI', () => {
  // 14 drivers with 72 W each at 24 V: 3 A. 10 m of No. 16: 3 x 2 x 13.18 x 10 / 1000 = 0.79 V.
  const drivers = (n, q = {}, over = {}) => L.calculate(panel({ system: 'driver', size: 48, ...over }, Object.fromEntries(Array.from({ length: n }, (_, k) => [k + 1, { w: 72, circuit: 1 + 2 * Math.floor(k / 7), ...q }]))));
  const r = drivers(14, { runM: 10 }); near(r.rows[0].out, 3); near(r.rows[0].drop, .7908, .001); near(r.circuits[0].amps, 7 * 1.2); near(r.kva, 14 * 1.2 * .12); assert.equal(r.dali.addresses, 14); assert.ok(r.ok);
  assert.match(texts(drivers(1, { w: 100 }), 'bad'), /feeds 100 W of LED\. It is rated 96 W/); assert.match(texts(drivers(1, { runM: 40 }), 'warn'), /loses 3\.2 V \(13\.2%\)/);
  assert.match(texts(drivers(33, { circuit: null }, { dali: 2 }), 'bad'), /66 DALI addresses/); assert.match(texts(drivers(9, { circuit: 1 }), 'warn'), /starts 9 drivers at once/);
  near(L.daliM(18), 190.9, .1); assert.equal(L.daliM(16), 300); assert.match(texts(drivers(1, {}, { linkM: 200, gauge: 18 }), 'bad'), /limit is 191 m/); assert.match(texts(drivers(1, {}, { supply: '600Y' }), 'bad'), /not 347 V/);
});
test('Lutron modules share 16 A between four outputs, and keypad wire follows its size', () => {
  const four = va => L.calculate(panel({ system: 'homeworks', size: 32 }, Object.fromEntries([1, 2, 3, 4].map(n => [n, { va }])))); assert.ok(four(480).ok); assert.match(texts(four(500), 'bad'), /Module 1 \(outputs 1 to 4\) carries 16\.7 A/);
  const link = (linkM, gauge) => L.calculate(panel({ system: 'homeworks', size: 32, linkM, gauge })); assert.ok(link(600, 12).ok); assert.match(texts(link(160, 18), 'bad'), /500 ft/);
});
test('a lighting contactor closes every pole with one switch', () => {
  const c = (q, over) => L.calculate(panel({ system: 'contactor', size: 6, supply: '600Y', ...over }, { 1: { va: 3470, breaker: 15, load: 'mag', ...q } }, [{ name: 'Canopy', relays: '' }])); assert.deepEqual(c().switches[0].on, [1, 2, 3, 4, 5, 6]); assert.ok(c().ok);
  assert.match(texts(c({ va: 3000, breaker: 30, load: 'tung' }, { supply: '208Y' }), 'bad'), /25 A\. Its limit is 20 A for incandescent/); assert.equal(texts(c({ va: 3000, breaker: 30 }, { supply: '208Y' }), 'bad'), '');
});
test('two-pole relays: line voltage, both phases, and what may sit beside them', () => {
  // 2080 VA between A and B at 208 V is 10 A, on both phases. 1200 VA at 120 V on circuit 5 is 10 A on C.
  const r = L.calculate(panel({ feed: 'main' }, { 1: { va: 2080, circuit: 1, poles: 2 }, 2: { va: 1200, circuit: 5 } })); near(r.rows[0].amps, 10); r.phases.forEach(a => near(a, 10)); near(r.kva, 3.28); assert.equal(r.circuits[0].phase, 'AB'); assert.ok(r.ok);
  assert.deepEqual(L.calculate(panel({}, { 1: { va: 2080, circuit: 5, poles: 2 } })).phases.map(Math.round), [10, 0, 10]);
  assert.match(texts(L.calculate(panel({ supply: '600Y' }, { 1: { va: 600, poles: 2 } })), 'bad'), /WR-6172 stops at 347 V/); assert.match(texts(L.calculate(panel({}, { 1: { va: 100, circuit: 1, poles: 2 }, 2: { va: 100, circuit: 1 } })), 'bad'), /both one-pole and two-pole/);
  const c = q => L.calculate(panel({ system: 'contactor', size: 4, supply: '600Y' }, q)); const ok = c({ 1: { va: 6000, poles: 2, load: 'mag' } }); assert.ok(ok.ok); assert.equal(ok.used, 2); assert.match(texts(c({ 1: { va: 100, poles: 2 }, 2: { va: 100 } }), 'bad'), /Pole 2 is the other half/); assert.match(texts(c({ 4: { va: 100, poles: 2 } }), 'bad'), /Pole 4 is the last one/);
  assert.equal(L.clean(panel({ system: 'ge3' }, { 1: { poles: 2 } })).relays[0].poles, 1, 'only where the maker lists one'); assert.equal(L.clean(panel({ supply: '120S' }, { 1: { poles: 2 } })).relays[0].poles, 1);
});
test('the panel’s short-circuit rating is compared with the fault on the drawing', () => {
  const at = sccr => { const x = drawing(208, { ...lit(), sccr }); x.d.items[0].faultKA = 22; const r = E.calculate(x.d); return { kA: r.items[x.l.id].faultKA, said: r.issues.filter(q => q.id === x.l.id) }; };
  const none = at(null); near(none.kA, 120 / (12.9 * 20 / .3048 / 4110) / 1000, .02); /* 20 m of No. 14 from a 22 kA supply: 0.206 ohm, about 0.58 kA */ assert.ok(none.said.some(q => q.level === 'info' && /enter the short-circuit rating/.test(q.text))); assert.ok(at(none.kA / 2).said.some(q => q.level === 'bad' && /but the estimated fault there/.test(q.text))); assert.equal(at(25).said.length, 0);
});
test('relay lists', () => { assert.deepEqual(L.list('1-4, 6 9'), [1, 2, 3, 4, 6, 9]); assert.deepEqual(L.list(''), []); for (const s of ['4-1', 'all', '0', '1-', '1.5']) assert.throws(() => L.list(s), /1-4, 6/); assert.deepEqual(L.press([1, 5], [1, 2], true), [1, 2, 5]); assert.deepEqual(L.press([1, 5], [1, 2], false), [5]); assert.match(texts(L.calculate(panel({ size: 12 }, {}, [{ name: 'A', relays: '12-14' }])), 'bad'), /no relay 13, 14/); });
test('saved data is checked on the way in', () => {
  assert.equal(L.clean(null), null); assert.equal(L.clean({ system: 'toString', supply: '208Y', relays: [] }), null);
  const c = L.clean({ system: 'ge3', supply: '120S', size: 1e9, relays: [{ name: 'x'.repeat(99), va: -4, load: '__proto__', phase: 'C' }], switches: [{ relays: 5 }], evil: 1 }); assert.equal(c.size, 48); assert.equal(c.relays[0].name.length, 40); assert.equal(c.relays[0].va, null); assert.equal(c.relays[0].load, 'led'); assert.equal(c.relays[0].phase, ''); assert.equal('evil' in c, false); assert.deepEqual(L.clean(c), c);
});

const lit = () => panel({ feed: 'main' }, { 1: { va: 1200, circuit: 1 }, 2: { va: 1200, circuit: 3 }, 3: { va: 600, circuit: 5 } });
const drawing = (volts = 208, lcp = lit()) => { const d = E.blank('t'), u = E.item(d, 'utility', 0, 0, { volts }), b = E.item(d, 'breaker', 0, 100), l = E.syncLoad(E.item(d, 'load', 0, 200, { kind: 'lcp', lcp, tag: 'LCP1' })); E.wire(d, u.id, b.id); E.wire(d, b.id, l.id, { lenM: 20 }); return { d, l, b }; };
test('on a one-line it is a load: amps, continuous factor and checks', () => {
  const { d, l, b } = drawing(), r = E.calculate(d); near(r.items[l.id].amps, 10); assert.equal(r.items[b.id].suggested, 15); assert.equal(l.continuous, true);
  assert.equal(r.issues.filter(q => q.id === l.id && q.level !== 'info').length, 0, JSON.stringify(r.issues));
  const wrong = drawing(600), w = E.calculate(wrong.d); assert.ok(w.issues.some(q => q.id === wrong.l.id && q.level === 'bad' && /set up for 120\/208 V/.test(q.text)));
  const over = lit(); over.relays[0].va = 3000; const o = drawing(208, over); assert.ok(E.calculate(o.d).issues.some(q => q.id === o.l.id && /Circuit 1 carries 25 A/.test(q.text)));
});
test('it is kept by saved drawings, the exchange file, ETAP, Excel and the material list', () => {
  const M = require(path.join(S, 'one-line-model.js')), K = require(path.join(S, 'one-line-takeoff.js')), etap = require(path.join(S, 'one-line-etap.js')), X = require(path.join(S, 'one-line-exchange.js')), { d, l } = drawing();
  const again = E.clean(JSON.parse(JSON.stringify(d))).items.find(i => i.id === l.id); assert.deepEqual(again.lcp, L.clean(l.lcp)); near(again.amps, 10);
  const back = M.read(JSON.parse(JSON.stringify(M.build(d, E.calculate(d))))).items.find(i => i.id === l.id); assert.deepEqual(back.lcp, L.clean(l.lcp));
  assert.ok(K.materials(E, d, E.calculate(d)).rows.some(q => /Lighting control panel, Douglas 2-wire, 12 relays, 120\/208 V/.test(q.item)));
  assert.ok(etap && X); const junk = E.clean({ ...d, items: d.items.map(i => i.id === l.id ? { ...i, lcp: { system: 'x' } } : i) }).items.find(i => i.id === l.id); assert.equal(junk.lcp, undefined); near(junk.amps, 10);
});
test('every app packs it and lists it', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), files = ['lighting-control.html', 'lighting-control.js', 'lighting-control-math.js', 'lighting-control.css'];
  for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'windows-client-preview/PreviewPolicy.cs', 'portal/src/main/resources/static/field-tools-sw.js']) for (const x of files) assert.ok(read(f).includes(x), f + ' ' + x);
  assert.match(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), /"\/lighting-control\.html"/); assert.match(read('ios-client/ElectricalWorkbench/WorkbenchTools.swift'), /\/lighting-control\.html/);
  const one = read('portal/src/main/resources/static/one-line.html'); assert.ok(one.indexOf('/lighting-control-math.js') > one.indexOf('/offline-calculators.js') && one.indexOf('/lighting-control-math.js') < one.indexOf('/one-line-engine.js')); assert.match(read('portal/src/main/resources/static/lighting-control.html'), /ai-assist\.js/);
});

test('fixed LED shop example uses maximum input current and conservative continuous loading', () => {
  const example = {fixture:'rab',rows:3,columns:8,length:30,width:10,voltage:347,breaker:15,mode:'single'};
  const r = L.branchPlan(example);
  assert.deepEqual(r.errors, []); assert.equal(r.count,24); near(r.totalAmps,7.44); assert.equal(r.totalWatts,2400);
  assert.equal(r.limit,12); assert.equal(r.max,38); assert.equal(r.oneFits,true);
  assert.equal(r.circuits[0].fixtures.length,24); assert.equal(r.exceeds,false); assert.equal(r.poles,1);
  const low = L.branchPlan({...example,voltage:120,breaker:20}); near(low.totalAmps,21.12); assert.equal(low.oneFits,false); assert.equal(low.exceeds,true);
  const two = L.branchPlan({...example,voltage:208}); near(two.totalAmps,12.24); assert.equal(two.oneFits,false); assert.equal(two.poles,2);
  assert.equal(L.branchPlan({...example,voltage:208,breaker:20}).oneFits,true);
  const auto = L.branchPlan({...example,voltage:120,breaker:15,mode:'auto'});
  assert.equal(auto.minCircuits,2); assert.deepEqual(auto.circuits.map(c=>c.fixtures.length),[12,12]); assert.equal(auto.exceeds,false);
  assert.equal(new Set(auto.circuits.flatMap(c=>c.fixtures.map(p=>p.n))).size,24);
  const zones = L.branchPlan({...example,mode:'rows'}); assert.deepEqual(zones.circuits.map(c=>c.fixtures.length),[8,8,8]);
  near(zones.spacingX,3.75); near(zones.spacingY,10/3);
  const drv = L.branchPlan({...example,driverLimit:7,mode:'auto'}); assert.equal(drv.minCircuits,4); assert.deepEqual(drv.circuits.map(c=>c.fixtures.length),[6,6,6,6]);
});
test('branch planner distinguishes label and estimated current, rejects invalid values, checks boundaries',()=>{
  const b={fixture:'manual',rows:1,columns:12,length:12,width:8,voltage:120,breaker:15,mode:'single',watts:120,pf:1,amps:1};
  assert.equal(L.branchPlan(b).oneFits,true);
  assert.equal(L.branchPlan({...b,amps:1.0001}).oneFits,false);
  const e=L.branchPlan({...b,amps:'',watts:100,pf:.8}); near(e.amps,100/(120*.8)); assert.equal(e.confirmed,false);
  for (const bad of [{rows:''},{columns:1.5},{breaker:30},{voltage:600},{amps:0},{amps:.5},{amps:'no'},{length:0},{driverLimit:0},{amps:'',pf:''}]) assert.ok(L.branchPlan({...b,...bad}).errors.length);
  const impossible=L.branchPlan({...b,amps:20,mode:'auto'}); assert.equal(impossible.minCircuits,null); assert.equal(impossible.exceeds,true);
});

const OFFICE = { fixture:'manual', rows:6, columns:4, length:20, width:12, voltage:347, breaker:20,
  watts:40, pf:.95, mode:'backbone', sideLimit:3, wiring:'chain' };

test('office example: six lights per JB, four boxes on one breaker, shared EMT and two cable chains', () => {
  const r = L.branchPlan(OFFICE), b = r.backbone;
  assert.deepEqual(r.errors, []); assert.equal(r.confirmed, false);
  assert.equal(r.count, 24); assert.equal(r.circuits.length, 1); assert.equal(r.totalWatts, 960);
  near(r.totalAmps, 960/(347*.95)); near(r.circuits[0].amps, 2.912, .01); near(r.circuits[0].breakerLoadPct, 14.56, .05); assert.equal(r.circuits[0].watts,960);
  assert.deepEqual(r.circuits[0].boxes,[1,2,3,4]);
  assert.equal(b.boxes.length,4); assert.deepEqual(b.boxes[0].sides, [[9,5,1],[13,17,21]]);
  assert.ok(b.boxes.every(j=>j.sides.every(side=>side.length===3)));
  // Four JBs at x = 2.5, 7.5, 12.5, 17.5 m, each with two 5 m chains.
  assert.deepEqual(b.boxes.map(j=>[j.x,j.y]), [[2.5,6],[7.5,6],[12.5,6],[17.5,6]]);
  assert.deepEqual(b.takeoff,{junctionBoxes:4,backbones:1,emtM:17.5,cableM:40,cableRuns:24,cableEnds:48,maxCircuitsInSegment:1});
  const h=L.branchPlan({...OFFICE,wiring:'home'}); near(h.backbone.takeoff.cableM,72);
  assert.ok(h.backbone.cableRuns.every(run=>run.from.box===run.box));
  assert.equal(b.cableRuns.filter(run=>run.from.box!==undefined).length,8);
});

test('box/circuit cap and driver count are independent of desired box grouping', () => {
  const r=L.branchPlan({...OFFICE,boxLimit:2});
  assert.deepEqual(r.circuits.map(c=>c.fixtures.length),[12,12]);
  assert.deepEqual(r.backbone.boxes.map(j=>j.circuit),[1,1,2,2]);
  assert.deepEqual(r.backbone.backbones[0].segments.map(s=>s.circuits),[[1,2],[1,2],[2],[2]]);
  assert.equal(r.backbone.takeoff.maxCircuitsInSegment,2);
  const limited=L.branchPlan({...OFFICE,driverLimit:5});
  assert.equal(limited.backbone.backbones.length,2);
  assert.ok(limited.circuits.every(c=>c.fixtures.length<=5 && !c.over));
  assert.ok(limited.backbone.boxes.every(j=>j.fixtures.length<=5));
  const high=L.branchPlan({...OFFICE,watts:1000,amps:10,boxLimit:1});
  assert.equal(high.backbone.boxes.length,24);
  assert.equal(high.circuits.length,24);
  assert.ok(high.circuits.every(c=>c.fixtures.length===1&&!c.over));
  for (const invalid of [{sideLimit:''},{sideLimit:1.5},{sideLimit:11},{boxLimit:0},{boxLimit:2.5},{wiring:'invalid'},{amps:30}]) assert.ok(L.branchPlan({...OFFICE,...invalid}).errors.length,JSON.stringify(invalid));
});

test('automatic backbones preserve every fixture and do not split boxes across circuits', () => {
  for(const rows of [1,2,5,6,7,12,20]) for(const columns of [1,4,13,40]) for(const sideLimit of [1,3,10]) for(const driverLimit of [1,5,24,null]) {
    const r=L.branchPlan({...OFFICE,rows,columns,sideLimit,driverLimit,boxLimit:3});
    assert.deepEqual(r.errors,[]);
    const b=r.backbone, ids=r.circuits.flatMap(c=>c.fixtures.map(p=>p.n)).sort((a,b)=>a-b);
    assert.deepEqual(ids,Array.from({length:rows*columns},(_,i)=>i+1));
    assert.equal(b.cableRuns.length,ids.length);
    assert.equal(new Set(b.boxes.flatMap(j=>j.fixtures)).size,ids.length);
    for(const j of b.boxes) {
      assert.ok(j.sides.every(s=>s.length<=sideLimit));
      assert.ok(j.fixtures.every(id=>r.circuits[j.circuit-1].fixtures.some(p=>p.n===id)));
      assert.ok(j.cableRuns.every(run=>run.lengthM>0&&run.circuit===j.circuit));
    }
    assert.ok(r.circuits.every(c=>c.boxes.length<=3&&c.fixtures.length<=r.max&&!c.over));
    for(const spine of b.backbones) {
      assert.ok(spine.segments.every(seg=>seg.lengthM>0&&seg.circuits.length));
      near(spine.segments.reduce((a,s)=>a+s.lengthM,0),spine.boxes.at(-1).x);
    }
  }
});

const Plan = require(path.join(S,'plan-takeoff-engine.js')), Count = require(path.join(S,'plan-circuits.js')), Intake = require(path.join(S,'one-line-plan.js'));
test('plan handoff counts one checked fixture type and only suggests a regular grid', () => {
  const t={id:'l',kind:'light',name:'Office LED'}, other={id:'e',kind:'light',name:'Exit'};
  const marks=Array.from({length:24},(_,i)=>Plan.confirmMark({id:'m'+i,type:'l',x:40*(i%4),y:30*Math.floor(i/4),w:5,h:4},t));
  const q={types:[t,other],pages:{0:{marks:[...marks,{id:'exit',type:'e'}]}}};
  const now=12345678, payload=Count.lightingCount(q,0,'l',now);
  assert.deepEqual(payload,{lightingCountVersion:1,made:now,page:1,fixtureType:'Office LED',count:24,grid:{rows:6,columns:4}});
  assert.equal(Count.validLightingCount(payload,now+600000),false);
  assert.equal(Count.validLightingCount({...payload,count:25},now),false);
  assert.throws(()=>Count.lightingCount(q,0,'e'),/Check every/);
  q.pages[0].marks[0]={...marks[0],x:15};
  assert.throws(()=>Count.lightingCount(q,0,'l'),/Check every/);
  q.pages[0].marks[0]=Plan.confirmMark(q.pages[0].marks[0],t);
  assert.equal(Count.lightingCount(q,0,'l').grid,null);
  q.pages[0].marks.push(marks[1]); assert.throws(()=>Count.lightingCount(q,0,'l'),/Check every/);
});
test('office transfer recomputes current, preserves two-sided logical branches and leaves lengths unmeasured',()=>{
  const now=12345678, raw={...OFFICE,boxLimit:2}, r=L.branchPlan(raw), d=L.lightingPanelDraft(raw,now);
  assert.ok(d);
  assert.deepEqual(Object.keys(d),['lightingPanelVersion','made','inputs']);
  assert.equal(L.validateLightingPanelDraft(d,now+600000),null);
  assert.equal(L.lightingPanelDraft({...raw,voltage:208},now),null);
  assert.equal(L.validateLightingPanelDraft({...d,inputs:{...d.inputs,pf:0}},now),null);
  const p={spaces:24,circuits:[],points:[]}, X={P:E.panels,ohms:E.wireOhms};
  const existing=E.panels.add(p,'recept',600,3,E.wireOhms,{name:'Existing',each:2,qty:1});
  const old=JSON.stringify(existing);
  const added=Intake.putLighting(p,{...d,totalAmps:999},X,600,3,now);
  assert.equal(added.length,2); assert.equal(p.points.length,28);
  assert.equal(JSON.stringify(p.circuits[0]),old);
  assert.equal(new Set(p.circuits.map(c=>c.slot)).size,3);
  assert.ok(added.every(c=>c.breaker===20&&c.poles===1&&c.cont&&/est\./.test(c.name)));
  assert.ok(p.points.every(f=>f.lenM===null));
  const byName=new Map(p.points.map(f=>[f.name,f]));
  for(const box of r.backbone.boxes) {
    const jb=byName.get('JB'+box.n); assert.equal(jb.on[0],added[box.circuit-1].id);
    for(const side of box.sides) {
      let prev=jb;
      for(const n of side) { const f=byName.get('L'+n); assert.equal(f.from,prev.id); assert.equal(f.on[0],jb.on[0]); near(f.each,r.amps); prev=f; }
    }
  }
  const w=E.panels.work(p,600,3,E.wireOhms);
  added.forEach((c,k)=>near(w.rows.find(q=>q.c===c).amps,r.circuits[k].amps));
});
test('lighting import refuses incompatible supplies and full panels atomically, direct runs stay direct',()=>{
  const now=12345678, raw={...OFFICE,boxLimit:1,wiring:'home',amps:.13}, d=L.lightingPanelDraft(raw,now), X={P:E.panels,ohms:E.wireOhms}, p={spaces:3,circuits:[],points:[]}, before=JSON.stringify(p);
  for(const [v,ph] of [[208,3],[600,1],[480,3]]) assert.throws(()=>Intake.putLighting(p,d,X,v,ph,now),/compatible/);
  assert.throws(()=>Intake.putLighting({...p,wires:'3-wire'},d,X,600,3,now),/neutral/);
  assert.throws(()=>Intake.putLighting({...p,spaces:null},d,X,600,3,now),/space count/);
  assert.throws(()=>Intake.putLighting(p,d,X,600,3,now),/free full breaker/);
  assert.equal(JSON.stringify(p),before);
  const fresh={spaces:24};
  Intake.putLighting(fresh,d,X,600,3,now);
  assert.ok(fresh.circuits.every(c=>!/est\./.test(c.name)));
  for(const f of fresh.points.filter(p=>p.type==='light')) assert.equal(fresh.points.find(p=>p.id===f.from).type,'jbox');
});


test('office controls use four independent JB zones without inventing four breakers', () => {
  const r = L.controlLayout(OFFICE, 'douglas2', 'box', '600Y');
  assert.equal(r.error, null);
  assert.equal(r.groups.length, 4);
  assert.equal(r.circuits, 1);
  assert.deepEqual(r.groups.map(g=>g.count), [6,6,6,6]);
  assert.equal(new Set(r.groups.flatMap(g=>g.fixtures)).size,24);
  const p = L.clean(r.panel), calc = L.calculate(p);
  assert.equal(p.supply,'600Y');
  assert.equal(p.feed,'through');
  assert.equal(calc.used,4);
  assert.equal(calc.circuits.length,1);
  assert.equal(calc.circuits[0].breaker,20);
  near(calc.circuits[0].amps,960/(347*.95),.00001);
  assert.equal(calc.switches.length,4);
  assert.deepEqual(calc.switches.map(s=>s.on),[[1],[2],[3],[4]]);
  assert.ok(p.switches.every(s=>s.lenM===null));
  assert.equal(p.layoutSource.basis,'estimate');
  assert.match(L.report(calc), /editable planning copy/);
  assert.match(L.report(calc), /Do not count the same lighting loads again/);
});
test('switching per circuit and per JB changes zones, not circuit loading; no fake LED drivers',()=>{
  const raw={...OFFICE,boxLimit:2,amps:.13};
  for(const sys of ['douglas2','ge3','lutronXP']) {
    const a=L.controlLayout(raw,sys,'box','600Y'), b=L.controlLayout(raw,sys,'circuit','600Y');
    assert.equal(a.groups.length,4);
    assert.equal(b.groups.length,2);
    assert.equal(a.panel.layoutSource.basis,'label');
    const calc=L.calculate(a.panel), other=L.calculate(b.panel);
    assert.deepEqual(calc.circuits.map(c=>c.amps),other.circuits.map(c=>c.amps));
    near(calc.circuits.reduce((t,c)=>t+c.amps,0),3.12,.00001);
  }
  for(const sys of ['local','0-10','dali']) {
    const x=L.controlLayout(raw,sys,'box','');
    assert.equal(x.panel,null);
    assert.equal(x.error,null);
    assert.equal(x.groups.length,4);
  }
  assert.match(L.controlLayout(raw,'remote','box','600Y').error,/separate DC/);
});
test('control transfer refuses wrong voltage, line-to-line, invalid grouping and panel capacity',()=>{
  for(const supply of ['', '208Y','toString']) assert.equal(L.controlLayout(OFFICE,'douglas2','box',supply).panel,null);
  assert.match(L.controlLayout({...OFFICE,voltage:208},'douglas2','box','208Y').error,/single-pole/);
  assert.match(L.controlLayout({...OFFICE,mode:'auto'},'douglas2','box','600Y').error,/require the office/);
  assert.match(L.controlLayout({...OFFICE,rows:20,columns:40,sideLimit:1},'douglas2','box','600Y').error,/Too many/);
  assert.equal(L.controlLayout({...OFFICE,rows:''},'douglas2','box','600Y').panel,null);
  const actual=L.controlLayout({...OFFICE,voltage:120,amps:1,mode:'single',breaker:15},'douglas2','circuit','208Y');
  assert.match(actual.error,/Fix the branch/);
});
