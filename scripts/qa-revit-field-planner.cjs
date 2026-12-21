'use strict';
// Use the real Java measured-bank result for the synthetic hallway only. HTTP
// responses are fixture-backed; no production sessions, APS calls or real user data.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require('playwright-core');
const root=path.resolve('portal/src/main/resources/static'),enterprise=path.resolve('portal/src/main/resources/enterprise');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ewb-revit-qa-'));
const svc='portal/src/main/java/com/example/remoteportal/service/',test='portal/src/test/java/com/example/remoteportal/service/';
execFileSync('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-d',tmp,svc+'InstallationRoutePlanner.java',svc+'RevitRouteDraftPlanner.java',test+'RevitRouteDraftPlannerSelfTest.java']);
console.log(execFileSync('java',['-cp',tmp,'com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest',tmp+'/draft.json',tmp+'/result.json'],{encoding:'utf8'}).trim());
const sample=JSON.parse(fs.readFileSync(tmp+'/result.json','utf8'));
assert.equal(sample.options[0].pipes.length,10);
let lastRequest=null,deny=false,delay=false;
const responseTypes={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.pdf':'application/pdf'};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/installation-route/revit-draft'&&req.method==='POST'){
  let body='';for await(const chunk of req)body+=chunk;
  lastRequest=JSON.parse(body);
  if(delay)await new Promise(r=>setTimeout(r,500));
  res.writeHead(deny?403:200,{'Content-Type':'application/json'});
  return res.end(JSON.stringify(deny?{}:sample));
 }
 const special={'/installation-route.html':'installation-route.html','/api/installation-route/sample.pdf':'automatic-hallway-revit.pdf','/api/installation-route/sample-preview.png':'automatic-hallway-revit-preview.png'};
 const file=special[url.pathname]?path.join(enterprise,special[url.pathname]):path.join(root,path.basename(url.pathname));
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':responseTypes[path.extname(file)]||'text/plain'});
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
  await page.locator('#next').click();assert.match(await page.locator('#gridInfo').textContent(),/Complete valid/);
  await page.locator('#sample').click();await page.locator('#next').click();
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
  const save=page.waitForEvent('download');await page.locator('#export').click();assert.equal((await save).suggestedFilename(),'conduit-route-revit-draft.json');
  await page.locator('#samplePdf summary').click();
  await page.locator('#sampleImage').scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const img=document.querySelector('#sampleImage');return img.complete&&img.naturalWidth>0});await page.locator('#sampleImage').evaluate(img=>img.decode());
  const pdf=page.waitForEvent('download');await page.locator('.download').click();const download=await pdf;
  assert.equal(createHash('sha256').update(fs.readFileSync(await download.path())).digest('hex'),'897f5fecd9ba47e33b7a06809551f7e347d2bef5419acec9213aed30f4d9b596');
  await page.locator('#samplePdf summary').click();
  for(const theme of ['daylight','midnight','workshop','contrast']){
   await page.evaluate(t=>window.EWBTheme.set(t),theme);
   for(const width of [320,360,390,430,768,1280]){
    await page.setViewportSize({width,height:width>=768?900:844});
    for(const tab of ['measure','route','results']){
     await page.locator('[data-tab="'+tab+'"]').click();await check();
     assert.equal(await page.locator('.tabs [aria-pressed="true"]').count(),1);
     const active=await page.locator('.tabs [aria-pressed="true"]').evaluate(el=>getComputedStyle(el).backgroundColor);
     const inactive=await page.locator('.tabs [aria-pressed="false"]').first().evaluate(el=>getComputedStyle(el).backgroundColor);
     assert.notEqual(active,inactive,'Active step is visually distinct');
    }
   }
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.EWBTheme.set('daylight'));
  if(process.env.QA_SCREENSHOT_DIR){
   fs.mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});
   for(const tab of ['measure','route','results']){
    await page.locator('[data-tab="'+tab+'"]').click();await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,tab+'-390.png'),fullPage:true});
   }
  }
  await page.locator('#change').click();await page.locator('#route details summary').click();await page.locator('#px').fill('3');await page.locator('#py').fill('3');await page.locator('#addPoint').click();
  assert.equal(await page.locator('#confirmed').isChecked(),false);await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false);
  // Denial must not leave stale results.
  await page.locator('[data-tab="measure"]').click();
  await page.locator('#sample').click();await page.locator('#next').click();await page.locator('#confirmed').check();
  deny=true;await page.locator('#calculate').click();await page.waitForFunction(()=>document.querySelector('#routeStatus').textContent.includes('Tier 4'));
  await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false);
  // Late response after input change must be ignored.
  deny=false;delay=true;await page.locator('[data-tab="route"]').click();await page.locator('#calculate').click();
  await page.locator('[data-tab="measure"]').click();await page.locator('#gap').fill('30');
  await page.waitForTimeout(700);await page.locator('[data-tab="results"]').click();assert.equal(await page.locator('#result').isVisible(),false);
  // Local-only scale calibration; use the existing fictional sample image.
  const priorRequest=lastRequest;
  await page.locator('[data-tab="measure"]').click();
  await page.locator('#new').click();
  await page.locator('#step').selectOption('0.1');
  await page.locator('#localCalibration summary').click();
  await page.locator('#calFile').setInputFiles(path.join(enterprise,'automatic-hallway-revit-preview.png'));
  await page.locator('#calDrawing image').waitFor({state:'visible'});
  const [iw,ih]=await page.locator('#calDrawing').evaluate(svg=>[svg.viewBox.baseVal.width,svg.viewBox.baseVal.height]);
  // Set reference points through the exact pixel inputs (keyboard-accessible).
  for(const [id,v] of [['calAx',iw*.25],['calAy',ih*.5],['calBx',iw*.75],['calBy',ih*.5],['calDistance',4]])
   await page.locator('#'+id).fill(String(v));
  assert.match(await page.locator('#calStatus').textContent(),/Image estimate 8.000/);
  assert.ok(await page.locator('#calApply').isDisabled());
  await page.locator('#calConfirm').check();
  assert.ok(await page.locator('#calApply').isEnabled());
  await page.locator('#calApply').click();
  assert.equal(Number(await page.locator('#width').inputValue()),8);
  assert.equal(lastRequest,priorRequest,'Calibration must not submit a route request');
  await page.locator('[data-tab="route"]').click();
  assert.ok((await page.locator('#drawing image').getAttribute('href')).startsWith('data:image/png'));
  assert.equal(await page.locator('#confirmed').isChecked(),false);
  await page.locator('[data-tab="measure"]').click();
  await page.locator('#calDistance').fill('5');
  assert.ok(await page.locator('#calApply').isDisabled());
  await page.locator('[data-tab="route"]').click();
  assert.equal(await page.locator('#drawing image').count(),0,'Changing scale removes the previously applied overlay');
  await page.locator('[data-tab="results"]').click();
  assert.equal(await page.locator('#result').isVisible(),false);
  await page.goto('http://127.0.0.1:'+server.address().port+'/installation-route.html?platform=android');
  assert.equal(await page.locator('.download').isVisible(),false);
  assert.equal(await page.locator('#localCalibration').isVisible(),false);
  await page.locator('[data-tab="results"]').click();
  await page.locator('#samplePdf summary').click();await page.locator('#sampleImage').scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const img=document.querySelector('#sampleImage');return img.complete&&img.naturalWidth>0});await page.locator('#sampleImage').evaluate(img=>img.decode());
  assert.match(await page.locator('#samplePdf').textContent(),/app’s Sample PDF button/);
  assert.deepEqual(errors,[]);console.log('PASS: browser fixture, exact sample request, route/quantities, exports, all 24 viewport/theme combinations, stale results, denied request.');
 }finally{if(browser)await browser.close();server.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
