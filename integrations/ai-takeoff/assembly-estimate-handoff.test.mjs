import test from 'node:test';
import assert from 'node:assert/strict';
import {assemblyEstimateHandoff} from './assembly-estimate-handoff.mjs';

const report = () => ({schemaVersion:2,reviewKey:'a'.repeat(64),sourceSha256:'b'.repeat(64),
  revision:'R1',pendingDeviceReviews:8,reviewedDeviceQuantityRows:[
    {page:1,category:'receptacle',associationState:'explicit-reviewed-match',
     reference:{panel:'P1',circuit:1},unit:'device',quantity:3,sourceDeviceIds:['a','b','c']}
  ]});
const assemblies = () => [{id:'R',revision:'1',category:'receptacle',items:[
  {sku:'BOX',description:'Synthetic box',unit:'ea',perDevice:1,wastePercent:10},
  {sku:'CABLE',description:'Synthetic cable allowance',unit:'m',perDevice:2,wastePercent:20}
]}];
const catalogue = () => ({currency:'CAD',revision:'synthetic-1',items:[
  {sku:'BOX',unit:'ea',material:{purchasePrice:50,unitsPerPurchase:10,purchaseUnit:'pack',source:'Synthetic price',date:'2026-12-25'},
   labour:{hoursPerInstalledUnit:0.2,productivityFactor:1.5,source:'Synthetic labour'}},
  {sku:'CABLE',unit:'m',material:{purchasePrice:100,unitsPerPurchase:50,purchaseUnit:'reel',source:'Synthetic price',date:'2026-12-25'},
   labour:{hoursPerInstalledUnit:0.1,productivityFactor:1,source:'Synthetic labour'}}
]});
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test('reviewed assembly is handed off to existing importer with prorated material and base-quantity labour',()=>{
  const out=assemblyEstimateHandoff(report(),assemblies(),catalogue());
  assert.equal(out.exportReady,true);assert.equal(out.bidReady,false);
  assert.equal(out.rows.length,2);assert.equal(out.issues.length,0);
  const [box,cable]=out.rows;
  assert.equal(box.quantity,4);assert.equal(box.materialUnit,5);
  near(box.quantity*box.materialUnit,20);
  near(box.quantity*box.labourHoursUnit*box.productivityFactor,0.9);
  near(cable.quantity,7.2);near(cable.materialUnit,2);
  near(cable.quantity*cable.materialUnit,14.4);
  near(cable.quantity*cable.labourHoursUnit,0.6);
  assert.deepEqual(box.sourceDeviceIds,['a','b','c']);
  assert.equal(out.catalogueRevision,'synthetic-1');
  assert.equal(out.reviewKey,'a'.repeat(64));
  assert.ok(out.warnings.some(x=>x.includes('Pending')));
  assert.match(out.csv,/"material_unit","equipment_unit","labour_hours_unit","productivity_factor"/);
  assert.ok(out.csv.includes('"Synthetic box [BOX] / panel P1 circuit 1","4","ea","5","0"'));
  assert.equal(out.csv.trimEnd().split(/\r?\n/).length,3);
});

test('unknown price, unknown labour and unmapped categories block CSV instead of importing zero',()=>{
  const c=catalogue();c.items[0].labour=null;c.items.pop();
  const out=assemblyEstimateHandoff(report(),assemblies(),c);
  assert.equal(out.exportReady,false);assert.equal(out.csv,null);
  assert.deepEqual(out.issues.map(x=>x.type),['missing-labour','missing-material','missing-labour']);
  const unknown=assemblyEstimateHandoff(report(),[],catalogue());
  assert.equal(unknown.csv,null);assert.equal(unknown.issues[0].type,'unmapped-category');
});

test('pending or empty review never creates material estimates',()=>{
  const r=report();r.reviewedDeviceQuantityRows=[];
  const out=assemblyEstimateHandoff(r,assemblies(),catalogue());
  assert.equal(out.rows.length,0);assert.equal(out.csv,null);assert.equal(out.bidReady,false);
});
test('reject unit mismatch, duplicates, non-CAD, bad price and bad date',()=>{
  for(const change of [
    c=>c.currency='USD',
    c=>c.items.push({...c.items[0]}),
    c=>c.items[0].unit='m',
    c=>c.items[0].material.purchasePrice=-1,
    c=>c.items[0].material.purchasePrice=NaN,
    c=>c.items[0].material.unitsPerPurchase=0,
    c=>c.items[0].material.unitsPerPurchase=1.5,
    c=>c.items[0].material.date='2026-02-30',
    c=>c.items[0].labour.productivityFactor=0
  ]) {const c=catalogue();change(c);assert.throws(()=>assemblyEstimateHandoff(report(),assemblies(),c));}
});
test('explicit zero cost and zero hours are permitted but do not imply bid readiness',()=>{
  const c=catalogue();c.items[0].material.purchasePrice=0;c.items[0].labour.hoursPerInstalledUnit=0;
  const out=assemblyEstimateHandoff(report(),assemblies(),c);
  assert.equal(out.rows[0].materialUnit,0);assert.equal(out.rows[0].labourHoursUnit,0);
  assert.equal(out.exportReady,true);assert.equal(out.bidReady,false);
});
test('CSV formula-like text is neutralized and unresolved associations do not export a circuit',()=>{
  const r=report();r.reviewedDeviceQuantityRows[0].associationState='pending';
  const a=assemblies();a[0].items[0].description='=synthetic';
  const c=catalogue();c.items[0].material.source='@supplier';
  const out=assemblyEstimateHandoff(r,a,c);
  assert.ok(out.csv.includes('"\'=synthetic [BOX] / pending"'));
  assert.ok(out.csv.includes('"\'@supplier"'));assert.ok(!out.csv.includes('P1'));
});
test('reject nonfinite conversions and duplicate source identities',()=>{
  const c=catalogue();c.items[1].material.unitsPerPurchase=Number.MIN_VALUE;
  assert.throws(()=>assemblyEstimateHandoff(report(),assemblies(),c),/overflow/);
  const r=report();r.reviewedDeviceQuantityRows.push({...r.reviewedDeviceQuantityRows[0]});
  assert.throws(()=>assemblyEstimateHandoff(r,assemblies(),catalogue()),/duplicate/);
});
test('reject a handoff that would exceed desktop importer row limit',()=>{
  const r=report();r.reviewedDeviceQuantityRows=Array.from({length:5001},(_,i)=>({...r.reviewedDeviceQuantityRows[0],quantity:1,sourceDeviceIds:[String(i)]}));
  assert.throws(()=>assemblyEstimateHandoff(r,assemblies(),catalogue()),/row limit/);
});

 test('procurement aggregates SKU across circuits before package rounding',()=>{
 const r=report(); r.reviewedDeviceQuantityRows.push({...r.reviewedDeviceQuantityRows[0],page:2,sourceDeviceIds:['d','e','f']});
 const out=assemblyEstimateHandoff(r,assemblies(),catalogue());
 const box=out.procurement.items.find(x=>x.sku==='BOX');
 assert.equal(box.quantity,8);assert.equal(box.packages,1);assert.equal(box.purchasedQuantity,10);assert.equal(box.surplusQuantity,2);assert.equal(box.purchaseCost,50);near(box.consumptionCost,40);assert.equal(out.procurement.orderReady,false);
 });
 test('missing material makes procurement incomplete',()=>{const c=catalogue();c.items.pop();const out=assemblyEstimateHandoff(report(),assemblies(),c);assert.equal(out.procurement.completeForReviewedScope,false);});
