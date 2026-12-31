'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve('portal/src/main/resources/static');
const screenshots = path.resolve('qa-screenshots');
fs.mkdirSync(screenshots, { recursive: true });
let activeUser = 'qa-account-a';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  if (pathname === '/api/profile') {
    res.setHeader('Content-Type','application/json');
    res.statusCode = activeUser ? 200 : 401;
    res.end(JSON.stringify(activeUser ? { username: activeUser, displayName: activeUser, subscriptionTier:'TIER_1' } : { error:'Unauthorized' }));
    return;
  }
  if (pathname.startsWith('/api/')) {
    res.statusCode=404;res.end('{}');return;
  }
  const candidate = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/start.html' : pathname));
  if (!candidate.startsWith(root + path.sep) || !fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    res.statusCode=404;res.end('Not found');return;
  }
  res.setHeader('Content-Type',mime[path.extname(candidate)]||'application/octet-stream');
  res.end(fs.readFileSync(candidate));
});

(async()=>{
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const executablePath=process.env.CHROME_BIN||'/usr/bin/google-chrome';
  const browser=await chromium.launch({ executablePath, headless:true, args:['--no-sandbox','--disable-dev-shm-usage'] });
  const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  const page=await context.newPage();
  const issues=[];
  page.on('pageerror',error=>{issues.push(error.message);});
  async function goto(url){await page.goto(base+url,{waitUntil:'load'});await page.waitForTimeout(350);}
  async function checkNoOverflow(label){
    const dims=await page.evaluate(()=>({
      clientWidth:document.documentElement.clientWidth,
      scrollWidth:document.documentElement.scrollWidth,
      bodyWidth:document.body.scrollWidth
    }));
    assert.ok(dims.scrollWidth<=dims.clientWidth+2,label+' horizontal overflow: '+JSON.stringify(dims));
  }
  async function visible(selector){assert.ok(await page.locator(selector).isVisible(),'Expected visible: '+selector);}
  async function openBendInstructions(){
    await page.locator('button[data-field-page="bend"]').click();
    await visible('#bendInstructions');
    if (!(await page.locator('#bendInstructions').evaluate(e=>e.open))) await page.locator('#bendInstructions > summary').click();
    await visible('#fieldFocus');
  }
  async function openMultiFromMenu(){
    await visible('#menuScreen.screen.active');
    const more=page.locator('#bendMore');
    if (!(await more.evaluate(e=>e.open))) await more.locator('summary').click();
    await more.getByRole('button',{name:/Multiple bends \/ saved runs/}).click();
    await visible('#multiScreen.screen.active');
  }
  async function take(name){await page.screenshot({path:path.join(screenshots,name),fullPage:true,animations:'disabled'});}
  async function checkThemeNavContrast(theme){
    const values=await page.evaluate(()=>{
      // On a wide window the menu beside the page has these links, and the page has no bar of its own.
      const menu=document.getElementById('ewb-sidebar')?.shadowRoot,shown=menu&&document.getElementById('ewb-sidebar').offsetWidth>0;
      const el=shown?menu.querySelector('nav .row'):document.querySelector('header nav a');
      const bar=shown?menu.querySelector('.bar'):document.querySelector('body > header');
      return {fg:getComputedStyle(el).color,bg:getComputedStyle(bar).backgroundColor};
    });
    const rgb=s=>(s.match(/[0-9.]+/g)||[]).slice(0,3).map(Number);
    const lum=s=>{
      const value=rgb(s).map(v=>{
        const c=v/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
      });
      return value[0]*0.2126+value[1]*0.7152+value[2]*0.0722;
    };
    const a=lum(values.fg),b=lum(values.bg);
    const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    assert.ok(ratio>=4.5,theme+' header navigation contrast too low: '+ratio.toFixed(2)+' '+JSON.stringify(values));
  }

  try{
    await goto('/start.html');
    await visible('#ewb-theme-button');
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'daylight','Default is readable Daylight');
    await checkThemeNavContrast('Daylight');
    await page.locator('#ewb-theme-button').click();
    await visible('#ewb-theme-panel');
    await page.locator('input[name="ewb-appearance"][value="midnight"]').check();
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'midnight','Midnight applied');
    await checkThemeNavContrast('Midnight');
    const darkBackground=await page.evaluate(()=>getComputedStyle(document.body).backgroundColor);
    await page.locator('#ewb-theme-done').click();
    await goto('/guided-calculators.html?tool=service');
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'midnight','Theme persists between tools');
    await goto('/start.html');
    await page.locator('#ewb-theme-button').click();
    await page.locator('input[value="workshop"][name="ewb-appearance"]').check();
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'workshop');
    await checkThemeNavContrast('Warm Workshop');
    assert.notEqual(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),darkBackground,'Warm theme differs from dark');
    await page.locator('input[value="contrast"][name="ewb-appearance"]').check();
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'contrast');
    await checkThemeNavContrast('High Contrast');
    await page.emulateMedia({colorScheme:'dark'});
    await page.locator('input[value="system"][name="ewb-appearance"]').check();
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'midnight','System dark chosen');
    await page.emulateMedia({colorScheme:'light'});
    await page.waitForFunction(()=>document.documentElement.getAttribute('data-ewb-theme')==='daylight');
    assert.equal(await page.locator('html').getAttribute('data-ewb-theme'),'daylight','System light auto updates');
    await page.locator('input[value="daylight"][name="ewb-appearance"]').check();
    await page.locator('#ewb-theme-done').click();
    await page.waitForFunction(()=>document.getElementById('accountStatus').textContent.includes('qa-account-a'));
    assert.equal(await page.locator('.task').count(),6,'Only six common tasks should show initially');
    await page.locator('#showAllTools').click();
    const expectedCount=await page.evaluate(()=>window.EWBTaskCatalog.filter(t=>window.EWBCanonicalToolId(t.id)===t.id&&!['cec-sections','advanced-code'].includes(t.id)).length);
    assert.equal(await page.locator('.task').count(),expectedCount,'Full catalog displays all canonical tasks');
    await page.locator('#showAllTools').click();
    assert.equal(await page.locator('.task').count(),6,'Show common tools reduces screen length');
    await visible('#query');
    await page.locator('#query').fill('hospital');
    await visible('.task:has(h3:text-is("Service demand / occupancy"))');
    assert.equal(await page.locator('.task:has(h3:text-is("Service demand / occupancy"))').count(),1,'Canonical service calculator is present once');
    await page.locator('#query').fill('');
    await page.locator('button[data-category="installation"]').click();
    assert.ok((await page.locator('.task').count())>=3,'Installation filter');
    await page.locator('button[data-category="all"]').click();
    const conduit=page.locator('.task:has(h3:text-is("Conduit Bender · Field Marks"))');
    await conduit.getByRole('button',{name:/Add to favourites/}).click();
    await page.locator('.shortlists summary').click();
    await visible('#favourites a:text-is("Conduit Bender · Field Marks")');
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.getElementById('accountStatus').textContent.includes('qa-account-a'));
    await page.locator('.shortlists summary').click();
    await visible('#favourites a:text-is("Conduit Bender · Field Marks")');
    await conduit.getByRole('button',{name:'Preview steps'}).click();
    await visible('#selectedTask');
    assert.ok((await page.locator('#selectedTask').innerText()).includes('Your workflow'),'Guidance explains next steps');
    await conduit.locator('a.open').click();
    await page.waitForURL('**/bend-calcs.html');
    await goto('/start.html');
    await page.waitForFunction(()=>document.getElementById('accountStatus').textContent.includes('qa-account-a'));
    await page.locator('.shortlists summary').click();
    await visible('#recent a:text-is("Conduit Bender · Field Marks")');

    activeUser='qa-account-b';
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.getElementById('accountStatus').textContent.includes('qa-account-b'));
    await page.locator('.shortlists summary').click();
    assert.ok(!(await page.locator('#favourites').innerText()).includes('Conduit Bender · Field Marks'),'Account B should not see A favourites');
    activeUser='qa-account-a';
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.getElementById('accountStatus').textContent.includes('qa-account-a'));
    await page.locator('.shortlists summary').click();
    await visible('#favourites a:text-is("Conduit Bender · Field Marks")');

    for(const width of [320,360,390,768,1280]){
      await page.setViewportSize({width,height:860});
      await checkNoOverflow('Find a Tool @'+width+'px');
      if([320,390,1280].includes(width))await take('tool-finder-'+width+'.png');
      const controls=await page.locator('button.filter').evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().height)));
      assert.ok(controls.every(h=>h>=43),'Category touch targets @'+width);
    }
    await page.setViewportSize({width:390,height:860});
    // Dashboard no longer duplicates the full tool directory. It forwards search
    // to the canonical task finder, including a prefilled task query.
    await goto('/portal.html');
    await visible('#dashboardTaskSearch');
    assert.equal(await page.locator('#toolDirectory').count(),0,'Dashboard must not duplicate full tool directory');
    await page.locator('#toolFinderSearch').fill('motor');
    await Promise.all([
      page.waitForURL('**/start.html?q=motor'),
      page.locator('#dashboardTaskSearch button[type=submit]').click()
    ]);
    await visible('.task:has(h3:text-is("Motor protection and overload"))');
    await page.setViewportSize({width:390,height:860});
    await goto('/portal.html');
    await checkNoOverflow('Dashboard @390px');
    await take('dashboard-390.png');
    await page.setViewportSize({width:1280,height:900});
    await checkNoOverflow('Dashboard @1280px');
    await take('dashboard-1280.png');
    await page.setViewportSize({width:390,height:860});
    await goto('/guided-calculators.html?tool=conductor');
    await visible('#conductor.module.active');
    await page.waitForFunction(()=>document.getElementById('ewbStatus').textContent.includes('qa-account-a'));
    await page.locator('#ewbDrafts summary').click();
    await visible('#ewbSave');
    await page.locator('#c_i').fill('43');
    await page.locator('#ewbDraftName').fill('Release QA test feeder');
    await page.locator('#ewbSave').click();
    assert.ok((await page.locator('#ewbStatus').innerText()).includes('Saved'),'Draft successfully saved');
    const selections=await page.locator('#ewbSaved option').count();
    assert.ok(selections>=2,'Saved draft exists in selector');
    await page.locator('#c_i').fill('99');
    await page.locator('#ewbRestore').click();
    assert.equal(await page.locator('#c_i').inputValue(),'43','Restored exact input');
    assert.ok((await page.locator('#ewbStatus').innerText()).includes('Press Calculate again'),'Restored result requires revalidation');
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ewbExport').click()]);
    assert.equal(download.suggestedFilename(),'electrical-workbench-worksheet.json');
    await take('guided-calculator-390.png');
    await checkNoOverflow('Guided calculator @390px');

    activeUser='qa-account-b';
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.getElementById('ewbStatus').textContent.includes('qa-account-b'));
    assert.equal(await page.locator('#ewbSaved option').count(),1,'Account B cannot see A saved drafts');
    activeUser='qa-account-a';
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.getElementById('ewbStatus').textContent.includes('qa-account-a'));
    assert.ok((await page.locator('#ewbSaved option').count())>=2,'Account A local saved draft preserved');
    await page.locator('#ewbDrafts summary').click();
    await page.locator('#ewbSaved').selectOption({index:1});
    page.once('dialog', dialog=>dialog.accept());
    await page.locator('#ewbDelete').click();
    assert.equal(await page.locator('#ewbSaved option').count(),1,'Draft deleted');

    await goto('/box-fill.html');
    await visible('#boxQuickEditor');
    assert.equal(await page.locator('#boxLayout').getAttribute('data-page'),'preview');
    assert.equal(await page.locator('#quickCount').innerText(),'4');
    assert.match(await page.locator('#summary').innerText(),/147.6 \/ 344.1 mL/);
    await page.locator('#quickPlus').click();
    assert.equal(await page.locator('#quickCount').innerText(),'5');
    assert.equal(await page.locator('#n14').inputValue(),'5');
    assert.match(await page.locator('#summary').innerText(),/172.2 \/ 344.1 mL/);
    await page.locator('#quickMinus').click();
    const boxView=await page.locator('#view').boundingBox();
    await page.locator('#view').click({position:{x:boxView.width/2,y:boxView.height/2}});
    assert.equal(await page.locator('#quickKind').inputValue(),'devices','Tap the device illustration to edit its count');
    await page.locator('#quickPlus').click();
    assert.equal(await page.locator('#devices').inputValue(),'2');
    await page.locator('#changeBox').click();
    await visible('#model');
    await page.locator('#boxPreviewTab').click();
    await visible('#boxQuickEditor');
    await checkNoOverflow('Box Fill visual workspace @390px');
    await take('box-fill-visual.png');

    // The motor/drive selector is a real interactive tool, not a catalog placeholder.
    await goto('/motor-starter-selector.html');
    await visible('#selector');
    await page.locator('#fla').fill('40');
    await page.locator('#leads').selectOption('6');
    await page.locator('#deltaVolts').fill('600');
    await page.locator('#goal').selectOption('inrush');
    await page.locator('#calculate').click();
    await visible('#result');
    assert.ok((await page.locator('#recommendations').innerText()).includes('soft starter'),'Motor selector recommends soft start for reduced inrush');
    assert.ok((await page.locator('#methods').innerText()).includes('Wye–delta'),'Star-delta option is available for eligible six-lead motors');
    await page.locator('#family').selectOption('dc_pm');
    await page.locator('#volts').fill('180');
    await page.locator('#motorVolts').fill('180');
    await page.locator('#supply').selectOption('dc');
    await page.locator('#calculate').click();
    assert.ok((await page.locator('#recommendations').innerText()).includes('DC armature drive'),'DC input selects a DC drive');
    await take('motor-drive-selector.png');
    await checkNoOverflow('Motor drive selector @390px');

    await goto('/pull-box-calcs.html');
    await checkNoOverflow('Pull box @390px');
    assert.ok((await page.locator('#x').innerText()).includes('424 mm'));
    assert.equal(await page.locator('#quickX').innerText(),'424 mm');
    await visible('#fieldQuickResult');
    assert.ok(await page.evaluate(()=>document.querySelector('#fieldQuickResult').getBoundingClientRect().top < document.querySelector('.field-visual').getBoundingClientRect().top),'Mobile result precedes diagram');
    assert.equal(await page.locator('#entryEditor').evaluate(e=>e.open),false,'Editor starts compact');
    assert.equal(await page.locator('#backWallOd').isVisible(),false,'Unused back-wall OD is not shown');
    const pullTheme=await page.evaluate(()=>window.EWBTheme.get());
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:860});
      for(const theme of ['daylight','midnight','workshop','contrast']){
        await page.evaluate(t=>window.EWBTheme.set(t),theme);
        await checkNoOverflow('Compact pull box '+theme+' @'+width);
      }
      await page.evaluate(()=>document.documentElement.style.fontSize='150%');
      await checkNoOverflow('Compact pull box enlarged root font @'+width);
      await page.evaluate(()=>document.documentElement.style.fontSize='');
    }
    await page.evaluate(t=>window.EWBTheme.set(t),pullTheme);
    await page.setViewportSize({width:390,height:860});
    await take('pull-box-compact-initial.png');
    assert.ok(await page.evaluate(()=>document.querySelector('.field-visual').getBoundingClientRect().top < document.querySelector('#entryWorkspace').getBoundingClientRect().top),'Diagram precedes entry form');
    await page.locator('#diagram [data-wall="Right"]').click();
    assert.equal(await page.locator('#entryEditor').evaluate(e=>e.open),true,'Diagram wall opens entry editor');
    assert.equal(await page.locator('#wall').inputValue(),'Right');
    await page.locator('#diagram [data-wall="Left"]').click();
    assert.equal(await page.locator('#wall').inputValue(),'Left');
    await page.locator('#entryRow').fill('2');
    await page.locator('#entryRow').press('Tab'); // commit row and let the automatic next-slot selection run
    await page.locator('#entryCol').fill('3');
    await page.getByRole('button',{name:'+ Add entry',exact:true}).click();
    if (!(await page.locator('#entryList').evaluate(e=>e.open))) await page.locator('#entryList > summary').click();
    assert.ok((await page.locator('#entries').innerText()).includes('R2 / C3'));
    await page.locator('#face').selectOption('Left');
    await page.locator('#entryEditor > summary').click();
    await page.locator('#diagram [data-entry="2"]').click();
    assert.equal(await page.locator('#entryEditor').evaluate(e=>e.open),true,'Diagram entry reopens editor');
    assert.equal(await page.locator('#entryCommit').innerText(),'Update entry');
    assert.equal(await page.locator('#entryRow').inputValue(),'2');
    assert.equal(await page.locator('#entryCol').inputValue(),'3');
    await page.locator('#trade').selectOption('41');
    await page.locator('#entryCommit').click();
    assert.equal(await page.locator('#entries .entry').count(),3,'Editing does not add a conduit');
    assert.match(await page.locator('#entries .entry').last().innerText(),/41 mm trade/);
    await page.locator('#diagram [data-entry="2"]').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#entryCommit').innerText(),'Update entry');
    await page.locator('#trade').selectOption('53');
    await page.locator('#entryCommit').click();
    assert.equal(await page.locator('#entries .entry').count(),3);
    assert.ok((await page.locator('#diagram').innerText()).includes('R2'));
    await page.locator('#view3d').click();
    await visible('#boxCanvas');
    const beforeBox=await page.locator('#boxCanvas').evaluate(c=>c.toDataURL());
    await page.locator('[data-rotate="left"]').click();
    assert.notEqual(beforeBox,await page.locator('#boxCanvas').evaluate(c=>c.toDataURL()));
    await page.locator('#view2d').click();
    await take('pull-box-multi-row.png');
    assert.equal(await page.locator('#fabWall,#fabUnit').count(),0,'No repeated marking selectors');
    await page.locator('#wall').selectOption('Right');
    // Field Edition intentionally collapses fabrication; reveal the worksheet before checking its visible contents.
    if (!(await page.locator('#fieldFab').evaluate(e=>e.open))) await page.locator('#fieldFab > summary').click();
    await visible('#fabContext');
    assert.ok((await page.locator('#fabContext').innerText()).includes('Right wall'));
    await page.locator('#unit').selectOption('in');
    assert.ok((await page.locator('#fabContext').innerText()).includes('Inches'));
    assert.ok((await page.locator('#fabSchedule').innerText()).includes('2.421 in'));
    await page.locator('#unit').selectOption('mm');
    await page.locator('#face').selectOption('Left');
    assert.equal(await page.locator('#wall').inputValue(),'Left');
    assert.ok((await page.locator('#fabContext').innerText()).includes('Left wall'));
    assert.ok((await page.locator('#fabStatus').innerText()).includes('ESTIMATED'));
    assert.ok((await page.locator('#fabSchedule').innerText()).includes('61.5 mm'));
    if (!(await page.locator('#fieldFab').evaluate(e=>e.open))) await page.locator('#fieldFab > summary').click();
    await page.locator('#fabOverrides summary').click();
    await page.locator('#fabHoleDetails summary').click();
    await page.locator('#fabW').fill('500');
    await page.locator('#fabH').fill('400');
    await page.locator('#fabD').fill('240');
    await page.locator('#fabPitchU').fill('100');
    await page.locator('#fabPitchV').fill('80');
    await page.locator('#fabMargin').fill('10');
    await page.locator('#unit').selectOption('in');
    assert.ok(Math.abs(Number(await page.locator('#fabW').inputValue())-500/25.4)<0.00001,'Manual dimension converted, not reinterpreted');
    await page.locator('#unit').selectOption('mm');
    assert.ok(Math.abs(Number(await page.locator('#fabW').inputValue())-500)<0.0001,'Round-trip units preserve dimension');
    const holeFields=page.locator('#fabHoles [data-fab-key="fabDia"]');
    for(let k=0;k<await holeFields.count();k++)await holeFields.nth(k).fill('50');
    const envFields=page.locator('#fabHoles [data-fab-key="fabEnv"]');
    for(let k=0;k<await envFields.count();k++)await envFields.nth(k).fill('65');
    assert.ok((await page.locator('#fabStatus').innerText()).includes('checks passed'));
    assert.ok((await page.locator('#fabSchedule').innerText()).includes('300 mm'));
    await page.locator('#fab3d').click();
    await visible('#fabCanvas');
    const markingBefore=await page.locator('#fabCanvas').evaluate(c=>c.toDataURL());
    await page.locator('[data-fab-rotate="left"]').click();
    assert.notEqual(markingBefore,await page.locator('#fabCanvas').evaluate(c=>c.toDataURL()));
    await page.locator('#fab2d').click();
    await checkNoOverflow('Pull box marking worksheet');
    await take('pull-box-marking-plan.png');
    await goto('/calculators.html?section=s12&tab=0');
    await page.waitForURL('**/conduit-fill.html');
    await visible('#scene');
    await goto('/calculators.html?section=s12&tab=2');
    await page.waitForURL('**/pull-box-calcs.html');
    if (!(await page.locator('#fieldFab').evaluate(e=>e.open))) await page.locator('#fieldFab > summary').click();
    await visible('#fabCard');
    await goto('/pull-box-calcs.html');
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.pullBoxDraft',JSON.stringify({mode:'straight',entries:[{wall:'Left',row:1,col:1,tradeMm:53},{wall:'Right',row:2,col:1,tradeMm:41}],conductorOdMm:null,expires:Date.now()+300000})));
    await goto('/pull-box-calcs.html?assistantDraft=1');
    await visible('#pullBoxAssistantOffer');
    if (!(await page.locator('#entryList').evaluate(e=>e.open))) await page.locator('#entryList > summary').click();
    await visible('#entries');
    assert.equal(await page.locator('#entries .entry').count(),2,'Review offer leaves both example entries unchanged');
    assert.deepEqual(await page.locator('#entries .entry strong').allTextContents(),['Left wall · 53 mm trade · R1 / C1','Right wall · 53 mm trade · R1 / C1']);
    await page.locator('#pullBoxAssistantApply').click();
    assert.equal(await page.locator('#mode').inputValue(),'Straight pull');
    assert.ok((await page.locator('#entries').innerText()).includes('Right wall · 41 mm trade · R2 / C1'));
    assert.equal(await page.locator('#od').inputValue(),'');
    assert.equal(await page.locator('#x').innerText(),'Not set');
    assert.equal(await page.locator('#fieldFab').isVisible(),false);
    await page.locator('#pullBoxAssistantConfirmed').check();
    assert.ok((await page.locator('#x').innerText()).includes('424 mm'));
    await visible('#fieldFab');
    await page.locator('#entries button').last().click();
    assert.equal(await page.locator('#quickX').innerText(),'Not set','No stale quick dimension after changing imported entry');
    assert.equal(await page.locator('#pullBoxAssistantConfirmed').isChecked(),false);
    assert.equal(await page.locator('#x').innerText(),'Not set');
    assert.equal(await page.locator('#fieldFab').isVisible(),false);
    await page.locator('#pullBoxAssistantReset').click();
    assert.equal(await page.locator('#pullBoxAssistantReview').isVisible(),false);
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.pullBoxDraft',JSON.stringify({mode:'back',entries:[{wall:'Back',row:1,col:1,tradeMm:53}],conductorOdMm:null,expires:Date.now()+300000})));
    await goto('/pull-box-calcs.html?assistantDraft=1');
    await page.locator('#pullBoxAssistantApply').click();
    await page.locator('#pullBoxAssistantConfirmed').check();
    assert.equal(await page.locator('#z').innerText(),'Not set','Back wall cannot use example OD');
    await visible('#backWallOd');
    await page.locator('#od').fill('20');
    assert.equal(await page.locator('#pullBoxAssistantConfirmed').isChecked(),false);
    await page.locator('#pullBoxAssistantConfirmed').check();
    assert.ok((await page.locator('#z').innerText()).includes('173 mm'));
    console.log('Assistant pull-box layout: acceptance, missing OD, review, fabrication gating and stale invalidation passed.');
    await goto('/circuit-sizing.html');
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.circuitDraft',JSON.stringify({voltage:600,load:40,phases:3,lengthM:30.48,expires:Date.now()+300000})));
    await goto('/circuit-sizing.html?assistantDraft=1');
    await visible('#circuitAssistantOffer');
    await page.locator('#circuitAssistantApply').click();
    assert.equal(await page.locator('#voltageV').inputValue(),'600');
    assert.equal(await page.locator('#oneWayLengthM').inputValue(),'30.48');
    assert.equal(await page.locator('#selectedOcpdA').inputValue(),'');
    assert.equal(await page.locator('#tableReference').inputValue(),'');
    await page.locator('#calculate').click();
    assert.ok((await page.locator('#result').innerText()).includes('confirm review'));
    await goto('/guided-calculators.html?tool=xfmr');
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.transformerDraft',JSON.stringify({kva:75,primaryV:600,secondaryV:208,phases:3,expires:Date.now()+300000})));
    await goto('/guided-calculators.html?tool=xfmr&assistantDraft=1');
    await visible('#transformerAssistantOffer');
    await page.locator('#transformerAssistantApply').click();
    assert.equal(await page.locator('#x_kva').inputValue(),'75');
    assert.equal(await page.locator('#x_bank').inputValue(),'');
    assert.equal(await page.locator('#x_z').inputValue(),'');
    await page.locator('#xfmr button').filter({hasText:'Calculate & explain'}).click();
    assert.ok((await page.locator('#o_xfmr').innerText()).includes('confirm review'));
    await goto('/box-fill.html');
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.boxDraft',JSON.stringify({groups:[{count:6,awg:12},{count:4,awg:14}],expires:Date.now()+300000})));
    await goto('/box-fill.html?assistantDraft=1');
    await visible('#boxAssistantOffer');
    await page.locator('#boxAssistantApply').click();
    assert.equal(await page.locator('#n12').inputValue(),'6');
    assert.equal(await page.locator('#n14').inputValue(),'4');
    assert.equal(await page.locator('#n10').inputValue(),'0');
    assert.equal(await page.locator('#vol').inputValue(),'');
    assert.ok((await page.locator('#summary').innerText()).includes('confirm before calculating'));
    await page.locator('#vol').fill('400');
    await page.locator('#boxAssistantConfirmed').check();
    assert.ok((await page.locator('#summary').innerText()).includes('Preliminary volume estimate fits'));
    await page.locator('#boxPreviewTab').click();
    await page.locator('#quickPlus').click();
    assert.equal(await page.locator('#boxAssistantConfirmed').isChecked(),false,'Visual quantity edit invalidates review');
    await page.locator('#boxInputsTab').click();
    await page.locator('#boxAssistantConfirmed').check();
    await page.locator('#n12').fill('7');
    assert.equal(await page.locator('#boxAssistantConfirmed').isChecked(),false);
    assert.ok((await page.locator('#summary').innerText()).includes('confirm before calculating'));
    await goto('/conduit-fill.html');
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.fillDraft',JSON.stringify({groups:[{count:4,awg:12},{count:2,awg:14}],tradeMm:21,expires:Date.now()+300000})));
    await goto('/conduit-fill.html?assistantDraft=1');
    await visible('#fillAssistantOffer');
    await page.locator('#fillAssistantApply').click();
    assert.equal(await page.locator('#groups .group').count(),2);
    assert.deepEqual(await page.locator('#groups .qty').evaluateAll(els=>els.map(e=>e.value)),['4','2']);
    assert.deepEqual(await page.locator('#groups .wire').evaluateAll(els=>els.map(e=>e.value)),['12 AWG','14 AWG']);
    assert.deepEqual(await page.locator('#groups .wireArea').evaluateAll(els=>els.map(e=>e.value)),['','']);
    assert.equal(await page.locator('#area').inputValue(),'');
    assert.equal(await page.locator('#limit').inputValue(),'');
    assert.ok((await page.locator('#fillStatus').innerText()).includes('confirm before calculating'));
    await page.locator('#area').fill('500');
    await page.locator('#limit').fill('40');
    await page.locator('#groups .wireArea').nth(0).fill('12');
    await page.locator('#groups .wireArea').nth(1).fill('20');
    await page.locator('#fillAssistantConfirmed').check();
    assert.ok((await page.locator('#fillStatus').innerText()).includes('Within entered fill limit'));
    await page.locator('#plusWire').click();
    assert.equal(await page.locator('#fillAssistantConfirmed').isChecked(),false,'Visual count edit invalidates review');
    await page.locator('#subtractWire').click();
    await page.locator('#fillAssistantConfirmed').check();
    assert.ok((await page.locator('#metrics').innerText()).includes('88'),'Synthetic test occupied area: 4×12 + 2×20');
    await page.locator('#groups .qty').nth(1).fill('3');
    assert.equal(await page.locator('#fillAssistantConfirmed').isChecked(),false);
    assert.ok((await page.locator('#fillStatus').innerText()).includes('confirm before calculating'));
    // The legacy box-fill deep link now opens the canonical box worksheet.
    await goto('/calculators.html?section=s12&tab=1');
    await page.waitForURL('**/box-fill.html');
    await page.locator('#boxInputsTab').click();
    await visible('#boxInputs');
    await visible('#summary');
    // Exercise the section menu itself, not a direct link that has already redirected.
    await goto('/calculators.html?section=s12');
    await page.getByRole('button',{name:'Conduit Fill',exact:true}).click();
    await page.waitForURL('**/conduit-fill.html');
    await visible('#scene');
    assert.ok((await page.locator('#fillStatus').innerText()).includes('Within'));
    await visible('#visualEditor');
    assert.equal(await page.locator('#racewayDetails').evaluate(e=>e.open),false,'advanced settings initially collapsed');
    assert.equal(await page.locator('#groupDetails').evaluate(e=>e.open),false,'detailed inputs initially collapsed');
    await page.locator('#quickGroup').selectOption('1');
    assert.equal(await page.locator('#selectedCount').innerText(),'1');
    await page.locator('#plusWire').click();
    assert.equal(await page.locator('.qty').nth(1).inputValue(),'2');
    assert.ok((await page.locator('#fillPercent').innerText()).startsWith('12.28%'));
    await page.locator('#subtractWire').click();
    assert.equal(await page.locator('.qty').nth(1).inputValue(),'1');
    await page.locator('#quickWire').selectOption('8 AWG');
    assert.equal(await page.locator('.wireArea').nth(1).inputValue(),'28.2');
    await page.locator('#quickWire').selectOption('10 AWG');
    // Largest conductor is placed at the center of the 2D cross-section.
    await page.locator('#quickGroup').selectOption('0');
    const fillBounds=await page.locator('#scene').boundingBox();
    await page.locator('#scene').click({position:{x:fillBounds.width/2,y:fillBounds.height*172/360}});
    assert.equal(await page.locator('#quickGroup').inputValue(),'1','tap on drawing selects conductor group');
    await page.locator('#add').click();
    assert.equal(await page.locator('#quickGroup').inputValue(),'2');
    assert.equal(await page.locator('.qty').count(),3);
    await page.locator('#groupDetails > summary').click();
    await page.locator('#reset').click();
    await page.locator('#groupDetails > summary').click();
    await page.locator('#racewayDetails > summary').click();
    await page.locator('#area').fill('100');
    assert.ok((await page.locator('#fillStatus').innerText()).includes('Over'));
    await page.locator('#three').click();
    await visible('#viewControls');
    const before=await page.locator('#scene').evaluate(c=>c.toDataURL());
    await page.locator('[data-action="left"]').click();
    const after=await page.locator('#scene').evaluate(c=>c.toDataURL());
    assert.notEqual(before,after,'3D rotation changes projected model');
    await page.locator('#two').click();
    await checkNoOverflow('Conduit fill @390px');
    await take('conduit-fill-2d.png');

    // The retired URL must redirect; the regular bender retains all original calculators.
    await goto('/bend-instruction-lab.html');
    await page.waitForURL('**/bend-calcs.html');
    await visible('#menuScreen.screen.active');
    await page.locator('button.bendbtn').filter({hasText:'Offset · far bend critical'}).click();
    await visible('#toolScreen.screen.active');
    assert.equal(await page.locator('#benderConfig').isVisible(),false,'Bender settings only on menu');
    assert.equal(await page.locator('#offsetPlane').isVisible(),false,'Direction is 3D only');
    assert.equal(await page.locator('#diagramEditor #diagramAngle').count(),1,'Angle is embedded in drawing');
    assert.equal(await page.locator('#diagram [data-angle-reference]').count(),1,'Angle arc visible');
    assert.equal(await page.locator('#diagram [data-distance-reference="far"]').count(),1,'Far critical reference visible');
    assert.equal(await page.locator('#toolBody input#off').count(),1,'One rise input only');
    assert.equal(await page.locator('#diagramEditor #off').count(),1,'Rise is embedded in the drawing');
    assert.equal(await page.locator('#diagramEditor #dist').count(),1,'Reference is embedded in the drawing');
    assert.equal(await page.locator('#toolBody').getByText('Enter job measurements',{exact:true}).count(),0,'No duplicate form');
    for (const width of [320,390,520]) {
      await page.setViewportSize({width,height:900});
      const geometry=await page.evaluate(()=>{
        const svg=document.querySelector('#diagram svg').getBoundingClientRect();
        const editor=document.getElementById('diagramEditor').getBoundingClientRect();
        const fields=[...document.querySelectorAll('#diagramEditor input,#diagramEditor select')].map(e=>e.getBoundingClientRect());
        return {within:editor.right<=document.documentElement.clientWidth+1,
          overlap:fields.some(r=>r.left<svg.right&&r.right>svg.left&&r.top<svg.bottom&&r.bottom>svg.top)};
      });
      assert.ok(geometry.within&&!geometry.overlap,'Drawing and controls must not overlap or clip at '+width+'px');
      await checkNoOverflow('Offset drawing @'+width+'px');
    }
    await page.setViewportSize({width:390,height:900});
    await page.locator('#diagramAngle').selectOption('22.5');
    assert.equal(await page.evaluate(()=>angle),22.5,'Diagram angle updates calculator');
    await page.locator('#diagramAngle').selectOption('30');
    assert.equal(await page.evaluate(()=>parseBendLength('5/8',true)),0.625);
    assert.equal(await page.evaluate(()=>parseBendLength('27 1/2',true)),27.5);
    assert.equal(await page.evaluate(()=>parseBendLength('¾',true)),0.75);
    assert.equal(await page.evaluate(()=>{try{parseBendLength('1/0',true);return false}catch{return true}}),true);
    assert.equal(await page.evaluate(()=>{const old=unit;unit='in';const value=bendEntry(0.625);unit=old;return value}),'5/8');
    await page.locator('#off').fill('2');
    await page.locator('#dist').fill('30');
    await page.locator('[data-field-page="marks"]').first().click();
    await page.locator('#marks .markitem').first().waitFor({state:'visible'});
    const regularMarks=await page.locator('#marks').innerText();
    const regularMarkContent=await page.locator('#marks').textContent();
    const regularDimensions=await page.locator('#marks .markitem[data-mark] > div > span').allTextContents();
    assert.equal(regularDimensions.length,2,'Offset produces both physical mark dimensions');
    assert.ok(regularMarks.includes('FROM START END'),'Mark measurements do not rely on unexplained tape-zero jargon');
    await page.locator('button[data-field-page="details"]').click();
    await page.locator('#toolScreen .bend-help-stack details').first().locator('summary').first().click();
    const beginnerStart=await page.locator('#toolScreen .bend-help-stack .start-quick').innerText();
    assert.ok(beginnerStart.includes('A = 15 in, B = 23 in')&&beginnerStart.includes('Do not measure 23 in from A'),'Beginner example explains measuring each mark from the same end');
    await page.locator('#toolScreen details.beginner-key summary').click();
    assert.ok((await page.locator('#toolScreen details.beginner-key').innerText()).includes('Measuring tape hook'),'Jargon glossary distinguishes tape hook from bender hook');
    // Compact mark cards deliberately show dimensions and shoe alignment only.
    // Exercise the actual visible guided instructions rather than expecting duplicate text in the mark cards.
    await page.locator('button[data-field-page="bend"]').click();
    if (!(await page.locator('#bendInstructions').evaluate(e=>e.open))) await page.locator('#bendInstructions > summary').click();
    await visible('#fieldFocus');
    assert.ok((await page.locator('#fieldFocusHeading').innerText()).includes('CHOOSE START END'),'Guided mode begins with plain-language measurement setup');
    await page.locator('#fieldFocusNext').click();
    await page.locator('#fieldFocusNext').click();
    const firstBend=await page.locator('#fieldFocusText').innerText();
    assert.ok(firstBend.includes('HOOK LEFT')&&firstBend.includes('toward START END'),'Visible first-bend instruction identifies hook direction');
    await page.locator('#fieldFocusNext').click();
    assert.ok((await page.locator('#fieldFocusHeading').innerText()).includes('FLIP, THEN BEND B'),'Visible action step identifies the exact bend to flip before');
    const returnBend=await page.locator('#fieldFocusText').innerText();
    assert.ok(returnBend.includes('HANDLE DOWN')&&returnBend.includes('roll the conduit 180°')&&returnBend.includes('HOOK still LEFT'),'Visible return-bend instruction identifies flip, roll and hook direction');
    assert.ok(!regularMarks.includes('? VERIFY HOOK'),'No generic verify hook warning');

    await page.locator('button[data-field-page="measure"]').click();
    await page.locator('#bendView3d').click();
    await visible('#bend3dPanel');
    assert.equal(await page.locator('#diagram').isVisible(),false,'3D selection hides only the original 2D illustration');
    assert.equal(await page.locator('#bendView3d').getAttribute('aria-pressed'),'true','3D toggle reports selection');
    const rendered=await page.evaluate(()=>{const c=document.getElementById('bend3dCanvas');return {
      width:c.width,height:c.height,alpha:c.getContext('2d').getImageData(2,2,1,1).data[3]};});
    assert.ok(rendered.width>250&&rendered.height>200&&rendered.alpha===255,'3D canvas draws its own background and conduit');
    await page.locator('#offsetPlane').selectOption('Right');
    const turned=await page.evaluate(()=>{
      const model=BendView3D.orient(BendView3D.single(current,angle,unit,v),current,id=>document.getElementById(id)?.value);
      return model.paths[0].points[2].p;});
    assert.ok(turned[1]>0&&Math.abs(turned[2])<.00001,'Rightward offset is actually displayed in sideways axis');
    await page.locator('#offsetPlane').selectOption('Up');
    await page.locator('#bend3dPanel button[aria-label="Rotate left"]').click();
    await page.locator('#bend3dPanel button[aria-label="Zoom in"]').click();
    await page.locator('button[data-field-page="measure"]').click();
    await visible('#diagram');
    assert.equal(await page.locator('#bend3dPanel').isVisible(),false,'Switch back to original 2D diagram');
    // innerText changes whitespace when the marks tab is collapsed. Compare the
    // underlying complete mark content, plus both displayed dimension values.
    assert.equal(await page.locator('#marks').textContent(),regularMarkContent,'2D/3D mode and direction never change physical marks or instructions');
    assert.deepEqual(await page.locator('#marks .markitem[data-mark] > div > span').allTextContents(),regularDimensions);
    await page.locator('#toolScreen .back').click();
    await visible('#benderConfig');
    assert.equal(await page.locator('#benderConfig').evaluate(el=>el.open),false,'Settings collapsed when returning');
    await page.locator('#benderConfig > summary').click();
    await page.locator('#shoeMethod').selectOption('other');
    await page.locator('button.bendbtn').filter({hasText:'Offset · far bend critical'}).click();
    await openBendInstructions();
    await page.locator('#fieldFocusToggle').click();
    await visible('#stepList');
    const otherSteps=await page.locator('#stepList').innerText();
    assert.ok(otherSteps.includes('manufacturer'),'Other brands direct the user to the manufacturer shoe procedure');
    assert.ok(!otherSteps.includes('HANDLE DOWN')&&!otherSteps.includes('HOOK still LEFT'),'Other shoe method suppresses unsupported Klein flip instruction');
    await page.locator('#toolScreen .back').click();
    await page.locator('#benderConfig > summary').click();
    await page.locator('#shoeMethod').selectOption('klein');
    await page.locator('button.bendbtn').filter({hasText:'Offset · far bend critical'}).click();
    await page.locator('#off').fill('2');
    await page.locator('#dist').fill('30');
    // Compare the actual pencil-mark dimensions, not innerText of the whole (initially hidden) instruction panel.
    // Chromium's innerText differs between hidden and rendered elements, even for unchanged DOM.
    const farMarks=()=>page.locator('#marks .marklegend .markitem[data-mark]').evaluateAll(cards=>cards.map(card=>({mark:card.dataset.mark,distance:card.querySelector('div > span').textContent.trim()})));
    const farMarksBeforeGuidance=await farMarks();
    assert.deepEqual(farMarksBeforeGuidance.map(item=>item.mark),['A','B'],'Both physical offset marks must exist');
    const farResultsBeforeGuidance=await page.locator('#results .result.cyan strong').allTextContents();
    assert.equal(farResultsBeforeGuidance.length,2);
    assert.deepEqual(farMarksBeforeGuidance.map(item=>item.distance),farResultsBeforeGuidance,'Pencil mark cards match the calculated dimensions');
    const stepTotal=await page.locator('#stepList li').count();
    assert.ok(stepTotal>=4,'Working calculator still has the complete field steps');
    assert.equal(await page.locator('#bendInstructions').isVisible(),false,'Measure tab keeps instructions out of the way');
    assert.equal(await page.locator('#fieldFocus').isVisible(),false,'Guide stays hidden until the Marks tab is requested');
    await openBendInstructions();
    await visible('#fieldFocus');
    assert.ok((await page.locator('#fieldFocusCount').innerText()).includes('Step 1 of'),'Beginner guide is already in one-step mode');
    assert.equal(await page.locator('#stepList').isVisible(),false,'One-step mode hides the full long list');
    await page.locator('#fieldFocusNext').click();
    assert.ok((await page.locator('#fieldFocusCount').innerText()).includes('Step 2 of'),'Next advances only the instruction');
    assert.ok((await page.locator('#fieldFocusText').innerText()).includes('START END'),'Step 2 explains measurements using START END');
    await page.locator('#fieldFocusToggle').click();
    await visible('#stepList');
    assert.deepEqual(await farMarks(),farMarksBeforeGuidance,'Guided mode never changes the physical mark calculation');
    assert.deepEqual(await page.locator('#results .result.cyan strong').allTextContents(),farResultsBeforeGuidance,'Guidance never changes the calculated mark values');
    await page.locator('#toolScreen .back').click();
    await page.locator('button.bendbtn').filter({hasText:'Three-bend saddle'}).first().click();
    await visible('#toolScreen.screen.active');
    await openBendInstructions();
    await page.locator('#fieldFocusToggle').click();
    await visible('#stepList');
    const saddleMarks=await page.locator('#stepList').innerText();
    for(const note of ['B FIRST','A SECOND','C THIRD','HOOK RIGHT','HANDLE DOWN']){
      assert.ok(saddleMarks.includes(note),'Saddle must identify correct three-bend sequence: '+note);
    }
    await page.locator('#toolScreen .back').click();
    await page.locator('button.bendbtn').filter({hasText:'Four-bend saddle'}).first().click();
    await visible('#toolScreen.screen.active');
    await openBendInstructions();
    await page.locator('#fieldFocusToggle').click();
    await visible('#stepList');
    const fourMarks=await page.locator('#stepList').innerText();
    for(const note of ['BEND A','BEND B','BEND C','BEND D','HOOK RIGHT','HANDLE DOWN']){
      assert.ok(fourMarks.includes(note),'Four-point saddle sequence: '+note);
    }
    await page.locator('#toolScreen .back').click();
    await page.locator('button.bendbtn').filter({hasText:'Back-to-back 90s'}).first().click();
    await visible('#toolScreen.screen.active');
    await openBendInstructions();
    await page.locator('#fieldFocusToggle').click();
    const backSteps=await page.locator('#stepList').innerText();
    assert.ok(backSteps.includes('BACK of the finished first 90°')&&backSteps.includes('Do not measure B from START END'),'Second STAR bend clearly changes measuring reference');
    await page.locator('#toolScreen .back').click();
    // Multi-bend mark math stays intact; only the step presentation changes.
    await openMultiFromMenu();
    await visible('#multiScreen.screen.active');
    await page.locator('#mbMarkCanvas .mark-overview svg').first().waitFor({state:'visible'});
    const multiCount=await page.locator('#mbSteps .advanced-mark').count();
    assert.ok(multiCount>=2,'Working multi-bend example produces numbered marks');
    const multiMarks=await page.locator('#mbMarkCanvas').textContent();
    await page.locator('#mbView3d').click();
    await visible('#mb3dPanel');
    assert.ok((await page.locator('#mb3dNote').innerText()).includes('SCHEMATIC ONLY'),'Advanced 3D states that the shape is not fabrication verified');
    assert.ok((await page.locator('#mb3dCanvas').evaluate(c=>c.width))>200,'Advanced 3D canvas renders');
    await page.locator('#mbView2d').click();
    await visible('#mb2dPanel');
    assert.equal(await page.locator('#mbMarkCanvas').textContent(),multiMarks,'Advanced switching preserves original stock marks');
    await visible('#mbFocusPanel');
    assert.equal(await page.locator('#mbSteps').isVisible(),false,'Focused multi-bend view reduces scrolling by default');
    await page.locator('#mbFocusNext').click();
    assert.ok((await page.locator('#mbFocusCount').innerText()).includes('Bend 2 of'),'Next highlights the second bend');
    assert.equal(await page.locator('#mbMarkCanvas').textContent(),multiMarks,'Focused mode does not recalculate marks');
    await page.locator('#mbView3d').click();
    await visible('#mb3dPanel');
    await page.locator('#multiScreen details:has(#mbStock) > summary').click();
    await visible('#mbStock');
    await page.locator('#mbStock').fill('121');
    await page.waitForFunction(()=>document.getElementById('mbWarnings').textContent.includes('CALCULATION NOT POSSIBLE'));
    assert.equal(await page.locator('#mbFocusPanel').isVisible(),false,'Invalid stock never leaves stale focused instructions');
    assert.equal(await page.locator('#mb3dCanvas').isVisible(),false,'Invalid stock clears 3D shape rather than showing a stale fabrication preview');
    await page.locator('#mbStock').fill('120');
    await visible('#mb3dCanvas');
    await visible('#mbFocusPanel');
    await page.locator('#mbFocusToggle').click();
    await page.locator('#mbSteps .advanced-mark').first().waitFor({state:'visible'});
    await page.locator('#mbView2d').click();
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:820});
      await checkNoOverflow('Stable conduit bender at '+width);
      if(width===320||width===390){
        await page.locator('#mbView3d').click();
        await visible('#mb3dCanvas');
        await checkNoOverflow('Rotatable 3D conduit preview at '+width);
        const ratio=await page.locator('#mb3dCanvas').evaluate(el=>el.getBoundingClientRect().width/window.innerWidth);
        assert.ok(ratio>0&&ratio<=1,'3D preview remains within the mobile viewport');
        if(width===390)await take('conduit-bender-3d-mobile.png');
        await page.locator('#mbView2d').click();
      }
      if(width===390)await take('conduit-bender-stable-mobile.png');
      if(width===1280)await take('conduit-bender-stable-desktop.png');
    }
    await page.setViewportSize({width:390,height:860});
    await page.locator('#runCreate').waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.getElementById('runCreate').disabled);
    await page.locator('#runName').fill('QA conduit run');
    await page.locator('#runCreate').click();
    assert.equal(await page.locator('#mbStock').inputValue(),'120');
    await page.locator('#mbStart').fill('18 1/2');await page.locator('#runFractionButtons button').filter({hasText:'⅜″'}).click();assert.equal(await page.locator('#mbRise').inputValue(),'3/8');await page.locator('#mbAngle').selectOption('10');
    await page.locator('#mbAddButton').click();
    assert.equal(await page.locator('#mbSteps .advanced-mark').count(),2);
    await page.locator('#runSave').click();
    await page.locator('#runAddPiece').click();
    assert.equal(await page.locator('#mbSteps .advanced-mark').count(),0);
    await page.locator('#mbStock').fill('72 1/2');
    await page.locator('#runSave').click();
    assert.match(await page.locator('#runTotals').innerText(),/2 pieces.*192 1\/2/);
    await page.reload();await openMultiFromMenu();
    await page.waitForFunction(()=>!document.getElementById('runOpen').disabled);
    await page.locator('#runSelect').selectOption({label:'QA conduit run · 2 pieces'});
    await page.locator('#runOpen').click();
    assert.equal(await page.locator('#mbSteps .advanced-mark').count(),2);
    await page.getByRole('button',{name:'Open piece 2',exact:true}).click();
    assert.equal(await page.locator('#mbStock').inputValue(),'72 1/2');
    page.once('dialog',dialog=>dialog.accept());await page.locator('#runDelete').click();
    await goto('/electrician-calculator.html');
    await page.locator('[data-mode="tape"]').click();
    await page.locator('#measureA').fill('6 ft 2 3/8 in');
    await page.locator('#measureB').fill('3/8');
    await page.locator('#tapeCalc').click();
    assert.equal(await page.locator('#result').innerText(),'6′ 2 3/4″');
    await page.locator('#title').fill('QA tape calculation');await page.locator('#save').click();
    await page.locator('#savedTab').click();assert.match(await page.locator('#records').innerText(),/QA tape calculation/);
    await page.reload();await page.locator('#savedTab').click();assert.match(await page.locator('#records').innerText(),/QA tape calculation/);
    await page.locator('#historyTab').click();page.once('dialog',d=>d.accept());await page.locator('#clear').click();
    await page.locator('#savedTab').click();assert.match(await page.locator('#records').innerText(),/QA tape calculation/);
    await page.locator('#records button').filter({hasText:'Open'}).click();assert.equal(await page.locator('#measureA').inputValue(),'6 ft 2 3/8 in');
    await checkNoOverflow('Electrician calculator @390px');
    // Disable network while keeping the page loaded; calculation and local saves must still work.
    await context.setOffline(true);try{await page.locator('[data-mode="electrical"]').click();await page.locator('#formula').selectOption('ohmI');await page.locator('#formulaInput0').fill('120');await page.locator('#formulaInput1').fill('12');await page.locator('#electricalCalc').click();assert.equal(await page.locator('#result').innerText(),'10 A');}finally{await context.setOffline(false)}
    await goto('/receptacle-planner.html');
    await page.locator('#receptacle-form button[type="submit"],#receptacle-form button.primary').click();
    assert.match(await page.locator('#room-count').innerText(),/6 preliminary locations/);
    await page.locator('#room-view').selectOption('3d');
    assert.ok(await page.locator('#room-drawing line').count()>0);
    await page.locator('[name="kind"]').selectOption('hall');
    await page.locator('[name="length"]').fill('10');
    await page.locator('[name="width"]').fill('1.2');
    await page.locator('#receptacle-form button.primary').click();
    assert.match(await page.locator('#room-count').innerText(),/2 preliminary locations/);
    await checkNoOverflow('Receptacle planner mobile');
    await goto('/service-mast-planner.html');
    assert.equal(await page.locator('#layout').count(),0);
    await page.locator('#mast button').click();
    assert.match(await page.locator('#mast-result').innerText(),/Guying check: unknown/);
    await page.locator('#mast [name="span"]').fill('31');
    await page.locator('#mast button').click();
    assert.match(await page.locator('#mast-result').innerText(),/Guying check: required/);
    await page.locator('#mast-view').selectOption('3d');
    assert.ok(await page.locator('#mast-drawing line').count()>0);
    await checkNoOverflow('Service mast planner mobile');
    await goto('/overhead-layout.html');
    assert.equal(await page.locator('#mast').count(),0);
    assert.equal(await page.locator('a[href="/service-mast-planner.html"]').count(),1);
    await page.locator('#layout button').click();
    assert.match(await page.locator('#layout-result').innerText(),/Horizontal spans:/);
    assert.equal(await page.locator('#pole-plan').isVisible(),true);
    await checkNoOverflow('Overhead distribution planner mobile');
    await goto('/field-suite.html#bend');
    await page.waitForURL('**/bend-calcs.html');
    await goto('/field-suite.html#code');
    await visible('#codeSearch');
    assert.equal(await page.locator('#tabbar').count(),0);
    assert.ok(await page.locator('#codeResults a').count()>0);
    await goto('/field-suite.html#quote');
    await visible('#view-quote.view.active');
    await checkNoOverflow('Jobsite tools @390px');
    await take('jobsite-390.png');

    await goto('/start.html');
    await page.keyboard.press('Tab');
    const focusTag=await page.evaluate(()=>document.activeElement.tagName);
    assert.ok(['A','BUTTON','INPUT'].includes(focusTag),'Keyboard navigation finds interactive element');
    await page.evaluate(()=>{document.body.style.zoom='1.3';});
    await checkNoOverflow('Zoomed tool launcher @390px');
    await take('tool-finder-390-zoom.png');


    // Power task routes must show only their selected worksheet.
    await page.setViewportSize({width:1280,height:820});
    for(const id of ['generator','bar','drop','dwelling-voltage-drop','service','bond','continuous-load','termination-review']){
      await goto('/power-design.html#'+id);
      await visible('#'+id);
      assert.equal(await page.locator('#power-workspace > section:visible').count(),1,'Only selected power worksheet is visible: '+id);
      assert.equal(await page.locator('#power-index').isVisible(),false);
    }
    await goto('/power-design.html#bar');
    await visible('#bar-drawing rect');
    await page.locator('#busbar button[type=submit]').click();
    const out=page.locator('#busbar-out');
    assert.ok((await out.innerText()).includes('300.00 mm²'));
    assert.ok((await out.innerText()).includes('465.1 A'));
    const original=await out.innerText();
    await page.locator('[data-bar-view="3d"]').click();
    await visible('#bar-orbit');
    assert.equal(await page.locator('#bar-drawing polygon').count(),6);
    const barBeforeRotate=await page.locator('#bar-drawing').innerHTML();
    await page.locator('#bar-yaw').focus();
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await page.locator('#bar-drawing').innerHTML(),barBeforeRotate,'Model rotates');
    assert.equal(await out.innerText(),original,'Rotation does not recalculate');
    await page.locator('[data-bar-view="2d"]').click();
    assert.equal(await page.locator('#bar-orbit').isVisible(),false);
    await visible('#bar-drawing rect');
    await page.locator('#busbar [name=material]').selectOption('aluminum');
    assert.ok((await out.innerText()).includes('Inputs changed'));
    await page.locator('#busbar button[type=submit]').click();
    assert.ok((await out.innerText()).includes('325.6 A'));
    await page.locator('#busbar [name=thickness]').fill('7');
    await page.locator('#busbar button[type=submit]').click();
    assert.ok((await out.innerText()).includes('Not applicable'));
    assert.ok(!(await out.innerText()).includes('325.6 A'));
    await page.locator('#busbar [name=width]').fill('0');
    assert.equal(await page.locator('#bar-drawing rect').count(),0,'Invalid dimensions clear geometry');
    assert.ok(!(await out.innerText()).includes('350.00'));
    await page.locator('#busbar [name=width]').fill('50');
    await page.locator('#busbar [name=thickness]').fill('6');
    await page.locator('#busbar button[type=submit]').click();
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:820});
      await page.locator('[data-bar-view="2d"]').click();
      await checkNoOverflow('Busbar 2D @'+width);
      if(width===390)await take('busbar-2d-mobile.png');
      await page.locator('[data-bar-view="3d"]').click();
      await checkNoOverflow('Busbar 3D @'+width);
      if(width===390||width===1280)await take('busbar-3d-'+width+'.png');
    }
    await goto('/power-design.html');
    await visible('#power-index');
    assert.equal(await page.locator('#power-workspace > section:visible').count(),0);
    await page.locator('#power-index a[href="#bar"]').click();
    await page.waitForURL('**/power-design.html#bar');
    await page.locator('#bar').waitFor({state:'visible'});
    assert.equal(await page.locator('#power-workspace > section:visible').count(),1,'Index navigation opens only the chosen worksheet');
    console.log('Power worksheet isolation and busbar 2D/3D interactive model passed.');

    // Feed must distinguish loading, genuine source failures and filters.
    let newsMode='waiting';
    const bulletin={id:'fixture',type:'OESC Bulletin',source:'Electrical Safety Authority',title:'Fixture bulletin',summary:'Public sample bulletin',url:'https://esasafe.com/assets/fixture.pdf',dateLabel:'October 2026',bulletinNumber:'10-22',severity:'IMPORTANT',severityColor:'#d97706',severityReason:'Title-based classification'};
    await page.route('**/api/public/news/electrical',async route=>{
      if(newsMode==='network'){await route.fulfill({status:503,json:{}});return}
      await route.fulfill({json:{polledAt:newsMode==='waiting'?'1970-01-01T00:00:00Z':'2026-11-28T12:00:00Z',items:newsMode==='waiting'?[]:[bulletin],status:newsMode==='waiting'?'Waiting for first poll':newsMode==='partial'?'OESC bulletin source unavailable; showing previously retrieved items':'ok',disclaimer:'App-generated classification'}});
    });
    await goto('/news.html');
    await page.waitForFunction(()=>document.getElementById('checked').textContent.includes('Initial source check'));
    newsMode='ok';
    await page.locator('#refresh').click();
    await page.locator('#feed .item').waitFor({state:'visible'});
    assert.equal(await page.locator('#feed .item h3 a').getAttribute('href'),bulletin.url);
    await page.locator('[data-filter="urgent"]').click();
    assert.ok((await page.locator('#feed').innerText()).includes('No items match'));
    await page.locator('[data-filter="all"]').click();
    newsMode='partial';
    await page.locator('#refresh').click();
    await page.waitForFunction(()=>document.getElementById('source-status').textContent.includes('previously retrieved'));
    await visible('#feed .item');
    newsMode='network';
    await page.locator('#refresh').click();
    await page.waitForFunction(()=>document.getElementById('source-status').textContent.includes('Connection unavailable'));
    await visible('#feed .item');
    await checkNoOverflow('Electrical bulletin feed');
    await page.unroute('**/api/public/news/electrical');
    console.log('Electrical bulletin feed: initial loading, official links, filters, cached partial outage and failed-request retention passed.');

    // Save a real guided calculation into a private project; then retrieve the exact snapshot.
    const archived=[];
    const projectFixture={id:'project-qa',revision:1,deleted:false,data:{name:'QA installation project'}};
    await page.route('**/api/sync/projects',route=>route.fulfill({json:[projectFixture]}));
    await page.route('**/api/sync/calculationRecords/batch',async route=>{
      const req=route.request().postDataJSON().records[0];
      assert.equal(req.data.projectId,projectFixture.id);
      assert.equal(req.data.codeComplianceVerified,false);
      assert.equal(req.revision,0);if(req.data.page==='/guided-calculators.html')assert.equal(req.data.inputs.x_kva.value,'75');else if(req.data.page==='/power-design.html'){if(req.data.route.endsWith('#bar')){assert.equal(req.data.inputs.width.value,'50');assert.equal(req.data.reportedResults.areaMm2,300);assert.equal(req.data.reportedResults.mathSteps.length,2);}}
      const saved={id:req.id,revision:1,data:req.data,deleted:false,updatedAt:'2026-11-28T12:00:00Z'};
      archived.push(saved);await route.fulfill({json:{accepted:[saved],conflicts:[]}});
    });
    await page.route('**/api/sync/calculationRecords',route=>route.fulfill({json:archived}));
    await goto('/guided-calculators.html?tool=xfmr');
    await page.locator('#xfmr button').filter({hasText:'Calculate & explain'}).click();
    const exact=await page.locator('#o_xfmr').textContent();
    const savePanel=page.locator('.ewb-result-panel:has(+ #o_xfmr) .ewb-project-save');
    await savePanel.getByRole('button',{name:'Save calculation to project',exact:true}).click();
    await savePanel.getByRole('combobox').selectOption(projectFixture.id);
    await savePanel.getByRole('textbox',{name:'Calculation notes'}).fill('T1 inspector reference');
    await savePanel.getByRole('button',{name:'Save exact calculation'}).click();
    await page.waitForFunction(()=>document.querySelector('.ewb-project-status')?.textContent.includes('Saved to QA installation project'));
    assert.equal(archived.length,1);assert.equal(archived[0].data.rawResult,exact);
    await page.locator('#xfmr button').filter({hasText:'Calculate & explain'}).click();
    await page.locator('#x_kva').fill('50');
    assert.ok(await savePanel.getByRole('button',{name:'Save calculation to project',exact:true}).isDisabled(),'Edited result cannot be archived');
    await goto('/project-calculations.html');
    await page.locator('#records .record').waitFor({state:'visible'});
    assert.ok((await page.locator('#records').innerText()).includes('T1 inspector reference'));
    assert.equal(await page.locator('#records .record > pre').textContent(),exact);
    await page.locator('#search').fill('nonmatching');
    assert.equal(await page.locator('#records .record').count(),0);
    const downloadPromise=page.waitForEvent('download');
    await page.locator('#export').click();
    const archiveDownload=await downloadPromise;
    const savedJson=JSON.parse(fs.readFileSync(await archiveDownload.path(),'utf8'));
    assert.equal(savedJson.records.length,1,'Complete project export ignores search filter');
    assert.equal(savedJson.records[0].data.rawResult,exact);
    await page.locator('#search').fill('');
    await page.setViewportSize({width:390,height:820});
    await checkNoOverflow('Project calculation report mobile');
    await take('project-calculations-mobile.png');
    console.log('Project calculation save, stale result rejection, retrieval and complete export passed.');
    await goto('/power-design.html#bar');
    await page.locator('#busbar button[type=submit]').click();
    const barSave=page.locator('#bar .ewb-project-save');
    await barSave.getByRole('button',{name:'Save calculation to project',exact:true}).click();
    await barSave.getByRole('combobox').selectOption(projectFixture.id);
    await barSave.getByRole('button',{name:'Save exact calculation'}).click();
    await page.waitForFunction(()=>document.querySelector('#bar .ewb-project-status')?.textContent.includes('Saved to QA installation project'));
    assert.equal(archived.length,2);
    await page.locator('#busbar button[type=submit]').click();
    await page.locator('#busbar [name=width]').fill('60');
    assert.equal(await barSave.count(),0,'Edited standalone result is not archivable');
    await goto('/project-calculations.html');
    await page.waitForFunction(()=>document.querySelectorAll('#records .record').length===2);
    assert.ok((await page.locator('#records').innerText()).includes('Area = width × thickness'));
    assert.ok((await page.locator('#records').innerText()).includes('Substitution: 50 × 6'));
    await checkNoOverflow('Project power worksheet evidence report');
    console.log('Busbar calculation archive: exact inputs, math steps, stale invalidation and report retrieval passed.');
    // Each remaining power form must calculate, offer a project snapshot, and preserve original fields.
    for(const fixture of [
      {hash:'generator',form:'standby',values:{kw:'10',kva:'12',starting:'20',ratedKw:'15',ratedKva:'18',ats:'100',normal:'100'},result:'Running current: 50.0 A',evidence:'loadA',expected:50},
      {hash:'drop',form:'voltage-path',values:{segments:'30, 40, 1.25'},result:'Total drop: 1.25%',evidence:'total',expected:1.25},
      {hash:'dwelling-voltage-drop',form:'dwelling-drop',values:{length:'20',limit:'40',eligible:true},result:'within the entered Table 68 limit',evidence:'marginM',expected:20},
      {hash:'service',form:'service-capacity',values:{existing:'100',additional:'20',rating:'200',basisConfirmed:true},result:'Remaining capacity: 80 A',evidence:'margin',expected:80},
      {hash:'bond',form:'bonding',values:{ocpd:'200'},result:'Table 16 lookup basis: 200 A',evidence:'amps',expected:200},
      {hash:'continuous-load',form:'continuous',values:{device:'200',ampacity:'200'},result:'Limiting continuous load: 160.00 A',evidence:'limit',expected:160},
      {hash:'termination-review',form:'termination',values:{equipment:'100'},result:'Equipment termination basis: 60',evidence:'terminationColumnC',expected:60}
    ]){
      await goto('/power-design.html#'+fixture.hash);
      const form=page.locator('#'+fixture.form);
      for(const [name,value] of Object.entries(fixture.values)){
        const field=form.locator('[name="'+name+'"]');if(typeof value==='boolean')await field.setChecked(value);else await field.fill(value);
      }
      await form.locator('button').click();
      const output=page.locator('#'+fixture.form+'-out');
      assert.ok((await output.innerText()).includes(fixture.result),fixture.hash+' calculated expected value');
      const action=page.locator('#'+fixture.hash+' .ewb-project-save');
      assert.equal(await action.locator('.ewb-project-form').isVisible(),false,'Save controls collapsed by default');
      await action.getByRole('button',{name:'Save calculation to project',exact:true}).click();
      await action.getByRole('combobox').selectOption(projectFixture.id);
      await action.getByRole('button',{name:'Save exact calculation'}).click();
      await page.waitForFunction(id=>document.querySelector('#'+id+' .ewb-project-status')?.textContent.includes('Saved to QA installation project'),fixture.hash);
      const last=archived.at(-1).data;
      assert.ok(last.route.endsWith('#'+fixture.hash),'Saved record belongs to active worksheet');
      assert.equal(last.reportedResults[fixture.evidence],fixture.expected,fixture.hash+' exact numeric evidence');
      assert.equal(last.rawResult,await output.textContent());
    }
    assert.equal(archived.length,9,'Guided transformer and all eight power worksheets archived');
    console.log('All eight standalone power worksheets: calculation and archive evidence passed.');
    // Archive the actual field layouts and regenerate their schematic report drawings.
    async function saveFieldSnapshot(hostId){
      const host=page.locator('#'+hostId);
      await host.getByRole('combobox').selectOption(projectFixture.id);
      await host.getByRole('button',{name:'Save exact calculation'}).click();
      await page.waitForFunction(id=>document.querySelector('#'+id+' .ewb-project-status')?.textContent.includes('Saved to QA installation project'),hostId);
      return archived.at(-1).data;
    }
    await goto('/bend-calcs.html');
    await page.locator('button.bendbtn').filter({hasText:'Offset · far bend critical'}).click();
    await page.locator('#diagramAngle').selectOption('30');
    await page.locator('#off').fill('2');await page.locator('#dist').fill('30');
    // On narrow screens the archive action lives in the Details tab.
    const bendDetails=page.locator('#fieldTabs button[data-field-page="details"]');
    if(await bendDetails.isVisible()) await bendDetails.click();
    await page.locator('#bendPrepareRecord').click();
    const savedBend=await saveFieldSnapshot('bendRecordHost');
    assert.equal(savedBend.page,'/bend-calcs.html');
    assert.equal(savedBend.inputs.off.value,'2');
    assert.equal(savedBend.reportedResults.kind,'bendLayout');
    assert.ok(savedBend.rawResult.includes('spacing = offset'));
    assert.ok(savedBend.reportedResults.geometry.paths.length>0);
    // Prepare then change an actual measurement; the archived snapshot must not be posted.
    await page.locator('#bendPrepareRecord').click();
    await page.locator('#bendRecordHost select').selectOption(projectFixture.id);
    const bendMeasure=page.locator('#fieldTabs button[data-field-page="measure"]');
    if(await bendMeasure.isVisible()) await bendMeasure.click();
    await page.locator('#off').fill('3');
    if(await bendDetails.isVisible()) await bendDetails.click();
    await page.locator('#bendRecordHost').getByRole('button',{name:'Save exact calculation'}).click();
    assert.equal(archived.length,10);
    assert.ok((await page.locator('#bendRecordHost .ewb-project-status').innerText()).includes('Inputs changed'));
    await page.evaluate(()=>openMulti());
    await page.locator('#multiPrepareRecord').click();
    const savedMulti=await saveFieldSnapshot('multiRecordHost');
    assert.equal(savedMulti.reportedResults.kind,'multiBendLayout');
    assert.ok(savedMulti.reportedResults.operations.length>0);
    assert.ok(savedMulti.rawResult.includes('MULTI-BEND PIPE LAYOUT'));
    await goto('/pull-box-calcs.html');
    // The archive action is inside the collapsed fabrication worksheet.
    if (!(await page.locator('#fieldFab').evaluate(e=>e.open))) await page.locator('#fieldFab > summary').click();
    await visible('#pullBoxPrepareRecord');
    await page.locator('#pullBoxPrepareRecord').click();
    const savedBox=await saveFieldSnapshot('pullBoxRecordHost');
    assert.equal(savedBox.reportedResults.kind,'pullBoxLayout');
    assert.equal(savedBox.reportedResults.minimumInsideMm.width,424);
    assert.ok(savedBox.reportedResults.wallPlans.Left.holes.length>0);
    assert.ok(savedBox.rawResult.includes('NOT A DRILLING TEMPLATE'));
    await goto('/project-calculations.html');
    await page.waitForFunction(()=>document.querySelectorAll('#records .record').length===12);
    assert.ok(await page.locator('#records .archive-sketch').count()>=4,'Archived bend and box illustrations regenerated');
    await checkNoOverflow('Field layout archive report mobile');
    await take('field-layout-archive.png');
    console.log('Field archive: single and multiple bends, pull-box schedule, stale input protection and saved coordinate drawings passed.');
    // Save underground inputs and the actual Appendix D screen without resetting it.
    await goto('/burial-depth.html');
    await page.locator('#plannedCover').fill('400');
    await page.locator('details:has(#appendixArrangement) > summary').click();
    await page.locator('#appendixArrangement').selectOption('D9');
    await page.locator('#appendixAmps').fill('120');
    await page.locator('#appendixLoad').fill('100');
    await page.locator('#appendixMaxCover').fill('900');
    await page.locator('#appendixConfirmed').setChecked(true);
    await page.locator('#burialPrepareRecord').click();
    const burialRecord=await saveFieldSnapshot('burialRecordHost');
    assert.equal(burialRecord.page,'/burial-depth.html');
    assert.equal(burialRecord.reportedResults.burial.referenceCoverMm,450);
    assert.equal(burialRecord.reportedResults.burial.estimatedTrenchBottomMm,588);
    assert.equal(burialRecord.reportedResults.burial.deltaMm,-50);
    assert.equal(burialRecord.reportedResults.appendix.result.status,'outside-cover');
    assert.equal(burialRecord.inputs.appendixConfirmed.value,true);
    assert.ok(burialRecord.rawResult.includes('Do not proceed'));
    await page.locator('#plannedCover').fill('600');
    await page.locator('#appendixConfirmed').setChecked(true);
    await page.locator('#burialPrepareRecord').click();
    const burialOk=await saveFieldSnapshot('burialRecordHost');
    assert.equal(burialOk.reportedResults.appendix.result.marginA,20);
    assert.equal(burialOk.reportedResults.burial.plannedTrenchBottomMm,738);
    // A change after preparation must not be posted.
    await page.locator('#burialPrepareRecord').click();
    await page.locator('#burialRecordHost select').selectOption(projectFixture.id);
    await page.locator('#plannedCover').fill('650');
    await page.locator('#burialRecordHost').getByRole('button',{name:'Save exact calculation'}).click();
    assert.equal(archived.length,14);
    assert.ok((await page.locator('#burialRecordHost .ewb-project-status').innerText()).includes('Inputs changed'));
    await goto('/strut-rack-builder.html');
    await page.locator('#rackPrepareRecord').click();
    const rackRecord=await saveFieldSnapshot('rackRecordHost');
    assert.equal(rackRecord.page,'/strut-rack-builder.html');
    const rack=rackRecord.reportedResults.rack;
    assert.equal(rack.widthMm,1175);assert.equal(rack.heightMm,1200);
    assert.equal(rack.postCount,3);assert.equal(rack.totalStrutMm,7300);
    assert.ok(rack.hardware.length>0&&rack.stockPlan.bars.length>0);
    assert.ok(rackRecord.rawResult.includes('NOMINAL CUT LIST'));
    await page.locator('#rackPrepareRecord').click();
    await page.locator('#rackRecordHost select').selectOption(projectFixture.id);
    await page.locator('details:has(#gap) > summary').click();await page.locator('#gap').fill('100');
    await page.locator('#rackRecordHost').getByRole('button',{name:'Save exact calculation'}).click();
    assert.equal(archived.length,15);
    assert.ok((await page.locator('#rackRecordHost .ewb-project-status').innerText()).includes('Inputs changed'));
    await goto('/project-calculations.html');
    await page.waitForFunction(()=>document.querySelectorAll('#records .record').length===15);
    assert.equal(await page.locator('svg[aria-label="Archived burial section, schematic not to scale"]').count(),2);
    assert.equal(await page.locator('svg[aria-label="Archived Appendix D arrangement, schematic"]').count(),2);
    assert.equal(await page.locator('svg[aria-label="Archived rack front elevation, conceptual"]').count(),1);
    await checkNoOverflow('Burial and rack archive mobile');
    await take('burial-rack-archive.png');
    console.log('Burial and rack evidence: actual appendix status, dimensions, material schedule, stale protection and drawings passed.');





    // Credentials UI uses synthetic documents only. Server authorization is tested in Java.
    let credentialItems=[],credentialUpload=false;
    const fakeCredential={id:'test-cert',title:'309A Certificate of Qualification',issuer:'Test issuer',category:'TRADE_LICENCE',issuedOn:'2026-01-01',expiresOn:'2027-01-01',sizeBytes:32,shared:false};
    await page.route('**/api/profile/credentials',async route=>{
      if(route.request().method()==='POST'){
        assert.equal(route.request().headers()['x-ewb-credential-action'],'1');
        assert.ok(route.request().headers()['content-type'].startsWith('multipart/form-data'));assert.equal(route.request().headers()['x-ewb-credential-notice'],'2026-11-v1');
        credentialUpload=true;credentialItems=[{...fakeCredential}];await route.fulfill({status:201,json:{id:'test-cert'}});return;
      }
      await route.fulfill({json:{organization:'QA Electrical',organizationId:'qa-owner',membershipAddedAt:'2026-11-01T12:00:00Z',items:credentialItems,enabled:true,enterpriseEnabled:true,maxFiles:10,maxBytes:2097152}});
    });
    await page.route('**/api/profile/credentials/test-cert/sharing',async route=>{
      const data=route.request().postDataJSON();
      assert.equal(data.organizationId,'qa-owner');assert.equal(data.membershipAddedAt,'2026-11-01T12:00:00Z');
      assert.equal(route.request().headers()['x-ewb-credential-action'],'1');
      credentialItems[0].shared=data.shared;await route.fulfill({json:{shared:data.shared}});
    });
    let mfaVerified=false;
    await page.route('**/api/enterprise/credentials/security',route=>route.fulfill({json:{enrolled:true,verified:mfaVerified}}));
    await page.route('**/api/enterprise/credentials/verify',route=>{assert.equal(route.request().postDataJSON().code,'123456');mfaVerified=true;return route.fulfill({json:{expiresAt:Math.floor(Date.now()/1000)+300}})});
    await page.route('**/api/enterprise/credentials/lock',route=>{mfaVerified=false;return route.fulfill({json:{locked:true}})});
    await page.route('**/api/enterprise/members/qa-worker/credentials',route=>{assert.ok(mfaVerified);return route.fulfill({json:credentialItems.filter(c=>c.shared)})});
    await goto('/trade-credentials.html');
    await page.locator('#uploadPanel').waitFor({state:'visible'});
    await page.locator('[name="category"]').selectOption('TRADE_LICENCE');
    await page.locator('[name="title"]').fill(fakeCredential.title);
    await page.locator('[name="issuer"]').fill(fakeCredential.issuer);
    await page.locator('[name="file"]').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 synthetic test only')});
    await page.locator('#noticeAck').check();
    await page.locator('#uploadButton').click();
    await page.locator('#items .record').waitFor({state:'visible'});
    assert.ok(credentialUpload);
    assert.ok((await page.locator('#items').innerText()).includes('Private'));
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Share with current organization'}).click();
    await page.getByRole('button',{name:'Stop sharing'}).waitFor({state:'visible'});
    assert.ok((await page.locator('#items').innerText()).includes('Shared with QA Electrical'));
    await goto('/trade-credentials.html?member=qa-worker');
    await page.locator('#mfaCode').waitFor({state:'visible'});
    assert.equal(await page.locator('#items .record').count(),0);
    await page.locator('#mfaCode').fill('123456');
    await page.getByRole('button',{name:'Verify authenticator'}).click();
    await page.locator('#items .record').waitFor({state:'visible'});
    assert.equal(await page.locator('#uploadPanel').isVisible(),false);
    assert.equal(await page.locator('#items button').count(),0,'Enterprise view is read-only');
    assert.ok((await page.getByRole('link',{name:'Download document'}).getAttribute('href')).startsWith('/api/enterprise/members/qa-worker/credentials/'));
    await checkNoOverflow('Enterprise credentials mobile');
    await page.locator('#mfaLock').click();await page.locator('#mfaCode').waitFor({state:'visible'});assert.equal(await page.locator('#items .record').count(),0);
    await goto('/trade-credentials.html');
    await page.getByRole('button',{name:'Stop sharing'}).waitFor({state:'visible'});
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Stop sharing'}).click();
    await page.getByRole('button',{name:'Share with current organization'}).waitFor({state:'visible'});
    await goto('/trade-credentials.html?member=qa-worker');
    await page.locator('#mfaCode').fill('123456');await page.getByRole('button',{name:'Verify authenticator'}).click();
    await page.waitForFunction(()=>document.getElementById('items').textContent.includes('No credentials currently shared'));
    console.log('Credential UI: private upload, explicit consent, read-only team view and revocation passed.');
    await goto('/motor-starter-selector.html');
    await page.evaluate(()=>sessionStorage.setItem('ewb.assistant.motorDraft',JSON.stringify({family:'ac_induction_3',motorVolts:575,fla:15,hp:10,expires:Date.now()+300000})));
    await goto('/motor-starter-selector.html?assistantDraft=1');
    await visible('#motorAssistantOffer');
    assert.equal(await page.locator('#volts').inputValue(),'600','Offer does not replace example before acceptance');
    assert.ok((await page.locator('#motorAssistantText').innerText()).includes('10 hp'),'Offered nameplate preserves optional horsepower');
    await page.locator('#motorAssistantApply').click();
    assert.equal(await page.locator('#motorVolts').inputValue(),'575');
    assert.equal(await page.locator('#fla').inputValue(),'15');
    const motorHp=await page.locator('#hp').inputValue();
    const hpDiagnostic=await page.locator('#hp').evaluate(e=>({value:e.value,valueAsNumber:String(e.valueAsNumber),type:e.type,formFieldMatches:e.form?.elements.namedItem('hp')===e,idCount:document.querySelectorAll('[id="hp"]').length,offer:document.getElementById('motorAssistantText').textContent,offerHidden:document.getElementById('motorAssistantOffer').hidden}));
    assert.equal(motorHp,'10','Horsepower import: '+JSON.stringify(hpDiagnostic)+'; runtime errors: '+issues.join(' | '));
    assert.equal(await page.locator('#volts').inputValue(),'');
    assert.equal(await page.locator('#supply').inputValue(),'');
    await page.locator('#calculate').click();
    assert.ok((await page.locator('#errors').innerText()).includes('confirm review'));
    const motorChoices={supply:'ac3',leads:'3',goal:'simple',load:'normal',installation:'standard',motorDuty:'continuous'};
    for(const [id,value] of Object.entries(motorChoices))await page.locator('#'+id).selectOption(value);
    for(const [id,value] of Object.entries({volts:'600',startsHour:'2',startSeconds:'8',deratingPct:'100'}))await page.locator('#'+id).fill(value);
    await page.locator('#motorAssistantConfirmed').check();
    await page.locator('#calculate').click();
    await visible('#result');
    await page.locator('#fla').fill('16');
    assert.equal(await page.locator('#motorAssistantConfirmed').isChecked(),false);
    assert.equal(await page.locator('#result').isVisible(),false);
    await page.locator('#reset').click();
    assert.equal(await page.locator('#volts').inputValue(),'600','Reset restores the standalone supply example');
    assert.equal(await page.locator('#hp').inputValue(),'','Reset clears imported optional horsepower');
    assert.equal(await page.locator('#motorAssistantReview').isVisible(),false,'Reset exits assistant review mode');
    assert.equal(await page.locator('#motorAssistantOffer').isVisible(),false);
    assert.equal(issues.length,0,'Unexpected browser runtime exceptions: '+issues.join(' | '));
    console.log('BROWSER QA PASS: search, categories, favourites, recent, account isolation, guided deep links, local draft save/restore/export/delete, field deep links, mobile overflow and keyboard focus.');
  } finally {
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(e=>{console.error('BROWSER QA FAILED:',e.stack||e);process.exitCode=1;});
