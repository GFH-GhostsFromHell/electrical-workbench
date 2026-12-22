import {test} from 'node:test';
import assert from 'node:assert/strict';
import {desktopEstimateHandoff} from './desktop-estimate-handoff.mjs';
const report = () => ({schemaVersion:2,reviewKey:'a'.repeat(64),sourceSha256:'b'.repeat(64),revision:'R1',reviewedDeviceQuantityRows:[{page:1,category:'receptacle',unit:'device',quantity:1,sourceDeviceIds:['d1'],associationState:'explicit-reviewed-match',reference:{panel:'P1',circuit:1}}]});
test('desktop import columns, blank prices, explicit circuit and provenance',()=>{
 const out=desktopEstimateHandoff(report());
 assert.match(out.csv, /"description","quantity","unit","material_unit"/);
 assert.ok(out.csv.includes('"receptacle — panel P1 circuit 1","1","ea","","","","1","",""'));
 assert.equal(out.unpricedRows,1);assert.equal(out.bidReady,false);assert.equal(out.reviewKey,'a'.repeat(64));
});
test('pending references not exported and empty report stays empty',()=>{
 const r=report();r.reviewedDeviceQuantityRows[0].associationState='pending';
 assert.ok(!desktopEstimateHandoff(r).csv.includes('P1'));
 r.reviewedDeviceQuantityRows=[];assert.equal(desktopEstimateHandoff(r).unpricedRows,0);
});
test('duplicate identities fail closed',()=>{
 const r=report();r.reviewedDeviceQuantityRows.push({...r.reviewedDeviceQuantityRows[0]});
 assert.throws(()=>desktopEstimateHandoff(r),/duplicate/);
});
