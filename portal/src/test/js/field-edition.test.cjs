'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../main/resources/static');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const pages=['portal.html','start.html','bend-calcs.html','pull-box-calcs.html','circuit-sizing.html'];
test('all inline scripts compile and field navigation opens real pages',()=>{
 for(const name of pages)for(const script of read(name).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   if(/\bsrc=/.test(script[1]))continue;
   if(/\btype=/.test(script[1])&&!/javascript/.test(script[1]))continue;
   assert.doesNotThrow(()=>new vm.Script(script[2],{filename:name}));
 }
 const home=read('portal.html');
 const links=[...home.matchAll(/<a class="field-job" href="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(links.length,8);
 for(const url of links)assert.ok(fs.existsSync(path.join(root,url.split(/[?#]/)[0])),url);
});
test('all featured search IDs exist and optional methods remain reachable',()=>{
 const context={window:{EWBCalculatorTopics:require('../../main/resources/static/calculator-topics.js')}};
 vm.runInNewContext(read('tool-catalog.js'),context);
 const ids=read('start.html').match(/var featured=\[([^\]]+)\]/)[1].match(/'[^']+'/g).map(s=>s.slice(1,-1));
 for(const id of ids)assert.ok(context.window.EWBTaskCatalog.some(t=>t.id===id),id);
 assert.ok(read('start.html').includes('Show all tools'));
});
test('bender warnings stay outside collapsed formula and walkthrough details',()=>{
 const html=read('bend-calcs.html');
 assert.ok(html.includes('id="moreBendMenu"'));
 const layout=html.slice(html.indexOf('function layout(inputs)'),html.indexOf('function applySavedCalibration'));
 for(const id of ['marks','note','stepWarning','formula','stepList','bendInstructions'])assert.equal([...layout.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.ok(html.includes('id="fieldMeasureWarning"'));
 assert.ok(html.includes('syncFieldMeasureWarning()'));
 assert.ok(html.includes('data-field-page="marks"'));
});
test('pull box prioritizes dimensions and does not hide essential checks',()=>{
 const html=read('pull-box-calcs.html');
 assert.ok(html.indexOf('class="card field-visual"')<html.indexOf('id="entryWorkspace"'),'Visual entry layout comes first');
 assert.ok(html.indexOf('id="fieldQuickResult"')<html.indexOf('id="entryWorkspace"'),'Compact minimum dimensions appear before entry controls');
 assert.ok(html.includes('position:sticky;top:0;z-index:5'),'Mobile dimension summary remains visible');
 for(const id of ['quickX','quickY','quickZ'])assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.ok(html.includes("by('quickX').textContent=compactDim(x)"));
 assert.ok(html.includes("by('quickY').textContent=compactDim(y)"));
 assert.ok(html.includes("by('quickZ').textContent=compactDim(z)"));
 assert.ok(html.includes('Not set is not zero.'));
 for(const id of ['mode','unit','wall','trade','entryRow','entryCol','od','x','y','z','worked','fabCard','fabSvg','fabStatus'])assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.ok(html.includes('id="workedDetails"'));
 assert.ok(html.includes('id="fieldFab"'));
});
test('circuit review preserves all required input and archive controls',()=>{
 const html=read('circuit-sizing.html');
 for(const id of ['loadA','voltageV','phases','oneWayLengthM','selectedOcpdA','designMultiplier','terminalC','insulationC','terminalColumnAmpacityA','ambientFactor','groupingFactor','circularMils','kOhmCircularMilPerFoot','maxVoltageDropPercent','calculate','result','saveWorksheet','printSavedPdf'])assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.ok(html.includes('Before installation'));
 assert.ok(html.includes('class="card field-project"'));
});

test('box fill keeps inputs and previews reachable',()=>{const h=read('box-fill.html'),j=read('box-fill-field.js');for(const id of ['boxInputsTab','boxPreviewTab','catalogSearch','model','vol','ext','studs','hickeys','devices','deep','summary','view','usePreview'])assert.equal([...h.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);assert.ok(j.includes("setBoxPage('preview')"));assert.ok(h.includes('Unverified planning tool'));});
