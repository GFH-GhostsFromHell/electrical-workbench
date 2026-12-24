import test from 'node:test';
import assert from 'node:assert/strict';
import {plan, amps, breakerCandidate, arrange} from './distribution.mjs';
const base={mode:'transformer',scope:'feeder',demandKva:36,reserve:25,sourceV:600,outputV:208,panelMinimumA:''};
test('36 kVA + 25% reserve selects illustrative 45 kVA size and reproduces prior FLA',()=>{
  const r=plan(base);
  assert.equal(r.transformerKva,45);
  assert.equal(r.designKva,45);
  assert.equal(r.primaryA.toFixed(1),'43.3');
  assert.equal(r.secondaryA.toFixed(1),'124.9');
  assert.equal(r.primary125A.toFixed(1),'54.1');
  assert.equal(r.secondary125A.toFixed(1),'156.1');
  assert.equal(r.panelCandidateA,125);
  assert.equal(r.needsReview,true);
});
test('no second voltage conversion on panel-to-panel feeder',()=>{
  const r=plan({...base,mode:'direct',outputV:0});
  assert.equal(r.outputV,600);
  assert.equal(r.transformerKva,null);
  assert.equal(r.primary125A,null);
  assert.equal(r.designA,amps(45,600));
});
test('service/feeder origin does not reapply demand factors',()=>{
  assert.deepEqual(plan(base),plan({...base,scope:'service'}));
});
test('reviewed minimum panel bus input constrains nominal candidate',()=>{
  assert.equal(plan({...base,panelMinimumA:200}).panelCandidateA,200);
});
test('out-of-range transformer and panel are not silently undersized',()=>{
  assert.equal(plan({...base,demandKva:501,reserve:0}).transformerKva,null);
  assert.equal(plan({...base,demandKva:501,reserve:0}).panelCandidateA,null);
  assert.equal(plan({...base,panelMinimumA:1000}).panelCandidateA,null);
});
test('invalid and missing inputs fail closed',()=>{
  for(const x of [{demandKva:''},{sourceV:0},{outputV:Infinity},{reserve:-1},{scope:'unknown'},{mode:'other'}])assert.throws(()=>plan({...base,...x}));
});
test('no breaker or space count inferred from aggregate demand',()=>{
  assert.deepEqual(arrange([]),{spaces:null,placements:[],used:0,count:0});
  assert.equal(breakerCandidate({poles:3,minA:'',maxA:30}).rating,null);
});
test('breaker candidate respects explicit reviewed bounds',()=>{
  assert.equal(breakerCandidate({poles:3,minA:26,maxA:30}).rating,30);
  assert.equal(breakerCandidate({poles:2,minA:26,maxA:29}).rating,null);
  assert.equal(breakerCandidate({poles:1,minA:30,maxA:20}).rating,null);
  assert.throws(()=>breakerCandidate({poles:1.5,minA:10,maxA:20}));
});
test('multi-pole rows are contiguous, do not overlap, and capacity grows',()=>{
  const rows=Array.from({length:5},(_,i)=>({name:'Load '+i,poles:3,minA:25,maxA:30}));
  const r=arrange(rows);
  assert.equal(r.spaces,18);assert.equal(r.used,15);
  const seen=new Set();
  for(const p of r.placements)for(let i=0;i<p.poles;i++){const k=p.col+':'+(p.start+i);assert(!seen.has(k));assert(p.start+i<r.spaces/2);seen.add(k);}
  assert.equal(arrange(Array.from({length:25},()=>({poles:3,minA:20,maxA:20}))).spaces,null);
});
