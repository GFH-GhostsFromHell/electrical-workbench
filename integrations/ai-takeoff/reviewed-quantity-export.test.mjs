import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedQuantityCsv} from './reviewed-quantity-export.mjs';
const row={page:1,category:'lighting',associationState:'explicit-reviewed-match',reference:{panel:'P1',circuit:'2'},unit:'device',quantity:1,sourceDeviceIds:['a']};
const report={schemaVersion:2,revision:'=1+1',reviewKey:'a'.repeat(64),sourceSha256:'b'.repeat(64),reviewedDeviceQuantityRows:[row]};
test('CSV retains provenance and neutralizes formulas',()=>{const csv=reviewedQuantityCsv(report);assert.ok(csv.includes("\"'=1+1\""));assert.ok(csv.includes('"P1","2","device","1"'));assert.ok(csv.includes(report.reviewKey));});
test('unresolved reference is not exported as matched',()=>{assert.ok(!reviewedQuantityCsv({...report,reviewedDeviceQuantityRows:[{...row,associationState:'pending'}]}).includes('"P1"'));});
test('reject duplicate and inconsistent counts',()=>{assert.throws(()=>reviewedQuantityCsv({...report,reviewedDeviceQuantityRows:[row,row]}));assert.throws(()=>reviewedQuantityCsv({...report,reviewedDeviceQuantityRows:[{...row,quantity:2}]}));});
test('empty review exports header only',()=>assert.equal(reviewedQuantityCsv({...report,reviewedDeviceQuantityRows:[]}).trim().split('\r\n').length,1));
