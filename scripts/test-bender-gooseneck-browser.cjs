'use strict';
// Gooseneck / shepherd's hook. Expected numbers are worked by hand from an 8 in drop, 12 in width, 60 in riser and 5 in deduct:
// first ARROW 8 - 5 = 3; second STAR 12, ARROW 12 - 5 = 7; pipe 8 + 12 + 60 = 80, less two 2 in gains = 76; open end 60 - 8 = 52 up.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
let chromium;try{({chromium}=require('playwright-core'));}catch{({chromium}=require('playwright'));}
const root=path.join(__dirname,'../portal/src/main/resources/static'),shots=process.env.SHOT_DIR,types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const server=http.createServer((q,s)=>{const f=path.join(root,path.basename(new URL(q.url,'http://x').pathname));if(!fs.existsSync(f)||!fs.statSync(f).isFile()){s.writeHead(404);return s.end();}s.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});s.end(fs.readFileSync(f));});
const STAR='STAR · no deduct',ARROW='ARROW · subtract deduct';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']}),errors=[];
 try{
  for(const width of [320,390,1280]){
   const page=await browser.newPage({viewport:{width,height:844}});page.on('pageerror',e=>errors.push(e.message));
   const text=id=>page.locator('#'+id).evaluate(e=>e.textContent);
   const has=async(id,...parts)=>{const t=await text(id);for(const p of parts)assert.ok(t.includes(p),width+'px #'+id+' lacks "'+p+'": '+t.slice(0,600));};
   const lacks=async(id,p)=>assert.ok(!(await text(id)).includes(p),width+'px #'+id+' still has "'+p+'"');
   const set=(id,value)=>page.evaluate(([i,x])=>{document.getElementById(i).value=x;recalc();},[id,value]);
   const refused=async why=>{await has('results','CALCULATION NOT POSSIBLE',why);assert.equal(await text('marks'),'',why);assert.equal(await text('stepList'),'',why);};
   const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'-'+width+'.png'),fullPage:true});};
   const fits=async at=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px '+at+' overflows');
   await page.goto('http://127.0.0.1:'+server.address().port+'/bend-calcs.html');await fits('list');
   await page.locator('#menu .bendbtn',{hasText:'Gooseneck'}).click();
   await page.evaluate(()=>setShoeMethod('klein'));
   await has('results','First arrow mark3″','Second star mark · from back of first 9012″','trim after80″','above riser base52″');await lacks('results','too narrow');
   await has('quickMarks','Bend A, then B.','2nd · 12″ from the back of bend A','Hook toward free end →');
   await has('flowMarks','A 3″','then B 12″');await has('marks','measured from the back of that bend');await lacks('marks','before you bend');
   await has('marks','Align: ARROW','← BENDER HOOK TOWARD START END','STAR · SECOND 90°','BENDER HOOK TOWARD FREE END →');
   await has('stepList','pencil line A at 3″','Measure 12″ from the BACK','SAME way','Do not roll the pipe','open end faces down');
   await fits('measure');await shot('hook-measure');
   await set('hookGain','2');await has('results','measured gain76″');
   await page.evaluate(()=>changeUnit('mm'));await has('results','76.2 mm','304.8 mm','1930.4 mm');
   await page.evaluate(()=>changeUnit('in'));await has('results','mark3″','76″');
   await set('hookGain','6');await refused('Two gains');await set('hookGain','');
   await set('secondMark',ARROW);await has('results','Second arrow mark · from back of first 907″');await has('marks','← BENDER HOOK TOWARD FIRST BEND');await has('stepList','keep clear');
   await set('backdist','9');await has('results','too narrow','4″');
   await set('singleShoeGap','10');await refused('BENDS TOO CLOSE');await set('singleShoeGap','8');await has('results','4″');await lacks('results','too narrow');
   await set('backdist','12');await set('secondMark',STAR);await set('ninetyMark',STAR);await has('results','First star mark8″');
   assert.ok(!await page.locator('#take').isVisible(),'two STAR marks need no deduct');
   await set('ninetyMark',ARROW);await set('stub','5');await refused('longer than the shoe deduct');await set('stub','8');
   await set('take','');await refused('Enter the deduct');await set('take','5');
   await set('backdist','');await refused('positive hook width');await set('backdist','115');await refused('leave no riser');await set('backdist','12');
   await set('riser','');await has('results','3″');await lacks('results','trim after');
   await set('riser','-4');await refused('positive riser');
   await set('riser','110');await has('results','130″','couple the riser');
   await set('riser','6');await has('results','Not above it');await set('riser','60');
   await page.evaluate(()=>setBendView('3d'));
   const model=await page.evaluate(()=>BendView3D.single('gooseneck',30,'in',v).paths[0].points);
   assert.deepEqual(model.map(p=>p.p),[[0,0,-8],[0,0,0],[12,0,0],[12,0,-60]]);assert.equal(model[0].label,'OPEN END');assert.ok(await page.locator('#bend3dCanvas').isVisible());await shot('hook-3d');
   await page.evaluate(()=>setBendView('2d'));
   await page.evaluate(()=>{localStorage.setItem('ew.benderCalibration.active.v1',JSON.stringify({name:'T',size:'1/2',material:'EMT',units:'in',deduct:4.5,gain:2.5}));applySavedCalibration();});
   await has('results','3 1/2″','measured gain75″');
   await page.evaluate(()=>setShoeMethod('other'));await has('marks','USE MANUFACTURER SHOE PROCEDURE');await lacks('marks','BENDER HOOK TOWARD');await lacks('stepList','HOOK faces');
   await page.evaluate(()=>setShoeMethod('klein'));
   if(width<760){await page.evaluate(()=>selectFieldPage('marks'));await fits('marks');await shot('hook-marks');await page.evaluate(()=>selectFieldPage('bend'));await fits('bend');await shot('hook-bend');}
   await page.close();
  }
  assert.deepEqual(errors,[]);console.log('Gooseneck passed at 320, 390 and 1280 px: marks, units, gain, limits, 3D, calibration, other shoes.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
