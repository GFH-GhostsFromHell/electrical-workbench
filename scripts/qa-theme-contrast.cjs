'use strict';
// Audit computed browser text contrast on the actual page theme, not palette tokens.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const root=path.resolve('portal/src/main/resources/static');
const pages=['index.html','support.html','terms.html','downloads.html','testers.html','portal.html','start.html','guided-calculators.html','calculators.html','advanced-calculations.html','bend-calcs.html','bender-calibration.html','motor-starter-selector.html','circuit-sizing.html','motor-starter-selector.html','field-suite.html','one-line.html','troubleshooting-kb.html','account-records.html','account.html','pull-box-calcs.html','cec-reference-status.html','chatgpt.html','industrial-commissioning.html','news.html','power-design.html#bar'];
const mobilePages=['index.html','support.html','portal.html','start.html','circuit-sizing.html','field-suite.html','one-line.html','troubleshooting-kb.html','account-records.html','power-design.html#bar'];
const themes=['daylight','midnight','workshop','contrast'];
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json');
  if(pathname==='/api/profile'){res.end(JSON.stringify({username:'contrast-qa',displayName:'Contrast QA',subscriptionTier:'TIER_1'}));return;}
  res.statusCode=404;res.end('{}');return;
 }
 const file=path.resolve(root,'.'+decodeURIComponent(pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;res.end('Not found');return;}
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream');
 res.end(fs.readFileSync(file));
});
async function inspect(page){
 return page.evaluate(()=>{
  function rgb(s){
   const m=s&&s.match(/^rgba?\(([^)]+)\)/);if(!m)return null;
   const a=m[1].split(',').map(x=>parseFloat(x));
   if(a.length<3||a.some(x=>!Number.isFinite(x)))return null;
   return {r:a[0],g:a[1],b:a[2],a:a.length>3?a[3]:1};
  }
  function background(node){
   for(let p=node;p;p=p.parentElement){
    const style=getComputedStyle(p),bg=rgb(style.backgroundColor);
    if(style.backgroundImage!=='none'&&(!bg||bg.a<.999))return null;
    if(bg&&bg.a>=.999)return bg;
    if(bg&&bg.a>0)return null;
   }
   return rgb(getComputedStyle(document.body).backgroundColor);
  }
  function lum(x){
   const c=[x.r,x.g,x.b].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
   return c[0]*.2126+c[1]*.7152+c[2]*.0722;
  }
  function ratio(a,b){const l=lum(a),r=lum(b);return (Math.max(l,r)+.05)/(Math.min(l,r)+.05);}
  const results=[];
  let checked=0;
  for(const el of document.querySelectorAll('h1,h2,h3,h4,h5,p,small,label,a,button,summary,legend,span,strong,b,em,li,th,td,output,pre')){
   if(el.closest('svg,canvas,#ewb-theme-panel[hidden],script,style,template'))continue;
   if(!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.nodeValue.trim()))continue;
   const s=getComputedStyle(el),rect=el.getBoundingClientRect();
   if(s.visibility!=='visible'||s.display==='none'||parseFloat(s.opacity)<.5||rect.width<1||rect.height<1)continue;
   const fg=rgb(s.color),bg=background(el);
   if(!fg||!bg||fg.a<.999)continue;
   const size=parseFloat(s.fontSize),weight=parseInt(s.fontWeight,10)||400;
   const min=(size>=24||(size>=18.66&&weight>=700))?3:4.5;
   const score=ratio(fg,bg);checked++;
   if(score<min-.02)results.push({txt:Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.nodeValue).join('').trim().slice(0,65),tag:el.tagName,cls:String(el.className||'').slice(0,60),score:Number(score.toFixed(2)),min,fg:s.color,bg:'rgb('+bg.r+','+bg.g+','+bg.b+')'});
  }
  results.sort((a,b)=>a.score-b.score);
  return {checked,count:results.length,worst:results.slice(0,16)};
 });
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const findings=[];let checked=0;
 try{
  const page=await browser.newPage({viewport:{width:1280,height:860}});
  for(const name of pages){
   await page.goto('http://127.0.0.1:'+server.address().port+'/'+name,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForTimeout(90);
   assert.ok(await page.evaluate(()=>Boolean(window.EWBTheme)),'No theme chooser on '+name);
   for(const theme of themes){
    await page.evaluate(t=>window.EWBTheme.set(t),theme);
    const r=await inspect(page);checked+=r.checked;
    if(r.count)findings.push({page:name,theme,checked:r.checked,count:r.count,worst:r.worst});
   }
  }
  await page.setViewportSize({width:390,height:860});
  for(const name of mobilePages){
   await page.goto('http://127.0.0.1:'+server.address().port+'/'+name,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForTimeout(90);
   for(const theme of themes){
    await page.evaluate(t=>window.EWBTheme.set(t),theme);
    const r=await inspect(page);checked+=r.checked;
    if(r.count)findings.push({page:name+' @390px',theme,checked:r.checked,count:r.count,worst:r.worst});
   }
  }
  // Exercise the real result presentation with a known server-response fixture.
  // The engine's numeric verification remains the responsibility of Java tests.
  const fixture={edition:'CEC_2024',calculator:'DRY_TYPE_TRANSFORMER_WORKSHEET',primaryCurrentA:50.04,primary125A:62.55,primaryMaximumCommonOcpdA:70,primaryAlternateCommonOcpdA:60,primaryConductorAmpacityMaxMethodA:70,primaryConductorAmpacityAlternateMethodA:62.55,secondaryCurrentA:62.55,secondaryConductorAmpacityMaxMethodA:87.5,secondaryConductorAmpacityAlternateMethodA:78.18,secondary125A:78.18,secondaryCommonOcpdA:70,ratio:1.25,reference:'CEC 2024 Rules 26-254 and 26-256; Table 13 common sizes.',note:'Verify conductor and raceway data.'};
  let requests=0;
  await page.route('**/api/calculators/transformer-dry-worksheet',async route=>{
   requests++;await route.fulfill({json:fixture});
  });
  await page.setViewportSize({width:1280,height:860});
  await page.goto('http://127.0.0.1:'+server.address().port+'/calculators.html?section=s26&tab=1',{waitUntil:'load'});
  await page.getByRole('button',{name:'Calculate dry transformer',exact:true}).click();
  const raw=page.locator('#o_dt'),panel=page.locator('.ewb-result-panel:has(+ #o_dt)');
  await panel.waitFor({state:'visible'});
  const original=await raw.textContent();
  assert.ok(original.includes('50.04')&&original.includes('87.5')&&original.includes(fixture.note));
  assert.ok((await panel.innerText()).includes('Required conductor ampacity'));
  assert.ok((await panel.innerText()).includes(fixture.reference));
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:860});
   for(const theme of themes){
    await page.evaluate(t=>window.EWBTheme.set(t),theme);
    const d=await page.evaluate(()=>({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    assert.ok(d.scroll<=d.client+2,'Transformer results overflow at '+width+' / '+theme);
    const r=await inspect(page);checked+=r.checked;
    if(r.count)findings.push({page:'transformer-results @'+width+'px',theme,checked:r.checked,count:r.count,worst:r.worst});
   }
  }
  await panel.getByRole('button',{name:'Detailed',exact:true}).click();
  assert.ok((await panel.innerText()).includes('50.04'));
  await panel.getByRole('button',{name:'Raw text',exact:true}).click();
  assert.ok(await raw.isVisible());
  assert.equal(await raw.textContent(),original,'Raw result must stay unchanged across view modes');
  await panel.getByRole('button',{name:'Visual',exact:true}).click();
  await page.locator('#dt_kva').fill('53');
  assert.ok((await panel.innerText()).includes('Inputs changed'));
  assert.equal(requests,1,'View changes and input edits must not trigger extra calculations');
  await page.unroute('**/api/calculators/transformer-dry-worksheet');
  console.log('Transformer result views: browser parity, responsive widths, themes and stale-input notice tested.');

  // Guided calculators are the actual destinations in the task catalog.
  const origin='http://127.0.0.1:'+server.address().port;
  for(const scenario of [
   {tool:'xfmr',id:'o_xfmr',metrics:2,visual:'.ewb-result-diagram'},
   {tool:'ground',id:'o_ground',metrics:2,visual:'.ewb-result-compare'},
   {tool:'service',id:'o_service',metrics:3,visual:'.ewb-result-compare'}
  ]){
   await page.goto(origin+'/guided-calculators.html?tool='+scenario.tool,{waitUntil:'load'});
   if(scenario.tool==='service')await page.locator('#s_occ').selectOption('My own demand factors');
   await page.locator('#'+scenario.tool+' button').filter({hasText:'Calculate & explain'}).click();
   const source=page.locator('#'+scenario.id),view=page.locator('.ewb-result-panel:has(+ #'+scenario.id+')');
   await view.waitFor({state:'visible'});
   assert.ok(await view.locator('.ewb-result-metric').count()>=scenario.metrics,'Guided '+scenario.tool+' visual metrics');
   // The shared equipment picture (worksheet-visuals.js) stands above every guided result and replaces the small transformer symbol.
   const picture=page.locator('.ewb-visual:has(~ #'+scenario.id+')');
   assert.ok(await picture.locator('svg').isVisible(),'Guided '+scenario.tool+' equipment picture');
   assert.ok(!(await picture.getAttribute('class')).match(/is-(waiting|stale)/),'Guided '+scenario.tool+' picture shows the current answer');
   const shown=scenario.tool==='xfmr'?picture.locator('svg'):view.locator(scenario.visual);
   assert.ok(await shown.isVisible(),'Guided '+scenario.tool+' visual diagram or comparison');
   if(scenario.tool==='xfmr'){
    assert.equal(await view.locator('svg.ewb-transformer-schematic').count(),1,'Actual electrical schematic rather than placeholder');
    assert.equal(await view.locator('.ewb-result-table').count(),2,'Separate conductor and protection comparison tables');
    assert.ok(!(await view.locator(scenario.visual).isVisible()),'One transformer drawing, not two');
    const visualText=((await picture.innerText())+' '+(await picture.locator('svg').textContent())+' '+(await view.innerText())).replace(/(\d),(\d{3})/g,'$1$2');
    for(const value of ['72.17 A','208.18 A','90.21 A','260.22 A','90 A','250 A','100 A','300 A','6939 A','75.00 kVA'])assert.ok(visualText.includes(value),'Missing screenshot result '+value);
    assert.equal(await view.locator('.ewb-result-prose').count(),0,'Visual transformer does not repeat the worked text');
    assert.ok(visualText.includes('Verification required'));
   }
   const initial=await source.textContent();
   await view.getByRole('button',{name:'Detailed',exact:true}).click();
   assert.equal(await view.locator(scenario.visual).count(),0,'Detailed mode has no visual chart');
   await view.getByRole('button',{name:'Raw text',exact:true}).click();
   assert.ok(await source.isVisible());
   assert.equal(await source.textContent(),initial);
   await view.getByRole('button',{name:'Visual',exact:true}).click();
   assert.ok(await shown.isVisible());
   for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:860});
    const d=await page.evaluate(()=>({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    assert.ok(d.scroll<=d.client+2,'Guided '+scenario.tool+' overflows at '+width);
    for(const theme of themes){
     await page.evaluate(t=>window.EWBTheme.set(t),theme);
     const buttons=await view.locator('.ewb-result-modes button').evaluateAll(bs=>bs.map(b=>({pressed:b.getAttribute('aria-pressed'),background:getComputedStyle(b).backgroundColor})));
     assert.equal(buttons.filter(b=>b.pressed==='true').length,1);
     assert.notEqual(buttons[0].background,buttons[1].background,'Selected visual mode must look different');
     const r=await inspect(page);checked+=r.checked;
     if(r.count)findings.push({page:scenario.tool+' visual @'+width,theme,checked:r.checked,count:r.count,worst:r.worst});
    }
   }
   await page.locator({xfmr:'#x_kva',ground:'#g_sel',service:'#s_v'}[scenario.tool]).fill('55');
   assert.ok((await picture.innerText()).includes('Inputs changed')&&(await picture.getAttribute('class')).includes('is-waiting'),'An edited input must clear the old answer from the picture');
  }
  console.log('Guided transformer, ground and service: real calculator click, distinct visual modes, source parity and responsive results tested.');
  console.log('Audited '+checked+' text elements across '+pages.length+' pages in four themes + '+mobilePages.length+' small-screen checks');
  if(findings.length)console.error('Contrast failures: '+JSON.stringify(findings,null,2));
  assert.equal(findings.length,0,'Low contrast on '+findings.length+' page/theme pairs');
  console.log('Contrast checks pass.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
