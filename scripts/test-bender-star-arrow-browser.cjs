'use strict';
// The STAR / ARROW choice for 90° bends. Expected numbers are worked by hand:
// ARROW = distance − deduct, hook toward the measured end; STAR = distance, no deduct, hook away from it.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
let chromium;try{({chromium}=require('playwright-core'));}catch{({chromium}=require('playwright'));}
const root=path.join(__dirname,'../portal/src/main/resources/static'),shots=process.env.SHOT_DIR;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const server=http.createServer((q,s)=>{
 const f=path.join(root,path.normalize(new URL(q.url,'http://x').pathname));
 if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile()){s.writeHead(404);return s.end();}
 s.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});s.end(fs.readFileSync(f));
});
const STAR='STAR · no deduct',ARROW='ARROW · subtract deduct';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const errors=[];
 try{
  for(const width of [320,390,1280]){
   const page=await browser.newPage({viewport:{width,height:844}});
   page.on('pageerror',e=>errors.push(e.message));
   const text=id=>page.locator('#'+id).evaluate(e=>e.textContent);
   const has=async(id,...parts)=>{const t=await text(id);for(const p of parts)assert.ok(t.includes(p),width+'px #'+id+' lacks "'+p+'": '+t.slice(0,500));};
   const lacks=async(id,part)=>assert.ok(!(await text(id)).includes(part),width+'px #'+id+' still has "'+part+'"');
   const open=async tool=>{await page.goto(base+'/bend-calcs.html');await page.evaluate(t=>{setShoeMethod('klein');openTool(t);},tool);};
   const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'-'+width+'.png'),fullPage:true});};

   // 90° stub: 10 in stub, 5 in deduct.
   await open('stub');
   await has('results','Arrow mark A','5″');
   assert.ok(await page.locator('#take').isVisible());assert.ok(!await page.locator('#star').isVisible());
   await has('marks','Align: ARROW','← BENDER HOOK TOWARD START END');
   await page.locator('#ninetyMark').selectOption(STAR);
   assert.ok(await page.locator('#ninetyMark').isVisible());
   assert.ok(!await page.locator('#take').isVisible(),'STAR must not ask for a deduct');
   await has('results','Star mark A','10″','Not used');
   await has('marks','Align: STAR','BENDER HOOK TOWARD OTHER END →','AWAY from the tape-zero end');
   await lacks('marks','Align: ARROW');
   await has('stepList','full finished height, 10″','STAR on A','AWAY from START END');
   await has('formula','= 10');
   await page.locator('#star').fill('-1/8');
   await has('results','9 7/8″');
   await page.locator('#star').fill('0');
   // Units keep the choice; 10 in is 254 mm.
   await page.evaluate(()=>changeUnit('mm'));
   assert.equal(await page.locator('#ninetyMark').inputValue(),STAR);
   await has('results','254 mm');
   await page.evaluate(()=>changeUnit('in'));
   await has('results','Star mark A','10″');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflows');
   await shot('stub-star');
   await page.evaluate(()=>selectFieldPage('marks'));await shot('stub-star-marks');
   // The step text sits on a dark card in every theme.
   for(const theme of ['daylight','midnight','workshop','contrast']){
    const c=await page.evaluate(t=>{document.documentElement.dataset.ewbTheme=t;return getComputedStyle(document.getElementById('fieldFocusText')).color;},theme);
    assert.equal(c,'rgb(239, 249, 255)',theme+' step text');
   }
   // The saved deduct is not silently applied to a STAR mark.
   await page.evaluate(()=>{localStorage.setItem('ew.benderCalibration.active.v1',JSON.stringify({name:'T',size:'1/2',material:'EMT',units:'in',deduct:4.5,gain:2}));applySavedCalibration();});
   await has('calibrationNotice','do not use the deduct');await has('results','10″');
   await page.evaluate(n=>{document.getElementById('ninetyMark').value=n;recalc();applySavedCalibration();},ARROW);
   await has('results','Arrow mark A','5 1/2″');
   // A different shoe never gets Klein hook directions.
   await page.evaluate(n=>{document.getElementById('ninetyMark').value=n;setShoeMethod('other');},STAR);
   await has('marks','USE MANUFACTURER SHOE PROCEDURE');await lacks('marks','BENDER HOOK TOWARD');await lacks('stepList','AWAY from START END');

   // Kicked 90°: 10 in stub, 5 in deduct.
   await open('kick90');
   await has('results','90 arrow mark','5″');
   await page.locator('#ninetyMark').selectOption(STAR);
   await has('results','90 star mark','10″');await has('stepList','No deduct is needed','AWAY from that short end');

   // Back-to-back: 10 in stub, 5 in deduct, 18 in between backs.
   await open('back2back');
   await has('results','First arrow mark','5″','Second star mark','18″');
   await has('marks','STAR · SECOND 90°','BENDER HOOK TOWARD FREE END →');
   await page.locator('#secondMark').selectOption(ARROW);
   await has('results','Second arrow mark','13″');
   await has('marks','ARROW · SECOND 90°','← BENDER HOOK TOWARD FIRST BEND','13″');
   await has('stepList','measure 13″','toward the FIRST BEND','keep clear');
   assert.ok(!await page.locator('#star').isVisible());
   await shot('back-arrow');
   await page.locator('#ninetyMark').selectOption(STAR);
   await has('results','First star mark','10″');
   await page.locator('#secondMark').selectOption(STAR);
   assert.ok(!await page.locator('#take').isVisible());
   await has('results','First star mark','10″','Second star mark','18″');
   // Too short for an arrow mark: no number is issued.
   await page.locator('#secondMark').selectOption(ARROW);await page.locator('#backdist').fill('4');
   await has('results','CALCULATION NOT POSSIBLE','longer than the shoe deduct');assert.equal(await text('marks'),'');
   await page.locator('#backdist').fill('130');
   await has('results','CALCULATION NOT POSSIBLE');
   // Other bends are untouched by the choice.
   await open('offsetNear');assert.equal(await page.locator('#ninetyMark').count(),0);await has('marks','Align: ARROW');
   await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Star / arrow choice passed at 320, 390 and 1280 px: stub, kicked 90, back-to-back, units, calibration, other shoes, limits.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
