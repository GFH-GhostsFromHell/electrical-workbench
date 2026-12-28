'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, 'portal/src/main/resources/static'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), page = f => fs.readFileSync(path.join(dir, f), 'utf8');
const E = require(path.join(dir, 'ai-assist-engine.js')), directory = JSON.parse(page('tool-directory.json')), opts = (...t) => t.map((x, i) => ({ value: 'o' + i, text: x }));
const F = () => [{ id: 'kva', label: 'Transformer rating (kVA)', kind: 'number', value: '' }, { id: 'pv', label: 'Primary voltage (V)', kind: 'number', value: '' }, { id: 'sv', label: 'Secondary voltage V', kind: 'number', value: '' }, { id: 'ph', label: 'Phase', kind: 'choice', value: 'o0', options: opts('Single phase', 'Three phase') },
  { id: 'mat', label: 'Conductor material', kind: 'choice', value: 'o0', options: opts('Copper', 'Aluminum') }, { id: 'len', label: 'One-way length (m)', kind: 'number', value: '30', min: 0, max: 500 }, { id: 'load', label: 'Load current (A)', kind: 'number', value: '100' }];
const say = (t, f = F()) => { const r = E.understand(t, f); return { ...Object.fromEntries(r.changes.map(c => [c.field.id, c.field.kind === 'choice' ? c.shown : Number(c.value)])), ...(r.questions.length ? { ask: r.questions.map(q => q.options.map(c => c.field.id)) } : {}), ...(r.unused.length ? { unused: r.unused } : {}) }; };

test('plain words become proposed inputs', () => {
  assert.deepEqual(say('I have a 75 kVA transformer supplied from a 600 V three-phase panel, feeding a 120/208 V distribution panel. Help me size the primary and secondary breakers and conductors.'), { kva: 75, pv: 600, sv: 208, ph: 'Three phase' });
  for (const [t, want] of [['Change the transformer to 112.5 kVA.', { kva: 112.5 }], ['Make the feeder aluminum.', { mat: 'Aluminum' }], ['Change the supply voltage to 600 V.', { pv: 600 }], ['Increase the load by 10%', { load: 110 }], ['reduce the load by 20 A', { load: 80 }], ['double the load', { load: 200 }], ['40 A load 150 feet away', { load: 40, len: 45.72 }], ['primary 4.16 kV', { pv: 4160 }], ['secondary 480 V, primary 600 V', { sv: 480, pv: 600 }], ['hello there', {}]]) assert.deepEqual(say(t), want, t);
});
test('it asks instead of guessing, says what it cannot place, and flags a value out of range', () => {
  assert.deepEqual(say('600 V').ask.map(a => a.sort()), [['pv', 'sv']]); assert.deepEqual(say('50 hp motor'), { unused: ['50 hp'] });
  assert.match(E.understand('length 900 m', F()).changes[0].note, /takes 0 to 500/); const same = E.understand('load 100 A', F()); assert.equal(same.changes.length, 0); assert.equal(same.same[0].field.id, 'load');
});
test('wire sizes, trade sizes, pairs and bare numbers', () => {
  const f = [{ id: 'w', label: 'Conductor size', kind: 'choice', value: '', options: opts('10 AWG', '1 AWG', '1/0 AWG', '250 kcmil') }, { id: 't', label: 'Trade size', kind: 'choice', value: '', options: opts('16 (1/2 in)', '41 (1-1/2 in)', '53 (2 in)') }, { id: 's', label: 'Breaker spaces', kind: 'choice', value: '', options: opts('30', '42') }];
  for (const [t, want] of [['#10 wire', { w: '10 AWG' }], ['1/0 AWG', { w: '1/0 AWG' }], ['250 kcmil', { w: '250 kcmil' }], ['1-1/2 in conduit', { t: '41 (1-1/2 in)' }], ['1/2 inch', { t: '16 (1/2 in)' }], ['42 breaker spaces', { s: '42' }]]) assert.deepEqual(say(t, f), want, t);
});
test('an outside assistant can only suggest inputs that exist, within what they accept', () => {
  const f = F(), got = E.suggested('Because of X.\nSET: Conductor material = Aluminum\nSET: Load current (A) = 40 A\nSET: Main bus = 9\nSET: Phase = Two phase', f); assert.deepEqual(got.map(c => [c.field.id, c.shown]), [['mat', 'Aluminum'], ['load', '40 A']]);
  const told = E.describe({ name: 'Voltage drop', fields: f, results: ['Drop 2.1%'] }, 'Why?'); assert.match(told, /Load current \(A\): 100/); assert.match(told, /Conductor material: Copper/); assert.match(told, /- Drop 2\.1%/); assert.match(told, /only calculated results/);
});
test('words find the right tool', () => { for (const [t, id] of [['box fill for 6 #12 wires', 'calc-box-fill'], ['bend an offset in conduit', 'conduit-marks'], ['soil resistivity', 'calc-soil-resistivity'], ['guy wire tension', 'pole-guy-loading']]) assert.equal(E.findTools(t, directory)[0]?.id, id, t); });

