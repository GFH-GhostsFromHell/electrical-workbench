'use strict';
// Focused tests for contextual review, stale approvals, and exact sharing consent.
// Real calculation pages plus a synthetic calculator; fake local model only.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../portal/src/main/resources/static');
const fixture = `<!doctype html><html><head><meta charset="utf-8"><title>Test calculator</title><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body><header><nav></nav></header><main><h1>Test calculator</h1><fieldset><legend>Inputs</legend>
<label for="temperature">Ambient temperature (°C)</label><input id="temperature" type="number" min="-30" max="90" value="25">
<label for="primary">Primary voltage (V)</label><input id="primary" type="number" min="1" value="600">
<label for="secondary">Secondary voltage (V)</label><input id="secondary" type="number" min="1" value="208">
<label for="project">Project name</label><input id="project" value="PRIVATE-987">
<label for="run">Required length (m)</label><input id="run" required type="number" min="0">
<button type="button" onclick="document.getElementById('result').textContent='Temperature '+document.getElementById('temperature').value+' °C'">Calculate</button>
<output id="result">Not calculated</output><output id="other-result">Customer: PRIVATE-123</output>
</fieldset></main><script src="/ai-assist.js" defer></script></body></html>`;
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
let sharing = false, sent = [], slow = false;
const server = http.createServer((q,r)=>{
  const name=q.url.split('?')[0], json=x=>{r.writeHead(200,{'Content-Type':'application/json'});r.end(JSON.stringify(x));};
  if(name==='/api/chatgpt/status') return json({sharingEnabled:sharing});
  if(name==='/api/chatgpt/models' && sharing) return json({models:[{slug:'fake'}]});
  if(name==='/api/chatgpt/respond' && sharing) { let b='';q.on('data',x=>b+=x);q.on('end',()=>{sent.push(JSON.parse(b));setTimeout(()=>json({text:'Synthetic reply only.\nSET: Ambient temperature (°C) = -10 °C'}),slow?900:0);});return; }
  if(name.startsWith('/api/')){r.writeHead(404);return r.end();}
  if(name==='/review-fixture.html'){r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return r.end(fixture);}
  const f=path.join(root,path.basename(name)); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}
  r.writeHead(200,{'Content-Type':types[path.extname(f)]||'text/plain'});fs.createReadStream(f).pipe(r);
});
(async()=>{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox']});
  const open=async(at,width=390,theme='daylight')=>{
    const ctx=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'});
    await ctx.addInitScript(t=>localStorage.setItem('ewb.theme.v1',t),theme);
    const p=await ctx.newPage();p.errors=[];p.on('pageerror',e=>p.errors.push(String(e)));
    await p.goto(base+at);
    await p.locator('#ewb-assist #expand').waitFor();
    assert.equal(await p.locator('#ewb-assist #panel').first().isVisible(),false,'starts collapsed');
    assert.equal(await p.locator('#ewb-assist #expand').getAttribute('aria-expanded'),'false');
    await p.locator('.ewb-assist-spot .opener').first().click();
    await p.waitForFunction(()=>window.EWBAssist && document.querySelector('#ewb-assist').shadowRoot.querySelector('#where').textContent.length>0);
    return p;
  };
  const ask=async(p,text)=>{await p.locator('#ewb-assist #ask').fill(text);await p.locator('#ewb-assist #go').click();await p.waitForTimeout(100);};
  const more=p=>p.locator('#ewb-assist #more'), status=p=>p.locator('#ewb-assist #say');
  const button=(p,name)=>more(p).getByRole('button',{name,exact:true});
  const edit=async(p,id,value)=>p.locator(id).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},value);
  try{
    // Current shared circuit calculator: no stale relative or absolute draft can overwrite a manual edit.
    const p=await open('/circuit-sizing.html',1200);
    const run=p.locator('#oneWayLengthM'), initial=await run.inputValue();
    assert.equal(await p.locator('#ewb-assist').evaluate(e=>!!e.closest('main')),true);
    assert.notEqual(await p.locator('#ewb-assist #panel').evaluate(e=>getComputedStyle(e).position),'fixed');
    assert.equal(await p.locator('#ewb-assist #expand').getAttribute('aria-expanded'),'true');
    await p.locator('#ewb-assist #code').click();
    assert.match(await more(p).innerText(),/Rule 8-102/);
    assert.match(await more(p).innerText(),/not a finding of compliance/);
    await p.locator('#ewb-assist #drawing').click();
    assert.match(await more(p).innerText(),/Source and load identification/);
    assert.match(await more(p).innerText(),/does not insert equipment/);
    await button(p,'Open one-line drawing').waitFor();
    await p.locator('#ewb-assist #next').click();
    assert.match(await more(p).innerText(),/Full-Path Voltage Drop/);
    assert.equal(await run.inputValue(),initial);
    assert.deepEqual(await p.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('ewb.assist.'))),[]);
    await p.locator('#ewb-assist #shut').click();
    await p.locator('#ewb-assist #expand').click();
    assert.equal(await p.locator('#ewb-assist #panel').isVisible(),true);

    await ask(p,'35 A load at 600 V three-phase, 150 ft away');
    assert.equal(await run.inputValue(),initial);
    await edit(p,'#oneWayLengthM','33');
    await more(p).locator('button.main').click();
    assert.equal(await run.inputValue(),'33');
    assert.match(await status(p).innerText(),/changed.*again/i);
    await ask(p,'35 A load at 600 V three-phase, 150 ft away');
    await more(p).locator('button.main').click();
    await button(p,'Undo').waitFor();assert.equal(await run.inputValue(),'45.72');
    await edit(p,'#oneWayLengthM','55');
    await button(p,'Undo').click();
    assert.equal(await run.inputValue(),'55');assert.match(await status(p).innerText(),/undo.*skipped/i);
    assert.match(await more(p).innerText(),/one-way run length/);
    assert.match(await more(p).innerText(),/Full-Path Voltage Drop/);
    assert.deepEqual(p.errors,[]);await p.context().close();

    // Real transformer route: the correct checklist and installed catalog links on small and large screens.
    for(const [width,theme] of [[320,'daylight'],[390,'midnight'],[430,'workshop'],[1200,'contrast']]){
      const t=await open('/guided-calculators.html?tool=xfmr',width,theme);
      await t.locator('#ewb-assist #explain').click();
      const review=await more(t).innerText();assert.match(review,/primary and secondary protective device types/);
      assert.match(review,/Transformer From Connected Loads/);assert.match(review,/Panel Schedule & Load Balancing/);
      assert.match(review,/not an independent recalculation/);
      const box=await t.locator('#ewb-assist #panel').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);
      assert.deepEqual(t.errors,[]);
      if(process.env.ASSIST_REVIEW_SCREENSHOT && width===390)await t.screenshot({path:process.env.ASSIST_REVIEW_SCREENSHOT});
      await t.context().close();
    }

    // Real connected-loads -> guarded transformer worksheet. No manual entry
    // is overwritten until the destination accepts the same one-time draft.
    const flow=await open('/transformer-loads.html',390,'midnight');
    const key='ewb.assist.transformer-handoff.v1', target='/guided-calculators.html?tool=xfmr';
    await flow.waitForFunction(()=>!!window.EWBTransformerLoadsReviewDraft?.());
    await flow.locator('#pv').evaluate(e=>{e.value='999';});
    assert.equal(await flow.evaluate(()=>window.EWBTransformerLoadsReviewDraft()),null,'unannounced DOM edit invalidates source projection');

    await edit(flow,'#pv','480');await edit(flow,'#sv','240');
    await edit(flow,'input[data-i="0"][data-k="load"]','55');
    const reviewSource=async()=>{
      await flow.locator('#ewb-assist #explain').click();
      await more(flow).getByRole('button',{name:/^Review transformer protection/}).click();
      await button(flow,'Open transformer protection').waitFor();
    };
    await reviewSource();
    assert.equal(await flow.evaluate(k=>sessionStorage.getItem(k),key),null);
    assert.match(await more(flow).innerText(),/Planning estimate only/);
    await edit(flow,'#pv','575');await button(flow,'Open transformer protection').click();
    assert.match(flow.url(),/transformer-loads.html$/);
    assert.match(await status(flow).innerText(),/Connected loads changed/);
    assert.equal(await flow.evaluate(k=>sessionStorage.getItem(k),key),null);
    const navigate=async()=>{
      await reviewSource();
      const draft=await flow.evaluate(()=>window.EWBTransformerLoadsReviewDraft());
      assert.ok(draft.kva>75);assert.equal(draft.primaryV,575);assert.equal(draft.secondaryV,240);
      assert.ok(!JSON.stringify(draft).includes('Lighting'));
      await Promise.all([flow.waitForURL(base+target),button(flow,'Open transformer protection').click()]);
      await button(flow,'Use four inputs').waitFor();
      assert.equal(await flow.evaluate(k=>sessionStorage.getItem(k),key),null,'handoff consumed once');
      assert.equal(await flow.locator('#x_kva').inputValue(),'75','no auto fill');
      assert.equal(await flow.locator('#x_pv').inputValue(),'600','no auto fill');
      return draft;
    };
    const loadAgain=async()=>{
      await flow.goto(base+'/transformer-loads.html');
      await flow.locator('.ewb-assist-spot .opener').first().click();
      await flow.waitForFunction(()=>window.EWBAssist&&!!window.EWBTransformerLoadsReviewDraft?.());
    };
    await navigate();
    // Hidden study settings count in the destination snapshot too.
    await edit(flow,'#x_pf','1.35');await button(flow,'Use four inputs').click();
    assert.match(await status(flow).innerText(),/destination changed/i);
    assert.equal(await flow.locator('#x_pf').inputValue(),'1.35');
    assert.equal(await flow.locator('#x_kva').inputValue(),'75');
    await loadAgain();const draft=await navigate();
    const original=await flow.evaluate(()=>window.EWBTransformerHandoff.capture().values);
    await button(flow,'Use four inputs').click();await button(flow,'Undo handoff').waitFor();
    assert.equal(await flow.locator('#x_kva').inputValue(),String(draft.kva));
    assert.equal(await flow.locator('#x_pv').inputValue(),String(draft.primaryV));
    assert.equal(await flow.locator('#x_sv').inputValue(),String(draft.secondaryV));
    assert.equal(await flow.locator('#x_ph').inputValue(),draft.phases+'-phase');
    for(const id of ['x_bank','x_pf','x_sf','x_cf','x_z'])assert.equal(await flow.locator('#'+id).inputValue(),'');
    assert.equal(await flow.locator('#transformerAssistantReview').isVisible(),true);
    assert.equal(await flow.locator('#transformerAssistantConfirmed').isChecked(),false);
    assert.match(await flow.locator('#o_xfmr').textContent(),/Confirm review and recalculate/);
    await button(flow,'Undo handoff').click();
    assert.deepEqual(await flow.evaluate(()=>window.EWBTransformerHandoff.capture().values),original);
    assert.equal(await flow.locator('#transformerAssistantConfirmed').isChecked(),false);
    assert.match(await flow.locator('#o_xfmr').textContent(),/Confirm review and recalculate/);
    // Exercise the existing destination review gate and protect subsequent manual edits.
    await loadAgain();await navigate();await button(flow,'Use four inputs').click();
    await button(flow,'Undo handoff').waitFor();
    await flow.locator('#xfmr').getByRole('button',{name:'Calculate & explain',exact:true}).evaluate(b=>b.click());
    assert.match(await flow.locator('#o_xfmr').textContent(),/Complete all transformer inputs and confirm review/);
    await edit(flow,'#x_kva','225');await button(flow,'Undo handoff').click();
    assert.match(await status(flow).innerText(),/Undo.*skipped/);
    assert.equal(await flow.locator('#x_kva').inputValue(),'225');
    // Expired records are removed without opening or modifying the worksheet.
    await flow.evaluate(k=>sessionStorage.setItem(k,JSON.stringify(EWBAssist.makeTransformerHandoff({
      kva:150,primaryV:575,secondaryV:240,phases:3,requiredKva:118,mixedDemand:false,sourceRevision:1
    },Date.now()-300001))),key);
    await flow.goto(base+target);await flow.waitForSelector('#ewb-assist',{state:'attached'});
    await flow.waitForTimeout(300);
    assert.equal(await flow.locator('#ewb-assist #panel').isVisible(),false);
    assert.equal(await flow.evaluate(k=>sessionStorage.getItem(k),key),null);
    assert.equal(await flow.locator('#x_kva').inputValue(),'75');
    assert.deepEqual(flow.errors,[]);await flow.context().close();

    // Transformer winding -> general circuit worksheet. Both actual load
    // and measured length are explicit; neither is derived from kVA/FLA.
    const winding=await open('/guided-calculators.html?tool=xfmr',390,'midnight');
    const circuitKey='ewb.assist.circuit-handoff.v1', circuitRoute='/circuit-sizing.html';
    const selectSide=async side=>{
      await winding.locator('#ewb-assist #explain').click();
      await more(winding).getByRole('button',{name:new RegExp('^Review '+side+' circuit')}).click();
      await winding.locator('#ewb-assist #handoff-load').waitFor();
      assert.equal(await winding.locator('#ewb-assist #handoff-load').inputValue(),'');
      assert.equal(await winding.locator('#ewb-assist #handoff-length').inputValue(),'');
    };
    const enterRun=async(load,length)=>{
      await winding.locator('#ewb-assist #handoff-load').fill(String(load));
      await winding.locator('#ewb-assist #handoff-length').fill(String(length));
      await button(winding,'Review circuit inputs').click();
      await button(winding,'Open circuit sizing').waitFor();
      assert.equal(await winding.evaluate(k=>sessionStorage.getItem(k),circuitKey),null);
    };
    const openCircuit=async()=>{
      await Promise.all([winding.waitForURL(base+circuitRoute),button(winding,'Open circuit sizing').click()]);
      await button(winding,'Use four circuit inputs').waitFor();
      assert.equal(await winding.evaluate(k=>sessionStorage.getItem(k),circuitKey),null);
      assert.equal(await winding.locator('#loadA').inputValue(),'40');
      assert.equal(await winding.locator('#voltageV').inputValue(),'600');
      assert.equal(await winding.locator('#selectedOcpdA').inputValue(),'50');
    };
    const reopenWinding=async()=>{
      await winding.goto(base+'/guided-calculators.html?tool=xfmr');
      await winding.locator('.ewb-assist-spot .opener').first().click();
      await winding.waitForFunction(()=>window.EWBAssist&&window.EWBTransformerHandoff);
    };
    await selectSide('secondary');
    await button(winding,'Review circuit inputs').click();
    assert.match(await status(winding).innerText(),/both are required/);
    await enterRun(72.5,31.25);
    assert.match(await more(winding).innerText(),/208 V/);
    assert.match(await more(winding).innerText(),/72.5 A/);
    await edit(winding,'#x_sv','240');await button(winding,'Open circuit sizing').click();
    assert.match(await status(winding).innerText(),/Transformer worksheet changed/);
    assert.match(winding.url(),/tool=xfmr$/);
    assert.equal(await winding.evaluate(k=>sessionStorage.getItem(k),circuitKey),null);
    await selectSide('secondary');await enterRun(72.5,31.25);await openCircuit();
    await edit(winding,'#groupingFactor','0.8');await button(winding,'Use four circuit inputs').click();
    assert.match(await status(winding).innerText(),/destination changed/);
    assert.equal(await winding.locator('#loadA').inputValue(),'40');
    assert.equal(await winding.locator('#groupingFactor').inputValue(),'0.8');
    await reopenWinding();await edit(winding,'#x_pv','480');await edit(winding,'#x_ph','1-phase');
    await edit(winding,'#x_sv','4160');
    await winding.locator('#ewb-assist #explain').click();
    assert.match(await more(winding).innerText(),/Secondary: enter a supported voltage/);
    assert.equal(await more(winding).getByRole('button',{name:/^Review secondary circuit/}).count(),0);
    await selectSide('primary');await enterRun(36,18.5);await openCircuit();
    const priorCircuit=await winding.evaluate(()=>window.EWBCircuitHandoff.capture().values);
    await button(winding,'Use four circuit inputs').click();await button(winding,'Undo circuit handoff').waitFor();
    assert.equal(await winding.locator('#loadA').inputValue(),'36');
    assert.equal(await winding.locator('#voltageV').inputValue(),'480');
    assert.equal(await winding.locator('#phases').inputValue(),'1');
    assert.equal(await winding.locator('#oneWayLengthM').inputValue(),'18.5');
    for(const id of ['selectedOcpdA','designMultiplier','groupingFactor','ambientFactor','circularMils','terminalColumnAmpacityA','maxVoltageDropPercent','conductorDescription'])assert.equal(await winding.locator('#'+id).inputValue(),'');
    assert.equal(await winding.locator('#circuitAssistantConfirmed').isChecked(),false);
    assert.match(await winding.locator('#result').textContent(),/No current screening result/);
    await button(winding,'Undo circuit handoff').click();
    assert.deepEqual(await winding.evaluate(()=>window.EWBCircuitHandoff.capture().values),priorCircuit);
    assert.equal(await winding.locator('#circuitAssistantConfirmed').isChecked(),false);
    assert.match(await winding.locator('#result').textContent(),/No current screening result/);
    await reopenWinding();await selectSide('secondary');await enterRun(72.5,31.25);await openCircuit();
    await button(winding,'Use four circuit inputs').click();await button(winding,'Undo circuit handoff').waitFor();
    assert.equal(await winding.locator('#voltageV').inputValue(),'208');
    assert.equal(await winding.locator('#loadA').inputValue(),'72.5');
    await winding.locator('#calculate').evaluate(b=>b.click());
    assert.match(await winding.locator('#result').textContent(),/Complete all circuit inputs and confirm review/);
    await edit(winding,'#loadA','80');await button(winding,'Undo circuit handoff').click();
    assert.match(await status(winding).innerText(),/Undo.*skipped/);
    assert.equal(await winding.locator('#loadA').inputValue(),'80');
    await winding.evaluate(k=>sessionStorage.setItem(k,JSON.stringify(EWBAssist.makeCircuitHandoff({
      side:'secondary',voltage:208,phases:3,load:72.5,lengthM:31.25
    },Date.now()-300001))),circuitKey);
    await winding.goto(base+circuitRoute);await winding.waitForSelector('#ewb-assist',{state:'attached'});
    await winding.waitForTimeout(300);
    assert.equal(await winding.locator('#ewb-assist #panel').isVisible(),false);
    assert.equal(await winding.evaluate(k=>sessionStorage.getItem(k),circuitKey),null);
    assert.equal(await winding.locator('#loadA').inputValue(),'40');
    assert.deepEqual(winding.errors,[]);await winding.context().close();

    // Service demand -> residential split-phase panel comparison. The actual
    // calculated demand is carried, not the common service-size suggestion.
    const service=await open('/guided-calculators.html?tool=service',390,'daylight');
    const demandKey='ewb.assist.service-panel-handoff.v1',panelRoute='/panel-load-balancing.html';
    const calculateService=async()=>service.locator('#service').getByRole('button',{name:'Calculate & explain',exact:true}).evaluate(b=>b.click());
    const reviewService=async()=>service.locator('#ewb-assist #explain').click();
    const preparePanel=async()=>{
      await service.locator('#ewb-assist #next').click();await more(service).getByRole('button',{name:/^Review panel demand comparison/}).click();
      await button(service,'Open panel comparison').waitFor();
      assert.match(await more(service).innerText(),/24 kVA/);
      assert.match(await more(service).innerText(),/100 A at 240 V/);
    };
    const confirmPanel=async()=>more(service).getByRole('checkbox',{name:/same single dwelling/}).check();
    const openPanel=async()=>{
      await confirmPanel();
      await Promise.all([service.waitForURL(base+panelRoute),button(service,'Open panel comparison').click()]);
      await button(service,'Use calculated demand').waitFor();
      assert.equal(await service.evaluate(k=>sessionStorage.getItem(k),demandKey),null);
      assert.equal(await service.locator('#codeKva').inputValue(),'');
      assert.equal(await service.locator('#main').inputValue(),'200');
      assert.equal(await service.locator('#settings #panel').inputValue(),'200');
    };
    const reopenService=async()=>{
      await service.goto(base+'/guided-calculators.html?tool=service');
      await service.locator('.ewb-assist-spot .opener').first().click();
      await service.waitForFunction(()=>window.EWBAssist&&window.EWBServiceDemandReviewDraft);
    };
    await reviewService();
    assert.equal(await more(service).getByRole('button',{name:/^Review panel demand comparison/}).count(),0,'no calculation yet');
    await calculateService();
    const projected=await service.evaluate(()=>({draft:window.EWBServiceDemandReviewDraft(),text:document.getElementById('o_service').textContent}));
    assert.equal(projected.draft?.demandVA,24000,JSON.stringify(projected));
    // UI-only result controls must not invalidate a current calculation.
    await service.locator('#service .ewb-result-modes').getByRole('button',{name:'Raw text',exact:true}).click();
    assert.equal(await service.evaluate(()=>window.EWBServiceDemandReviewDraft()?.demandVA),24000);
    await service.locator('#ewb-assist #code').click();
    assert.match(await more(service).innerText(),/Rule 8-200/);

    await preparePanel();
    await button(service,'Open panel comparison').click();
    assert.match(await status(service).innerText(),/Confirm the same dwelling/);
    assert.equal(await service.evaluate(k=>sessionStorage.getItem(k),demandKey),null);
    await confirmPanel();await edit(service,'#sr_ground','160');await button(service,'Open panel comparison').click();
    assert.match(await status(service).innerText(),/Service demand changed/);
    assert.match(service.url(),/tool=service$/);
    assert.equal(await service.evaluate(k=>sessionStorage.getItem(k),demandKey),null);
    await edit(service,'#s_v','208');await calculateService();await reviewService();
    assert.equal(await more(service).getByRole('button',{name:/^Review panel demand comparison/}).count(),0,'unsupported voltage');
    await edit(service,'#s_v','240');await calculateService();await preparePanel();await openPanel();
    await edit(service,'#main','175');await button(service,'Use calculated demand').click();
    assert.match(await status(service).innerText(),/destination changed/);
    assert.equal(await service.locator('#codeKva').inputValue(),'');
    assert.equal(await service.locator('#main').inputValue(),'175');
    await reopenService();await calculateService();await preparePanel();await openPanel();
    const prior=await service.evaluate(()=>window.EWBPanelDemandHandoff.capture().values);
    await button(service,'Use calculated demand').click();await button(service,'Undo demand handoff').waitFor();
    assert.equal(await service.locator('#codeKva').inputValue(),'24');
    assert.equal(await service.locator('#main').inputValue(),'200');
    assert.equal(await service.locator('#settings #panel').inputValue(),'200');
    assert.equal(await service.locator('#entries .entry').count(),0);
    assert.equal(await service.locator('#compare').evaluate(e=>e.open),true);
    assert.equal(await service.locator('#settings').evaluate(e=>e.open),true);
    assert.match(await service.locator('#comparison').innerText(),/Independent calculated demand/);
    await button(service,'Undo demand handoff').click();
    assert.deepEqual(await service.evaluate(()=>window.EWBPanelDemandHandoff.capture().values),prior);
    await reopenService();await calculateService();await preparePanel();await openPanel();
    await button(service,'Use calculated demand').click();await button(service,'Undo demand handoff').waitFor();
    await edit(service,'#settings #panel','150');await button(service,'Undo demand handoff').click();
    assert.match(await status(service).innerText(),/Undo.*skipped/);
    assert.equal(await service.locator('#codeKva').inputValue(),'24');
    assert.equal(await service.locator('#settings #panel').inputValue(),'150');
    await service.evaluate(k=>sessionStorage.setItem(k,JSON.stringify(EWBAssist.makeServicePanelHandoff({
      occupancy:'residential',voltage:240,phases:1,demandVA:24000,serviceCurrentA:100,worksheetServiceA:100,sourceRevision:1
    },Date.now()-300001))),demandKey);
    await service.goto(base+panelRoute);await service.waitForSelector('#ewb-assist',{state:'attached'});
    await service.waitForTimeout(300);
    assert.equal(await service.locator('#ewb-assist #panel').first().isVisible(),false);
    assert.equal(await service.evaluate(k=>sessionStorage.getItem(k),demandKey),null);
    assert.equal(await service.locator('#codeKva').inputValue(),'');
    assert.deepEqual(service.errors,[]);await service.context().close();

    // A reviewed connected-loads estimate becomes one disconnected symbol
    // in the actual drawing, after a second explicit acceptance. Existing
    // items and wires, ratings and study settings must not change.
    {
    const draw=await open('/transformer-loads.html',390,'midnight'), drawKey='ewb.assist.one-line-transformer.v1';
    const drawingRoute='/one-line.html', loadsRoute='/transformer-loads.html';
    const current=()=>draw.evaluate(()=>JSON.parse(JSON.stringify(window.__ewbOneLine.drawing)));
    await draw.goto(base+drawingRoute);
    await draw.waitForFunction(()=>window.__ewbOneLine);
    await draw.locator('#olPalette button[data-type="utility"]').click();
    await draw.locator('#olName').fill('Synthetic existing drawing');
    await draw.locator('#olName').press('Tab');
    const original=await current();
    assert.equal(original.items.length,1);assert.equal(original.wires.length,0);
    const openLoads=async()=>{
      await draw.goto(base+loadsRoute);
      await draw.locator('.ewb-assist-spot .opener').first().click();
      await draw.waitForFunction(()=>window.EWBAssist&&window.EWBTransformerLoadsReviewDraft?.());
    };
    const reviewDrawing=async()=>{
      await draw.locator('#ewb-assist #drawing').click();
      await more(draw).getByRole('button',{name:/^Review transformer for drawing/}).click();
      await button(draw,'Open drawing with reviewed draft').waitFor();
      assert.match(await more(draw).innerText(),/single-line drawing/);
      assert.equal(await draw.evaluate(k=>sessionStorage.getItem(k),drawKey),null);
    };
    const openDraft=async()=>{
      await reviewDrawing();
      const proposal=await draw.evaluate(()=>window.EWBTransformerLoadsReviewDraft());
      await Promise.all([draw.waitForURL(base+drawingRoute),button(draw,'Open drawing with reviewed draft').click()]);
      await draw.locator('#olDialog').getByRole('button',{name:'Add unconnected transformer'}).waitFor();
      assert.match(await draw.locator('#olDialog').innerText(),/Synthetic existing drawing/);
      assert.equal(await draw.evaluate(k=>sessionStorage.getItem(k),drawKey),null);
      const loaded=await current();
      assert.equal(loaded.id,original.id);
      assert.equal(loaded.items.length,original.items.length);
      assert.deepEqual(loaded.wires,original.wires);
      return proposal;
    };
    await openLoads();await reviewDrawing();
    await edit(draw,'#pv','480');await button(draw,'Open drawing with reviewed draft').click();
    assert.match(draw.url(),/transformer-loads\.html$/);
    assert.match(await status(draw).innerText(),/Connected loads changed/);
    assert.equal(await draw.evaluate(k=>sessionStorage.getItem(k),drawKey),null);

    await openDraft();
    await draw.locator('#olDialog').getByRole('button',{name:'Close',exact:true}).click();
    assert.equal((await current()).items.length,1);
    await openLoads();await openDraft();
    await draw.evaluate(()=>{const key='ewb.oneLine.v1';localStorage.setItem(key,localStorage.getItem(key)+' ');});
    await draw.locator('#olDialog').getByRole('button',{name:'Add unconnected transformer'}).click();
    assert.match(await draw.locator('#olToast').innerText(),/drawing changed/);
    assert.equal((await current()).items.length,1);

    await openLoads();const proposed=await openDraft();
    const beforeAdd=await current();
    await draw.locator('#olDialog').getByRole('button',{name:'Add unconnected transformer'}).click();
    await draw.waitForFunction(()=>window.__ewbOneLine.drawing.items.length===2);
    const added=await current(), tx=added.items[1];
    assert.deepEqual(added.items.slice(0,1),beforeAdd.items);
    assert.deepEqual(added.wires,beforeAdd.wires);
    assert.deepEqual(added.study,beforeAdd.study);
    assert.equal(tx.type,'transformer');assert.equal(tx.kva,proposed.kva);assert.equal(tx.vp,proposed.primaryV);
    assert.equal(tx.volts,proposed.secondaryV);assert.equal(tx.phase,proposed.phases);
    assert.equal(tx.z,null);assert.equal(tx.conn,'');assert.equal(tx.ocf,null);
    assert.match(await draw.locator('#olPane').innerText(),/Not a verified nameplate/);
    assert.equal(await draw.evaluate(id=>window.__ewbOneLine.results.items[id].live,tx.id),false);
    await draw.locator('#olUndo').click();
    assert.deepEqual(await current(),beforeAdd);
    await draw.reload();await draw.waitForFunction(()=>window.__ewbOneLine);
    assert.equal((await current()).items.length,1);
    assert.equal(await draw.locator('#olDialog').evaluate(e=>e.open),false);
    await openLoads();
    await draw.evaluate(k=>sessionStorage.setItem(k,JSON.stringify(EWBAssist.makeOneLineTransformerHandoff(
      EWBTransformerLoadsReviewDraft(),Date.now()-300001))),drawKey);
    await draw.goto(base+drawingRoute);await draw.waitForFunction(()=>window.__ewbOneLine);
    assert.equal((await current()).items.length,1);
    assert.equal(await draw.locator('#olDialog').evaluate(e=>e.open),false);
    assert.equal(await draw.evaluate(k=>sessionStorage.getItem(k),drawKey),null);
    assert.deepEqual(draw.errors,[]);await draw.context().close();
    }

    sharing=false;
    const local=await open('/review-fixture.html');
    await ask(local,'ambient -10 °C');assert.match(await more(local).innerText(),/-10 °C/);assert.equal(await local.locator('#temperature').inputValue(),'25');
    await more(local).locator('button.main').click();await button(local,'Undo').waitFor();
    assert.equal(await local.locator('#temperature').inputValue(),'-10');
    assert.match(await more(local).innerText(),/Required length \(m\)/);
    assert.match(await more(local).innerText(),/Temperature -10 °C/);
    await ask(local,'primary 600 V and primary 480 V');
    assert.match(await status(local).innerText(),/Conflicting values/);
    assert.equal(await more(local).locator('button.main').count(),0);
    assert.equal(await local.locator('#secondary').inputValue(),'208');
    await local.locator('#ewb-assist #explain').click();
    assert.equal(await button(local,'Copy for an AI').count(),0,'Internal is the default and offers nothing to share');
    await local.locator('#ewb-assist [value=external]').check();await local.locator('#ewb-assist #explain').click();
    await button(local,'Copy for an AI').first().click();
    assert.match(await more(local).locator('pre').innerText(),/Ambient temperature/);
    assert.doesNotMatch(await more(local).locator('pre').innerText(),/PRIVATE-/);
    assert.equal(sent.length,0);assert.deepEqual(local.errors,[]);await local.context().close();

    sharing=true;
    const remote=await open('/review-fixture.html');
    await ask(remote,'Why is this temperature shown?');await remote.locator('#ewb-assist [value=external]').check();await remote.locator('#ewb-assist #explain').click();
    await button(remote,'Ask ChatGPT to explain').click();
    const preview=await more(remote).locator('pre').innerText();assert.match(preview,/Why is this temperature shown/);
    assert.doesNotMatch(preview,/PRIVATE-/);assert.equal(sent.length,0);
    // Manual change after preview must require new consent.
    await edit(remote,'#temperature','30');await button(remote,'Send to ChatGPT').click();
    assert.match(await status(remote).innerText(),/changed.*review/i);assert.equal(sent.length,0);
    await button(remote,'Ask ChatGPT to explain').click();
    const exact=await more(remote).locator('pre').innerText();slow=true;
    await button(remote,'Send to ChatGPT').click();
    await remote.waitForFunction(()=>document.querySelector('#ewb-assist').shadowRoot.querySelector('#say').innerText.includes('reading'));
    for(let i=0;i<20&&!sent.length;i++)await new Promise(r=>setTimeout(r,50));
    assert.equal(sent.length,1);assert.equal(sent[0].messages[0].text,exact);
    await edit(remote,'#temperature','35');await remote.waitForTimeout(1050);
    assert.match(await status(remote).innerText(),/earlier inputs.*no suggestions/i);
    assert.equal(await more(remote).locator('button.main').count(),0);
    assert.equal(await remote.locator('#temperature').inputValue(),'35');
    slow=false;await button(remote,'Ask ChatGPT to explain').click();await button(remote,'Send to ChatGPT').click();
    await more(remote).getByRole('button',{name:/^Fill in(?: and calculate)?$/}).waitFor();assert.equal(sent.length,2);
    assert.equal(await remote.locator('#temperature').inputValue(),'35');
    await more(remote).locator('button.main').click();await button(remote,'Undo').waitFor();
    assert.equal(await remote.locator('#temperature').inputValue(),'-10');
    assert.deepEqual(remote.errors,[]);await remote.context().close();
    console.log('AI Assist contextual review, transformer, circuit and dwelling-demand handoffs, stale draft/undo, signed values, privacy preview and stale remote reply passed (real circuit and transformer pages + synthetic calculator; four viewport/theme combinations).');
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
