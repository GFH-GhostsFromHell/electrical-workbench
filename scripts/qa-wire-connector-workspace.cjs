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
  const workspace=id=>page.locator('[data-workspace="'+id+'"]').click();
  const clickGauge=g=>page.getByRole('button',{name:'Add '+g+' AWG wire',exact:true}).click();
  const ids=()=>page.locator('#results .connector').evaluateAll(a=>a.map(o=>o.dataset.model).sort());
  const category=id=>page.locator('#category [data-category="'+id+'"]').click();
  const visibleCards=()=>page.locator('#results .connector:visible');
  const expected=(wires,opts={})=>api.select(wires,{material:'cu',environment:'dry',voltage:600,current:null,...opts}).map(p=>p.id).sort();
  const sample=[{gauge:10,type:'solid'},{gauge:12,type:'solid'}];
  await page.goto(base+'/wire-connector-selector.html');
  assert.ok(await page.locator('#splice').isVisible());assert.ok(!await page.locator('#industrial').isVisible());assert.ok(!await page.locator('#guide').isVisible());
  assert.ok(!await page.locator('#mixed').isVisible());assert.ok(await page.locator('#reset').isDisabled());
  assert.match(await page.locator('.preview-warning').textContent(),/not for field installation decisions/);
  assert.match(await page.locator('#conditionSummary').textContent(),/Copper.*Dry ordinary.*600 V.*Current not assessed/);
  await clickGauge(10);await clickGauge(12);
  assert.equal(await page.locator('#wires .wire-chip svg').count(),2);
  assert.match(await page.locator('#count').textContent(),/2 of 8/);
  assert.deepEqual(await ids(),expected(sample));
  assert.match(await page.locator('#openCandidates').textContent(),new RegExp('View '+(await ids()).length+' connectors'));
  await page.locator('#openCandidates').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'candidatePanel');
  const panelTop=await page.locator('#candidatePanel').evaluate(e=>e.getBoundingClientRect().top);assert.ok(panelTop>-2&&panelTop<120,'Results come into view, '+panelTop);
  assert.match(await page.locator('#candidateContext').textContent(),/10 AWG solid, 12 AWG solid/);
  // One of each type first, then everything.
  const kinds=new Set(api.select(sample,{material:'cu',environment:'dry',voltage:600}).map(p=>p.category)).size;
  assert.equal(await visibleCards().count(),kinds);
  await visibleCards().first().locator('summary').click();assert.ok(await visibleCards().first().getByRole('link',{name:'Manufacturer product and instructions'}).isVisible());
  assert.match(await page.locator('#summary').textContent(),/not ranked or approved/);
  const secondName=await visibleCards().nth(1).locator('h3').textContent();await visibleCards().nth(1).locator('button.pic').click();
  assert.match(await page.locator('#stageNote').textContent(),new RegExp(secondName.slice(0,12)));assert.equal(await page.locator('#results button.pic[aria-pressed="true"]').count(),1);
  await page.locator('#allCandidates').click();assert.equal(await visibleCards().count(),(await ids()).length);
  await page.locator('#allCandidates').click();assert.equal(await visibleCards().count(),kinds);
  await category('lever');assert.deepEqual(await ids(),expected(sample,{category:'lever'}));
  await category('all');
  await workspace('industrial');assert.ok(!await page.locator('#splice').isVisible());assert.ok(await page.locator('#industrial').isVisible());
  await page.locator('#ikind').selectOption('ring');await page.locator('#igauge').selectOption('12');await page.locator('#istud').selectOption('#4');
  assert.match(await page.locator('#iresults').textContent(),/C485/);assert.match(await page.locator('#iresults').textContent(),/Reference only/);
  await workspace('mixed');assert.ok(await page.locator('#mixed').isVisible());assert.ok(!await page.locator('#industrial').isVisible());
  assert.match(await page.locator('#mresults').textContent(),/AlumiConn/);assert.match(await page.locator('#mresults').textContent(),/port 1: 10 in-lb/);
  await page.locator('#menv').selectOption('wet');assert.match(await page.locator('#mresults').textContent(),/No documented candidate/);
  await page.locator('#menv').selectOption('dry');
  await workspace('splice');assert.equal(await page.locator('#wires .wire-chip').count(),2);
  assert.deepEqual(await ids(),expected(sample),'Mode navigation preserves wires and filter state.');
  await page.locator('#conditions > summary').click();
  await page.locator('#material').selectOption('al');assert.equal(await ids().then(a=>a.length),0);
  assert.match(await page.locator('#conditionSummary').textContent(),/Aluminum/);
  await page.locator('#material').selectOption('cu');await page.locator('#conditions > summary').click();
  assert.deepEqual(await ids(),expected(sample));
  await page.locator('#types [data-type="stranded"]').click();await clickGauge(14);
  assert.match(await page.locator('#wires .wire-chip').last().textContent(),/#14.*Stranded/);
  assert.deepEqual(await ids(),expected([...sample,{gauge:14,type:'stranded'}]));
  await page.getByRole('button',{name:'Remove wire 3, 14 AWG stranded',exact:true}).click();
  assert.deepEqual(await ids(),expected(sample));
  for(let i=0;i<6;i++)await clickGauge(12);
  assert.equal(await page.locator('#wires .wire-chip').count(),8);
  assert.ok(await page.getByRole('button',{name:'Add 12 AWG wire',exact:true}).isDisabled());
  await page.locator('#wires .wire-chip').last().click();assert.ok(await page.getByRole('button',{name:'Add 12 AWG wire',exact:true}).isEnabled());
  await page.locator('#reset').click();assert.equal(await page.locator('#wires .wire-chip').count(),0);assert.ok(await page.locator('#category').isHidden());assert.equal((await ids()).length,0);
  await page.locator('#types [data-type="solid"]').click();await clickGauge(10);await clickGauge(12);
  // Package labels: exact, between, and outside the printed limits.
  const quick=n=>page.locator('#quick button',{hasText:new RegExp('^'+n+'$')}).click(),badge=async id=>{const c=page.locator('#results [data-model="'+id+'"] .badge');return await c.count()?c.textContent():null};
  await quick('3 #14');assert.equal(await page.locator('#wires .wire-chip').count(),3);assert.match(await badge('C3'),/Listed/);assert.match(await badge('C4'),/Within label range/);
  await quick('2 #14');assert.match(await badge('C3'),/Within label range/);assert.match(await badge('WT52'),/Listed/);
  await quick('2 #12');assert.equal(await badge('C3'),null);assert.match(await badge('WT51'),/Within label range/);
  assert.match(await page.locator('#results [data-model="WT51"]').textContent(),/3\/8 in/);
  await workspace('guide');assert.equal(await page.locator('#chart .row').count(),7);assert.equal(await page.locator('#chart .you').count(),7);assert.match(await page.locator('#chart').textContent(),/Min 3 #12Max 2 #6Strip 5\/8 in/);
  assert.equal(await page.locator('#twistSteps li').count(),4);assert.equal(await page.locator('#pushSteps li').count(),4);
  await workspace('splice');await page.locator('#types [data-type="unknown"]').click();await quick('2 #14');assert.equal((await ids()).length,0);assert.match(await page.locator('#results').textContent(),/Set the wire type first/);
  await page.locator('#types [data-type="solid"]').click();await page.locator('#reset').click();await clickGauge(10);await clickGauge(12);
  for(const theme of ['daylight','midnight','workshop','contrast']){
   await page.evaluate(t=>window.EWBTheme.set(t),theme);
   for(const width of [320,360,390,430,768,1280]){
    await page.setViewportSize({width,height:width>=768?900:844});
    for(const mode of ['splice','guide','industrial','mixed']){
     await workspace(mode);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow '+theme+' '+width+' '+mode);
     assert.equal(await page.locator('.workspace:visible').count(),1);
     assert.equal(await page.locator('.workspace-tabs [aria-pressed="true"]').count(),1);
     if(mode==='splice'){
      assert.ok(await page.locator('#wireEditor').isVisible());assert.ok(await page.locator('#candidatePanel').isVisible());
      const small=await page.locator('#splice button:visible,#splice summary:visible').evaluateAll(a=>a.map(b=>b.getBoundingClientRect()).filter(r=>r.height<43.5||r.width<40).length);assert.equal(small,0,'Touch targets '+width);
      const [left,right]=await page.evaluate(()=>['wireEditor','candidatePanel'].map(i=>document.getElementById(i).getBoundingClientRect().left));assert.equal(right>left+100,width>=900,'Wires and results side by side only on wide screens');
      const colors=await page.locator('.wire-chip').first().evaluate(b=>[getComputedStyle(b).color,getComputedStyle(b.querySelector('strong')).color,getComputedStyle(b.querySelector('small')).color]);
      assert.equal(colors[0],colors[1],'Wire gauge inherits button foreground');assert.equal(colors[0],colors[2],'Wire type inherits button foreground');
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
   for(const mode of ['splice','guide','industrial','mixed']){
    await workspace(mode);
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
  console.log('PASS: exact catalog parity, visual wire cards, group add/remove and eight-wire cap, one-of-each/all views, package label matches, guide, category and conditions, industrial/mixed search, deep link, all 24 theme/width combinations and local-only traffic.');
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