/* Tools where filling inputs from words does not apply. Any other tool in the catalogue must load AI Assist. */
const WITHOUT = { 'part-finder.html': 'it reads a label, and has its own reviewed ChatGPT question', 'calculation-report.html': 'it only gathers saved work', 'lightning.html': 'a live map and timer, not a calculator', 'electrician-calculator.html': 'its input is one typed expression', 'one-line.html': 'a drawing, with its own sizing buttons', 'plan-takeoff.html': 'a drawing, with its own buttons', 'health-safety.html': 'inspection answers must come from looking at the equipment', 'equipment-checks.html': 'inspection answers must come from looking at the machine', 'news.html': 'nothing to enter', 'troubleshooting-kb.html': 'reading only', 'worker-timesheets.html': 'personal records', 'field-suite.html': 'project and customer records' };
test('every calculator in the catalogue loads AI Assist', () => {
  const pages = [...new Set(directory.map(t => t.path.split(/[?#]/)[0].slice(1)))].filter(f => fs.existsSync(path.join(dir, f))); assert.ok(pages.length > 25);
  for (const f of pages) assert.equal(page(f).split('src="/ai-assist.js"').length - 1, WITHOUT[f] ? 0 : 1, f + (WITHOUT[f] ? ' is on the list of pages without it' : ' needs <script src="/ai-assist.js" defer></script>, or a reason in this test'));
});
test('its tool list matches the catalogue, and each app carries it', () => {
  const w = {}; vm.runInNewContext(page('ai-assist-tools.js'), { window: w }); assert.deepEqual(JSON.parse(JSON.stringify(w.EWBAssistTools)), directory.map(({ id, name, description, category, keywords, path }) => ({ id, name, description, category, keywords, path })), 'Run node scripts/generate-tool-directory.cjs');
  for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/PreviewPolicy.cs', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'portal/src/main/resources/static/field-tools-sw.js']) for (const a of ['ai-assist.js', 'ai-assist-engine.js', 'ai-assist-tools.js', 'ai-assist-workflows.js']) assert.ok(read(f).includes(a), f + ' ' + a);
});

test('signed ambient temperature and negative distances are not silently made positive', () => {
  const f = [{ id: 't', label: 'Ambient temperature (°C)', kind: 'number', value: '25', min: -30, max: 90 },
    { id: 'l', label: 'Length (m)', kind: 'number', value: '30', min: 0 }];
  assert.deepEqual(say('set ambient to -10 °C', f), { t: -10 });
  assert.deepEqual(say('ambient −15 °C', f), { t: -15 });
  const r = E.understand('length -2 m', f);
  assert.equal(r.changes[0].value, '-2');
  assert.match(r.changes[0].note, /takes 0/);
});
test('contradictory voltages are not moved into another transformer input', () => {
  for (const words of ['primary 600 V and primary 480 V', 'set primary voltage to 600 V; set primary voltage to 480 V']) {
    const r = E.understand(words, F());
    assert.equal(r.changes.length, 0, words);
    assert.match(r.unused.join(' '), /Conflicting values for Primary voltage/, words);
  }
  assert.deepEqual(say('primary 600 V and primary 600 V', F()), { pv: 600 });
  assert.deepEqual(say('primary 600 V and secondary 480 V', F()), { pv: 600, sv: 480 });
});
test('out-of-range external suggestions are rejected entirely', () => {
  const f = F();
  assert.deepEqual(E.suggested('SET: One-way length (m) = 901 m\nSET: Load current (A) = 40 A', f).map(c => c.field.id), ['load']);
});
test('context review distinguishes empty inputs, invalid input, and visible results without giving approval', () => {
  const f = F();
  f.push({id:'optional',label:'Optional allowance',kind:'number',value:''},
    {id:'bad',label:'Measured distance (m)',kind:'number',value:'-3',min:0},
    {id:'choice',label:'Winding type',kind:'choice',value:'',options:opts('Dry','Liquid')},
    {id:'invalid',label:'Duty cycle (%)',kind:'number',value:'20',invalid:true});
  const review = E.reviewContext({id:'calc-transformer',fields:f,results:['Displayed current 43.3 A']},directory);
  assert.deepEqual(review.missing,['Transformer rating (kVA)','Primary voltage (V)','Secondary voltage V','Winding type']);
  assert.deepEqual(review.invalid,['Measured distance (m)','Duty cycle (%)']);
  assert.equal(review.resultCount,1); assert.match(review.checks.join(' '),/primary and secondary/);
  assert.deepEqual(review.next.map(t => t.id),['transformer-from-loads','calc-voltage','calc-panel-load-balancing']);
  assert.ok(review.next.every(t => directory.some(x => x.id === t.id && x.path === t.path)));
  const unknown=E.reviewContext({id:'unknown',fields:[],results:[]},directory);
  assert.equal(unknown.resultCount,0); assert.equal(unknown.next.length,0);
  assert.match(unknown.checks[0],/actual job/);
  assert.equal(E.reviewContext({id:'calc-voltage',fields:[],results:[]},[]).next.length,0);
  for(const [id,check] of [['calc-welders',/duty cycle/],['calc-capacitor',/kVAR/],['calc-refrigeration',/MCA/],['calc-tap',/measured length/],['calc-firepump',/controller/]]) {
    const profile=E.reviewContext({id,fields:[],results:[]},directory);
    assert.match(profile.checks.join(' '),check,id);
    assert.ok(profile.next.every(t=>directory.some(x=>x.id===t.id && x.path===t.path)));
  }
});
test('snapshot binds approvals to calculator mode, units, limits, selected options, and reported results', () => {
  const c = () => ({id:'calc-transformer',path:'/guided-calculators.html',route:'/guided-calculators.html?tool=xfmr',fields:F(),results:['43.3 A'],warnings:[]});
  const base = E.snapshot(c());
  assert.equal(base,E.snapshot(c()));
  for (const mutate of [x=>x.route+='&other=true',x=>x.fields[0].value='50',x=>x.fields[0].unit='MVA',
    x=>x.fields[0].max=100,x=>x.fields[0].invalid=true,x=>x.fields[3].options.pop(),x=>x.results.push('New warning'),x=>x.warnings.push('Review')]) {
    const x=c();mutate(x);assert.notEqual(E.snapshot(x),base);
  }
});
test('a measurement with the wrong dimension does not become a unitless count', () => {
  const f=[{id:'n',label:'Number of motors',kind:'number',value:'3'}];
  assert.deepEqual(say('set number of motors to 10 A',f),{unused:['10 A']});
  assert.deepEqual(say('set number of motors to 10',f),{n:10});
  assert.deepEqual(say('increase number of motors by 100%',f),{n:6});
});
test('two conflicting external SET lines cannot change one input', () => {
  const f=F();
  const r=E.suggested('SET: Primary voltage (V) = 600 V\nSET: Primary voltage (V) = 480 V\nSET: Load current (A) = 40 A',f);
  assert.deepEqual(r.map(c=>c.field.id),['load']);
});

test('connected-loads result exports only typed planning values from the existing calculator',()=>{
  const T=require(path.join(dir,'transformer-loads.js'));
  // 60 kVA connected, 100% demand, no continuous multiplier, 20% spare = 72 kVA.
  const input={three:true,pv:600,sv:208,spare:20,loads:[{name:'PRIVATE project label',qty:1,load:60,unit:'kVA',type:'General',pf:1,demand:100,cont:false}]};
  const result=T.calculate(input);
  assert.equal(result.pick,75);
  const draft=T.handoffResult(result,4);
  assert.deepEqual(draft,{kva:75,primaryV:600,secondaryV:208,phases:3,requiredKva:72,mixedDemand:false,sourceRevision:4});
  assert.doesNotMatch(JSON.stringify(draft),/PRIVATE|name|loads|customer|ocpd/i);
  const single=T.calculate({...input,three:false,loads:[{...input.loads[0],load:600}]});
  assert.equal(single.pick,null);assert.equal(T.handoffResult(single,5),null);
  assert.equal(T.handoffResult(null,1),null);
  assert.equal(T.handoffResult(result,0),null);
  assert.equal(T.handoffResult({...result,need:76},5),null);
});
test('transformer handoff binds fixed route, time, units, verification and exactly allowed fields',()=>{
  const v={kva:75,primaryV:600,secondaryV:208,phases:3,requiredKva:72,mixedDemand:true,sourceRevision:4};
  const d=E.makeTransformerHandoff(v,1000), route='/guided-calculators.html?tool=xfmr';
  assert.equal(d.targetRoute,route);
  assert.equal(d.verification,'planning-only');assert.equal(d.jurisdiction,'not-verified');
  assert.equal(d.expiresAt,301000);
  assert.equal(E.validTransformerHandoff(JSON.parse(JSON.stringify(d)),route,1000),true);
  assert.equal(E.validTransformerHandoff(d,route,300999),true);
  assert.equal(E.validTransformerHandoff(d,route,301000),false);
  assert.equal(E.validTransformerHandoff(d,route,999),false);
  assert.equal(E.validTransformerHandoff(d,'/guided-calculators.html?tool=service',1001),false);
  assert.equal(E.validTransformerHandoff(d,route+'&assistantDraft=1',1001),false);
  for(const change of [
    x=>x.version=2,x=>x.target='calc-service',x=>x.source='other',
    x=>x.verification='approved',x=>x.jurisdiction='CEC2024',x=>x.expiresAt+=100,
    x=>x.data.phases=2,x=>x.data.kva='75',x=>x.data.primaryV=Infinity,
    x=>x.data.requiredKva=76,x=>x.data.secondaryV=0,x=>x.data.sourceRevision=0,
    x=>x.data.mixedDemand='true',x=>x.data.project='secret',x=>x.notes='secret'
  ]){const testDraft=structuredClone(d);change(testDraft);assert.equal(E.validTransformerHandoff(testDraft,route,1001),false,change.toString());}
  assert.equal(E.makeTransformerHandoff({...v,customer:'private'},1000),null);
  assert.equal(E.makeTransformerHandoff({...v,phases:1.5},1000),null);
  assert.equal(E.makeTransformerHandoff({...v,primaryV:50001},1000),null);
  assert.equal(E.makeTransformerHandoff(null,1000),null);
});
test('handoff destinations match their real catalog pages and existing guarded draft validation',()=>{
  const cfg=E.TRANSFORMER_HANDOFF, drafts=require(path.join(dir,'electrical-assistant-design-drafts.js'));
  assert.equal(directory.find(t=>t.id===cfg.sourceId).path,cfg.sourceRoute);
  assert.equal(directory.find(t=>t.id===cfg.targetId).path,cfg.targetRoute);
  const d=E.makeTransformerHandoff({kva:112.5,primaryV:480,secondaryV:240,phases:1,requiredKva:100,mixedDemand:false,sourceRevision:1},1000);
  assert.ok(drafts.valid('transformer',d.data));
  assert.ok(page('ai-assist.js').includes(cfg.key));
  assert.ok(page('electrical-assistant-transformer-apply.js').includes('EWBApplyTransformerAssistantDraft(d)'));
});

test('transformer circuit basis selects only the requested winding and refuses unsupported systems',()=>{
  const values={x_pv:'600',x_sv:'208',x_ph:'3-phase',x_kva:'75',x_pf:'1.25'};
  assert.deepEqual(E.transformerCircuitBasis(values,'primary'),{side:'primary',voltage:600,phases:3});
  assert.deepEqual(E.transformerCircuitBasis(values,'secondary'),{side:'secondary',voltage:208,phases:3});
  assert.deepEqual(E.transformerCircuitBasis({...values,x_pv:'480',x_ph:'1-phase'},'primary'),{side:'primary',voltage:480,phases:1});
  for(const v of ['4160','0','-1','','600 V','3/4','Infinity'])assert.equal(E.transformerCircuitBasis({...values,x_pv:v},'primary'),null);
  assert.equal(E.transformerCircuitBasis({...values,x_ph:''},'secondary'),null);
  assert.equal(E.transformerCircuitBasis(values,'branch'),null);
  assert.equal(E.transformerCircuitBasis(null,'primary'),null);
});

test('circuit transfer requires actual load and metric length, with no FLA or protection assumptions',()=>{
  const basis=E.transformerCircuitBasis({x_pv:'600',x_sv:'208',x_ph:'3-phase'},'secondary');
  assert.equal(E.makeCircuitHandoff(basis,1000),null);
  const d=E.makeCircuitHandoff({...basis,load:72.5,lengthM:31.25},1000);
  assert.deepEqual(d.data,{side:'secondary',voltage:208,phases:3,load:72.5,lengthM:31.25});
  assert.equal(d.verification,'planning-only');assert.equal(d.jurisdiction,'not-verified');
  assert.ok(require(path.join(dir,'electrical-assistant-design-drafts.js')).valid('circuit',d.data));
  assert.equal(E.validCircuitHandoff(JSON.parse(JSON.stringify(d)),'/circuit-sizing.html',300999),true);
  for(const [route,time] of [['/circuit-sizing.html',301000],['/circuit-sizing.html',999],['/circuit-sizing.html?assistantDraft=1',1000],['/guided-calculators.html?tool=xfmr',1000]])assert.equal(E.validCircuitHandoff(d,route,time),false);
  for(const modify of [
    x=>x.data.load=0,x=>x.data.load='72.5',x=>x.data.lengthM=0,
    x=>x.data.lengthM=0.0000001,x=>x.data.lengthM=10.1234567,x=>x.data.lengthM=10001,
    x=>x.data.voltage=4160,x=>x.data.phases=2,x=>x.data.side='branch',
    x=>x.data.fla=208,x=>x.data.breaker=100,x=>x.data.project='private',
    x=>x.targetRoute='/another.html',x=>x.expiresAt+=1,x=>x.verification='approved',
    x=>x.source='calc-voltage',x=>x.user='private'
  ]){const copy=JSON.parse(JSON.stringify(d));modify(copy);assert.equal(E.validCircuitHandoff(copy,'/circuit-sizing.html',1000),false);}
  const cfg=E.CIRCUIT_HANDOFF;
  assert.equal(directory.find(t=>t.id===cfg.sourceId).path,cfg.sourceRoute);
  assert.equal(directory.find(t=>t.id===cfg.targetId).path,cfg.targetRoute);
});

test('service panel handoff projects a current residential 240 V result only; never selects a breaker',()=>{
  const {calculate}=require(path.join(dir,'offline-calculators.js'));
  // Synthetic dwelling: above-ground area 150 m², 12 kW range,
  // engine reports 24 kVA minimum, 100 A at 240 V; no other loads.
  const result=calculate('service/residential',{groundArea:150,upperArea:0,basementArea:0,rangeKw:12,voltage:240,phases:1});
  assert.equal(result.calculatedDemandW,24000);
  assert.equal(result.serviceCurrentA,100);
  const data=E.projectServicePanelResult(result,2);
  assert.deepEqual(data,{occupancy:'residential',voltage:240,phases:1,demandVA:24000,serviceCurrentA:100,worksheetServiceA:100,sourceRevision:2});
  assert.equal(E.projectServicePanelResult({...result,voltage:208},2),null);
  assert.equal(E.projectServicePanelResult({...result,phases:3},2),null);
  assert.equal(E.projectServicePanelResult({...result,calculator:'APARTMENT'},2),null);
  assert.equal(E.projectServicePanelResult({...result,serviceCurrentA:90},2),null);
  assert.equal(E.projectServicePanelResult(result,0),null);
  const d=E.makeServicePanelHandoff(data,1000),cfg=E.SERVICE_PANEL_HANDOFF;
  assert.equal(d.verification,'planning-only');assert.equal(d.jurisdiction,'not-verified');
  assert.equal(E.validServicePanelHandoff(JSON.parse(JSON.stringify(d)),cfg.targetRoute,300999),true);
  assert.equal(E.validServicePanelHandoff(d,cfg.targetRoute,301000),false);
  assert.equal(E.validServicePanelHandoff(d,cfg.targetRoute,999),false);
  assert.equal(E.validServicePanelHandoff(d,cfg.targetRoute+'?other=1',1000),false);
  for(const mutate of [x=>x.data.demandVA='24000',x=>x.data.voltage=208,x=>x.data.phases=3,
    x=>x.data.occupancy='apartment',x=>x.data.worksheetServiceA=80,x=>x.data.demandVA=0,
    x=>x.data.mainBreakerA=100,x=>x.data.panelRatingA=200,x=>x.data.project='private',
    x=>x.data.circuits=[],x=>x.expiresAt++,x=>x.verification='approved',x=>x.source='other']){
    const copy=JSON.parse(JSON.stringify(d));mutate(copy);
    assert.equal(E.validServicePanelHandoff(copy,cfg.targetRoute,1000),false);
  }
  assert.equal(directory.find(t=>t.id===cfg.sourceId).path,cfg.sourceRoute);
  assert.equal(directory.find(t=>t.id===cfg.targetId).path,cfg.targetRoute);
});

test('workflow references follow the calculator and actual service occupancy; drawing is optional and catalogue-bound', () => {
  const service = {id:'calc-service',fields:[{label:'Building',kind:'choice',value:'o0',options:opts('Residential','Apartment / multi-suite','School','Hospital','Hotel / motel','Industrial / other','My own demand factors')}],results:[]};
  const refs = () => E.workflowExtras(service,directory).refs;
  assert.match(refs()[0],/8-200/);
  service.fields[0].value='o2';
  assert.match(refs()[0],/8-204/);
  assert.ok(!refs().some(r=>r.includes('8-200')));
  service.fields[0].value='o6';
  assert.ok(!refs().some(r=>/8-20[02468]|8-210/.test(r)));
  const circuit=E.workflowExtras({id:'calc-voltage',fields:[]},directory);
  assert.ok(circuit.refs.some(r=>r.includes('8-102')));
  assert.ok(circuit.refs.some(r=>r.includes('4-006')));
  assert.equal(circuit.drawing.path,'/one-line.html');
  assert.equal(circuit.reference,'/field-suite.html#code');
  const transformer=E.workflowExtras({id:'calc-transformer',fields:[]},directory);
  assert.ok(transformer.refs.some(r=>r.includes('Section 26')));
  assert.ok(transformer.drawing.items.some(r=>r.includes('kVA')));
  assert.equal(E.workflowExtras({id:'conduit-marks',fields:[]},directory).drawing,null);
  assert.equal(E.workflowExtras({id:'calc-voltage',fields:[]},[]).drawing,null);
  assert.equal(E.workflowExtras({id:'calc-voltage',fields:[]},[{id:'one-line',path:'/wrong.html'}]).drawing,null);
  assert.deepEqual(E.workflowExtras({id:'unknown',fields:[]},[]),{refs:[],drawing:null,reference:null});
});

test('one-line transformer draft has bound route, one-use time window and only planning fields', () => {
  const data={kva:75,primaryV:600,secondaryV:208,phases:3,requiredKva:72,mixedDemand:false,sourceRevision:7}, now=123456;
  const h=E.makeOneLineTransformerHandoff(data,now), cfg=E.ONE_LINE_TRANSFORMER_HANDOFF, route='/one-line.html';
  assert.equal(cfg.targetRoute,route);
  assert.ok(E.validOneLineTransformerHandoff(h,route,now));
  assert.equal(E.validOneLineTransformerHandoff(h,'/guided-calculators.html?tool=xfmr',now),false);
  assert.equal(E.validOneLineTransformerHandoff(E.makeTransformerHandoff(data,now),route,now),false);
  assert.equal(E.validOneLineTransformerHandoff({...h,targetRoute:'/other.html'},route,now),false);
  assert.equal(E.validOneLineTransformerHandoff(h,route,now-1),false);
  assert.equal(E.validOneLineTransformerHandoff(h,route,now+300000),false);
  assert.equal(E.makeOneLineTransformerHandoff({...data,kva:45},now),null);
  assert.equal(E.makeOneLineTransformerHandoff({...data,primaryV:'600'},now),null);
  assert.equal(E.makeOneLineTransformerHandoff({...data,name:'Confidential'},now),null);
  assert.equal(E.oneLineTransformerProps({...h,expiresAt:h.expiresAt+1},route,now),null);
  const props=E.oneLineTransformerProps(h,route,now);
  assert.deepEqual({...props,notes:undefined},{kva:75,vp:600,volts:208,phase:3,z:null,xr:null,ocf:null,conn:'',notes:undefined});
  assert.match(props.notes,/Planning estimate/i);
  assert.match(props.notes,/revision 7/);
  assert.match(props.notes,/Not a verified nameplate/);
  const line=require(path.join(dir,'one-line-engine.js'));
  const d=line.templates.shop.make(), before=JSON.parse(JSON.stringify(d));
  const tx=line.item(d,'transformer',900,900,props);
  assert.deepEqual(d.items.slice(0,-1),before.items);
  assert.deepEqual(d.wires,before.wires);
  assert.equal(line.calculate(d).items[tx.id].live,false);
  assert.equal(require(path.join(dir,'one-line-studies.js')).apply(d).items[tx.id].live,false);
  const saved=line.clean(JSON.parse(JSON.stringify(d))).items.find(i=>i.id===tx.id);
  for(const k of Object.keys(props))assert.equal(saved[k],props[k],k);
  assert.equal(E.oneLineTransformerProps(h,route,now+300000),null);
  assert.match(E.oneLineTransformerProps(E.makeOneLineTransformerHandoff({...data,mixedDemand:true},now),route,now).notes,/double counting/);
});
