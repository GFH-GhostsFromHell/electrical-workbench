import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {extractAnnotatedTakeoff,reviewAnnotatedTakeoff,sha256Hex} from './annotated-takeoff.mjs';
import {syntheticCondoPdf,fixtureSelections,fixtureLegend,fixtureGraphicsSelections} from './synthetic-condo.mjs';
import {createSyntheticCropRenderer} from './synthetic-crop-renderer.mjs';
import {checkGraphicSelection,findGraphicMatches} from './graphic-symbol-matching.mjs';
const reason='Synthetic expected-value review (not a real operator review)';
const accept=items=>items.map(({id})=>({id,action:'accept',reason}));
const reject=id=>({id,action:'reject',reason});
const clone=structuredClone;
const review=(draft,decisions={})=>reviewAnnotatedTakeoff(draft,{reviewKey:draft.reviewKey,...decisions});
const byTag=(r,tag)=>r.associations.find(x=>x.tag===tag);
const root=process.env.PDFJS_ROOT;
if(!root)throw Error('Set PDFJS_ROOT to the pinned PDF.js distribution root.');
const lib=await import(pathToFileURL(resolve(root,'legacy/build/pdf.mjs')).href);
if(process.env.PDFJS_EXPECTED_VERSION && lib.version!==process.env.PDFJS_EXPECTED_VERSION)throw Error(`Expected PDF.js ${process.env.PDFJS_EXPECTED_VERSION}, found ${lib.version}`);
console.log('Synthetic-only test renderer version:',lib.version);
const bytes=syntheticCondoPdf(), sourceSha256=await sha256Hex(bytes);
const task=lib.getDocument({data:bytes.slice(),enableXfa:false,disableFontFace:true,useSystemFonts:false,useWasm:false,isEvalSupported:false,maxImageSize:16000000,standardFontDataUrl:resolve(root,'standard_fonts')+'/'});
const doc=await task.promise;
let draft;
try{draft=await extractAnnotatedTakeoff(doc,fixtureSelections,fixtureLegend,{sourceSha256});}finally{await task.destroy();}

