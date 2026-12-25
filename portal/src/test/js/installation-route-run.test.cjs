'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {bentPath,describeRun,buildConceptPdf,buildRouteQuantitiesCsv}=require('../../main/resources/static/installation-route.js');
const pipe={points:[{x:1,y:1},{x:5,y:1},{x:5,y:4}],bendRadiusM:.5};
const group={label:'Test',quantity:1,outsideDiameterM:.02,stockLengthM:3,maxSupportSpacingM:1.5,maxEndDistanceM:.3,bendRadiusM:.5};
const totals={totalCentrelineM:7,straightStockPieces:3,straightCouplings:1,individualSupportClamps:8,developedM:6.7854,minimumBentPieces:3};
const option={preference:'Shortest centreline',pipes:[pipe],takeoff:{...totals,bySize:[{input:group,conduitCount:1,...totals}]},
 run:{bendsPerConduit:1,bendDegrees:90,startDropM:0,endDropM:0,longestConduitM:7,pullStatus:'WITHIN_ENTERED_LIMITS',
  pullPoints:[{number:1,position:{x:3,y:1},heightM:3,distanceM:2,reason:'LENGTH_LIMIT'}],
  sections:[{number:1,lengthM:2,bends:0,bendDegrees:0},{number:2,lengthM:5,bends:1,bendDegrees:90}]}};
const request={dimensionsConfirmed:true,edgeGapM:.02,walls:[],geometry:{columns:80,rows:60,stepM:.1,clearanceM:.05,start:{x:10,y:10},end:{x:50,y:40},obstacles:[]}};

test('bend is a true quarter circle between its tangent points',()=>{
 const path=bentPath(pipe),arc=path.slice(1,-1);
 assert.ok(Math.hypot(arc[0].x-4.5,arc[0].y-1)<1e-9);assert.ok(Math.hypot(arc.at(-1).x-5,arc.at(-1).y-1.5)<1e-9);
 for(const p of arc)assert.ok(Math.abs(Math.hypot(p.x-4.5,p.y-1.5)-.5)<1e-9);
 assert.equal(bentPath({...pipe,bendRadiusM:null}),pipe.points,'no radius keeps the original points');
});
test('run wording reports only what was checked',()=>{
 const run=describeRun(option);
 assert.match(run.headline,/1 bend \(90°\).*7\.00 m.*1 pull point needed/);
 assert.match(run.sections[0],/pull point 1 \(3\.00, 1\.00 m, 3\.00 m high; length limit\): 2\.00 m/);
 const unchecked=describeRun({...option,run:{...option.run,pullStatus:'NOT_CHECKED',pullPoints:[],sections:[]}});
 assert.match(unchecked.headline,/not checked/);
 const stuck=describeRun({...option,run:{...option.run,pullStatus:'COULD_NOT_PLACE',pullPoints:[],sections:[]}});
 assert.equal(stuck.warn,true);assert.match(stuck.headline,/too close together/);
 assert.equal(describeRun({preference:'old'}),null);
});
test('exports carry bends, pull points and bent length',()=>{
 const pdf=Buffer.from(buildConceptPdf(request,option,.02)).toString('ascii');
 assert.match(pdf,/1 x 90 deg per conduit \| 1 pull pt/);assert.match(pdf,/\(P1\) Tj/);assert.match(pdf,/Bent length from entered radii: 6\.79 m/);
 const [header,row]=buildRouteQuantitiesCsv(request,[option],0).split('\r\n');
 assert.ok(header.endsWith('limitations,bends_per_conduit,bend_radius_mm,bent_length_m,minimum_bent_stock_pieces,pull_points_per_conduit'));
 assert.ok(row.endsWith(',1,500,6.7854,3,1'));
});
