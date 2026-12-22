'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {buildConceptPdf}=require('../../main/resources/static/installation-route.js');
const request={dimensionsConfirmed:true,geometry:{columns:40,rows:20,stepM:.25,clearanceM:.05,start:{x:4,y:5},end:{x:30,y:5},obstacles:[{x1:15,y1:10,x2:20,y2:14}]},walls:[{start:{x:2,y:1},end:{x:33,y:1}}],edgeGapM:.025};
const group={label:'EMT (test) \\ / é',outsideDiameterM:.0234,stockLengthM:3.048,maxSupportSpacingM:1.5,maxEndDistanceM:.3};
const option={preference:'Shortest centreline',pipes:[{points:[{x:1,y:1.25},{x:7.5,y:1.25}]}],takeoff:{totalCentrelineM:6.5,straightStockPieces:3,straightCouplings:2,individualSupportClamps:6,bySize:[{input:group,conduitCount:1,totalCentrelineM:6.5,straightStockPieces:3,straightCouplings:2,individualSupportClamps:6}]}};
const make=(r=request,o=option)=>Buffer.from(buildConceptPdf(r,o,.0234));
test('two-page ASCII PDF has exact xref, stream lengths, labels and preliminary quantities',()=>{
 const pdf=make().toString('ascii');
 assert.ok(pdf.startsWith('%PDF-1.4\n'));assert.ok(pdf.endsWith('%%EOF\n'));
 assert.match(pdf,/\/Count 2/);assert.match(pdf,/NOT REVIT-GENERATED/);assert.match(pdf,/6\.50 m/);
 assert.match(pdf,/3 stock pieces/);assert.match(pdf,/2 straight couplings/);assert.match(pdf,/6 individual clamps/);
 assert.ok(pdf.includes('EMT \\(test\\) \\\\ / ?'));assert.doesNotMatch(pdf,/\/JavaScript|\/EmbeddedFiles|\/OpenAction/);
 const start=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(start,start+4),'xref');
 const offsets=Array.from(pdf.matchAll(/^(\d{10}) 00000 n /gm),m=>Number(m[1]));
 assert.equal(offsets.length,7);offsets.forEach((offset,i)=>assert.ok(pdf.slice(offset).startsWith((i+1)+' 0 obj')));
 for(const match of pdf.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)endstream/g))assert.equal(Number(match[1]),match[2].length);
 if(process.env.CONCEPT_TEST_PDF)fs.writeFileSync(process.env.CONCEPT_TEST_PDF,make());
});
test('reject stale/unconfirmed, oversized or nonfinite geometry and quantities',()=>{
 assert.throws(()=>make({...request,dimensionsConfirmed:false}));
 assert.throws(()=>make({...request,geometry:{...request.geometry,columns:161}}));
 assert.throws(()=>make(request,{...option,pipes:[]}));
 assert.throws(()=>make(request,{...option,pipes:[{points:[{x:NaN,y:0},{x:1,y:2}]}]}));
 assert.throws(()=>make(request,{...option,takeoff:{...option.takeoff,straightStockPieces:-1}}));
});
test('24-group table is bounded and two pages remain',()=>{
 const bySize=Array.from({length:24},(_,i)=>({...option.takeoff.bySize[0],input:{...group,label:'Group '+(i+1)}}));
 const p=make(request,{...option,pipes:Array(24).fill(option.pipes[0]),takeoff:{...option.takeoff,bySize}}).toString('ascii');
 assert.match(p,/Group 24/);assert.match(p,/\/Count 2/);assert.ok(p.length<524288);
});

test('illustrative sample is identified on both pages',()=>{
 const pdf=Buffer.from(buildConceptPdf(request,option,.0234,true)).toString('ascii');
 assert.match(pdf,/ILLUSTRATIVE INPUT/);assert.match(pdf,/Illustrative dimensions/);
});

test('compare route quantities without reordering, rounding or recommending an option',()=>{
 const {compareRouteOptions}=require('../../main/resources/static/installation-route.js');
 const other={...option,preference:'Fewest corners',takeoff:{...option.takeoff,totalCentrelineM:7.025,straightStockPieces:4,straightCouplings:3,individualSupportClamps:7}};
 const rows=compareRouteOptions([option,other],1);
 assert.deepEqual(rows,[{index:0,label:'Shortest centreline',selected:false,centrelineM:6.5,stock:3,couplings:2,clamps:6},
  {index:1,label:'Fewest corners',selected:true,centrelineM:7.025,stock:4,couplings:3,clamps:7}]);
 assert.equal(compareRouteOptions([option,other],0)[0].selected,true);
 assert.equal(option.takeoff.totalCentrelineM,6.5);
 assert.throws(()=>compareRouteOptions([option],1));
 assert.throws(()=>compareRouteOptions([{...option,takeoff:{...option.takeoff,totalCentrelineM:Infinity}}],0));
 assert.throws(()=>compareRouteOptions([{...option,takeoff:{...option.takeoff,straightCouplings:-1}}],0));
 assert.throws(()=>compareRouteOptions([],0));
});

test('CSV includes exclusively per-size rows, selected option, units, illustrative provenance and neutralized spreadsheet labels',()=>{
 const {buildRouteQuantitiesCsv}=require('../../main/resources/static/installation-route.js');
 const unsafe={...option,preference:' =SUM(1,2)',takeoff:{...option.takeoff,bySize:[{...option.takeoff.bySize[0],input:{...group,label:'@test, "quote"'}}]}};
 const csv=buildRouteQuantitiesCsv(request,[option,unsafe],1,true);
 assert.equal(csv.charCodeAt(0),0xfeff);
 const [header,first,second,end]=csv.split('\r\n');
 assert.match(header,/centreline_m,stock_length_m,stock_pieces,straight_couplings,individual_support_clamps,outside_diameter_mm/);
 assert.match(first,/^1,no,"illustrative-input","Shortest centreline",1,/);
 assert.ok(first.includes(',1,6.5,3.048,3,2,6,23.4,1.5,0.3,'));
 assert.match(second,/^2,yes,"illustrative-input","' =SUM\(1,2\)",1,"'@test, ""quote"""/);
 assert.match(second,/alternatives are mutually exclusive/);assert.equal(end,'');
 assert.match(buildRouteQuantitiesCsv(request,[option],0),/"operator-confirmed-input"/);
 assert.throws(()=>buildRouteQuantitiesCsv({...request,dimensionsConfirmed:false},[option],0));
 assert.throws(()=>buildRouteQuantitiesCsv(request,[{...option,takeoff:{...option.takeoff,straightCouplings:3}}],0),/Inconsistent/);
 assert.throws(()=>buildRouteQuantitiesCsv(request,[{...option,takeoff:{...option.takeoff,bySize:[{...option.takeoff.bySize[0],input:{...group,label:'bad\nlabel'}}]}}],0),/Invalid CSV label/);
});
