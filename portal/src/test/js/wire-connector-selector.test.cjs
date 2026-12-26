'use strict';
const assert=require('node:assert/strict');
const api=require('../../main/resources/static/wire-connector-selector.js');
const w=(...a)=>a.map(gauge=>({gauge,type:'solid'}));
const opt={voltage:600,material:'cu',environment:'dry'};
const has=(id,ws,o=opt)=>api.select(ws,o).some(p=>p.id===id);
assert(has('74B',w(10,12))); assert(!has('74B',w(10,12,12))); assert(has('74B',w(10,12,12),{...opt,voltage:300})); assert(has('76B',w(10,12,12))); assert(!has('343',w(10,12))); assert(has('343',w(12,12,12,12))); assert(!has('343',w(12,12,12,12).map(x=>({...x,type:'stranded'})))); assert(has('344',w(10,12))); assert(has('30-10L32',w(10,12))); assert(!has('30-10L32',w(10,12,14))); assert(!has('30-1039',[{gauge:14,type:'stranded'},...w(12)])); assert(!has('30-1039',w(10,12),{...opt,current:31})); for(const o of [{...opt,material:'al'},{...opt,material:'cca'},{...opt,environment:'special'},{...opt,voltage:601}])assert.equal(api.select(w(10,12),o).length,0); assert.equal(api.select(w(12),opt).length,0); assert.deepEqual(api.select(w(10,12),opt),api.select(w(12,10),opt)); console.log('Wire connector selector regression checks passed');

// Expanded Canadian catalog
assert(has('007',w(10,12))); assert(has('007',w(10,10,10))); assert(!has('007',w(10,10,10,10))); assert(has('007',w(12,12,12,12))); assert(!has('007',w(12,12,12,12).map(x=>({...x,type:'stranded'})))); assert(!has('007',w(22,22))); assert(has('007',w(22,20))); assert(!has('007',[{gauge:22,type:'stranded'},...w(20)])); assert(!has('007',w(14,12).map(x=>({...x,type:'stranded'})))); assert(has('007',[{gauge:14,type:'solid'},{gauge:12,type:'stranded'}])); assert(has('007XT',w(12,12,12,12))); assert(has('ABB-933',w(12,12,12))); assert(has('ABB-833',w(14,14,14))); assert(has('ABB-739',w(6,6))); assert(!has('ABB-330',w(18,18))); assert(has('ABB-330',w(18,18),{...opt,voltage:300})); assert(has('221-412',w(12,24).map(x=>({...x,type:'fine'})))); assert(!has('221-412',w(10,12))); assert(has('221-612',w(10,12))); assert(!has('221-612',w(10,12),{...opt,current:31})); assert(has('ABB-LTC2',w(28,12))); assert(!has('ABB-LTC2',w(28,12,14))); assert(!has('007',w(12,12).map(x=>({...x,type:'fine'}))));

assert(has("IDEAL-32",w(12,20))); assert(!has("IDEAL-32",w(12,20).map(x=>({...x,type:"stranded"})))); assert(has("ABB-PIC8",w(12,12,14,14,16,16,18,18))); assert(has("IDEAL-L22",w(12,24))); assert(has("IDEAL-42",w(12,20))); assert(!has("IDEAL-42",w(12,20,14))); assert(has("ABB-LTLC2",w(12,24))); assert(has("ABB-1SH",w(14,14))); assert(has("ABB-WP33",w(12,12),{...opt,environment:"wet"})); assert(has("ABB-WP39",w(10,10,10,10),{...opt,environment:"wet"})); assert(!has("007",w(12,12),{...opt,environment:"wet"})); assert.equal(api.select(w(12,12),{...opt,environment:"special"}).length,0); assert(!has("ABB-933",w(14,14,12,12,12)));

