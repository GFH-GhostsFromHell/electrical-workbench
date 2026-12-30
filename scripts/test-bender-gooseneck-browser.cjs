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
   assert.deepEqual(model.map(p=>p.p),[[0,0,-8],[0,0,0],[12,0,0],[12,0,-15]]);assert.equal(model[0].label,'OPEN END');assert.deepEqual([model[1].label,model[2].label],['A','B']);
   const three=await page.evaluate(()=>{const at=(riser)=>BendView3D.single('gooseneck',30,'in',id=>id==='riser'?riser:v(id));const cut=at(60),full=at(16);return {pieces:[cut.paths.length,full.paths.length],end:full.paths[0].points[3].p[2],radius:cut.paths[0].radius,says:[cut.status.includes('riser is shortened'),full.status.includes('riser is shortened')]};});
   assert.deepEqual(three,{pieces:[2,1],end:-16,radius:4.5,says:[true,false]},'only a long riser is cut short, and the 90s are curved');assert.ok(await page.locator('#bend3dCanvas').isVisible());await shot('hook-3d');
   await page.evaluate(()=>setBendView('2d'));
   await page.evaluate(()=>{localStorage.setItem('ew.benderCalibration.active.v1',JSON.stringify({name:'T',size:'1/2',material:'EMT',units:'in',deduct:4.5,gain:2.5}));applySavedCalibration();});
   await has('results','3 1/2″','measured gain75″');
   await page.evaluate(()=>setShoeMethod('other'));await has('marks','USE MANUFACTURER SHOE PROCEDURE');await lacks('marks','BENDER HOOK TOWARD');await lacks('stepList','HOOK faces');
   await page.evaluate(()=>setShoeMethod('klein'));
   // The 2D hook follows the entered sizes: at one scale, width and drop keep their real proportion.
   for(const [drop,wide] of [[8,12],[20,12],[7,40],[30,9]]){
    await set('stub',String(drop));await set('backdist',String(wide));
    const size=await page.evaluate(()=>{const lines=[...document.querySelectorAll('#diagram g[stroke-width="2.5"] path')].map(p=>p.getAttribute('d')),n=d=>d.match(/-?[\d.]+/g).map(Number),d=n(lines[0]),w=n(lines[1]),paths=document.querySelector('#diagram svg').innerHTML;return {ratio:(d[2]-d[1])/(w[2]-w[0]),arcs:(document.querySelector('#diagram svg>path').getAttribute('d').match(/A/g)||[]).length,bad:/NaN|Infinity/.test(paths),outside:[...document.querySelectorAll('#diagram text')].some(t=>{const b=t.getBBox();return b.x<0||b.x+b.width>700||b.y<0||b.y+b.height>360;})};});
    assert.ok(Math.abs(size.ratio-drop/wide)<.01,width+'px '+drop+' x '+wide+' is not to scale: '+size.ratio);assert.equal(size.arcs,2);assert.ok(!size.bad&&!size.outside,width+'px '+drop+' x '+wide+' label leaves the drawing');
   }
   await set('stub','8');await set('backdist','12');
   // Every step has its own picture, and its words stay dark on the light picture in each theme.
   for(const [first,second,lay,swing] of [[ARROW,STAR,'Keep the long leg flat','Long leg'],[STAR,ARROW,'Lay the long leg flat','Short leg swings up']]){
    await set('ninetyMark',first);await set('secondMark',second);await has('stepList',lay);
    const walk=await page.evaluate(()=>{fieldFocusMode=true;fieldFocusIndex=0;const seen=[];for(let i=0;i<6;i++){fieldFocusIndex=i;fieldFocusUpdate();const box=document.getElementById('fieldFocusVisual');seen.push({pictures:box.querySelectorAll('.step-picture svg').length,strips:box.querySelectorAll('.second-strip').length,words:box.textContent,ink:[...document.documentElement.dataset.ewbTheme?['']:['daylight','midnight','workshop','contrast']].map(t=>{const was=document.documentElement.dataset.ewbTheme;if(t)document.documentElement.dataset.ewbTheme=t;const el=box.querySelector('.step-picture .pipe-note,.step-picture .pipe-size'),c=el?getComputedStyle(el).fill:'rgb(20, 38, 61)';if(t){if(was)document.documentElement.dataset.ewbTheme=was;else delete document.documentElement.dataset.ewbTheme;}return c;})});}fieldFocusIndex=0;fieldFocusUpdate();return seen;});
    walk.forEach((s,i)=>{assert.equal(s.pictures,1,'step '+(i+1)+' picture');assert.ok(s.strips<=1);s.ink.forEach(c=>assert.equal(c,'rgb(20, 38, 61)','step '+(i+1)+' words are unreadable'));});
    assert.ok(walk[4].words.includes(swing));assert.ok(!walk[3].words.includes('Align:'),'marking B must not show the setup for bend A');
   }
   await set('ninetyMark',ARROW);await set('secondMark',STAR);
   if(width<760){await page.evaluate(()=>selectFieldPage('marks'));await fits('marks');await shot('hook-marks');await page.evaluate(()=>selectFieldPage('bend'));await fits('bend');await shot('hook-bend');}
   await page.close();
  }
  assert.deepEqual(errors,[]);console.log('Gooseneck passed at 320, 390 and 1280 px: marks, units, gain, limits, 3D, calibration, other shoes.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
