const assert=require('node:assert/strict');
const {calculate,specs}=require('../portal/src/main/resources/static/health-safety-math.js');
const cases=[
['reach',[10,2,0.2],8.2],['ladder',[8],2],['ladderLength',[4,1],Math.sqrt(17)+1],['load',[200,20,30,200],-50],['clearance',[5,6],-1],['srl',[6,6],0],['lanyard',[6,1,2,1],2],['freefall',[2,1],1,false],['freefall',[2,1],3,true],['swing',[3,4],2],['restraint',[3,4],-1],['roof',[1,1],45],['drop',[2,3],58.8399],['anchor',[1,1],45]];
for(const [k,input,expected,above] of cases)assert.ok(Math.abs(calculate(k,input,above)-expected)<1e-8,k);
for(const k of Object.keys(specs)){const input=specs[k].labels.map(()=>1);assert.equal(calculate(k,[]),null);assert.equal(calculate(k,['',...input.slice(1)]),null);assert.equal(calculate(k,[-1,...input.slice(1)]),null);assert.equal(calculate(k,[Infinity,...input.slice(1)]),null);}
assert.equal(calculate('freefall',[1,2],false),null);assert.equal(calculate('roof',[1,0]),null);assert.equal(calculate('unknown',[1]),null);
console.log('Safety math regression assertions passed; no field approval implied.');