// Direct burial and industrial workflow checks
assert(has('UG-60',w(12,12),{...opt,environment:'burial'}));assert(has('UG-64',w(12,12,12,12),{...opt,environment:'burial'}));assert(!has('UG-64',w(12,12,12,12).map(x=>({...x,type:'stranded'})),{...opt,environment:'burial'}));assert(!has('UG-60',w(10,10,10),{...opt,environment:'burial'}));assert(has('UG-66',w(6,6),{...opt,environment:'burial'}));assert(!has('007',w(12,12),{...opt,environment:'burial'}));assert(!has('ABB-WP33',w(12,12),{...opt,environment:'burial'}));assert(api.industrialSearch({kind:'ring',gauge:12,stud:'#4'}).some(p=>p.id==='C485'&&p.referenceOnly));assert(!api.industrialSearch({kind:'ring',gauge:12,stud:'#8'}).length);assert(api.industrialSearch({kind:'splitbolt'}).length===2);assert(!api.industrialSearch({kind:'splitbolt',gauge:12}).length);const m=[{material:'al',gauge:12,type:'solid'},{material:'cu',gauge:12,type:'solid'}];const mo={voltage:300,environment:'dry'};assert.deepEqual(api.mixedSplice(m,mo).find(p=>p.id==='95104').torques,[10,15]);assert(!api.mixedSplice(m,{...mo,voltage:600}).some(p=>p.id==='95104'));assert(api.mixedSplice(m,{...mo,voltage:600}).some(p=>p.id==='65'));assert(!api.mixedSplice([m[0],m[0]],mo).some(p=>p.id==='65'));assert(!api.mixedSplice([{...m[0],type:'stranded'},m[1]],mo).length);assert(!api.mixedSplice(m,{...mo,environment:'wet'}).length);assert(!api.mixedSplice([...m,...m],mo).length);

// Package labels: only the printed smallest and largest combinations are "listed"; between them is "range".
const match=(id,ws,o=opt)=>api.select(ws,o).find(p=>p.id===id)?.match;
for(const [id,min,max,strip] of [['C3',[18,18],[14,14,14],'3/8 in'],['C4',[14,18,18],[10,14,14],'1/2 in'],['C6',[16,16,18,18],[10,10,10],'1/2 in'],['WT51',[18,18],[12,12,12],'3/8 in'],['WT52',[14,14],[12,12,12,12,12],'1/2 in'],['WT54',[12,12,12],[6,6],'5/8 in']]){
 assert.equal(match(id,w(...min)),'listed',id+' smallest');assert.equal(match(id,w(...max)),'listed',id+' largest');
 assert.equal(match(id,w(...max,max[0])),undefined,id+' one wire over the largest');
 const p=api.products.find(x=>x.id===id);assert.ok(p.strip.startsWith(strip),id+' strip length');
 for(const o of [{...opt,environment:'wet'},{...opt,environment:'burial'},{...opt,material:'al'},{...opt,voltage:601}])assert.equal(match(id,w(...min),o),undefined,id+' outside its label');
 assert.equal(match(id,w(...min).map(x=>({...x,type:'fine'}))),undefined,id+' fine strand');
 assert.equal(match(id,w(...min).map(x=>({...x,type:'stranded'}))),'listed',id+' stranded');
}
assert.equal(match('C3',w(14,14)),'range');assert.equal(match('C3',w(12,12)),undefined);assert.equal(match('C3',w(16,18)),'range');
assert.equal(match('C4',w(12,12)),'range');assert.equal(match('C4',w(12,12,12)),undefined);assert.equal(match('C4',w(14,18)),undefined);
assert.equal(match('C4',w(18,18,18,18,18,18)),'range');assert.equal(match('C4',w(18,18,18,18,18,18,18)),undefined,'more wires than any chart lists');
assert.equal(match('WT51',w(10,12)),undefined,'10 AWG is not on the WT51 label');assert.equal(match('WT52',w(16,16,16,16)),undefined);
assert.equal(match('007',w(10,12)),'listed');assert.equal(match('221-412',w(12,14)),'ports');
// A connector with a full chart is never widened by its label range.
assert.equal(match('007',w(12,12,10,10)),undefined);
// The manufacturer's own published areas (mm²) agree with the calculated ones.
for(const [list,mm] of [[[18,18],1.64],[[14,14,14],6.26],[[14,18,18],3.74],[[10,14,14],9.42],[[16,16,18,18],4.25],[[10,10,10],15.78]])assert.ok(Math.abs(api.totalArea(list)-mm)<.03,list+' area');
for(const m of [32,33,34])assert.ok(api.products.find(p=>p.id==='IDEAL-'+m).strip.startsWith('1/2 in'));
console.log('Package label checks passed');
