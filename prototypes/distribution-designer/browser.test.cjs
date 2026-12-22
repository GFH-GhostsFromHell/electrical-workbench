const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const assets = {'/':'index.html','/index.html':'index.html','/style.css':'style.css','/ui.mjs':'ui.mjs','/distribution.mjs':'distribution.mjs'};
const types = {'.html':'text/html','.css':'text/css','.mjs':'text/javascript'};
const server = http.createServer((req,res)=>{
  const file=assets[req.url];
  if(!file){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',types[path.extname(file)]);
  res.end(fs.readFileSync(path.join(__dirname,file)));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,args:['--no-sandbox']});
  try {
    const out=process.env.QA_SCREENSHOT_DIR;
    if(out)fs.mkdirSync(out,{recursive:true});
    for(const width of [320,390,800,1200])for(const colorScheme of ['light','dark']){
      const page=await browser.newPage({viewport:{width,height:900},colorScheme});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
      await page.goto(url);
      await page.locator('#demandSummary').waitFor();
      assert.match(await page.locator('#demandSummary').textContent(),/45 kVA planning target/);
      await page.getByRole('button',{name:'Review distribution'}).click();
      assert.match(await page.locator('#oneLine').textContent(),/45 kVA candidate/);
      assert.match(await page.locator('#checks').textContent(),/43.3 A.*124.9 A/);
      await page.locator('#mode').selectOption('direct');
      assert.equal(await page.locator('#outputLabel').isVisible(),false);
      assert(!/Transformer/.test(await page.locator('#oneLine').textContent()));
      await page.locator('#mode').selectOption('transformer');
      if(out&&width===390)await page.screenshot({path:path.join(out,'distribution-'+colorScheme+'.png'),fullPage:true});
      await page.getByRole('button',{name:'Review panel'}).click();
      assert.match(await page.locator('#panelSummary').textContent(),/Space count unselected/);
      await page.getByRole('button',{name:'Load example circuits'}).click();
      assert.match(await page.locator('#panelDrawing').textContent(),/Lighting.*1P.*15 A/);
      assert.match(await page.locator('#panelDrawing').textContent(),/Equipment.*3P.*25 A/);
      await page.locator('#panelMinimumA').fill('200');
      assert.match(await page.locator('#panelSummary').textContent(),/200 A sample bus candidate/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal scroll');
      if(out&&width===390)await page.screenshot({path:path.join(out,'panel-'+colorScheme+'.png'),fullPage:true});
      await page.getByRole('button',{name:'Demand',exact:true}).click();
      await page.locator('#demandKva').fill('');
      assert.equal(await page.locator('#error').isVisible(),true);
      assert.equal(await page.locator('#demandSummary').textContent(),'');
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('8 responsive/theme scenarios passed');
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
