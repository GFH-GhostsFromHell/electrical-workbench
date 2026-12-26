const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'../portal/src/main/resources/static');
(async()=>{
 let mutation=0,mode='denied';const seen=[];
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')){
   seen.push([req.method,url.pathname]);if(req.method!=='GET')mutation++;
   res.setHeader('Content-Type','application/json');
   if(mode==='enterprise'&&url.pathname==='/api/enterprise'){res.end(JSON.stringify({ownerUsername:'synthetic-owner',businessName:'Fixture Company',members:[{username:'fixture-worker',displayName:'Fixture Worker',subscriptionTier:'TIER_1',enabled:true,roleLabel:'Apprentice',email:'fixture@example.test'}]}));return}
   res.statusCode=403;res.end('{}');return;
  }
  const file=path.join(root,url.pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file))
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const overflow=async()=>{const info=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,outside:[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,12).map(e=>[e.tagName,e.id,e.className,Math.round(e.getBoundingClientRect().right)])}));assert.ok(info.width<=info.viewport+2,'horizontal page overflow '+page.url()+' '+JSON.stringify(info))};
  await page.goto(url+'/account-management.html?scope=admin');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Access denied'));
  assert.equal(await page.locator('#dashboard').isHidden(),true);assert.equal(await page.locator('#editor').isHidden(),true);
  mode='enterprise';await page.goto(url+'/account-management.html?scope=enterprise');await page.waitForFunction(()=>!document.querySelector('#dashboard').hidden);
  assert.match(await page.locator('#roster').innerText(),/Fixture Worker/);assert.equal(await page.locator('#tier4Edit').evaluate(el=>el.disabled),true,'Enterprise Tier 4 option must be disabled');assert.equal(await page.locator('#passwordField').isHidden(),true);
  await page.locator('#search').fill('no-match');assert.match(await page.locator('#roster').innerText(),/No matching/);await page.locator('#search').fill('');await overflow();
  await page.locator('#newAccount').click();assert.equal(await page.locator('#passwordField').isHidden(),true);assert.equal(await page.locator('#save').innerText(),'Send invitation');assert.equal(await page.locator('#tier').evaluate(el=>[...el.options].find(o=>o.value==='TIER_4').disabled),true);await page.locator('#cancel').click();
  mode='denied';await page.goto(url+'/worker-timesheets.html');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('pilot not enabled'));
  assert.equal(await page.locator('#scan').isDisabled(),true);assert.equal(await page.locator('#save').isDisabled(),true);assert.equal(await page.locator('#clockSection').isHidden(),true);assert.equal(await page.locator('#days tr').count(),7);
  await page.locator('#employer').fill('=fixture');await page.locator('#days tr').first().locator('input').first().fill('8');await page.locator('#rate').fill('40');assert.match(await page.locator('#result').innerText(),/8\.00 h/);await page.locator('#reviewed').check();
  const pending=page.waitForEvent('download');await page.locator('#exportEmployer').click();const csv=fs.readFileSync(await (await pending).path(),'utf8');assert.match(csv,/'=fixture/);assert.doesNotMatch(csv,/rate|notes|earnings/i);await overflow();
  await page.goto(url+'/worker-timesheets.html?member=other');await page.waitForFunction(()=>document.querySelector('#teamRecords').textContent.includes('not enabled'));assert.equal(await page.locator('#verify').isDisabled(),true);
  assert.equal(mutation,0);assert.ok(!seen.some(x=>x[1].includes('/worker-clock')||x[1]==='/api/enterprise/timesheets'));
  await page.goto(url+'/existing-service-capacity.html#meterDemand');await page.locator('#mdExample').click();assert.match(await page.locator('#mdResult').textContent(),/12\.857/);assert.equal(await page.locator('#mdExport').isDisabled(),false);await page.locator('#mdTime').fill('0');assert.equal(await page.locator('#mdExport').isDisabled(),true);assert.match(await page.locator('#mdAnswer').innerText(),/Enter positive values/);assert.doesNotMatch(await page.locator('#mdResult').textContent(),/12\.857/);
  await page.goto(url+'/panel-load-balancing.html');await page.locator('#example').click();assert.match(await page.locator('#result').textContent(),/PANEL SCHEDULE/);assert.ok(await page.locator('#layout .slot').count()>0);await overflow();page.once('dialog',d=>d.accept());await page.locator('#clear').click();assert.equal(await page.locator('#entries .entry').count(),0);
  // Bender calibration answers as you type: its pictures follow each key press, never stay marked out of date, and show no deduct for a refused entry.
  await page.goto(url+'/bender-calibration.html');const pictures=page.locator('.ewb-visual');assert.equal(await pictures.count(),3);assert.equal(await pictures.nth(2).isHidden(),true);
  for(const [id,value] of [['arrowMark','5.875'],['actualStub','12'],['stock','30'],['legA','20'],['legB','12.75'],['actualAngle','88.5']]){await page.locator('#'+id).click();await page.keyboard.type(value)}
  for(const [i,shown] of [[0,/6\.125 in/],[1,/2\.75 in/],[2,/1\.5° under/]]){assert.match(await pictures.nth(i).innerText(),shown);assert.doesNotMatch(await pictures.nth(i).getAttribute('class'),/is-stale|is-waiting/)}
  await overflow();await page.locator('#actualStub').fill('3');assert.match(await page.locator('#deductResult').innerText(),/Check inputs/);assert.match(await pictures.nth(0).getAttribute('class'),/is-waiting/);assert.doesNotMatch(await pictures.nth(0).innerText(),/6\.125/);
  await page.goto(url+'/advanced-calculations.html?tool=ground&focus=electrode');await page.getByRole('button',{name:'Calculate geometry'}).click();const ground=page.locator('.ewb-visual:visible');assert.match(await ground.innerText(),/0\.72 m²/);
  await page.locator('#g_l').fill('4');assert.match(await ground.getAttribute('class'),/is-waiting|is-stale/);
  assert.deepEqual(errors,[]);console.log('Selected workbench browser regression passed: meter, panel, calibration and electrode pictures, role-denied/enterprise UI, manual timesheet and disabled cloud boundaries.');
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
