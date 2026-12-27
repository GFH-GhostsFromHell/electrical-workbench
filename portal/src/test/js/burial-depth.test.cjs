'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {calculate,table53,conduitOdMm}=require('../../main/resources/static/burial-depth-math.js');
const defaults={
 voltage:600,kind:'ac',area:'ordinary',method:'raceway',owner:'private',
 condition:'normal',diameter:63,bedding:75,approvedMinimum:'',plannedCover:''
};
const run=changes=>calculate({...defaults,...changes});
test('2024 Table 53 values: all 12 baseline combinations',()=>{
 const expected={
  unarmoured:{ordinary:{low:600,high:750},vehicular:{low:900,high:1000}},
  armoured:{ordinary:{low:450,high:750},vehicular:{low:600,high:1000}},
  raceway:{ordinary:{low:450,high:750},vehicular:{low:600,high:1000}}
 };
 assert.deepEqual(table53,expected);
 for(const method of Object.keys(expected)){
  for(const area of ['ordinary','vehicular']){
   for(const [classification,voltage] of [['low',600],['high',13800]]){
    const result=run({method,area,voltage});
    assert.equal(result.table53CoverMm,expected[method][area][classification],
      'Table 53 '+method+' '+area+' '+classification);
   }
  }
 }
});
test('AC threshold is 1000 V, DC threshold is 1500 V (CEC 2024)',()=>{
 assert.equal(run({voltage:1000,kind:'ac'}).classification,'low');
 assert.equal(run({voltage:1001,kind:'ac'}).classification,'high');
 assert.equal(run({voltage:1500,kind:'dc'}).classification,'low');
 assert.equal(run({voltage:1501,kind:'dc'}).classification,'high');
});
test('cover vs trench excavation bottom are intentionally different',()=>{
 const r=run({voltage:4160,area:'vehicular',diameter:110,bedding:75});
 assert.equal(r.table53CoverMm,1000);
 assert.equal(r.estimatedTrenchBottomMm,1185);
 assert.equal(r.plannedTrenchBottomMm,null);
});
test('site/utility cover only raises, never silently reduces, baseline',()=>{
 let r=run({approvedMinimum:1200,plannedCover:1300});
 assert.equal(r.table53CoverMm,450);
 assert.equal(r.referenceCoverMm,1200);
 assert.equal(r.estimatedTrenchBottomMm,1338);
 assert.equal(r.deltaMm,100);
 assert.equal(r.status,'at-or-above-reference');
 r=run({approvedMinimum:200,plannedCover:300});
 assert.equal(r.referenceCoverMm,450);
 assert.equal(r.status,'below-reference');
 assert.ok(r.alerts.some(msg=>msg.includes('shallower')));
});
test('unexpected high voltage utility conditions require additional approval',()=>{
 const r=run({voltage:27600,owner:'utility',condition:'shared'});
 assert.equal(r.needsEngineering,true);
 assert.ok(r.alerts.some(msg=>msg.includes('Section 36')));
 assert.ok(r.alerts.some(msg=>msg.includes('UTILITY FACILITY')));
 assert.ok(r.alerts.some(msg=>msg.includes('SHARED TRENCH')));
 assert.ok(r.alerts.some(msg=>msg.includes('No utility-approved cover')));
});
test('reduction cases never automatically reduce cover',()=>{
 for(const condition of ['rock','concrete','pool','shared','other']){
  const r=run({condition});
  assert.equal(r.table53CoverMm,450);
  assert.equal(r.referenceCoverMm,450);
  assert.ok(r.needsEngineering);
  assert.ok(r.alerts.length>=4);
 }
});
test('planned cover checks do not claim full code compliance',()=>{
 const r=run({plannedCover:500});
 assert.equal(r.status,'at-or-above-reference');
 assert.equal(r.deltaMm,50);
 assert.ok(r.alerts.some(msg=>msg.includes('Measure cover')));
});
test('reject missing wiring methods and impossible dimensions',()=>{
 assert.throws(()=>run({method:'other'}),/listed wiring method/);
 assert.throws(()=>run({voltage:'nope'}),/Circuit voltage/);
 assert.throws(()=>run({diameter:-1}),/Outside diameter/);
 assert.throws(()=>run({bedding:1001}),/Below-cable bedding/);
 assert.throws(()=>run({plannedCover:-20}),/Planned cover depth/);
});
test('single Find a Tool entry without duplicating LV/HV',()=>{
 const code=fs.readFileSync(path.resolve(__dirname,'../../main/resources/static/tool-catalog.js'),'utf8');
 const docs=fs.readFileSync(path.resolve(__dirname,'../../main/resources/static/burial-depth.html'),'utf8');
 assert.equal((code.match(/"id": "burial-depth"/g)||[]).length,1);
 assert.ok(code.includes('"path": "/burial-depth.html"'));
 assert.ok(docs.includes('/burial-depth-math.js'));
 assert.ok(docs.includes('/burial-depth.js'));
 assert.ok(docs.includes('High-voltage installations also require Section 36'));
 assert.ok(docs.includes('Ontario Dig Authority'));
});

