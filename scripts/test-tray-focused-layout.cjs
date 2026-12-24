'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const root=path.resolve('portal/src/main/resources/static'), mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://127.0.0.1').pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;res.end();return;}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/cable-tray-planner.html');
 const visible=async(id,v=true)=>assert.equal(await page.locator('#'+id).isVisible(),v,id);
 await visible('run-geometry');await visible('run-support',false);
 for(const [id,v] of Object.entries({length:'10',span:'3',stock:'3',width:'.3'}))await page.locator('#'+id).fill(v);
 await page.locator('#calculate').click();await visible('run-support');assert.equal(await page.locator('#clearance').evaluate(e=>e===document.activeElement),true);
 for(const [id,v] of Object.entries({first:'.5',last:'.5',clearance:'.075',drop:'1.2'}))await page.locator('#'+id).fill(v);
 await page.locator('#calculate').click();await visible('run-result');assert.match(await page.locator('#run-metrics').innerText(),/4\s*Supports/);
 await page.locator('#run-geometry-btn').press('Enter');await visible('run-geometry');await visible('run-result');
 assert.equal(await page.locator('#length').inputValue(),'10');await page.locator('#length').fill('11');await visible('run-result',false);
 await page.locator('#calculate').click();await visible('run-result');assert.match(await page.locator('#run-metrics').innerText(),/5\s*Supports/);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),true,'Horizontal overflow '+width);}
 await page.setViewportSize({width:390,height:844});fs.mkdirSync('qa-screenshots',{recursive:true});await page.screenshot({path:'qa-screenshots/tray-focused-390.png',fullPage:true});
 await page.locator('#units').selectOption('ft');await visible('run-result',false);assert.equal(await page.locator('#length').inputValue(),'');
 await page.locator('#tab-bends').click();await visible('bends');await page.locator('#tab-guide').click();await visible('guide');
 assert.deepEqual(errors,[]);console.log('Tray focused layout: actual Chromium workflow, 4 viewports, keyboard, stale-result and unchanged quantity fixture passed');
 }finally{if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1});
