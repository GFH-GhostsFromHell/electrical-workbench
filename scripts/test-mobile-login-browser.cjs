const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../portal/src/main/resources/static');
const screenshots = process.argv[2];
if (screenshots) fs.mkdirSync(screenshots, {recursive:true});
// The account links are added by the server, so the page checked here is the page served.
const controller=fs.readFileSync(path.resolve(root,'../../java/com/example/remoteportal/web/LoginPageController.java'),'utf8');
const links=controller.match(/ACCOUNT_LINKS = """\n([\s\S]*?)"""/)[1];
let sky='snow';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
 if(u.pathname==='/api/public/client-health'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({apiVersion:1}));}
 if(u.pathname==='/api/public/auth-options'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({google:u.searchParams.get('google')!=='false'}));}
 if(u.pathname==='/api/public/weather'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({place:'Toronto',sky,words:sky&&'Light Freezing Rain Shower and Fog Patches',celsius:-5,night:false}));}
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(fs.readFileSync(file,'utf8').replace('</form>','</form>\n'+links));}
 if(fs.existsSync(file)&&fs.statSync(file).isFile()){res.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');return fs.createReadStream(file).pipe(res);}
 res.statusCode=404;res.end();
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  let count=0;
  for(const theme of ['daylight','midnight','workshop','contrast'])for(const [width,height] of [[320,640],[360,800],[390,844],[430,932],[768,1024],[1280,800],[844,390]]){
   const page=await browser.newPage({viewport:{width,height}});
   await page.addInitScript(theme=>localStorage.setItem('ewb.theme.v1',theme),theme);
   await page.goto(origin); await page.locator('#googleButton').waitFor({state:'visible'});
   const v=await page.evaluate(()=>({
    w:innerWidth,sw:document.documentElement.scrollWidth,h:innerHeight,sh:document.documentElement.scrollHeight,
    bg:getComputedStyle(document.body).backgroundColor,
    logo:document.querySelector('.brand-logo').getBoundingClientRect().width,
    banner:document.querySelectorAll('.brandwords').length,
    shell:getComputedStyle(document.querySelector('.shell')).backgroundColor,
    card:getComputedStyle(document.querySelector('.login')).backgroundColor,
    scene:getComputedStyle(document.body).backgroundImage,hero:getComputedStyle(document.querySelector('.hero')).backgroundColor,
    border:(s=>s.borderTopWidth+' '+s.borderTopColor)(getComputedStyle(document.querySelector('.login'))),
    links:[...document.querySelectorAll('.account-links a')].map(a=>[a.innerText.trim(),a.getBoundingClientRect().height]),
    form:!!document.querySelector('form[action="/login"]'),
    button:document.querySelector('.button').getBoundingClientRect().toJSON(),
    theme:document.documentElement.dataset.ewbTheme,
    compact:document.querySelector('#appDownloadsCompact').getClientRects().length>0,
    full:document.querySelector('#getApps').getClientRects().length>0,
   }));
   assert.equal(v.theme,theme);
   assert.equal(v.form,true);assert.ok(v.sw<=width+1,JSON.stringify(v));
   assert.equal(v.compact,width<=820,JSON.stringify(v));assert.equal(v.full,width>820,JSON.stringify(v));
   if(width<=600&&height>=800)assert.ok(v.sh<=height+1,JSON.stringify(v));
   // Sign-in follows the theme at every width: page, card, accent border and picture. High contrast has no picture.
   const look={daylight:['242, 246, 251','255, 255, 255','20, 90, 127'],midnight:['10, 22, 37','24, 44, 64','134, 200, 228'],workshop:['248, 240, 230','255, 250, 242','121, 65, 28'],contrast:['0, 0, 0','8, 8, 8','255, 225, 92']}[theme];
   assert.equal(v.logo,48);assert.equal(v.banner,0);assert.equal(v.shell,'rgba(0, 0, 0, 0)');assert.equal(v.hero,'rgba(0, 0, 0, 0)');
   assert.equal(v.bg,'rgb('+look[0]+')');assert.equal(v.card,'rgb('+look[1]+')');assert.equal(v.border,'2px rgb('+look[2]+')');
   assert.ok(theme==='contrast'?v.scene==='none':v.scene.includes('/sign-in-scene'+(theme==='daylight'?'':'-'+theme)+'.webp'),v.scene);
   assert.deepEqual(v.links.map(x=>x[0]),['Create account','Verify email','Reset password','Find username']);assert.ok(v.links.every(x=>x[1]>=44),JSON.stringify(v));
   if(width<=600||width>820)assert.ok(v.button.bottom<=Math.max(height,600),JSON.stringify(v));
   if(width>=1280)assert.ok(v.sh<=height+1,JSON.stringify(v));
   if(screenshots&&theme==='daylight'&&[320,390,768,1280].includes(width))await page.screenshot({path:path.join(screenshots,'login-'+width+'.png'),fullPage:true});
   console.log(theme,width,height,'height',v.sh,'sign-in bottom',Math.round(v.button.bottom));
   count++;await page.close();
  }
  // Each kind of weather changes the picture, never covers the form, and an unknown one leaves the picture alone.
  const seen=new Set();
  for(const [kind,night] of [['clear',false],['clear',true],['cloudy',false],['fog',false],['rain',false],['snow',false],[null,false]])for(const theme of ['daylight','midnight','workshop'])for(const [width,height] of [[390,844],[1280,800]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});await page.addInitScript(t=>localStorage.setItem('ewb.theme.v1',t),theme);
   await page.route('**/api/public/weather',r=>r.fulfill({json:{place:'Toronto',sky:kind,words:kind&&'Words '+kind,celsius:kind?-5:null,night}}));
   await page.goto(origin,{waitUntil:'networkidle'});
   const v=await page.evaluate(()=>{const c=document.getElementById('sky'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let ink=0;for(let i=3;i<d.length;i+=4)ink+=d[i];
    const b=document.querySelector('.button').getBoundingClientRect();return {ink,hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2).className,line:document.getElementById('weather').textContent,shown:!document.getElementById('weather').hidden,sky:document.documentElement.dataset.sky||null};});
   assert.equal(v.hit,'button',kind+' covers the form');assert.equal(v.sky,kind);assert.equal(v.shown,!!kind);
   if(kind)assert.equal(v.line,'Toronto: Words '+kind+', −5 °C · Environment Canada');
   if(!kind||night&&theme!=='midnight')assert.equal(v.ink,0);else{assert.ok(v.ink>0,kind);seen.add([theme,night,width,v.ink].join(':'));}
   if(screenshots&&!night&&kind)await page.screenshot({path:path.join(screenshots,'sky-'+kind+'-'+theme+'-'+width+'.png')});
   await page.close();
  }
  assert.equal(seen.size,32,'five different skies in three themes at two sizes, and the moon at night');
  {const page=await browser.newPage({viewport:{width:1280,height:800}});await page.goto(origin,{waitUntil:'networkidle'});
   const shot=()=>page.evaluate(()=>document.getElementById('sky').toDataURL()),a=await shot();await page.waitForTimeout(400);assert.notEqual(a,await shot(),'snow falls');await page.close();}
  {const page=await browser.newPage({viewport:{width:390,height:844}});await page.route('**/api/public/weather',r=>r.abort());await page.goto(origin,{waitUntil:'networkidle'});assert.ok(await page.locator('#weather').isHidden());assert.ok(await page.locator('button[type=submit]').isVisible());await page.close();}
  for (const theme of ['daylight','midnight','workshop','contrast']) {
   const page=await browser.newPage({viewport:{width:320,height:640}});
   await page.addInitScript(theme=>localStorage.setItem('ewb.theme.v1',theme),theme);
   await page.goto(origin+'/?error&googleError');
   assert.ok(await page.locator('#error').isVisible());assert.ok(await page.locator('#googleError').isVisible());
   for (const id of ['#error','#googleError']) {
    const ratio=await page.locator(id).evaluate(el=>{
     const lum=color=>color.match(/\d+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
     const style=getComputedStyle(el),a=lum(style.color),b=lum(style.backgroundColor);
     return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    });
    assert.ok(ratio>=4.5,`Error text contrast: ${theme} ${id} ${ratio}`);
   }
   assert.ok(await page.locator('button[type=submit]').isVisible());await page.close();
  }
  // The Theme button on the page itself changes the card and the picture, and the choice is kept.
  {
   const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto(origin);await page.click('#ewb-theme-button');const seen=new Set();
   for(const theme of ['midnight','workshop','contrast','daylight','midnight']){
    await page.check('input[name="ewb-appearance"][value="'+theme+'"]');
    seen.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundImage+getComputedStyle(document.querySelector('.login')).backgroundColor));
   }
   assert.equal(seen.size,4);await page.reload();assert.equal(await page.evaluate(()=>document.documentElement.dataset.ewbTheme),'midnight');await page.close();
  }
  // On a 390px phone, normal browser users can reach the actual store/download
  // destinations. Packaged Android/iPhone pages never expose them.
  // Google is named only where the server offers it.
  for(const google of [true,false]){
   const page=await browser.newPage({viewport:{width:390,height:844}});
   await page.route('**/api/public/auth-options',r=>r.fulfill({json:{password:true,google}}));
   await page.goto(origin,{waitUntil:'networkidle'});
   assert.equal(await page.locator('#googleButton').isVisible(),google);
   assert.equal((await page.locator('.login>.muted').first().innerText()).trim(),'Use your Electrical Workbench account'+(google?' or Google.':'.'));await page.close();
  }
  const publicPage=await browser.newPage({viewport:{width:390,height:844}});
  await publicPage.goto(origin);await publicPage.locator('#appDownloadsCompact a').click();
  assert.ok(await publicPage.locator('a[href="/api/public/releases/windows/download"]').isVisible());
  assert.ok(await publicPage.locator('a[href^="https://play.google.com/store/apps/details?id="]').isVisible());
  assert.ok(await publicPage.locator('#iphoneApp').isVisible());
  // Each phone app leads to the tester form with that phone chosen.
  await publicPage.locator('#iphoneApp').click();await publicPage.waitForURL('**/testers.html#iphone');
  assert.ok(await publicPage.locator('input[value=ios]').isChecked());assert.equal(await publicPage.locator('#emailLabel').innerText(),'Apple Account email');
  let sent,answer=502;await publicPage.route('**/api/public/tester-request',r=>{sent=r.request();return r.fulfill({status:answer,json:{sent:answer===200}});});
  await publicPage.fill('#name','Test Person');await publicPage.fill('#email','tester@example.com');await publicPage.click('#send');
  await publicPage.locator('#status a[href^="mailto:"]').waitFor();assert.ok(await publicPage.locator('#testerForm').isVisible());
  answer=200;await publicPage.click('#send');await publicPage.getByText('Request sent.').waitFor();assert.ok(!await publicPage.locator('#testerForm').isVisible());
  assert.deepEqual(sent.postDataJSON(),{platform:'ios',name:'Test Person',email:'tester@example.com',website:''});assert.equal(sent.headers()['x-workbench-tester'],'1');
  await publicPage.close();
  for(const theme of ['daylight','midnight','workshop','contrast'])for(const width of [320,390,1280]){
   const page=await browser.newPage({viewport:{width,height:844}});await page.addInitScript(theme=>localStorage.setItem('ewb.theme.v1',theme),theme);
   await page.goto(origin);
   if(width>820)await page.locator('#getApps a[href="/testers.html#android"]').click();else await page.goto(origin+'/testers.html#android');
   assert.ok(await page.locator('input[value=android]').isChecked());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width+1,theme+width);
   assert.ok((await page.locator('#send').boundingBox()).height>=44);
   if(screenshots)await page.screenshot({path:path.join(screenshots,'testers-'+theme+'-'+width+'.png'),fullPage:true});await page.close();
  }
  for(const userAgent of ['Mozilla/5.0 (Linux; Android 15; wv) Chrome/140 ElectricalWorkbenchApp/Android','Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148']){
   const page=await browser.newPage({viewport:{width:390,height:844},userAgent});
   await page.goto(origin);assert.equal(await page.locator('[data-app-downloads]:visible').count(),0);assert.ok(await page.locator('button[type=submit]').isVisible());
   await page.goto(origin+'/downloads.html');assert.equal(await page.locator('[data-app-downloads]:visible').count(),0);await page.close();
  }
  console.log('PASS',count,'viewports, app-link routing, WebView exclusions and failed-login display');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