test('protection above takes off 150 mm only where it applies, and never below a site minimum',()=>{
 let r=run({protection:'slab'});assert.equal(r.table53CoverMm,450);assert.equal(r.referenceCoverMm,300);assert.equal(r.protectionReliefMm,150);assert.ok(r.alerts[0].startsWith('PROTECTION'));assert.match(r.alerts[0],/50 mm thick.*50 mm past/);
 assert.equal(run({protection:'plank',method:'unarmoured',area:'vehicular'}).referenceCoverMm,750);
 assert.equal(run({protection:'slab',approvedMinimum:600}).referenceCoverMm,600);
 for(const change of [{voltage:13800},{owner:'utility'},{condition:'rock'},{condition:'concrete'},{condition:'other'}]){r=run({protection:'slab',...change});assert.equal(r.referenceCoverMm,r.table53CoverMm);assert.ok(r.alerts.some(a=>a.startsWith('PROTECTION: no reduction')));}
 assert.equal(run({protection:'nonsense'}).referenceCoverMm,450);assert.equal(run({}).protectionReliefMm,0);
});
test('direct-buried cable needs 75 mm of sand above and below; conduit does not',()=>{
 for(const method of ['armoured','unarmoured']){let r=run({method,bedding:74});assert.equal(r.sandShort,true);assert.equal(r.sandMm,75);assert.ok(r.alerts[0].startsWith('SAND'));r=run({method,bedding:75});assert.equal(r.sandShort,false);}
 const duct=run({bedding:0});assert.equal(duct.sandShort,false);assert.equal(duct.sandMm,0);
});
test('marker tape is halfway to the wiring that is actually going in',()=>{
 assert.equal(run({}).markerTapeMm,225);assert.equal(run({plannedCover:700}).markerTapeMm,350);assert.equal(run({protection:'slab'}).markerTapeMm,150);
});
test('gas spacing, conduit diameters and the warnings kept apart from the steps',()=>{
 let r=run({condition:'shared'});assert.ok(r.alerts.some(a=>/300 mm apart sideways/.test(a)));assert.equal(r.warningCount,1);assert.match(r.alerts[1],/^Measure cover/);
 r=run({voltage:27600,owner:'utility',approvedMinimum:200});assert.ok(r.alerts.slice(r.warningCount).every(a=>!/^[A-Z]{4}/.test(a)));assert.ok(r.alerts.slice(0,r.warningCount).some(a=>a.includes('shallower')));
 // The trade size is a name, not a measurement: size 53 is 2.375 in across.
 assert.equal(conduitOdMm[53],60.3);for(const [size,inches] of [[16,.84],[21,1.05],[27,1.315],[35,1.66],[41,1.9],[53,2.375],[63,2.875],[78,3.5],[91,4],[103,4.5],[129,5.563],[155,6.625]])assert.ok(Math.abs(conduitOdMm[size]-inches*25.4)<.06,'size '+size);
});
