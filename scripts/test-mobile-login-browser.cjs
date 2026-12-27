const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../portal/src/main/resources/static');
const screenshots = process.argv[2];
if (screenshots) fs.mkdirSync(screenshots, {recursive:true});
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
 if(u.pathname==='/api/public/client-health'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({apiVersion:1}));}
 if(u.pathname==='/api/public/auth-options'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({google:u.searchParams.get('google')!=='false'}));}
 if(fs.existsSync(file)&&fs.statSync(file).isFile()){res.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');return fs.createReadStream(file).pipe(res);}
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
    bolt:getComputedStyle(document.querySelector('.mobile-bolt')).display,
    image:getComputedStyle(document.querySelector('.brandline>img')).display,
    form:!!document.querySelector('form[action="/login"]'),
    button:document.querySelector('.button').getBoundingClientRect().toJSON(),
    theme:document.documentElement.dataset.ewbTheme,
   }));
   assert.equal(v.theme,theme);
   assert.equal(v.form,true);assert.ok(v.sw<=width+1,JSON.stringify(v));
   if(width<=600){assert.equal(v.bolt,'block');assert.equal(v.image,'none');assert.equal(v.bg,theme==='contrast'?'rgb(0, 0, 0)':'rgb(9, 26, 46)');assert.ok(v.button.bottom<=height,JSON.stringify(v));}
   else {assert.equal(v.bolt,'none');assert.notEqual(v.image,'none');}
   if(screenshots&&theme==='daylight'&&[320,390,1280].includes(width))await page.screenshot({path:path.join(screenshots,'login-'+width+'.png'),fullPage:true});
   console.log(theme,width,height,'height',v.sh,'sign-in bottom',Math.round(v.button.bottom));
   count++;await page.close();
  }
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
  console.log('PASS',count,'viewports and failed-login display');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
