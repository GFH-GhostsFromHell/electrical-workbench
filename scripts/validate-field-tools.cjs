/* Syntax, required control IDs and key content regression checks for static field tools. */
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'../portal/src/main/resources/static');
const files=['field-suite.html','troubleshooting-kb.html','bend-calcs.html','bender-calibration.html','conduit-fill.html','pull-box-calcs.html'];
let failed=false;
for(const name of files){
 const html=fs.readFileSync(path.join(root,name),'utf8');
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match=>match[1]);
 if(!scripts.length)throw new Error('No inline script in '+name);
 for(let i=0;i<scripts.length;i++)new vm.Script(scripts[i],{filename:name+'#inline'+i});
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 const literals=[...html.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
 const missing=[...new Set(literals.filter(id=>!ids.has(id)))];
 if(missing.length){console.error(name+': missing DOM controls '+missing.join(', '));failed=true}
 console.log(name+': '+scripts.length+' JavaScript scripts parse; '+ids.size+' element IDs; '+missing.length+' missing control IDs');
}

// The separate experiment is retired. Its former URL must not break bookmarks.
const stableBender=fs.readFileSync(path.join(root,'bend-calcs.html'),'utf8');
const retiredRoute=fs.readFileSync(path.join(root,'bend-instruction-lab.html'),'utf8');
if(!retiredRoute.includes('location.replace("/bend-calcs.html")')){
 console.error('Retired bender route must redirect to the stable field calculator');failed=true;
}
if(stableBender.includes('href="/bend-instruction-lab.html"')){
 console.error('Experimental bender still linked from the stable calculator');failed=true;
}
const stableIds=new Set([...stableBender.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
for(const id of ['menuScreen','toolScreen','multiScreen','marks','stepList','stepWarning',
 'fieldFocusToggle','fieldFocusCount','fieldFocusHeading','fieldFocusText','fieldFocusPrevious','fieldFocusNext',
 'mbMarkCanvas','mbSteps','mbWarnings','mbFocusToggle','mbFocusPanel','mbFocusContent',
 'mbFocusPrevious','mbFocusNext']){
 if(!stableIds.has(id)){console.error('Stable bender missing control '+id);failed=true}
}
for(const token of ['function calcOffset()','function calcRoll()','function calcS3()','function calcStub()',
 'function calcBack()','function mbCompute()','function fieldFocusUpdate()','function mbFocusUpdate()',
 'CALCULATION NOT POSSIBLE','BENDS TOO CLOSE','3048','hookFaceBadge','function applySavedCalibration()']){
 if(!stableBender.includes(token)){console.error('Stable bender regression: '+token);failed=true}
}
for(const token of ['id="shoeMethod"','function setShoeMethod(','B FIRST · hook LEFT','A SECOND · FLIP bender handle DOWN',
 'B SECOND · FLIP bender handle DOWN','C THIRD · move bender','D FOURTH · FLIP handle DOWN',
 'hookFaceCaption','HOOK toward free end being raised','USE MANUFACTURER SHOE PROCEDURE']){
 if(!stableBender.includes(token)){console.error('Missing bend setup guidance: '+token);failed=true}
}
if(stableBender.includes('? VERIFY HOOK DIRECTION')||stableBender.includes("'? VERIFY'")){
 console.error('Old ambiguous hook warning has returned');failed=true;
}
const viewer=fs.readFileSync(path.join(root,'bend-view-3d.js'),'utf8');
new vm.Script(viewer,{filename:'bend-view-3d.js'});
for(const id of ['bendView2d','bendView3d','bend3dCanvas','mbView2d','mbView3d','mb3dCanvas','offsetPlane','rollVertical','rollSide']){
 if(!stableBender.includes(id)){console.error('2D/3D field view missing '+id);failed=true}
}
for(const token of ["BendView3D.single(","BendView3D.multi(","BendView3D.mount(","refreshBendView()","refreshMultiBendView()",
 '3D · rotate','FLIP, THEN BEND B','TURN BENDER & BEND C']){
 if(!stableBender.includes(token)){console.error('Missing integrated 3D/precise guide: '+token);failed=true}
}
for(const token of ['pointerdown','pointermove','pointercancel','canvas','function orient(','function single(','function multi(']){
 if(!viewer.includes(token)){console.error('3D viewer regression: '+token);failed=true}
}
for(const token of ['id="beginnersStart"','beginnerStartDiagram()','START END','Measuring tape hook','FROM START END','Walk me through it','function measureNote()']){
 if(!stableBender.includes(token)){console.error('Beginner field guide regression: '+token);failed=true}
}
if(stableBender.includes('Tape ZERO at the marked left end')){
 console.error('Ambiguous tape-zero instruction has returned');failed=true;
}
for(const token of ['function mountDiagramInputs()','id="dimensionTop"','id="dimensionBottom"','id="diagramSettings"','id="edit2dDimensions"','mountDiagramInputs();recalc()']){
 if(!stableBender.includes(token)){console.error('Missing single-source drawing input: '+token);failed=true}
}
if(stableBender.includes('data-diagram-for')||stableBender.includes('Enter job measurements')){
 console.error('Duplicate conduit dimension entry returned');failed=true;
}
for(const token of ['data-angle-reference','data-distance-reference','id="orientation3d"','drawing-angle','offset-drawing']){
 if(!stableBender.includes(token)){console.error('Missing offset diagram control/reference: '+token);failed=true;}
}
// Exercise the exact production offset math, not a duplicate implementation.
const offsetSource=stableBender.slice(stableBender.indexOf('function offsetGeometry('),stableBender.indexOf('function calcOffset()'));
const offsetMath=vm.runInNewContext(offsetSource+';offsetGeometry');
const close=(actual,expected)=>{if(Math.abs(actual-expected)>1e-8)throw Error('Offset regression: '+actual+' != '+expected)};
let offset=offsetMath(0.375,2,10,false);
close(offset.S,2.159538931178863);close(offset.sh,0.032808248822221504);close(offset.A,2.0328082488222217);close(offset.B,4.192347180001084);
offset=offsetMath(1.625,27.5,30,true);
close(offset.S,3.25);close(offset.sh,0.4354174377005744);close(offset.B,27.935417437700574);
if(offsetMath(1.625,2,30,true).A>=0)throw Error('Impossible far reference was not identified');
offset=offsetMath(0.375,2,15,true);
if(offset.A<=0)throw Error('Default far reference is impossible');
for(const angle of [10,15,22.5,30,45,60]){
 const i=offsetMath(0.375,2,angle,false),m=offsetMath(9.525,50.8,angle,false);
 for(const key of ['A','B','S','sh','minRef'])close(m[key],i[key]*25.4);
 close(i.B-i.A,i.S);
 const far=offsetMath(0.375,2,angle,true);
 close(far.B-far.sh,2);
}
for(const token of ['offset:[1.625,2]','offset:[40,50.8]','data-offset-target="box"','data-offset-target="obstruction"','function isBoxLayout()','Far reference too short','Unrounded layout values']){
 if(!stableBender.includes(token))throw Error('Offset default or reference regression: '+token);
}
for(const obsolete of ['name="offsetTarget"','setOffsetTarget(','offset-target-options']){
 if(stableBender.includes(obsolete))throw Error('Redundant application selector returned: '+obsolete);
}
const boxModeSource=stableBender.slice(stableBender.indexOf('function isBoxLayout()'),stableBender.indexOf('function syncOffsetApplication()'));
for(const [current,boxOffsetMode,expected] of [['offsetNear',true,true],['offsetNear',false,false],['offsetFar',false,false],['stub',true,false]]){
 const actual=vm.runInNewContext(boxModeSource+';isBoxLayout()', {current,boxOffsetMode});
 if(actual!==expected)throw Error('Incorrect dedicated box mode routing');
}
const boxMath=vm.runInNewContext(offsetSource+';boxOffsetGeometry');
const boxDefault=boxMath(0.375,2,10);
close(boxDefault.A,2);close(boxDefault.B,4.159538931178863);close(boxDefault.sh,0.032808248822221504);
const boxInsertion=boxMath(0.375,2,10,0.5);
close(boxInsertion.A,2.5);close(boxInsertion.B,4.659538931178863);
const calibratedBox=boxMath(0.375,2,10,0.5,-0.125);
close(calibratedBox.A,2.375);close(calibratedBox.B-calibratedBox.A,boxDefault.S);
const metricBox=boxMath(9.525,50.8,10,12.7,-3.175);
for(const key of ['A','B','S','sh','idealNear','idealFar'])close(metricBox[key],calibratedBox[key]*25.4);
for(const token of ['data-box-exit="true"','boxInsertion','boxMarkCorrection','Exposed straight length leaving connector','selectedOffsetGeometry(h,dist).A','Estimated mark A']){
 if(!stableBender.includes(token))throw Error('Box exit regression: '+token);
}
console.log('Box exit geometry: 2 inch default, insertion, signed shoe correction, metric conversion and run transfer verified');
console.log('Offset geometry: inch/mm parity, six angles, short-reference rejection and screenshot examples verified');
// Mark-out overview and individual measurement strips use the same tape-zero datum.
const markStart=stableBender.indexOf('function markOverview(');
const markEnd=stableBender.indexOf('function result(label',markStart);
if(markStart<0||markEnd<0)throw Error('Clear mark-out rendering missing');
const markRender=vm.runInNewContext(stableBender.slice(markStart,markEnd)+';({markOverview,markMeasureStrip})',{L:x=>x+' in'});
const overview=markRender.markOverview([{name:'A',position:2},{name:'B',position:4.1595}],4.1595,false);
if(!overview.includes('TAPE ZERO')||!overview.includes('>A</text>')||!overview.includes('>B</text>'))throw Error('Mark overview missing pencil labels or tape zero');
const closeMarks=markRender.markOverview([{name:'A',position:2},{name:'B',position:2.01}],120,true);
if(!closeMarks.includes('close marks shown as ticks')||closeMarks.includes('>A</text>'))throw Error('Crowded mark labels must not overlap');
const strip=markRender.markMeasureStrip('B','4.1595 in');
if(!strip.includes('MARK B')||!strip.includes('4.1595 in')||!strip.includes('ZERO'))throw Error('Individual mark ruler missing reference');
for(const token of ['data-mark=','mark-order','mark-action','hookFaceBadge(ref[4])','clear-multi-mark']){
 if(!stableBender.includes(token))throw Error('Missing mark-out clarity feature '+token);
}
// Shoe artwork reflects the existing sequence, never invents unsupported tool setup.
const shoeStart=stableBender.indexOf('function shoeSceneGeometry('),shoeEnd=stableBender.indexOf('function decorateBendMarks()',shoeStart);
if(shoeStart<0||shoeEnd<0)throw Error('Missing shoe setup illustrations');
const shoeArt=vm.runInNewContext(stableBender.slice(shoeStart,shoeEnd)+';({shoeSceneGeometry,shoeSceneSvg,shoeSetupIllustration,offsetBendProgress,offsetMotionGeometry,offsetMotionSvg})');
const firstShoe=shoeArt.shoeSetupIllustration('A','left','ARROW','floor-bend',10);
const secondShoe=shoeArt.shoeSetupIllustration('B','left','ARROW','FLIP handle DOWN; air-bend',10,true);
for(const [art,pose] of [[firstShoe,'floor'],[secondShoe,'air']]){
 for(const token of ['data-shoe-pose="'+pose+'"','data-cradle-contact="true"','data-pencil-line="true"','data-shoe-alignment="arrow"','data-part="cradle"','data-part="hook"','data-part="handle"','data-part="conduit"','shoe-alignment-inset','3D view','Side view']){
  if(!art.includes(token))throw Error('Missing 3D tool component: '+token);
 }
}
for(const a of [10,15,22.5,30,45,60])for(const side of ['left','right'])for(const air of [false,true]){
 const model=shoeArt.shoeSceneGeometry(side,air,a,air);
 if(model.faces.length<100||model.faces.some(f=>f.p.some(p=>p.some(n=>!Number.isFinite(n)))))throw Error('Invalid mesh coordinates');
 if(air&&Math.abs(model.angle-a)>1e-9)throw Error('Return tangent angle incorrect');
 if(air&&model.handleEnd[2]<model.floor-1e-6)throw Error('Handle below floor');
 for(const view of [-65,0,30,65]){const svg=shoeArt.shoeSceneSvg(side,air,a,air,view);if(/NaN|Infinity/.test(svg)||!svg.includes('data-part="heel"'))throw Error('Invalid 3D projection');}
}
if(!secondShoe.includes('First bend already made'))throw Error('Return bend must show the previous bend');
if(shoeArt.shoeSetupIllustration('C','left','ARROW','move bender',22.5).includes('<svg'))throw Error('Do not invent unspecified handle pose');
if(!firstShoe.includes('HANDLE UP')||!firstShoe.includes('ARROW · MARK A')||!secondShoe.includes('HANDLE DOWN')||!secondShoe.includes('ARROW · MARK B'))throw Error('Incorrect visual bend setup');
if(!shoeArt.shoeSetupIllustration('C','right','ARROW','air-bend',22.5).includes('HOOK →'))throw Error('Right hook illustration missing');
if(shoeArt.shoeSetupIllustration('A','other','ARROW','floor-bend',10).includes('<svg'))throw Error('Unsupported shoe must not receive setup illustration');
if(shoeArt.shoeSetupIllustration('B','left','45° CENTRE NOTCH','floor-bend',45).includes('<svg'))throw Error('Generic arrow model must not invent notch geometry');
if(!firstShoe.includes('Shoe close-up')||!shoeArt.shoeSceneSvg('left',false,10,false,45,true).includes('data-close="true"'))throw Error('Missing close-up view');
for(const angle of [10,15,22.5,30,45,60]){
 for(const mark of ['A','B'])for(const progress of [0,25,50,75,100]){
  const g=shoeArt.offsetMotionGeometry(mark,angle,progress),len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(Math.abs(len(g.points[1],g.points[2])-100)>1e-8||Math.abs(len(g.points[2],g.points[3])-116)>1e-8)throw Error('Motion must preserve segment lengths');
  if(!Number.isFinite(g.angle)||/NaN|Infinity/.test(shoeArt.offsetMotionSvg(mark,angle,progress)))throw Error('Invalid motion render');
 }
 if(Math.abs(shoeArt.offsetMotionGeometry('B',angle,100).tailAngle)>1e-8)throw Error('Return bend must finish parallel');
}
for(const mark of ['A','B'])for(const angle of [10,15,22.5,30,45,60]){
 const progress=shoeArt.offsetBendProgress(mark,angle);
 if(!progress.includes('Before')||!progress.includes('After')||progress.includes('NaN'))throw Error('Missing offset progress artwork');
}
console.log('Stable bender: math, calibrated marks, 2D/3D viewer and beginner measurement guide validated');
const kb=fs.readFileSync(path.join(root,'troubleshooting-kb.html'),'utf8');
const procedures=[...kb.matchAll(/\btopic\('[a-z0-9-]+'/g)].length;
if(procedures<20){console.error('Expected >=20 troubleshooting procedures, found '+procedures);failed=true}
for(const term of ['battery-electric','PLC input ON','VFD DC-bus overvoltage','Furnace','lockout/tagout']){
 if(!kb.includes(term)){console.error('Missing diagnostic content: '+term);failed=true}
}
const suite=fs.readFileSync(path.join(root,'field-suite.html'),'utf8');
const views=['blueprint','controls','sld','code','quote','projects','commission','capture'];
for(const retired of ['home','trouble','bend'])if(suite.includes('id="view-'+retired+'"'))throw Error('Duplicate retired Jobsite view '+retired);
for(const view of views){if(!suite.includes('id="view-'+view+'"')){console.error('Missing suite view '+view);failed=true}}
const sw=fs.readFileSync(path.join(root,'field-tools-sw.js'),'utf8');
new vm.Script(sw,{filename:'field-tools-sw.js'});
if(sw.includes('/api/')){console.error('Offline cache must not cache API calls');failed=true}
console.log('KB procedures: '+procedures+'; Suite views: '+views.length+'; Offline worker syntax validated');
const fill=fs.readFileSync(path.join(root,'conduit-fill.html'),'utf8');
const fillScript=fill.match(/<script>([\s\S]*?)<\/script>/)[1];
const math=fillScript.slice(fillScript.indexOf('function fillCalculation('),fillScript.indexOf('function pack('));
const calc=new Function(math+';return {fillCalculation,autoLimit}')();
const result=calc.fillCalculation(539,[{count:3,area:11.6},{count:1,area:15.7}],40);
if(Math.abs(result.used-50.5)>1e-8||Math.abs(result.actual-50.5/539*100)>1e-8||!result.pass||calc.autoLimit(2,false)!==31)throw Error('Conduit fill math regression');
if(calc.fillCalculation(100,[{count:4,area:20}],40).pass)throw Error('Overfill must fail');
const pull=fs.readFileSync(path.join(root,'pull-box-calcs.html'),'utf8');
if(/id="fab(?:Wall|Unit)"/.test(pull))throw Error('Duplicate marking wall/units selectors');
for(const token of ['function syncSelectedWall()','function fabChangeUnits()','id="fabContext"'])if(!pull.includes(token))throw Error('Missing shared fabrication state '+token);
const fabMath=pull.slice(pull.indexOf('function fabSolve('),pull.indexOf('function fabReadConfig('));
const solveFab=new Function(fabMath+';return fabSolve')();
const entries=[{fabId:1,row:1,col:1,trade:53,wall:'Left',fabDia:50,fabEnv:65},{fabId:2,row:2,col:3,trade:53,wall:'Left',fabDia:50,fabEnv:65}];
const conf={align:'center',pitchU:100,pitchV:80,margin:10};
const plan=solveFab(entries,{U:400,V:240},conf);
if(!plan.valid||plan.holes[0].u!==100||plan.holes[0].v!==80||plan.holes[1].u!==300||plan.holes[1].v!==160)throw Error('Fabrication centered grid math');
if(solveFab(entries,{U:100,V:100},conf).valid)throw Error('Outside-face fabrication coordinates must fail');
if(solveFab([{...entries[0]},{...entries[1],row:1,col:2}],{U:400,V:240},{...conf,pitchU:40}).valid)throw Error('Overlapping fitting envelopes must fail');
if(solveFab([{...entries[0],fabDia:null}],{U:400,V:240},conf).valid)throw Error('Missing punch diameter must fail');
const fixed=solveFab(entries,{U:400,V:240},{...conf,align:'offset',offsetU:70,offsetV:60});
if(!fixed.valid||fixed.holes[1].u!==270||fixed.holes[1].v!==140)throw Error('Datum-offset grid math');
const estimateMath=pull.slice(pull.indexOf('const fabPunchMM='),pull.indexOf('function fabReadConfig('));
const est=new Function(estimateMath+';return {fabEstimateEntry,fabEstimateConfig,fabEstimateBody,fabSolve}')();
const autoEntries=[{wall:'Left',trade:53,row:1,col:1,fabId:1,fabDia:null,fabEnv:null},{wall:'Right',trade:53,row:1,col:1,fabId:2,fabDia:null,fabEnv:null}];
const configs=Object.fromEntries(['Left','Right','Top','Bottom','Back'].map(w=>[w,{align:'center',pitchU:null,pitchV:null,margin:null,offsetU:null,offsetV:null}]));
const autoBody=est.fabEstimateBody(autoEntries,{x:424,y:NaN,z:NaN},configs);
const autoHole=est.fabEstimateEntry(autoEntries[0]);
if(autoHole.fabDia!==61.5||autoHole.fabEnv!==105||autoBody.W<424||!est.fabSolve([autoHole],{U:autoBody.H,V:autoBody.D},est.fabEstimateConfig([autoEntries[0]],configs.Left)).valid)throw Error('Auto fabrication defaults');
if(est.fabEstimateEntry({...autoEntries[0],fabDia:62,fabEnv:80}).fabEnv!==80)throw Error('Manual connector override');
console.log('Pull box fabrication layout geometry and automatic estimates passed.');
if(failed)process.exit(1);
