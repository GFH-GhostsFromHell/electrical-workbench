'use strict';
// Browser fixture serves repository assets only. No customer data or live product/API requests.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve('portal/src/main/resources/static');
const api=require('../portal/src/main/resources/static/wire-connector-selector.js');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const file=path.join(root,path.basename(new URL(req.url,'http://localhost').pathname));
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage(),errors=[],traffic=[];
  page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>traffic.push({url:r.url(),method:r.method()}));
  const spliceStep=step=>page.locator('#spliceViews [data-step="'+step+'"]').click();
  const workspace=id=>page.locator('[data-workspace="'+id+'"]').click();
  const clickGauge=g=>page.getByRole('button',{name:'Add '+g+' AWG wire',exact:true}).click();
  const ids=()=>page.locator('#candidatePicker option').evaluateAll(a=>a.map(o=>o.value));
  const visibleCards=()=>page.locator('#results .result:visible');
  const expected=(wires,opts={})=>api.select(wires,{material:'cu',environment:'dry',voltage:600,current:null,...opts}).map(p=>p.id);
  const sample=[{gauge:10,type:'solid'},{gauge:12,type:'solid'}];
  await page.goto(base+'/wire-connector-selector.html');
  assert.ok(await page.locator('#splice').isVisible());assert.ok(!await page.locator('#industrial').isVisible());
  assert.ok(!await page.locator('#mixed').isVisible());assert.ok(await page.locator('#reset').isDisabled());
  assert.match(await page.locator('.preview-warning').textContent(),/not for field installation decisions/);
  assert.match(await page.locator('#conditionSummary').textContent(),/Copper.*Dry ordinary.*600 V.*Current not assessed/);
  await clickGauge(10);await clickGauge(12);
  assert.equal(await page.locator('#wires .wire-chip svg').count(),2);
  assert.match(await page.locator('#count').textContent(),/2 of 8/);
  assert.deepEqual(await ids(),expected(sample));
  assert.match(await page.locator('#openCandidates').textContent(),new RegExp('View '+(await ids()).length+' catalog candidates'));
  assert.ok(!await page.locator('#candidatePanel').isVisible());
  await page.locator('#openCandidates').click();assert.ok(!await page.locator('#wireEditor').isVisible());
  assert.match(await page.locator('#candidateContext').textContent(),/10 AWG solid, 12 AWG solid/);
  assert.equal(await visibleCards().count(),1);
  assert.ok(await visibleCards().getByRole('link',{name:'Manufacturer product and instructions'}).isVisible());
  assert.match(await page.locator('#summary').textContent(),/not ranked or approved/);
  const second=(await ids())[1];
  await page.locator('#candidatePicker').selectOption(second);
  assert.equal(await visibleCards().first().getAttribute('data-model'),second);
  await page.locator('#allCandidates').click();assert.equal(await visibleCards().count(),(await ids()).length);
  await page.locator('#allCandidates').click();assert.equal(await visibleCards().count(),1);
  await page.locator('#category').selectOption('lever');assert.deepEqual(await ids(),expected(sample,{category:'lever'}));
  await page.locator('#category').selectOption('all');
  await workspace('industrial');assert.ok(!await page.locator('#splice').isVisible());assert.ok(await page.locator('#industrial').isVisible());
  await page.locator('#ikind').selectOption('ring');await page.locator('#igauge').selectOption('12');await page.locator('#istud').selectOption('#4');
  assert.match(await page.locator('#iresults').textContent(),/C485/);assert.match(await page.locator('#iresults').textContent(),/Reference only/);
  await workspace('mixed');assert.ok(await page.locator('#mixed').isVisible());assert.ok(!await page.locator('#industrial').isVisible());
  assert.match(await page.locator('#mresults').textContent(),/AlumiConn/);assert.match(await page.locator('#mresults').textContent(),/port 1: 10 in-lb/);
  await page.locator('#menv').selectOption('wet');assert.match(await page.locator('#mresults').textContent(),/No documented candidate/);
  await page.locator('#menv').selectOption('dry');
  await workspace('splice');await spliceStep('wires');assert.equal(await page.locator('#wires .wire-chip').count(),2);
  assert.deepEqual(await ids(),expected(sample),'Mode navigation preserves wires and filter state.');
  await page.locator('#conditions > summary').click();
  await page.locator('#material').selectOption('al');assert.equal(await ids().then(a=>a.length),0);
  assert.match(await page.locator('#conditionSummary').textContent(),/Aluminum/);
  await page.locator('#material').selectOption('cu');await page.locator('#conditions > summary').click();
  assert.deepEqual(await ids(),expected(sample));
  await page.locator('#types [data-type="stranded"]').click();await clickGauge(14);
  assert.match(await page.locator('#wires .wire-chip').last().textContent(),/14 AWG.*Stranded/);
  assert.deepEqual(await ids(),expected([...sample,{gauge:14,type:'stranded'}]));
  await page.getByRole('button',{name:'Remove wire 3, 14 AWG stranded',exact:true}).click();
  assert.deepEqual(await ids(),expected(sample));
  for(let i=0;i<6;i++)await clickGauge(12);
  assert.equal(await page.locator('#wires .wire-chip').count(),8);
  assert.ok(await page.getByRole('button',{name:'Add 12 AWG wire',exact:true}).isDisabled());
  await page.locator('#wires .wire-chip').last().click();assert.ok(await page.getByRole('button',{name:'Add 12 AWG wire',exact:true}).isEnabled());
  await page.locator('#reset').click();assert.equal(await page.locator('#wires .wire-chip').count(),0);assert.ok(await page.locator('#candidateControls').isHidden());
  await page.locator('#types [data-type="solid"]').click();await clickGauge(10);await clickGauge(12);
  for(const theme of ['daylight','midnight','workshop','contrast']){
   await page.evaluate(t=>window.EWBTheme.set(t),theme);
   for(const width of [320,360,390,430,768,1280]){
    await page.setViewportSize({width,height:width>=768?900:844});
    for(const mode of ['splice','industrial','mixed']){
     await workspace(mode);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow '+theme+' '+width+' '+mode);
     assert.equal(await page.locator('.workspace:visible').count(),1);
     assert.equal(await page.locator('.workspace-tabs [aria-pressed="true"]').count(),1);
     if(mode==='splice'){
      await spliceStep('wires');
      assert.ok(await page.locator('#wireEditor').isVisible());
      assert.ok(!await page.locator('#candidatePanel').isVisible());
      const colors=await page.locator('.wire-chip').first().evaluate(b=>[getComputedStyle(b).color,getComputedStyle(b.querySelector('strong')).color,getComputedStyle(b.querySelector('small')).color]);
      assert.equal(colors[0],colors[1],'Wire gauge inherits button foreground');assert.equal(colors[0],colors[2],'Wire type inherits button foreground');
      await spliceStep('candidates');assert.ok(!await page.locator('#wireEditor').isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     }
     const active=await page.locator('.workspace-tabs [aria-pressed="true"]').evaluate(b=>getComputedStyle(b).boxShadow);
     const inactive=await page.locator('.workspace-tabs [aria-pressed="false"]').first().evaluate(b=>getComputedStyle(b).boxShadow);
     assert.notEqual(active,inactive,'Active workspace receives a non-color-only marker.');
    }
   }
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.EWBTheme.set('daylight'));
  if(process.env.QA_SCREENSHOT_DIR){
   fs.mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});
   for(const mode of ['splice','industrial','mixed']){
    await workspace(mode);
    if(mode==='splice'){await spliceStep('wires');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'wire-splice-input-390.png'),fullPage:true});await spliceStep('candidates')}
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'wire-'+mode+'-390.png'),fullPage:true});
   }
  }
  await page.goto(base+'/wire-connector-selector.html#industrial');await page.reload();
  await page.locator('#industrial').waitFor({state:'visible'});
  assert.ok(await page.locator('#industrial').isVisible(),'Existing industrial deep link remains available.');
  assert.ok(!await page.locator('#splice').isVisible());
  assert.ok(traffic.every(r=>r.method==='GET'&&new URL(r.url).origin===base),'No external requests or drawing/data submission from fixture');
  assert.deepEqual(errors,[]);
  console.log('PASS: exact catalog parity, visual wire cards, group add/remove and eight-wire cap, all/single candidate views, category and conditions, industrial/mixed search, deep link, all 24 theme/width combinations and local-only traffic.');
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