test('actual multipage vector PDF yields exactly nine tags and five schedule rows',()=>{
 assert.equal(draft.sourcePages,4);assert.deepEqual(draft.devices.map(x=>x.tag),['R-01','L-01','R-02','FA-01','R-03','R-04','L-02','FA-02','R-05']);
 assert.deepEqual(draft.schedule.map(x=>[x.circuit,x.breakerLabel]),[[1,'15 A'],[2,'15 A'],[3,'20 A'],[4,'15 A'],[5,'--']]);
 assert.equal(draft.devices[0].page,1);assert.equal(draft.devices[0].x,80);assert.equal(draft.devices[0].y,125);
 assert.equal(draft.pages[3].coverage,'no-readable-selected-text-manual-review-required');
 assert.ok(!draft.devices.some(x=>x.tag==='R-99'));assert.ok(draft.pages[0].unmatched.some(x=>x.text==='BEDROOM'));
});
test('unreviewed detections and printed schedules never become accepted quantities',()=>{
 const r=review(draft);assert.deepEqual(r.reviewedCounts,{});assert.equal(r.pendingDeviceReviews,9);assert.equal(r.pendingScheduleReviews,5);assert.equal(r.associations.length,0);
});
test('review reconciles exact candidate counts and explicit associations across pages',()=>{
 const r=review(draft,{devices:accept(draft.devices),schedule:accept(draft.schedule)});
 assert.deepEqual(r.reviewedCounts,{receptacle:5,lighting:2,'fire-alarm':2});
 assert.deepEqual(r.countsByPage,{1:{receptacle:3,lighting:1,'fire-alarm':1},2:{receptacle:2,lighting:1,'fire-alarm':1}});
 assert.equal(r.associations.filter(x=>x.state==='explicit-reviewed-match').length,5);
 assert.equal(byTag(r,'R-03').state,'no-explicit-reference');assert.equal(byTag(r,'R-05').state,'missing-schedule-row');
 assert.equal(byTag(r,'FA-01').state,'separate-system-no-power-association');assert.match(r.coverage,/incomplete/);
});
test('reject, manual correction, and addition preserve origin and recompute counts',()=>{
 const actions=accept(draft.devices);actions[0]={...actions[0],tag:'L-09',reference:{panel:'P1',circuit:2}};actions[1]=reject(actions[1].id);
 const r=review(draft,{devices:actions,schedule:accept(draft.schedule),additions:[{page:1,x:595,y:454,tag:'R-06',reference:null,reason}]});
 assert.deepEqual(r.reviewedCounts,{lighting:2,receptacle:5,'fire-alarm':2});assert.equal(r.devices[0].sourceText,'R-01 P1:1');assert.equal(r.devices[0].originalTag,'R-01');assert.equal(byTag(r,'L-09').state,'explicit-reviewed-match');assert.equal(r.devices.at(-1).evidence,'manual-marker');assert.equal(draft.devices[0].tag,'R-01');
});
test('duplicate reviewed tags excluded until identity is resolved',()=>{
 const actions=accept(draft.devices);actions[1]={...actions[1],tag:'R-01'};
 const r=review(draft,{devices:actions});assert.deepEqual(r.duplicateDeviceTags,['R-01']);assert.equal(r.devices.filter(x=>x.status==='duplicate-needs-review').length,2);assert.ok(!r.associations.some(x=>x.tag==='R-01'));
});
test('ambiguous or unreviewed schedule cannot be silently associated',()=>{
 let r=review(draft,{devices:accept(draft.devices)});assert.equal(byTag(r,'R-01').state,'schedule-review-required');
 const d=clone(draft);d.schedule.push({...d.schedule[0],id:'S3-extra'});
 r=review(d,{devices:accept(d.devices),schedule:accept(d.schedule.slice(0,5))});assert.equal(byTag(r,'R-01').state,'ambiguous-schedule');
 r=review(d,{devices:accept(d.devices),schedule:[...accept(d.schedule.slice(0,5)),reject('S3-extra')]});assert.equal(byTag(r,'R-01').state,'explicit-reviewed-match');
});
test('schedule correction retained and explicit fire alarm circuit never treated as power',()=>{
 const d=clone(draft);d.devices.find(x=>x.tag==='FA-01').reference={panel:'P1',circuit:1};
 const rows=accept(d.schedule);rows[0]={...rows[0],breakerLabel:'20 A'};
 const r=review(d,{devices:accept(d.devices),schedule:rows});assert.equal(r.schedule[0].original.breakerLabel,'15 A');assert.equal(r.schedule[0].breakerLabel,'20 A');assert.equal(byTag(r,'FA-01').scheduleId,null);
});
test('reject unknown/duplicate review, malformed corrections and out-of-region additions',()=>{
 for(const devices of [[{id:'fake',action:'accept',reason}],[...accept(draft.devices.slice(0,1)),...accept(draft.devices.slice(0,1))],[{...accept(draft.devices.slice(0,1))[0],tag:'UNKNOWN-1'}],[{...accept(draft.devices.slice(0,1))[0],reference:{panel:'P1',circuit:0}}]])assert.throws(()=>review(draft,{devices}));
 for(const position of [{page:3,x:100,y:100},{page:1,x:5,y:100},{page:1,x:NaN,y:100}])assert.throws(()=>review(draft,{additions:[{...position,tag:'R-99',reason}]}));
});
test('invalid selections and legend fail before extraction',async()=>{
 const mock={numPages:4,getPage:()=>{throw Error('must not read')}};
 await assert.rejects(extractAnnotatedTakeoff(mock,[fixtureSelections[0],fixtureSelections[0]],fixtureLegend,{sourceSha256}),/at most once/);
 await assert.rejects(extractAnnotatedTakeoff(mock,[{...fixtureSelections[0],page:5}],fixtureLegend,{sourceSha256}),/at most once/);
 await assert.rejects(extractAnnotatedTakeoff(mock,fixtureSelections,{R:'arbitrary'},{sourceSha256}),/legend/);
});
test('accepted occurrence with pending duplicate stays excluded until resolved',()=>{
 const d=clone(draft);d.devices.push({...d.devices[0],id:'D2-extra',page:2});
 let r=review(d,{devices:accept(d.devices.slice(0,9))});assert.ok(r.duplicateDeviceTags.includes('R-01'));assert.ok(!r.associations.some(x=>x.tag==='R-01'));assert.equal(r.pendingDeviceReviews,1);
 r=review(d,{devices:[...accept(d.devices.slice(0,9)),reject('D2-extra')]});assert.equal(byTag(r,'R-01').state,'schedule-review-required');
});
function mockDoc(items) {
 const viewport={width:792,height:612,scale:1,transform:[1,0,0,-1,0,612],convertToViewportPoint:(x,y)=>[x,612-y]};
 return {numPages:1,async getPage(){return {getViewport:()=>viewport,streamTextContent:()=>new ReadableStream({start(c){c.enqueue({items});c.close();}})};}};
}
const span=(str,x,y,width=20,rotated=false)=>({str,width,height:10,dir:'ltr',transform:rotated?[0,10,-10,0,x,612-y]:[10,0,0,10,x,612-y]});
test('cropped, rotated, malformed and unlabelled plan evidence is never silently counted',async()=>{
 const s={page:1,kind:'plan',region:{x:40,y:75,w:680,h:450}};
 const d=await extractAnnotatedTakeoff(mockDoc([span('R-01 P1:1',80,120,50),span('R-02',50,70),span('R-03',710,120,50),span('R-04',80,140,20,true),span('R-05 P1:0',80,160,55),span('R-06 note',80,180,40)]),[s],fixtureLegend,{sourceSha256});
 assert.deepEqual(d.devices.map(x=>x.tag),['R-01']);assert.equal(d.pages[0].unsupportedTextItems,2);assert.equal(d.pages[0].unmatched.length,2);
});
test('split schedule columns, cross-column text and invalid cells require manual review',async()=>{
 const s={page:1,kind:'schedule',panel:'P1',region:{x:40,y:75,w:700,h:300},columns:[140,560]};
 const d=await extractAnnotatedTakeoff(mockDoc([span('1',60,120),span('Living',160,121),span('room',210,120),span('15 A',580,120),span('2',130,150),span('Kitchen',160,150),span('20 A',580,150),span('3',60,180),span('Laundry',160,180),span('?',580,180)]),[s],fixtureLegend,{sourceSha256});
 assert.deepEqual(d.schedule.map(x=>[x.circuit,x.breakerLabel]),[[1,'15 A']]);assert.equal(d.pages[0].unmatched.length,2);
 await assert.rejects(extractAnnotatedTakeoff(mockDoc([]),[{...s,columns:[560,140]}],fixtureLegend,{sourceSha256}),/column/);
});
test('revision/selection review keys prevent stale corrections and bind report to source',async()=>{
 assert.match(draft.sourceSha256,/^[0-9a-f]{64}$/);assert.match(draft.reviewKey,/^[0-9a-f]{64}$/);
 assert.throws(()=>reviewAnnotatedTakeoff(draft,{devices:accept(draft.devices)}),/snapshot mismatch/);
 assert.throws(()=>review(draft,{reviewKey:'0'.repeat(64),devices:accept(draft.devices)}),/snapshot mismatch/);
 const s={page:1,kind:'plan',region:{x:40,y:75,w:680,h:450}}, items=[span('R-01 P1:1',80,120,50)];
 const a=await extractAnnotatedTakeoff(mockDoc(items),[s],fixtureLegend,{sourceSha256});
 const b=await extractAnnotatedTakeoff(mockDoc(items),[{...s,region:{...s.region,w:670}}],fixtureLegend,{sourceSha256});
 const c=await extractAnnotatedTakeoff(mockDoc(items),[s],fixtureLegend,{sourceSha256:'1'.repeat(64)});
 assert.deepEqual(a.devices,b.devices);assert.notEqual(a.reviewKey,b.reviewKey);assert.notEqual(a.reviewKey,c.reviewKey);
 assert.throws(()=>review(b,{reviewKey:a.reviewKey,devices:accept(a.devices)}),/snapshot mismatch/);
 assert.equal(review(a).reviewKey,a.reviewKey);assert.equal(review(a).sourceSha256,a.sourceSha256);
 await assert.rejects(extractAnnotatedTakeoff(mockDoc(items),[s],fixtureLegend),/SHA-256 required/);
});

