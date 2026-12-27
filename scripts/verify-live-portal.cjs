/**
 * Read-only production smoke check. Never registers an account, charges
 * a payment method, writes records or accesses authenticated user data.
 * Node 18+ built-ins only. Retries to allow Render's rolling deploy.
 */
'use strict';
const assert=require('node:assert/strict');
const DEFAULT_BASE='https://electricalworkbench.ca';
// Installed apps and the Stripe webhook still use this address. It must keep answering, without a redirect.
const FORMER_BASE='https://remote-javafx-portal.onrender.com';
function validateBuild(payload,expected) {
  if(!payload||payload.status!=='UP')throw Error('Build info does not report UP');
  if(!/^[a-f0-9]{40}$/.test(String(payload.commit)))
    throw Error('Build commit is missing or not a full SHA; verify RENDER_GIT_COMMIT injection.');
  if(expected && !payload.commit.startsWith(expected.toLowerCase()))
    throw Error('Production commit '+payload.commit.substring(0,12)+
      ' does not match expected '+expected.substring(0,12));
  if(payload.codeComplianceVerified!==false || payload.numericDatasetVerified!==false)
    throw Error('Production unexpectedly claims verified numerical Code data.');
  return payload.commit;
}
async function get(url,timeoutMs=14000,accept='application/json'){
  const response=await fetch(url,{
    method:'GET',redirect:'manual',cache:'no-store',
    signal:AbortSignal.timeout(timeoutMs),
    headers:{'Accept':accept,'Cache-Control':'no-cache'}
  });
  if(!response.ok)throw Error('HTTP '+response.status+' at '+new URL(url).pathname);
  return response;
}
async function checkBuild(base,expected){
  const build=await get(base+'/api/public/build-info');
  const payload=await build.json();
  const sha=validateBuild(payload,expected);
  const health=await (await get(base+'/api/public/client-health')).json();
  if(health.status!=='UP')throw Error('Client health is not UP');
  const auth=await (await get(base+'/api/public/auth-options')).json();
  if(auth.password!==true)throw Error('Public password login status missing');
  return {commit:sha,health:health.status,authStatus:'public options readable',
    referenceProfileId:payload.referenceProfileId};
}
async function smoke(base,expected){
  const verified=await checkBuild(base,expected);
  // A real browser requests HTML. JSON Accept causes Spring MVC to reject this
  // text/html-only controller and can surface as a misleading 401 via /error.
  const home=await get(base+'/index.html',14000,'text/html');
  if(!/text\/html/i.test(home.headers.get('content-type')||''))
    throw Error('Public sign-in landing page did not return HTML');
  const html=await home.text();
  if(!/Electrical Workbench|Remote JavaFX|electrical/i.test(html))
    throw Error('Public sign-in landing page is not the expected application');
  for(const [route,marker] of [['/privacy.html',/privacy/i],['/account-deletion.html',/delet/i],['/support.html',/support/i],['/terms.html',/terms/i],['/downloads.html',/download/i]]){
    const page=await get(base+route,14000,'text/html');
    if(!/text\/html/i.test(page.headers.get('content-type')||'') || !marker.test(await page.text()))
      throw Error('Public policy page did not return expected HTML: '+route);
  }
  // Check protected routes without credentials: success here would be a regression.
  const protectedPage=await fetch(base+'/api/admin/account-deletion-requests',{redirect:'manual',signal:AbortSignal.timeout(14000),headers:{Accept:'application/json'}});
  if(![401,403].includes(protectedPage.status))throw Error('Unexpected anonymous deletion queue HTTP '+protectedPage.status);
  return {...verified,staticLanding:'OK',privacy:'OK',accountDeletion:'OK',adminQueue:'protected'};
}
/** What only the real domain can show: certificate life, www, the former address and paid plans. */
async function checkDomain(expected){
  const host=new URL(DEFAULT_BASE).host;
  const days=await new Promise((ok,no)=>{
    const socket=require('node:tls').connect({host,port:443,servername:host,timeout:14000},()=>{
      const left=(Date.parse(socket.getPeerCertificate().valid_to)-Date.now())/86400000;socket.end();ok(Math.floor(left));
    });
    socket.on('error',no);socket.on('timeout',()=>{socket.destroy();no(Error('TLS timed out at '+host));});
  });
  if(!(days>=14))throw Error('The certificate for '+host+' has '+days+' days left. Check Custom Domains in Render.');
  const www=await fetch('https://www.'+host+'/privacy.html',{redirect:'manual',signal:AbortSignal.timeout(14000)});
  if(![301,302,307,308].includes(www.status)||new URL(www.headers.get('location'),'https://www.'+host).host!==host)throw Error('www does not redirect to '+host);
  const former=await checkBuild(FORMER_BASE,expected);
  const plans=await (await get(DEFAULT_BASE+'/api/public/account-options')).json();
  if(plans.emailConfigured!==true)throw Error('Verification and recovery email is not configured');
  if(plans.stripeConfigured!==true||!plans.tiers.every(t=>t.checkoutConfigured))throw Error('Paid checkout is off. Check APP_BASE_URL and the Stripe settings in Render.');
  return {certificateDaysLeft:days,www:'redirects',formerAddress:former.health,email:'configured',checkout:'configured'};
}
async function waitFor(base,expected,attempts=9,delayMs=20000,mode='full'){
  if(!Number.isInteger(attempts)||attempts<1||attempts>50)throw Error('Invalid max attempts.');
  for(let i=1;i<=attempts;i++){
    try{
      const result=await (mode==='build-only'?checkBuild(base,expected):smoke(base,expected));
      if(mode==='full'&&base===DEFAULT_BASE)Object.assign(result,await checkDomain(expected));
      process.stdout.write('PRODUCTION VERIFIED '+JSON.stringify(result)+'\n');
      return result;
    }catch(e){
      process.stderr.write('Production check '+i+'/'+attempts+': '+e.message+'\n');
      if(i===attempts)throw e;
      await new Promise(resolve=>setTimeout(resolve,delayMs));
    }
  }
}
if(require.main===module){
  const args=Object.fromEntries(process.argv.slice(2).map(a=>{
    const idx=a.indexOf('=');return idx<0?[a,'']:[a.slice(0,idx),a.slice(idx+1)];
  }));
  const base=String(args['--base']||DEFAULT_BASE).replace(/\/$/,'');
  if(!/^https:\/\/[a-z0-9.-]+(?::443)?$/i.test(base)){
    process.stderr.write('Only HTTPS production base URLs are supported.\n');
    process.exit(2);
  }
  const expected=String(args['--expected']||'').toLowerCase();
  if(expected && !/^[0-9a-f]{7,40}$/.test(expected)){
    process.stderr.write('Expected commit must be a valid Git SHA prefix.\n');
    process.exit(2);
  }
  const attempts=Number(args['--attempts']||9);
  const mode=args['--mode']||'full';
  if(!['full','build-only'].includes(mode)){
    process.stderr.write('Invalid smoke-check mode.\\n');process.exit(2);
  }
  waitFor(base,expected,attempts,Number(args['--delay-ms']||20000),mode)
    .catch(e=>{process.stderr.write('PRODUCTION NOT VERIFIED: '+e.message+'\n');process.exitCode=1;});
}
module.exports={validateBuild,checkBuild,smoke,waitFor};
