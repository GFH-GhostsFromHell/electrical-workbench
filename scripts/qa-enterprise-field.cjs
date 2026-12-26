'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright-core');const {pathToFileURL}=require('node:url');
const dir=path.resolve('portal/src/main/resources/enterprise');
const task={id:'demo-test-task',project_name:'A',title:'Survey panel',equipment_tag:'P1',assigned_to:'worker',state:'ASSIGNED',priority:'NORMAL',revision:1,instructions:'Fictional fixture',due_date:'',review_note:'',submission:'{}',task_type:'GENERAL'};
const motor={...task,id:'demo-motor',title:'Survey motor',equipment_tag:'M1',task_type:'MOTOR'};
let mutationHeadersChecked=0;let lastMutation=null;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/enterprise/field/')){
  const key=url.pathname.slice('/api/enterprise/field/'.length);
  res.setHeader('Content-Type','application/json');
  if(key==='offline-editor'){res.setHeader('Content-Type','text/html');res.setHeader('Content-Disposition','attachment; filename=workbench-offline-editor.html');return res.end(fs.readFileSync(path.join(dir,'field-offline-editor.html')))}
  if(key==='context')return res.end(JSON.stringify({username:'worker',manager:false,ownerAccount:false,managedProjects:[],workers:[],templates:{GENERAL:['completionNotes','evidence'],MOTOR:['hp','voltageV','flaA','phase','serviceFactor','evidence']}}));
  if(key==='tasks')return res.end(JSON.stringify([task,motor]));
  if(key.endsWith('/transition')&&req.method==='POST'){if(req.headers['x-csrf-token']!=='fixture-only'){res.statusCode=403;return res.end('{}')}mutationHeadersChecked++;let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{lastMutation=JSON.parse(body);res.end('{}')});return}
  if(key==='csrf')return res.end(JSON.stringify({header:'X-CSRF-TOKEN',token:'fixture-only'}));
  if(key==='activity')return res.end(JSON.stringify([{task_id:task.id,actor:'manager',kind:'CREATE',occurred_at:'2026-11-29T00:00:00Z',title:task.title,project_name:'A',equipment_tag:'P1'}]));
  if(key.startsWith('asset/'))return res.end(JSON.stringify({equipmentTag:'P1',project:'A',records:[],warning:'Fictional fixture',status:'VISIBLE_ACCEPTED_FIELD_DATA'}));
  if(key.endsWith('/messages')||key.endsWith('/evidence'))return res.end('[]');
  res.statusCode=404;return res.end('{}');
 }
 const name=url.pathname.slice(1);
 if(!['enterprise-field-demo.html','field-operations.html','enterprise-system-designer.html'].includes(name)){res.statusCode=404;return res.end()}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(path.join(dir,name)));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port;
  for(const width of [390,1280]){
   const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'/enterprise-field-demo.html');
   await page.locator('#assign').click();await page.locator('#fill').click();await page.locator('#submit').click();await page.locator('#note').fill('Check demo');await page.locator('#return').click();
   assert.match(await page.locator('#status').innerText(),/RETURNED/);
   await page.locator('#submit').click();await page.locator('#note').fill('Accepted fictional record');await page.locator('#accept').click();assert.match(await page.locator('#status').innerText(),/ACCEPTED/);
   let downloadPromise=page.waitForEvent('download');await page.locator('#download').click();let downloaded=await downloadPromise;
   assert.equal(JSON.parse(fs.readFileSync(await downloaded.path(),'utf8')).schema,'ewb.demo.v1');
   await page.goto(base+'/field-operations.html');await page.getByText('Recent project activity',{exact:true}).click();await page.getByRole('button',{name:'Open assignment',exact:true}).waitFor();await page.locator('#assetCode').fill('EWB-ASSET:12345678-1234-1234-1234-123456789abc');await page.locator('#assetLookup').click();await page.locator('#assetResult h3').waitFor();assert.match(await page.locator('#assetResult h3').innerText(),/P1/);await page.locator('#tasks article').filter({hasText:'Survey panel'}).getByRole('button',{name:'Open task',exact:true}).click();
   await page.getByText('Offline draft file (encrypted)',{exact:true}).click();
   await page.getByLabel('completionNotes',{exact:true}).fill('Captured offline');
   await page.getByLabel('Passphrase',{exact:true}).fill('test-passphrase-123');
   downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Save encrypted draft file'}).click();downloaded=await downloadPromise;
   const file=await downloaded.path();const envelope=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(envelope.schema,'ewb.offline-draft.v1');assert(!JSON.stringify(envelope).includes('Captured offline'));
   await page.getByLabel('completionNotes',{exact:true}).fill('Changed');await page.getByLabel('Encrypted draft file to restore').setInputFiles(file);
   await page.getByLabel('Passphrase',{exact:true}).fill('test-passphrase-123');
   page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Restore draft into form'}).click();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('textarea')).some(e=>e.value==='Captured offline'));
   await page.locator('#tasks article').filter({hasText:'Survey motor'}).getByRole('button',{name:'Open task',exact:true}).click();
   await page.getByText('Assist from copied nameplate text',{exact:true}).click();
   await page.getByPlaceholder('Paste text transcribed from a nameplate or device OCR').fill('50 HP\nVOLTAGE: 575\nFLA: 52\nPHASE: 3\nSF: 1.15');
   await page.getByRole('button',{name:'Find candidate fields'}).click();
   await page.locator('#detailBody details').filter({hasText:'Assist from copied nameplate text'}).getByText('hp: 50',{exact:false}).getByRole('button',{name:'Confirm and use'}).click();
   assert.equal(await page.getByLabel('hp',{exact:true}).inputValue(),'50');
   await page.getByRole('button',{name:'Save draft',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Task updated');assert(mutationHeadersChecked>0);
   await page.getByText('Offline work pack · multiple assignments',{exact:true}).click();
   await page.locator('#packChoices input').first().check();
   await page.locator('#packChoices input').last().check();
   await page.locator('#packPass').fill('test-passphrase-123');
   downloadPromise=page.waitForEvent('download');await page.locator('#packExport').click();downloaded=await downloadPromise;
   const packFile=await downloaded.path();const packEnvelope=JSON.parse(fs.readFileSync(packFile,'utf8'));assert.equal(packEnvelope.schema,'ewb.offline-pack.v1');assert(!JSON.stringify(packEnvelope).includes('Survey panel'));
   const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width,height:900}});
   const local=await context.newPage();local.on('pageerror',e=>errors.push(e.message));
   await local.goto(pathToFileURL(path.join(dir,'field-offline-editor.html')).href);
   await local.locator('#file').setInputFiles(packFile);await local.locator('#pass').fill('test-passphrase-123');await local.locator('#open').click();
   await local.getByLabel('completionNotes',{exact:true}).fill('Multi-task offline field note');
   await local.locator('#pass').fill('test-passphrase-123');
   const localDownload=local.waitForEvent('download');await local.locator('#save').click();const saved=await localDownload;
   const updated=await saved.path();
   await page.locator('#packFile').setInputFiles(updated);await page.locator('#packPass').fill('test-passphrase-123');await page.locator('#packReview').click();
   await page.locator('#packResults input').check();
   await page.locator('#packSync').click();await page.getByText('Survey panel — synchronized',{exact:true}).waitFor();
   assert.equal(lastMutation.data.completionNotes,'Multi-task offline field note');
   await context.close();
   await page.goto(base+'/enterprise-system-designer.html');assert.doesNotMatch(await page.locator('#status').innerText(),/Regression check failed/);
   assert.match(await page.locator('#status').innerText(),/14 components/);assert.equal(await page.locator('#fieldOperations').isVisible(),false,'Field Operations is offered without access');assert.ok((await page.locator('header').boundingBox()).height<150,'the header is oversized');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'the designer scrolls sideways');
   const duplicateSurvey={schema:'ewb.field-exchange.v1',records:['M1','m1','M2'].map((tag,i)=>({equipmentTag:tag,taskId:'fixture-'+i,type:'MOTOR',status:'FIELD_DATA_ACCEPTED_NOT_ENGINEERING_APPROVED',survey:{}}))};
   await page.locator('#surveyImport').setInputFiles({name:'survey.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(duplicateSurvey))});
   await page.waitForFunction(()=>document.querySelector('#surveyStatus').textContent.includes('Excluded duplicate tags: M1'));
   assert.equal(await page.locator('#surveyPick option').count(),1);
   const exported=page.waitForEvent('download');await page.locator('#export').click();const calc=JSON.parse(fs.readFileSync(await (await exported).path(),'utf8'));assert.equal(calc.verification,'UNVERIFIED_ADVISORY');assert.equal(calc.revision.status,'UNSAVED_OR_MODIFIED_INPUTS');assert.equal(calc.engineVersion,'ewb.radial-advisory.v1');
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('Enterprise demo, encrypted drafts and designer startup checked at mobile and desktop widths.');
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