test('confirmed scale uses the shared Revit calibrator, binds revision and preserves PDF points',async()=>{
 const s={page:1,kind:'plan',region:{x:40,y:75,w:680,h:450}};
 const selections=[{...s,calibration:{confirmed:true,a:{x:0,y:0},b:{x:500,y:0},knownM:5,stepM:.1}}];
 const items=[span('R-01 P1:1',80,125,50)];
 const d=await extractAnnotatedTakeoff(mockDoc(items),selections,fixtureLegend,{sourceSha256,revision:'A1'});
 assert.equal(d.selections[0].calibration.scale,.01);
 assert.equal(d.selections[0].calibration.rawWidthM,6.8);
 const r=review(d,{devices:accept(d.devices)});
 assert.equal(r.revision,'A1');assert.equal(r.devices[0].x,80);assert.equal(r.devices[0].y,125);
 assert.deepEqual(r.devices[0].cropPositionM,{x:.4,y:.5,kind:'approximate-tag-or-manual-marker-position-from-crop-origin'});
 const revised=await extractAnnotatedTakeoff(mockDoc(items),selections,fixtureLegend,{sourceSha256,revision:'A2'});
 assert.notEqual(d.reviewKey,revised.reviewKey);
 assert.throws(()=>review(revised,{reviewKey:d.reviewKey,devices:accept(d.devices)}),/snapshot mismatch/);
 const changed=await extractAnnotatedTakeoff(mockDoc(items),[{...selections[0],calibration:{...selections[0].calibration,knownM:10}}],fixtureLegend,{sourceSha256,revision:'A1'});
 assert.notEqual(changed.reviewKey,d.reviewKey);
 await assert.rejects(extractAnnotatedTakeoff(mockDoc(items),selections,fixtureLegend,{sourceSha256}),/revision/);
 await assert.rejects(extractAnnotatedTakeoff(mockDoc(items),[{...selections[0],calibration:{...selections[0].calibration,confirmed:false}}],fixtureLegend,{sourceSha256,revision:'A1'}),/Confirm/);
 await assert.rejects(extractAnnotatedTakeoff(mockDoc(items),[{...selections[0],calibration:{...selections[0].calibration,b:{x:681,y:0}}}],fixtureLegend,{sourceSha256,revision:'A1'}),/inside/);
});
test('reviewed device rows are sourced, exclude pending or duplicates, and keep uncertain circuits separate',()=>{
 const pending=review(draft);assert.deepEqual(pending.reviewedDeviceQuantityRows,[]);
 const r=review(draft,{devices:accept(draft.devices),schedule:accept(draft.schedule)});
 assert.equal(r.reviewedDeviceQuantityRows.reduce((n,x)=>n+x.quantity,0),9);
 assert.ok(r.reviewedDeviceQuantityRows.every(x=>x.unit==='device'&&x.quantity===x.sourceDeviceIds.length));
 assert.ok(r.reviewedDeviceQuantityRows.filter(x=>x.category==='fire-alarm').every(x=>x.reference===null));
 const unresolved=r.reviewedDeviceQuantityRows.find(x=>x.associationState==='missing-schedule-row');assert.equal(unresolved.reference,null);
 const partial=review(draft,{devices:accept(draft.devices.slice(0,1))});
 assert.equal(partial.reviewedDeviceQuantityRows.length,1);assert.equal(partial.reviewedDeviceQuantityRows[0].quantity,1);
});

