import test from 'node:test';
import assert from 'node:assert/strict';
import {expandReviewedAssemblies} from './reviewed-assemblies.mjs';
const report={schemaVersion:2,reviewKey:'a'.repeat(64),sourceSha256:'b'.repeat(64),revision:'A',reviewedDeviceQuantityRows:[{page:1,category:'receptacle',associationState:'unmatched',unit:'device',quantity:3,sourceDeviceIds:['a','b','c']}]};
const assembly={id:'R',revision:'1',category:'receptacle',items:[{sku:'BOX',description:'Synthetic box',unit:'ea',perDevice:1,wastePercent:10},{sku:'CABLE',description:'Synthetic cable allowance',unit:'m',perDevice:2,wastePercent:0}]};
test('explicit assembly expansion retains provenance and rounds discrete waste',()=>{const x=expandReviewedAssemblies(report,[assembly]);assert.deepEqual(x.rows.map(r=>r.quantity),[4,6]);assert.deepEqual(x.rows[0].sourceDeviceIds,['a','b','c']);assert.equal(x.rows[1].basis,'user-configured allowance, not measured route');assert.equal(x.bidReady,false);});
test('unmapped and pending quantities never silently expand',()=>{assert.equal(expandReviewedAssemblies(report,[]).unmapped.length,1);assert.equal(expandReviewedAssemblies({...report,reviewedDeviceQuantityRows:[]},[assembly]).rows.length,0);});
test('reject duplicate assemblies and invalid units or waste',()=>{assert.throws(()=>expandReviewedAssemblies(report,[assembly,assembly]));for(const patch of [{unit:'ft'},{perDevice:-1},{wastePercent:Infinity},{perDevice:0.5}])assert.throws(()=>expandReviewedAssemblies(report,[{...assembly,items:[{...assembly.items[0],...patch}]}]));});
test('reject duplicate source device identity',()=>{assert.throws(()=>expandReviewedAssemblies({...report,reviewedDeviceQuantityRows:[...report.reviewedDeviceQuantityRows,...report.reviewedDeviceQuantityRows]},[assembly]));});
