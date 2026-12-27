'use strict';
// Use the real Java measured-bank result for the synthetic hallway only. HTTP
// responses are fixture-backed; no production sessions, APS calls or real user data.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require('playwright-core');
const root=path.resolve('portal/src/main/resources/static'),enterprise=path.resolve('portal/src/main/resources/enterprise');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ewb-revit-qa-'));
const svc='portal/src/main/java/com/example/remoteportal/service/',test='portal/src/test/java/com/example/remoteportal/service/';
execFileSync('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-d',tmp,svc+'InstallationRoutePlanner.java',svc+'BankRouteSearch.java',svc+'RevitRouteDraftPlanner.java',test+'RevitRouteDraftPlannerSelfTest.java']);
console.log(execFileSync('java',['-cp',tmp,'com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest',tmp+'/draft.json',tmp+'/result.json'],{encoding:'utf8'}).trim());
const sample=JSON.parse(fs.readFileSync(tmp+'/result.json','utf8'));
assert.equal(sample.options[0].pipes.length,10);
// Independently exercise both real options from the Java walk-down conflict fixture.
execFileSync('java',['-cp',tmp,'com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest','--walkdown-example',tmp+'/walkdown.json']);
const walkdown=JSON.parse(fs.readFileSync(tmp+'/walkdown.json','utf8'));
execFileSync('java',['-cp',tmp,'com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest','--run-example',tmp+'/run.json']);
const runExample=JSON.parse(fs.readFileSync(tmp+'/run.json','utf8'));
const {compareRouteOptions}=require(path.join(root,'installation-route.js'));
assert.equal(compareRouteOptions(walkdown.revisedResult.options,1).length,2);
const fewer=compareRouteOptions(walkdown.revisedResult.options,1)[1];
assert.equal(fewer.label,'Fewest corners');assert.equal(fewer.selected,true);
assert.ok(Math.abs(fewer.centrelineM-87.6976)<1e-6);assert.equal(fewer.stock,42);assert.equal(fewer.couplings,24);assert.equal(fewer.clamps,84);
let badRequest='',lastRequest=null,deny=false,delay=false,sampleEnabled=true,routeFixture=sample;
const pdfRoot=process.env.PDFJS_WEBJAR_ROOT;
assert.ok(pdfRoot&&fs.existsSync(path.join(pdfRoot,'build/pdf.mjs'))&&fs.existsSync(path.join(pdfRoot,'build/pdf.worker.mjs')),'Exact pinned PDF.js WebJar must be unpacked for PDF preview QA.');
const pdfPageCsp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const pdfWorkerCsp="default-src 'none'; script-src 'self'; connect-src 'self'; worker-src 'self';";
function makeSyntheticTwoPagePdf(){
 // Distinct, non-confidential vector rectangles in landscape/portrait pages.
 const stream=content=>'<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'endstream';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Resources << >> /Contents 4 0 R >>',
  stream('1 0 0 rg 50 50 300 200 re f\n'),
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> /Contents 6 0 R >>',
  stream('0 0 1 rg 50 50 200 300 re f\n')
 ];
 let out='%PDF-1.4\n',offsets=[0];objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const start=Buffer.byteLength(out);
 out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
 for(const o of offsets.slice(1))out+=String(o).padStart(10,'0')+' 00000 n \n';
 out+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return Buffer.from(out);
}
const responseTypes={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.pdf':'application/pdf'};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/installation-route/revit-draft'&&req.method==='POST'){
  let body='';for await(const chunk of req)body+=chunk;
  lastRequest=JSON.parse(body);
  if(badRequest){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({message:badRequest}))}
  if(delay)await new Promise(r=>setTimeout(r,500));
  res.writeHead(deny?403:200,{'Content-Type':'application/json'});
  return res.end(JSON.stringify(deny?{}:routeFixture));
 }
 if(/^\/installation-route\/pdfjs\/(pdf|pdf\.worker)\.mjs$/.test(url.pathname)){
  const file=path.join(pdfRoot,'build',path.basename(url.pathname));
  res.writeHead(200,{'Content-Type':'text/javascript','Content-Security-Policy':pdfWorkerCsp,'X-Content-Type-Options':'nosniff'});
  return res.end(fs.readFileSync(file));
 }
 const builtins=url.pathname.match(/^\/webjars\/pdfjs-dist\/6\.5\.438\/(cmaps|standard_fonts|iccs)\/([a-zA-Z0-9_.-]+)$/);
 if(builtins){
  const file=path.join(pdfRoot,builtins[1],builtins[2]);
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':'application/octet-stream'});return res.end(fs.readFileSync(file));
 }
 const special={'/installation-route.html':'installation-route.html','/api/installation-route/sample.pdf':'automatic-hallway-revit.pdf','/api/installation-route/sample-preview.png':'automatic-hallway-revit-preview.png'};
 if(!sampleEnabled&&['/api/installation-route/sample.pdf','/api/installation-route/sample-preview.png'].includes(url.pathname)){res.writeHead(404);return res.end()}
 const file=special[url.pathname]?path.join(enterprise,special[url.pathname]):path.join(root,path.basename(url.pathname));
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 const headers={'Content-Type':responseTypes[path.extname(file)]||'text/plain'};if(url.pathname==='/installation-route.html')headers['Content-Security-Policy']=pdfPageCsp;
 res.writeHead(200,headers);
 if(url.pathname==='/installation-route.html'&&sampleEnabled)return res.end(fs.readFileSync(file,'utf8').replace('data-revit-sample="disabled"','data-revit-sample="enabled"'));
 res.end(fs.readFileSync(file));
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html');
  const roomStage=()=>page.locator('[data-measure-stage="room"]').click();
  const conduitStage=()=>page.locator('[data-measure-stage="conduits"]').click();
  const groupField=(index,key)=>page.locator('#sizes .size').nth(index).locator('[data-key="'+key+'"]');
  await page.locator('#roomNext').click();assert.match(await page.locator('#gridInfo').textContent(),/Complete valid/);
  await conduitStage();await page.locator('#next').click();assert.ok(await page.locator('#roomSetup').isVisible(),'Missing room data returns to room stage.');
  await page.locator('#sample').click();
  assert.ok(await page.locator('#roomSetup').isVisible());assert.ok(!await page.locator('#conduitSetup').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<1050),'Room stage should not stack all pipe groups below it.');
  await page.locator('#roomNext').click();
  assert.ok(!await page.locator('#roomSetup').isVisible());assert.ok(await page.locator('#conduitSetup').isVisible());
  assert.equal(await page.locator('#sizePicker option').count(),2);
  assert.equal(await page.locator('#sizes .size:visible').count(),1);
  assert.match(await page.locator('#sizeSummary').textContent(),/2 sizes · 10 of 24 conduits/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<1200),'One editable group must be shorter than prior 1588px combined page.');
  await groupField(0,'diameter').fill('');
  await page.locator('#sizePicker').selectOption('1');
  await page.locator('#next').click();
  assert.equal(await page.locator('#sizePicker').inputValue(),'0','Hidden incomplete group is still validated and focused.');
  assert.match(await page.locator('#sizeStatus').textContent(),/required inputs for size 1/);
  await groupField(0,'diameter').fill('23.4');
  await groupField(0,'quantity').fill('24');
  await page.locator('#next').click();assert.match(await page.locator('#sizeStatus').textContent(),/maximum of 24 conduits/);
  await groupField(0,'quantity').fill('6');
  await page.locator('#addSize').click();assert.equal(await page.locator('#sizePicker').inputValue(),'2');
  assert.equal(await page.locator('#sizes .size:visible').count(),1);
  await page.locator('#next').click();assert.match(await page.locator('#sizeStatus').textContent(),/required inputs for size 3/);
  await page.locator('#sizes .size:visible .remove-size').click();
  assert.equal(await page.locator('#sizePicker option').count(),2);
  assert.equal(await groupField(1,'quantity').inputValue(),'4');
  await page.locator('#sizePicker').selectOption('0');
  assert.equal(await groupField(0,'quantity').inputValue(),'6');
  await page.locator('#next').click();
  await page.locator('#calculate').click();assert.match(await page.locator('#routeStatus').textContent(),/confirm dimensions/);
  await page.locator('#confirmed').check();
  const posted=page.waitForResponse(r=>r.url().endsWith('/revit-draft'));
  await page.locator('#calculate').click();await posted;await page.locator('#result').waitFor({state:'visible'});
  assert.equal(lastRequest.geometry.columns,160);assert.equal(lastRequest.geometry.rows,100);assert.equal(lastRequest.geometry.stepM,.1);
  assert.deepEqual(lastRequest.geometry.start,{x:25,y:11});assert.deepEqual(lastRequest.geometry.end,{x:135,y:88});
  assert.equal(lastRequest.walls.length,8);assert.equal(lastRequest.geometry.obstacles.length,3);
  assert.equal(lastRequest.conduits[0].quantity,6);assert.equal(lastRequest.conduits[1].quantity,4);
  assert.ok(Math.abs(lastRequest.conduits[0].outsideDiameterM-.0234)<1e-10);
  assert.equal(lastRequest.dimensionsConfirmed,true);
  assert.equal(await page.locator('#length').textContent(),'187.00 m');
  assert.equal(await page.locator('#sticks').textContent(),'80');
  assert.equal(await page.locator('#couplings').textContent(),'50');
  assert.equal(await page.locator('#clamps').textContent(),'157');
  assert.equal(await page.locator('#resultDrawing polyline').count(),10);
  const measuredRequest=lastRequest;
  assert.equal(await page.locator('#routeComparison').isVisible(),sample.options.length>1);
  if(sample.options.length>1){
   await page.locator('#routeComparison summary').click();
   assert.equal(await page.locator('#comparisonRows li').count(),sample.options.length);
   for(let i=0;i<sample.options.length;i++){
    await page.locator('#options').selectOption(String(i));
    const row=page.locator('#comparisonRows li[aria-current=true]');
    assert.equal(await row.count(),1);assert.match(await row.textContent(),/selected/);
    assert.equal(await page.locator('#length').textContent(),sample.options[i].takeoff.totalCentrelineM.toFixed(2)+' m');
    assert.ok((await row.textContent()).includes(sample.options[i].takeoff.straightStockPieces+' stock pieces'));
   }
   await page.locator('#options').selectOption('0');await page.locator('#routeComparison summary').click();
   assert.equal(lastRequest,measuredRequest,'Comparing existing candidates must not recalculate');
  }
  await page.locator('[data-tab="measure"]').click();
  await page.locator('#sizePicker').selectOption('1');
  await page.locator('[data-tab="results"]').click();
  assert.ok(await page.locator('#result').isVisible(),'Changing selected group alone must not invalidate results.');
  assert.equal(lastRequest,measuredRequest);

  const save=page.waitForEvent('download');await page.locator('#export').click();assert.equal((await save).suggestedFilename(),'conduit-route-revit-draft.json');
  const pdfTraffic=[];const observeExport=r=>pdfTraffic.push(r.url());context.on('request',observeExport);
  const concept=page.waitForEvent('download');await page.locator('#exportConceptPdf').click();const localPdf=await concept;
  assert.equal(localPdf.suggestedFilename(),'workbench-conduit-concept.pdf');
  const conceptBytes=fs.readFileSync(await localPdf.path()),conceptText=conceptBytes.toString('ascii');
  assert.match(conceptText,/NOT REVIT-GENERATED/);assert.match(conceptText,/ILLUSTRATIVE INPUT/);assert.match(conceptText,/187\.00 m/);assert.match(conceptText,/80 stock pieces/);
  assert.match(conceptText,/50 straight couplings/);assert.match(conceptText,/157 individual clamps/);
  assert.match(conceptText,/\/Count 2/);assert.ok(conceptBytes.length<524288);
  context.off('request',observeExport);assert.deepEqual(pdfTraffic,[],'Local concept export must not send another request');
  await page.locator('#samplePdf summary').click();
  await page.locator('#sampleImage').scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const img=document.querySelector('#sampleImage');return img.complete&&img.naturalWidth>0});await page.locator('#sampleImage').evaluate(img=>img.decode());
  const pdf=page.waitForEvent('download');await page.locator('.download').click();const download=await pdf;
  assert.equal(createHash('sha256').update(fs.readFileSync(await download.path())).digest('hex'),'897f5fecd9ba47e33b7a06809551f7e347d2bef5419acec9213aed30f4d9b596');
  await page.locator('#samplePdf summary').click();
  for(const theme of ['daylight','midnight','workshop','contrast']){
   await page.evaluate(t=>window.EWBTheme.set(t),theme);
   for(const width of [320,360,390,430,768,1280]){
    await page.setViewportSize({width,height:width>=768?900:844});
    for(const tab of ['plan','measure','route','results']){
     await page.locator('[data-tab="'+tab+'"]').click();await check();
     assert.equal(await page.locator('.tabs [aria-pressed="true"]').count(),1);
     const active=await page.locator('.tabs [aria-pressed="true"]').evaluate(el=>getComputedStyle(el).backgroundColor);
     const inactive=await page.locator('.tabs [aria-pressed="false"]').first().evaluate(el=>getComputedStyle(el).backgroundColor);
     assert.notEqual(active,inactive,'Active step is visually distinct');
     if(tab==='measure'){
      await roomStage();await check();assert.ok(!await page.locator('#conduitSetup').isVisible());
      await conduitStage();await check();assert.equal(await page.locator('#sizes .size:visible').count(),1);
      assert.equal(await page.locator('[data-measure-stage][aria-pressed="true"]').count(),1);
     }

    }
   }
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.EWBTheme.set('daylight'));
  if(process.env.QA_SCREENSHOT_DIR){
   fs.mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});
   for(const tab of ['measure','route','results']){
    await page.locator('[data-tab="'+tab+'"]').click();await page.evaluate(()=>scrollTo(0,0));
    if(tab==='measure'){
     await roomStage();await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'measure-room-390.png'),fullPage:true});
     await conduitStage();await page.locator('#sizePicker').selectOption('0');await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'measure-conduits-390.png'),fullPage:true});
    }else await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,tab+'-390.png'),fullPage:true});
   }
  }
  await page.locator('#change').click();await page.locator('#route details summary').click();await page.locator('#px').fill('3');await page.locator('#py').fill('3');await page.locator('#addPoint').click();
  assert.equal(await page.locator('#confirmed').isChecked(),false);await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false);
  // Denial must not leave stale results.
  await page.locator('[data-tab="measure"]').click();
  await roomStage();await page.locator('#sample').click();await page.locator('#roomNext').click();await page.locator('#next').click();await page.locator('#confirmed').check();
  deny=true;await page.locator('#calculate').click();await page.waitForFunction(()=>document.querySelector('#routeStatus').textContent.includes('Tier 4'));
  await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false);
  // Late response after input change must be ignored.
  deny=false;delay=true;await page.locator('[data-tab="route"]').click();await page.locator('#calculate').click();
  await page.locator('[data-tab="measure"]').click();await roomStage();await page.locator('#gap').fill('30');
  await page.waitForTimeout(700);await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false);
  // Local-only scale calibration; use the existing fictional sample image.
  const priorRequest=lastRequest;
  await page.locator('[data-tab="measure"]').click();
  await page.locator('#new').click();
  await page.locator('#step').selectOption('0.1');
  await page.locator('#openDrawing').click();
  assert.ok(await page.locator('#drawingFiles').isVisible());
  assert.ok(!await page.locator('#sizes').isVisible(),'Drawing panel cannot stack the conduit forms underneath');
  await page.locator('#calFile').setInputFiles(path.join(enterprise,'automatic-hallway-revit-preview.png'));
  // A picture opens on the room step with the whole picture chosen. Dragging draws a box; the page then asks for one real length.
  await page.locator('#pdfDrawing image').waitFor({state:'visible'});assert.equal(await page.locator('#pdfPageLabel').isVisible(),false);
  const full=[await page.locator('#pdfBx').inputValue(),await page.locator('#pdfBy').inputValue()],stage=await page.locator('#pdfDrawing').boundingBox(),view=await page.locator('#pdfDrawing').evaluate(s=>{const m=s.getScreenCTM();return [m.a,m.e,m.f]}),spot=(x,y)=>[view[1]+x*view[0],view[2]+y*view[0]];
  await page.mouse.move(...spot(full[0]*.3,full[1]*.3));await page.mouse.down();await page.mouse.move(...spot(full[0]*.6,full[1]*.7),{steps:4});await page.mouse.up();
  assert.ok(Math.abs(Number(await page.locator('#pdfAx').inputValue())-full[0]*.3)<8&&Math.abs(Number(await page.locator('#pdfBy').inputValue())-full[1]*.7)<8,'Dragging highlights the room');
  // A corner dragged off square makes a straightened room, not a plain crop.
  await page.mouse.move(...spot(full[0]*.6,full[1]*.7));await page.mouse.down();await page.mouse.move(...spot(full[0]*.66,full[1]*.74),{steps:4});await page.mouse.up();
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'room-corners-390.png')});
  await page.locator('#pdfUse').click();await page.locator('#calDrawing image').waitFor({state:'visible'});
  await page.locator('#calDistance').fill('6');await page.locator('#calLength').fill('8');assert.match(await page.locator('#calStatus').textContent(),/From the drawing: 6.000 × 8.000/);
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'room-scale-390.png')});
  await page.locator('[data-drawing-stage="crop"]').click();await page.locator('#pdfWhole').click();await page.locator('#pdfUse').click();
  await page.locator('#calDrawing image').waitFor({state:'visible'});
  assert.ok(await page.locator('#drawingScale').isVisible());
  assert.ok(!await page.locator('#drawingFiles').isVisible());
  await page.locator('#calExact > summary').click();
  const [iw,ih]=await page.locator('#calDrawing').evaluate(svg=>[svg.viewBox.baseVal.width,svg.viewBox.baseVal.height]);
  // Set reference points through the exact pixel inputs (keyboard-accessible).
  for(const [id,v] of [['calAx',iw*.25],['calAy',ih*.5],['calBx',iw*.75],['calBy',ih*.5],['calDistance',4]])
   await page.locator('#'+id).fill(String(v));
  assert.match(await page.locator('#calStatus').textContent(),/From the drawing: 8.000/);
  // Grid selection is explicitly applied only on confirmation.
  await page.locator('#calGridStep').selectOption('0.25');
  assert.equal(await page.locator('#step').inputValue(),'0.1');
  await page.locator('#calGridStep').selectOption('0.1');
  assert.ok(await page.locator('#calApply').isDisabled());
  await page.locator('#calConfirm').check();
  assert.ok(await page.locator('#calApply').isEnabled());
  await page.locator('#calApply').click();
  assert.ok(await page.locator('#measure').isVisible());
  assert.match(await page.locator('#drawingSummary').textContent(),/overlay applied/);
  assert.equal(Number(await page.locator('#width').inputValue()),8);
  assert.equal(lastRequest,priorRequest,'Calibration must not submit a route request');
  await page.locator('[data-tab="route"]').click();
  assert.ok((await page.locator('#drawing image').getAttribute('href')).startsWith('data:image/png'));
  assert.equal(await page.locator('#confirmed').isChecked(),false);
  await page.locator('[data-tab="plan"]').click();
  assert.ok(await page.locator('#drawingScale').isVisible());
  await page.locator('#calDistance').fill('5');
  assert.ok(await page.locator('#calApply').isDisabled());
  await page.locator('[data-tab="route"]').click();
  assert.equal(await page.locator('#drawing image').count(),0,'Changing scale removes the previously applied overlay');
  await page.locator('[data-tab="results"]').click();
  assert.equal(await page.locator('#result').isVisible(),false);
  // Real PDF.js opens original sample and a two-page vector fixture in memory.
  await page.locator('[data-tab="measure"]').click();await page.locator('#new').click();
  await page.locator('#step').selectOption('0.1');
  await page.locator('#openDrawing').click();
  assert.ok(await page.locator('#drawingFiles').isVisible());
  assert.ok(await page.locator('[data-drawing-stage="crop"]').isDisabled());
  const traffic=[];const observe=request=>traffic.push({url:request.url(),method:request.method()});
  context.on('request',observe);
  await page.locator('#pdfFile').setInputFiles(path.join(enterprise,'automatic-hallway-revit.pdf'));
  await page.locator('#pdfDrawing image').waitFor({state:'visible',timeout:30000});
  assert.match(await page.locator('#pdfStatus').textContent(),/Page 1 of 1/);
  assert.equal(await page.locator('#pdfPage option').count(),1);
  assert.ok(await page.locator('#drawingCrop').isVisible());
  assert.ok(!await page.locator('#drawingFiles').isVisible());
  assert.ok(!await page.locator('#measure').isVisible());
  assert.ok(!await page.locator('#drawingScale').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<1250),'390px PDF crop view should be substantially shorter than the prior 2163px combined screen');
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'original-sample-pdf-preview-390.png'),fullPage:true});
  await page.locator('[data-drawing-stage="files"]').click();
  await page.locator('#pdfFile').setInputFiles({name:'fictional-two-pages.pdf',mimeType:'application/pdf',buffer:makeSyntheticTwoPagePdf()});
  await page.waitForFunction(()=>document.querySelector('#pdfStatus').textContent.includes('Page 1 of 2'));
  assert.ok(await page.locator('#pdfUse').isDisabled());
  await page.locator('#pdfPage').selectOption('2');
  await page.waitForFunction(()=>document.querySelector('#pdfStatus').textContent.includes('Page 2 of 2'));
  const [pw,ph]=await page.locator('#pdfDrawing').evaluate(svg=>[svg.viewBox.baseVal.width,svg.viewBox.baseVal.height]);
  assert.deepEqual([pw,ph],[900,1200]);
  const centre=await page.locator('#pdfDrawing image').evaluate(async el=>{
   const im=new Image();im.src=el.getAttribute('href');await im.decode();
   const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
   ctx.drawImage(im,Math.floor(im.width/2),Math.floor(im.height/2),1,1,0,0,1,1);
   return [...ctx.getImageData(0,0,1,1).data];
  });
  assert.ok(centre[2]>200&&centre[0]<30&&centre[1]<30,'Second page blue rectangle was really rasterized');
  await page.locator('#pdfCropControls details summary').click();
  for(const [id,v] of [['pdfAx',100],['pdfAy',100],['pdfBx',800],['pdfBy',1100]])await page.locator('#'+id).fill(String(v));
  assert.ok(await page.locator('#pdfUse').isEnabled());await page.locator('#pdfUse').click();
  assert.ok(await page.locator('#drawingScale').isVisible());
  assert.ok(!await page.locator('#drawingCrop').isVisible());
  await page.locator('#calExact > summary').click();
  const [cw,ch]=await page.locator('#calDrawing').evaluate(svg=>[svg.viewBox.baseVal.width,svg.viewBox.baseVal.height]);
  assert.deepEqual([cw,ch],[700,1000]);
  for(const [id,v] of [['calAx',100],['calAy',300],['calBx',450],['calBy',300],['calDistance',3.5]])await page.locator('#'+id).fill(String(v));
  assert.match(await page.locator('#calStatus').textContent(),/From the drawing: 7.000 × 10.000/);
  await page.locator('#calExact > summary').click();
  assert.ok(!await page.locator('#calAx').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<1400),'Scale operation should not stack crop/measure fields');
  // Check actual populated scale at all supported widths and themes.
  for(const theme of ['daylight','midnight','workshop','contrast']){
   await page.evaluate(t=>window.EWBTheme.set(t),theme);
   for(const width of [320,360,390,430,768,1280]){
    await page.setViewportSize({width,height:width>=768?900:844});await check();
    assert.ok(await page.locator('#calApply').isVisible());
    assert.equal(await page.locator('[data-drawing-stage][aria-pressed="true"]').count(),1);
    const activeStage=await page.locator('[data-drawing-stage][aria-pressed="true"]').evaluate(el=>getComputedStyle(el,'::after').height);
    const inactiveStage=await page.locator('[data-drawing-stage][aria-pressed="false"]').first().evaluate(el=>getComputedStyle(el,'::after').height);
    assert.notEqual(activeStage,inactiveStage,'Active drawing stage has a visible non-color-only indicator');
   }
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.EWBTheme.set('daylight'));
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'pdf-scale-390.png'),fullPage:true});
  await page.locator('#calConfirm').check();await page.locator('#calApply').click();
  assert.equal(Number(await page.locator('#width').inputValue()),7);
  assert.equal(Number(await page.locator('#height').inputValue()),10);
  await page.locator('[data-tab="route"]').click();
  assert.equal(await page.locator('#drawing image').count(),1);
  await page.locator('[data-tab="plan"]').click();await page.locator('[data-drawing-stage="crop"]').click();await page.locator('#pdfPage').selectOption('1');
  await page.waitForFunction(()=>document.querySelector('#pdfStatus').textContent.includes('Page 1 of 2'));
  assert.ok(!await page.locator('#calControls').isVisible());
  await page.locator('[data-tab="route"]').click();assert.equal(await page.locator('#drawing image').count(),0);
  assert.equal(await page.locator('#confirmed').isChecked(),false);
  await page.locator('[data-tab="plan"]').click();await page.locator('[data-drawing-stage="files"]').click();
  await page.locator('#pdfFile').setInputFiles({name:'invalid.pdf',mimeType:'application/pdf',buffer:Buffer.from('not a PDF')});
  await page.waitForFunction(()=>document.querySelector('#pdfStatus').textContent.includes('Cannot preview'));
  assert.ok(!await page.locator('#pdfCropControls').isVisible());
  assert.equal(lastRequest,priorRequest,'No PDF or crop operation may submit a route request');
  context.off('request',observe);
  assert.ok(traffic.every(r=>r.method==='GET'&&(r.url.startsWith('data:')||new URL(r.url).origin==='http://127.0.0.1:'+server.address().port)),'PDF preview must not transmit the drawing or contact another origin');
  assert.ok(traffic.some(r=>r.url.endsWith('/installation-route/pdfjs/pdf.mjs')),'Actual pinned renderer was fetched');
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html?platform=android');
  assert.equal(await page.locator('.download').isVisible(),false);
  assert.equal(await page.locator('#exportConceptPdf').isVisible(),false);
  assert.equal(await page.locator('#exportQuantitiesCsv').isVisible(),false);
  assert.equal(await page.evaluate(()=>window.EWBCurrentConceptPdf()),null);
  assert.equal(await page.locator('#localCalibration').isVisible(),false);
  assert.ok(!await page.locator('#drawingTab').isVisible());
  assert.ok(!await page.locator('#openDrawing').isVisible());
  // A full-size phone photo, 4032 x 3024: the room can be chosen and scaled.
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html');
  const big=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=4032;c.height=3024;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,4032,3024);x.strokeRect(400,400,3200,2200);return c.toDataURL('image/jpeg',.8).split(',')[1]}),'base64');
  await page.locator('#openDrawing').click();await page.locator('#calPhoto').setInputFiles({name:'IMG_0001.jpg',mimeType:'image/jpeg',buffer:big});await page.locator('#pdfDrawing image').waitFor({state:'visible'});
  assert.ok(await page.locator('#pdfUse').isEnabled(),'A room must be selectable on a full-size phone photo');await page.locator('#pdfUse').click();await page.locator('#calDistance').fill('8');assert.match(await page.locator('#calStatus').textContent(),/From the drawing: 8.000 × 6.000/);
  // Newer Android apps can open a drawing here. Saving still goes through the app's own button.
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html?platform=android&drawing=1');
  assert.ok(await page.locator('#openDrawing').isVisible());assert.ok(await page.locator('#drawingTab').isVisible());assert.equal(await page.locator('#exportConceptPdf').isVisible(),false);
  await page.locator('#openDrawing').click();await page.locator('#calFile').setInputFiles(path.join(enterprise,'automatic-hallway-revit-preview.png'));await page.locator('#pdfUse').click();await page.locator('#calDistance').fill('8');await page.locator('#calConfirm').check();await page.locator('#calApply').click();assert.equal(Number(await page.locator('#width').inputValue()),8);
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html?platform=android');
  await page.locator('#sample').click();await page.locator('#roomNext').click();
  assert.equal(await page.locator('#sizes .size:visible').count(),1);await page.locator('#next').click();
  assert.ok(await page.locator('#route').isVisible());
  await page.locator('#confirmed').check();
  await page.locator('#calculate').click();await page.locator('#result').waitFor({state:'visible'});
  const androidConcept=Buffer.from(await page.evaluate(()=>window.EWBCurrentConceptPdf()),'base64');
  assert.match(androidConcept.toString('ascii'),/NOT REVIT-GENERATED/);assert.match(androidConcept.toString('ascii'),/187\.00 m/);
  assert.ok(androidConcept.length<524288);
  await page.locator('[data-tab="route"]').click();await page.locator('#reset').click();
  assert.equal(await page.evaluate(()=>window.EWBCurrentConceptPdf()),null,'Stale results cannot be saved on Android.');
  await page.locator('[data-tab="results"]').click();
  await page.locator('#samplePdf summary').click();await page.locator('#sampleImage').scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const img=document.querySelector('#sampleImage');return img.complete&&img.naturalWidth>0});await page.locator('#sampleImage').evaluate(img=>img.decode());
  assert.match(await page.locator('#samplePdf').textContent(),/app’s Sample PDF button/);
  // A release without the Autodesk sample must still show the measured hallway concept.
  const sampleTraffic=[];context.on('request',r=>{if(r.url().includes('/api/installation-route/sample'))sampleTraffic.push(r.url())});
  sampleEnabled=false;
  for(const suffix of ['', '?platform=android']){
   await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html'+suffix);
   await page.locator('#sample').click();await page.locator('#roomNext').click();await page.locator('#next').click();
   await page.locator('[data-tab="results"]').click();
   assert.ok(!await page.locator('#samplePdf').isVisible());
   assert.equal(await page.locator('#sampleImage').getAttribute('src'),null);
   assert.equal(await page.locator('.download').getAttribute('href'),null);
   assert.equal(await page.locator('body').getAttribute('data-revit-sample'),'disabled');
  }
  assert.deepEqual(sampleTraffic,[],'Disabled sample must never fetch PDF or preview');
  // Drops, bend radius, pass-through point and pull points, using the real Java result for the same inputs.
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html');
  for(const [id,v] of [['width',10],['height',8],['clearance',50],['gap',20]])await page.locator('#'+id).fill(String(v));
  await page.locator('#step').selectOption('0.1');await page.locator('#roomNext').click();
  for(const [key,v] of [['label','Bent 0.0234'],['quantity',3],['diameter',23.4],['stock',3],['spacing',1.5],['end',.3],['radius',150]])await groupField(0,key).fill(String(v));
  assert.equal(await page.locator('#maxBend').inputValue(),'360');
  await page.locator('#runDetails summary').click();await page.locator('#runHeight').fill('3');
  await page.locator('#next').click();assert.match(await page.locator('#sizeStatus').textContent(),/heights together/);
  await page.locator('#startHeight').fill('1.2');await page.locator('#endHeight').fill('0.5');await page.locator('#maxPull').fill('8');
  const shoot=async name=>{if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,name),fullPage:true})};
  await page.setViewportSize({width:320,height:844});await check();await page.setViewportSize({width:390,height:844});await shoot('run-inputs-390.png');
  await page.locator('#next').click();
  await page.locator('#route details summary').click();
  const place=async(mode,x,y)=>{await page.locator('[data-mode="'+mode+'"]').click();await page.locator('#px').fill(String(x));await page.locator('#py').fill(String(y));await page.locator('#addPoint').click()};
  await place('start',1,1);await place('end',9,7);await place('obstacle',4,0);await page.locator('#px').fill('5');await page.locator('#py').fill('5');await page.locator('#addPoint').click();
  await place('via',2,2);await page.locator('#undo').click();assert.ok(!/pass-through\./.test(await page.locator('#markStatus').textContent()));
  await place('via',3,6);assert.match(await page.locator('#markStatus').textContent(),/1 pass-through/);
  await place('via',3,6);assert.match(await page.locator('#markStatus').textContent(),/away from the other markers/);
  await page.locator('#confirmed').check();
  badRequest='An endpoint is inside an obstacle or its clearance envelope.';
  await page.locator('#calculate').click();await page.waitForFunction(()=>/endpoint is inside/.test(document.querySelector('#routeStatus').textContent));
  badRequest='';delay=false;routeFixture=runExample.result;
  await page.locator('#calculate').click();await page.locator('#result').waitFor({state:'visible'});
  assert.deepEqual(lastRequest.run,runExample.request.run);
  assert.ok(Math.abs(lastRequest.conduits[0].bendRadiusM-.15)<1e-12);
  for(let i=0;i<runExample.result.options.length;i++){
   const o=runExample.result.options[i];await page.locator('#options').selectOption(String(i),{force:true});
   const text=await page.locator('#runSummary').textContent();
   assert.ok(text.includes(o.run.bendsPerConduit+' bends ('+o.run.bendDegrees+'°)'),text);
   assert.equal(await page.locator('#resultDrawing text').filter({hasText:/^P\d/}).count(),o.run.pullPoints.length);
  }
  assert.ok(runExample.result.options.some(o=>o.run.pullPoints.length),'Fixture must exercise a pull point');
  await page.locator('#resultDetails summary').click();
  assert.match(await page.locator('#pullSections').textContent(),/Bent length .*Section 1/);
  for(const theme of ['daylight','midnight','workshop','contrast']){await page.evaluate(t=>window.EWBTheme.set(t),theme);for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});await check()}}
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.EWBTheme.set('daylight'));await shoot('run-result-390.png');
  await page.locator('[data-tab="route"]').click();await check();await shoot('run-route-390.png');
  await page.locator('[data-tab="measure"]').click();await conduitStage();
  if(!await page.locator('#maxPull').isVisible())await page.locator('#runDetails summary').click();
  await page.locator('#maxPull').fill('20');
  await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false,'Changing a pull limit clears the old result');
  // Use the exact Java walk-down input, including the new keep-out, to test
  // both route candidates in the browser without inventing alternative quantities.
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html');
  await page.setViewportSize({width:320,height:844});
  const first=walkdown.initial, revised=walkdown.revised;
  for(const [id,value] of Object.entries({width:15,height:8,clearance:50,gap:20}))await page.locator('#'+id).fill(String(value));
  await page.locator('#step').selectOption('0.1');
  await page.locator('#roomNext').click();
  for(let i=0;i<first.conduits.length;i++){
   if(i>0)await page.locator('#addSize').click();
   const s=first.conduits[i];
   for(const [key,value] of Object.entries({label:s.label,quantity:s.quantity,diameter:s.outsideDiameterM*1000,stock:s.stockLengthM,spacing:s.maxSupportSpacingM,end:s.maxEndDistanceM}))
    await groupField(i,key).fill(String(value));
  }
  await page.locator('#next').click();
  await page.locator('#route details summary').click();
  const point=async p=>{
   await page.locator('#px').fill(String(p.x/10));await page.locator('#py').fill(String(p.y/10));
   await page.locator('#addPoint').click();
  };
  await point(first.geometry.start);await point(first.geometry.end);
  for(const o of first.geometry.obstacles){await point({x:o.x1,y:o.y1});await point({x:o.x2,y:o.y2})}
  await page.locator('[data-mode="wall"]').click();
  for(const wall of first.walls){await point(wall.start);await point(wall.end)}
  const verifyInputs=(expected)=>{
   assert.deepEqual(lastRequest.geometry,expected.geometry);
   assert.deepEqual(lastRequest.walls,expected.walls);
   assert.equal(lastRequest.edgeGapM,expected.edgeGapM);
   assert.equal(lastRequest.dimensionsConfirmed,true);
   assert.equal(lastRequest.conduits.length,expected.conduits.length);
   lastRequest.conduits.forEach((s,i)=>{
    const e=expected.conduits[i];
    assert.equal(s.label,e.label);assert.equal(s.quantity,e.quantity);
    for(const key of ['outsideDiameterM','stockLengthM','maxSupportSpacingM','maxEndDistanceM'])
     assert.ok(Math.abs(s[key]-e[key])<1e-9,key);
   });
  };
  routeFixture=walkdown.initialResult;
  await page.locator('#confirmed').check();await page.locator('#calculate').click();await page.locator('#result').waitFor({state:'visible'});
  verifyInputs(first);assert.equal(await page.locator('#length').textContent(),'78.00 m');assert.ok(!await page.locator('#routeComparison').isVisible());
  await page.locator('#change').click();
  const conflict=revised.geometry.obstacles.at(-1);
  await point({x:conflict.x1,y:conflict.y1});await point({x:conflict.x2,y:conflict.y2});
  assert.ok(!await page.locator('#result').isVisible());
  routeFixture=walkdown.revisedResult;
  await page.locator('#confirmed').check();await page.locator('#calculate').click();await page.locator('#result').waitFor({state:'visible'});
  verifyInputs(revised);const comparedRequest=lastRequest;
  await page.locator('#routeComparison summary').click();
  assert.equal(await page.locator('#comparisonRows li').count(),2);
  assert.match(await page.locator('#comparisonRows li[aria-current=true]').textContent(),/Shortest centreline/);
  await page.locator('#options').selectOption('1');
  assert.match(await page.locator('#comparisonRows li[aria-current=true]').textContent(),/Fewest corners.*87\.70 m.*42 stock pieces.*24 couplings.*84 clamps/);
  assert.equal(await page.locator('#length').textContent(),'87.70 m');assert.equal(await page.locator('#clamps').textContent(),'84');
  assert.equal(await page.locator('#resultDrawing polyline').count(),6);await check();
  const chosen=page.waitForEvent('download');await page.locator('#exportConceptPdf').click();
  const chosenPdf=fs.readFileSync(await (await chosen).path()).toString('ascii');
  assert.match(chosenPdf,/87\.70 m/);assert.match(chosenPdf,/24 straight couplings/);
  await page.locator('#resultDetails summary').click();
  const csvTraffic=[];const captureCsv=r=>csvTraffic.push(r.url());context.on('request',captureCsv);
  const csvDownload=page.waitForEvent('download');await page.locator('#exportQuantitiesCsv').click();const csvFile=await csvDownload;
  assert.equal(csvFile.suggestedFilename(),'workbench-route-quantities.csv');
  const csvText=fs.readFileSync(await csvFile.path(),'utf8'),csvRows=csvText.trim().split('\r\n');
  assert.equal(csvRows.length,5);assert.match(csvRows[1],/^1,no,"operator-confirmed-input","Shortest centreline"/);
  assert.match(csvRows[3],/^2,yes,"operator-confirmed-input","Fewest corners"/);
  assert.match(csvRows[4],/alternatives are mutually exclusive/);
  context.off('request',captureCsv);assert.deepEqual(csvTraffic,[]);await page.locator('#resultDetails summary').click();
  assert.equal(lastRequest,comparedRequest,'Comparison and local export must reuse the same confirmed request.');
  await page.locator('#change').click();await page.locator('#reset').click();
  await page.locator('[data-tab="results"]').click();
  assert.ok(!await page.locator('#result').isVisible());assert.equal(await page.locator('#comparisonRows li').count(),0);
  routeFixture=sample;
  // The drawing stays beside the steps on a computer, and nothing needs the page to scroll.
  const layout=async(width,height)=>{await page.setViewportSize({width,height});await page.waitForTimeout(80);return page.evaluate(()=>{const box=e=>document.querySelector(e).getBoundingClientRect(),stage=box('#stage'),side=box('.cr-side'),small=[...document.querySelectorAll('button,select,summary,input:not([type=checkbox])')].filter(e=>e.offsetParent&&!e.closest('#ewb-theme-host')&&e.getBoundingClientRect().height<43.5).map(e=>e.id||e.textContent);return{share:stage.width*stage.height/(innerWidth*innerHeight),beside:side.left>=stage.right-1,scrolls:document.documentElement.scrollHeight>innerHeight+1,over:document.documentElement.scrollWidth-innerWidth,small}})};
  for(const suffix of ['','?platform=android']){
   await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html'+suffix);
   assert.ok(await page.locator('#stageBlank').isVisible());assert.ok(!await page.locator('#drawing').isVisible(),'No empty drawing before the room is known');
   await page.locator('#width').fill('6');await page.locator('#height').fill('4');assert.ok(await page.locator('#drawing').isVisible(),'The room appears while its size is typed');
   assert.deepEqual(await page.locator('#drawing text').allTextContents(),['6 m','4 m']);
   for(const theme of ['daylight','midnight','workshop','contrast']){await page.evaluate(t=>window.EWBTheme.set(t),theme);const [ink,paper]=await page.evaluate(()=>[getComputedStyle(document.querySelector('.cr-dim')).fill,getComputedStyle(document.querySelector('#stage')).backgroundColor].map(c=>{const [r,g,b]=c.match(/[\d.]+/g).map(n=>{n/=255;return n<=.03928?n/12.92:((n+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}));assert.ok((Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05)>4.5,theme+' room size is unreadable')}
   await page.evaluate(()=>window.EWBTheme.set('daylight'));
   await page.locator('#drawing').click();assert.equal(await page.locator('#drawing circle').count(),0,'Only the Route step places marks');
   await page.locator('#sample').click();
   for(const [w,h] of [[1280,720],[1360,820],[1920,1040],[844,390]])for(const tab of ['measure','route','results']){await page.locator('[data-tab="'+tab+'"]').click();const l=await layout(w,h);assert.ok(l.beside&&l.share>.4,tab+' '+w+' keeps the drawing beside the steps: '+JSON.stringify(l));assert.ok(!l.scrolls&&l.over<=0,tab+' '+w+' page scrolls');assert.deepEqual(l.small,[],tab+' '+w)}
   for(const w of [320,390])for(const tab of ['measure','route','results']){await page.locator('[data-tab="'+tab+'"]').click();const l=await layout(w,740);assert.ok(l.share>.3&&!l.scrolls&&l.over<=0,tab+' '+w+' '+JSON.stringify(l));assert.deepEqual(l.small,[],tab+' '+w)}
  }
  // A mark lands where the pointer shows it, at computer and phone size, and the list says what is missing.
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html');
  await page.setViewportSize({width:1280,height:720});await page.locator('#width').fill('8');await page.locator('#height').fill('5');await page.locator('[data-tab="route"]').click();
  assert.equal(await page.locator('#ready [data-done="false"]').count(),4);
  const tapAt=async(x,y)=>{const at=await page.locator('#drawing').evaluate((svg,[x,y])=>{const p=new DOMPoint(x*4,y*4).matrixTransform(svg.getScreenCTM());return[p.x,p.y]},[x,y]);await page.mouse.move(...at);if(await page.locator('#pointer').isVisible())assert.equal(await page.locator('#pointer').textContent(),x+' m across, '+y+' m down');await page.mouse.click(...at)};
  await tapAt(1,1);await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);await tapAt(7,4);
  assert.deepEqual(await page.locator('#drawing circle[r]:not(.ghost)').evaluateAll(l=>l.map(c=>[c.getAttribute('cx')/4,c.getAttribute('cy')/4])),[[1,1],[7,4]]);
  assert.equal(await page.locator('#ready [data-done="false"]').count(),2);await page.locator('#ready button').first().click();assert.ok(await page.locator('#roomSetup').isVisible());
  assert.deepEqual(errors,[]);console.log('PASS: browser fixture, exact sample request, route/quantities, exports, all 24 viewport/theme combinations including populated scale, focused drawing and room/group stages, hidden-group validation, stale results, denied request, actual local PDF rendering, crop/scale privacy, measured walk-down alternative selection and selected PDF quantities.');
 }finally{if(browser)await browser.close();server.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