test('actual PDF rendering detects three isolated unlabelled shapes, excluding decoys and the out-of-crop shape',async()=>{
 const renderSymbolCrop=createSyntheticCropRenderer(root);
 const opened=lib.getDocument({data:bytes.slice(),enableXfa:false,disableFontFace:true,useSystemFonts:false,useWasm:false,isEvalSupported:false,maxImageSize:16000000,standardFontDataUrl:resolve(root,'standard_fonts')+'/'});
 try{
  const marked=await extractAnnotatedTakeoff(await opened.promise,fixtureGraphicsSelections,fixtureLegend,{sourceSha256,revision:'G1',renderSymbolCrop});
  assert.equal(marked.method,'explicit-vector-text-and-local-raster-template');
  const graphical=marked.devices.filter(d=>d.evidence==='isolated-raster-shape-template');
  assert.equal(graphical.length,3);
  const expected=[[86,126],[206,206],[506,406]];
  graphical.forEach((g,i)=>{
   assert.ok(Math.abs(g.x-expected[i][0])<=1&&Math.abs(g.y-expected[i][1])<=1,JSON.stringify(g));
   assert.equal(g.tag,null);assert.equal(g.reference,null);assert.equal(g.category,'receptacle');
   assert.ok(g.similarity>=.85);assert.equal(g.status,'unreviewed');
  });
  assert.equal(graphical.filter(g=>g.isSelectedExample).length,1);
  assert.equal(marked.pages[3].graphicalCandidates,3);
  assert.equal(review(marked).pendingDeviceReviews,12);
  assert.deepEqual(review(marked).reviewedCounts,{});
  assert.throws(()=>review(marked,{devices:[{id:graphical[0].id,action:'accept',reason}]}),/explicit tag/);
  const actions=graphical.map((g,i)=>({id:g.id,action:'accept',tag:'R-'+(20+i),reason}));
  const report=review(marked,{devices:actions});
  assert.deepEqual(report.reviewedCounts,{receptacle:3});
  assert.equal(report.reviewedDeviceQuantityRows[0].quantity,3);
  assert.ok(report.associations.every(a=>a.state==='no-explicit-reference'));
  assert.deepEqual(report.duplicateDeviceTags,[]);
  assert.match(report.limitations[0],/similarity is not probability/);
  const duplicate=review(marked,{devices:actions.map(a=>({...a,tag:'R-20'}))});
  assert.deepEqual(duplicate.reviewedCounts,{});assert.deepEqual(duplicate.duplicateDeviceTags,['R-20']);
  assert.throws(()=>reviewAnnotatedTakeoff(marked,{reviewKey:draft.reviewKey,devices:actions}),/snapshot mismatch/);
  const without=await extractAnnotatedTakeoff(await opened.promise,fixtureSelections,fixtureLegend,{sourceSha256,revision:'G1'});
  assert.notEqual(marked.reviewKey,without.reviewKey);
 } finally {await opened.destroy();}
});
test('graphical options fail closed without a renderer and when example is partial, ambiguous, empty or outside the crop',async()=>{
 const region={x:0,y:0,w:60,h:40};
 const glyphs=new Uint8ClampedArray(120*80*4).fill(255);
 const ink=(x,y)=>{const i=(y*120+x)*4;glyphs[i]=glyphs[i+1]=glyphs[i+2]=0;};
 for(const x of [20,60])for(let yy=20;yy<32;yy++)for(let xx=x;xx<x+12;xx++)if(yy===20||yy===31||xx===x||xx===x+11)ink(xx,yy);
 const rgba={width:120,height:80,data:glyphs};
 const settings=t=>checkGraphicSelection(region,{category:'receptacle',template:t},fixtureLegend);
 assert.equal(findGraphicMatches(rgba,region,settings({x:8,y:8,w:10,h:10})).matches.length,2);
 assert.throws(()=>findGraphicMatches(rgba,region,settings({x:11,y:9,w:8,h:8})),/complete, isolated/);
 assert.throws(()=>findGraphicMatches(rgba,region,settings({x:8,y:8,w:30,h:10})),/complete, isolated/);
 assert.throws(()=>findGraphicMatches(rgba,region,settings({x:40,y:20,w:10,h:10})),/No complete/);
 assert.throws(()=>settings({x:55,y:30,w:10,h:10}),/example box/);
 assert.throws(()=>checkGraphicSelection({x:0,y:0,w:1000,h:1000},{category:'receptacle',template:{x:1,y:1,w:10,h:10}},fixtureLegend),/million/);
 assert.throws(()=>findGraphicMatches({...rgba,width:119},region,settings({x:8,y:8,w:10,h:10})),/RGBA/);
 await assert.rejects(()=>extractAnnotatedTakeoff(mockDoc([]),[{page:1,kind:'plan',region:{x:0,y:0,w:60,h:40},graphics:{category:'receptacle',template:{x:8,y:8,w:10,h:10}}}],fixtureLegend,{sourceSha256}),/bounded local renderer/);
});

test('revision comparison preserves uncertainty and explicit identity', async () => {
  const {compareReviewedDevices}=await import('./revision-comparison.mjs');
  const report=(revision,key,devices)=>({schemaVersion:2,revision,reviewKey:key.repeat(64),sourceSha256:'a'.repeat(64),devices});
  const device=(tag,page,status='accepted')=>({id:tag,tag,page,status,category:'lighting',reference:null});
  const a=report('A','b',[device('L-1',1),device('L-2',1),device('L-3',1)]);
  const b=report('B','c',[device('L-1',2),device('L-2',1,'unreviewed'),device('L-4',1),device('L-3',1)]);
  const result=compareReviewedDevices(a,b);
  assert.deepEqual(result.rows.map(r=>r.state),['reviewed-fields-changed','not-reviewed-in-current','reviewed-fields-unchanged','newly-reviewed']);
  assert.deepEqual(result.rows[0].changedFields,['page']);
  assert.throws(()=>compareReviewedDevices(a,a));
  assert.throws(()=>compareReviewedDevices(a,{...b,devices:[...b.devices,device('L-1',2)]}));
});
