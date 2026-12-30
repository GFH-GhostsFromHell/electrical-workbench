/* Presentation only. Original result nodes, arithmetic, references and export text are retained. */
(function(root){
'use strict';
const dryKeys={
 primaryCurrentA:'Primary full-load current (A)',secondaryCurrentA:'Secondary full-load current (A)',
 primary125A:'Primary current at 125% (A)',secondary125A:'Secondary current at 125% (A)',
 primaryMaximumCommonOcpdA:'Primary — maximum common OCPD (A)',
 primaryAlternateCommonOcpdA:'Primary — alternate common OCPD (A)',
 secondaryCommonOcpdA:'Secondary — reported common OCPD (A)',
 primaryConductorAmpacityMaxMethodA:'Primary — maximum method (A)',
 secondaryConductorAmpacityMaxMethodA:'Secondary — maximum method (A)',
 primaryConductorAmpacityAlternateMethodA:'Primary — alternate method (A)',
 secondaryConductorAmpacityAlternateMethodA:'Secondary — alternate method (A)',
 ratio:'Voltage ratio',reference:'Reported references',note:'Worksheet note',edition:'Edition',calculator:'Calculator'
};
const dryGroups=[
 ['Overcurrent protection',['primaryMaximumCommonOcpdA','primaryAlternateCommonOcpdA','secondaryCommonOcpdA']],
 ['Required conductor ampacity',['primaryConductorAmpacityMaxMethodA','secondaryConductorAmpacityMaxMethodA','primaryConductorAmpacityAlternateMethodA','secondaryConductorAmpacityAlternateMethodA']],
 ['Other calculation values',['primary125A','secondary125A','ratio']]
];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const label=k=>dryKeys[k]||k.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z])([A-Z][a-z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());

const profiles=[
 {kind:'motor',keys:['requiredConductorAmpacityA','overloadSettingA','branchOcpdStandardA','disconnectMinimumA'],match:['overloadSettingA']},
 {kind:'motor group',keys:['splitterSupplyAmpacityA','feederOcpdStandardMaximumA','feederAmpacityA','feederOcpdStandardA'],match:['motorCount']},
 {kind:'motor tap',keys:['minimumTapAmpacityA','motorBranchMinimumAmpacityA','motorFlcA'],match:['motorBranchMinimumAmpacityA']},
 {kind:'capacitor bank',keys:['requiredKvar','capacitorCurrentA','requiredConductorAmpacityA','flaA','maximumCommonOcpdA','conductorAmpacityA'],match:['requiredKvar','minimumCommonNonFusedDisconnectA']},
 {kind:'refrigeration',keys:['minimumSupplyAmpacityA','selectedMaximumOcpdA','minimumCircuitAmpacityA','ocpdStandardA','rlaA','normalCommonOcpdA'],match:['rlaA','compressorCount']},
 {kind:'service demand',keys:['serviceCurrentA','demandLoadVA','calculatedDemandW','designLoadVA','suggestedStandardServiceA'],match:['serviceCurrentA']},
 {kind:'conductor review',keys:['adjustedAmpacityA','requiredLoadA','marginA'],match:['adjustedAmpacityA']},
 {kind:'raceway fill',keys:['actualFillPercent','usedArea','allowedArea','spareArea'],match:['actualFillPercent']},
 {kind:'box fill',keys:['requiredVolume','remainingVolume','totalEquivalents'],match:['requiredVolume']},
 {kind:'welder',keys:['dutyAdjustedConductorLoadA','groupConductorLoadA','inputCurrentA','singleWelderOcpdStandardA'],match:['dutyAdjustedConductorLoadA','groupConductorLoadA']},
 {kind:'tap',keys:['minimumTapAmpacityA','tapLengthM'],match:['minimumTapAmpacityA']}
];
const units={requiredKvar:'kvar',actualFillPercent:'%',demandLoadVA:'VA',calculatedDemandW:'W',designLoadVA:'VA',tapLengthM:'m'};
function unit(key){return units[key]||(/(?:[a-z0-9_]A)$/.test(key)?'A':'')}
function numericMetric(row){return typeof row.value==='number'&&Number.isFinite(row.value)&&!!unit(row.key)}

function model(data){
 if(!data||typeof data!=='object'||Array.isArray(data))return null;
 const used=new Set(),groups=[],metrics=[];
 const row=k=>({key:k,label:label(k),value:data[k]});
 function take(keys){return keys.filter(k=>own(data,k)&&!used.has(k)).map(k=>{used.add(k);return row(k)})}
 const transformer=['primaryCurrentA','secondaryCurrentA'].every(k=>typeof data[k]==='number'&&Number.isFinite(data[k]));
 if(transformer)metrics.push(...take(['primaryCurrentA','secondaryCurrentA']));
 const profile=profiles.find(p=>p.match.some(k=>own(data,k)));
 if(!transformer&&profile)metrics.push(...take(profile.keys.filter(k=>own(data,k)&&numericMetric(row(k))).slice(0,4)));
 if(data.calculator==='DRY_TYPE_TRANSFORMER_WORKSHEET'){
  for(const [name,keys] of dryGroups){const rows=take(keys);if(rows.length)groups.push({name,rows})}
 }
 const notices=take(Object.keys(data).filter(k=>/reference|note|warning|caution|verification|verified|exception|assumption|limit|status|message|error/i.test(k)));
 if(data.calculator!=='DRY_TYPE_TRANSFORMER_WORKSHEET'){
  for(const [name,pattern] of [['Protection and disconnect ratings',/ocpd|overload|disconnect|protection/i],['Conductor and raceway requirements',/ampacity|conductor|fill|volume|area/i],['Load and operating values',/current|load|voltage|power|factor|kvar/i]]){
   const list=take(Object.keys(data).filter(k=>pattern.test(k)));if(list.length)groups.push({name,rows:list});
  }
 }
 const remaining=take(Object.keys(data));
 if(remaining.length)groups.push({name:'Reported calculation values',rows:remaining});
 return {metrics,groups,notices,transformer,kind:transformer?'transformer':profile?.kind||'worksheet'};
}
function textSections(raw){
 const lines=String(raw).split(/\r?\n/),sections=[];let current={name:'',lines:[]};
 for(const line of lines){
  const heading=line.match(/^\[\s*([^\]]+?)\s*\]$/);
  if(heading){if(current.name||current.lines.length)sections.push(current);current={name:heading[1],lines:[]}}
  else current.lines.push(line);
 }
 if(current.name||current.lines.length)sections.push(current);
 return sections;
}

/* Extract only explicitly reported numeric results; do not recompute electrical values. */
const textPatterns=[
 ['primaryCurrentA','Primary current',/^Primary FLA = ([\d.]+) A$/i,'A'],
 ['secondaryCurrentA','Secondary current',/^Secondary FLA = ([\d.]+) A$/i,'A'],
 ['requiredLoadA','Base required ampacity',/^Base required ampacity = ([\d.]+) A$/i,'A'],
 ['adjustedAmpacityA','Corrected ampacity',/^Corrected ampacity = ([\d.]+) A$/i,'A'],
 ['voltageDropV','Voltage drop',/^Voltage drop = ([\d.]+) V\b/i,'V'],
 ['selectedArea','Selected area',/^Total selected area = ([\d.]+) mm²$/i,'mm²'],
 ['requiredArea','Required minimum',/^Required minimum = ([\d.]+) mm²$/i,'mm²'],
 ['lightingCircuits','Circuits',/^Lighting circuits = (\d+)$/i,''],
 ['lightsEach','Most lights on one circuit',/^Most lights on one circuit = (\d+)$/i,''],
 ['lightingFeederA','Feeder load, busiest line',/^Lighting feeder load = ([\d.]+) A$/i,'A'],
 ['minimumTapAmpacityA','Required tap ampacity',/^Required tap ampacity = ([\d.]+) A$/i,'A'],
 ['minimumCircuitAmpacityA','Supply ampacity',/^Supply ampacity ([\d.]+) A · maximum OCPD/i,'A'],
 ['requiredConductorAmpacityA','Conductor ampacity',/^(?:Worksheet conductor ampacity|Required ampacity) = ([\d.]+) A$/i,'A'],
 ['requiredNeutralA','Neutral must carry',/^Required neutral ampacity = ([\d.]+) A$/i,'A'],
 ['neutralCurrentA','Operating neutral current, for information',/^(?:Operating|Calculated) neutral current = ([\d.]+) A\b/i,'A'],
 ['batteryAh','Battery requirement',/^Battery requirement = ([\d.]+) Ah$/i,'Ah'],
 ['nacCount','NAC current-only device count',/^NAC current-only device count = (\d+)$/i,''],
 ['connectedLoadVA','Connected load',/^Connected load = ([\d.]+) VA$/i,'VA'],
 ['demandLoadVA','Demand load',/^Demand load = ([\d.]+) VA$/i,'VA'],
 ['serviceCurrentA','Service current',/^Service current = ([\d.]+) A$/i,'A'],
 ['busbarWidth','Required width',/^Required width = ([\d.]+) mm$/i,'mm'],
 ['busbarThickness','Required thickness',/^Required thickness = ([\d.]+) mm$/i,'mm'],
 ['busbarCurrent','Worksheet current',/^Worksheet value used = ([\d.]+) A$/i,'A'],
 ['maxLength','Maximum one-way length',/^Maximum one-way length = ([\d.]+) m$/i,'m']
];
function textMetrics(raw){
 const result=[];
 for(const [key,title,pattern,u] of textPatterns){
  for(const line of String(raw).split(/\r?\n/)){
   const match=line.trim().match(pattern);
   if(match&&Number.isFinite(Number(match[1]))){result.push({key,label:title,value:match[1],unit:u});break}
  }
 }
 return result.slice(0,6);
}


function transformerSummary(data){
 if(!data||!['primaryCurrentA','secondaryCurrentA'].every(k=>data[k]!==null&&data[k]!==''&&Number.isFinite(Number(data[k]))))return null;
 const used=new Set(), groups=[];
 function pair(title,p,s,unit='A'){
  if(!own(data,p)&&!own(data,s))return null;
  [p,s].filter(k=>own(data,k)).forEach(k=>used.add(k));
  const display=k=>!own(data,k)?'—':data[k]===null?'No listed rating':String(data[k])+' '+unit;
  return {title,primary:display(p),secondary:display(s)};
 }
 const add=(title,rows)=>{const items=rows.filter(Boolean);if(items.length)groups.push({title,rows:items})};
 add('Required conductor ampacity',[
  pair('Worksheet minimum','requiredPrimaryAmpacityA','requiredSecondaryAmpacityA'),
  pair('Maximum method','primaryConductorAmpacityMaxMethodA','secondaryConductorAmpacityMaxMethodA'),
  pair('Alternate method','primaryConductorAmpacityAlternateMethodA','secondaryConductorAmpacityAlternateMethodA')
 ]);
 add('Overcurrent protection',[
  pair('Calculated limit','primaryOcpdCalculatedA','secondaryOcpdCalculatedA'),
  pair('Standard not above','primaryOcpdNotAboveA','secondaryOcpdNotAboveA'),
  pair('Standard at or below limit','primaryOcpdStandardA','secondaryOcpdStandardA'),
  pair('Primary next standard candidate','primaryNextStandardCandidateA','__none'),
  pair('Next standard candidate','primaryOcpdNextUpA','secondaryOcpdNextUpA'),
  pair('Maximum / reported common','primaryMaximumCommonOcpdA','secondaryCommonOcpdA'),
  pair('Alternate common','primaryAlternateCommonOcpdA','__none'),
  pair('125% current','primary125A','secondary125A')
 ]);
 const metrics=['primaryCurrentA','secondaryCurrentA'].map((key,i)=>({key,label:i?'Secondary current':'Primary current',value:data[key],unit:'A'}));
 metrics.forEach(m=>used.add(m.key));
 const extras=[['secondaryFaultCurrentA','Approx. secondary terminal fault current','A'],['bankComparisonKva','Bank arrangement comparison','kVA']].filter(([k])=>own(data,k)).map(([key,label,unit])=>{used.add(key);return {key,label,value:data[key],unit}});
 return {groups,metrics,extras,used};
}

// Reads what a person typed. parseFloat stops at the first character it does not know, so "1,000" became 1 and "abc" in an
// optional field was ignored. Anything unclear is refused, never guessed. Returns null when it is not a plain number.
function parseEntry(text,commaIsDecimal){
 let t=String(text??'').trim().replace(/[\u00a0\u202f]/g,' ').replace(/^\u2212/,'-');
 const grouped=/^[+-]?[1-9]\d{0,2}(?:([ ,])\d{3})(?:\1\d{3})*(?:\.\d+)?$/.exec(t);
 if(grouped&&!(commaIsDecimal&&grouped[1]===','))t=t.replace(/[ ,]/g,'');
 else if((commaIsDecimal?/^[+-]?\d*,\d+$/:/^[+-]?0?,\d+$/).test(t))t=t.replace(',','.'); // elsewhere "1,25" could be a slip for 1,250
 if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t))return null;
 const v=Number(t);return Number.isFinite(v)?v:null;
}
// Says under the field why it was refused, because the result can be below the picture and off a phone's screen.
function markField(field,why){
 if(field.nextElementSibling?.matches('.ewb-entry-error'))field.nextElementSibling.remove();
 if(!why){field.removeAttribute('aria-invalid');return}
 field.setAttribute('aria-invalid','true');if(!field.after)return;
 const note=document.createElement('small');note.className='ewb-entry-error';note.setAttribute('role','alert');note.textContent=why.replace(/^./,c=>c.toUpperCase());
 field.after(note);field.scrollIntoView({block:'nearest'});
}
// A field's number, or an error that names the field as it is written on the page. optional: a blank field returns null.
// row: says which of several rows with the same field names.
function readNumber(field,{optional=false,row=''}={}){
 const name=`${row} ${(field.labels?.[0]?.textContent||field.id).trim()}`.trim(),typed=field.value.trim(),refuse=why=>{markField(field,why);throw Error(`${name}: ${why}`)};
 markField(field,'');
 if(!typed&&!field.validity?.badInput){if(optional)return null;refuse('enter a number.')}
 const v=parseEntry(typed,/^fr/i.test(root.navigator?.language||''));
 if(v===null)refuse('enter one number only, without units or letters, and a point for decimals.');
 if(v<0&&!name.includes('°C'))refuse('enter a number that is not negative.');
 if(Number(typed)!==v)field.value=String(v); // "1,000" becomes 1000, so the page, picture, saved copy and printout all show the number used
 return v;
}
// A zero in the wrong place divides to Infinity or NaN. That is a refused entry, not an answer.
function finite(text){if(/\b(?:Infinity|NaN)\b/.test(text))throw Error('a value that must be more than zero is zero.');return text}
// No answer is never shown as the word null. For a device it means nothing in the app's list is within the limit.
const deviceKeys=/^(?:startingOutcomeA|subrule[12]CommonA|singleWelderOcpdStandardA|(?:primary|secondary|capacitor)OcpdStandardA)$/;
function value(v,key){
 if(v===null)return deviceKeys.test(key||'')?'None listed':'—';
 if(typeof v==='object')return JSON.stringify(v,null,2);
 return String(v);
}
if(typeof module==='object'&&module.exports){module.exports={parseEntry,readNumber,finite,model,textSections,unit,textMetrics,transformerSummary,value};return;}
const states=new WeakMap();
const resultSelector='pre.result[id^="o_"],.out[id^="o_"]';
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function rows(items){
 const dl=el('dl','ewb-result-rows');
 for(const item of items){const row=el('div','ewb-result-row');row.append(el('dt','',item.label),el('dd','',value(item.value,item.key)));dl.append(row)}
 return dl;
}
function diagram(data,input){
 // Single-line functional symbol: no assumed delta/wye, neutral or grounding.
 const wrap=el('div','ewb-result-diagram');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 340 126');svg.setAttribute('role','img');svg.setAttribute('aria-label','Transformer single-line functional schematic, primary and secondary voltage; winding arrangement unspecified');
 svg.classList.add('ewb-transformer-schematic');
 function node(tag,attrs,text){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;svg.append(n);return n}
 function line(x1,y1,x2,y2,cls){node('line',{x1,y1,x2,y2,class:cls})}
 function txt(x,y,t,cls){node('text',{x,y,'text-anchor':'middle',class:cls},t)}
 function volts(side){const k=side+'Voltage',kv=side+'Kv';return input[k]!=null?input[k]+' V':input[kv]!=null?input[kv]+' kV':'Not entered'}
 const rating=input.kva!=null?input.kva+' kVA':input.mva!=null?input.mva+' MVA':'Transformer';
 node('rect',{x:116,y:31,width:108,height:65,rx:8,class:'ewb-schematic-body'});
 line(14,63,134,63,'ewb-schematic-primary');line(206,63,326,63,'ewb-schematic-secondary');
 node('circle',{cx:149,cy:63,r:15,class:'ewb-schematic-primary ewb-schematic-coil'});
 node('circle',{cx:191,cy:63,r:15,class:'ewb-schematic-secondary ewb-schematic-coil'});
 line(168,45,168,81,'ewb-schematic-core');line(172,45,172,81,'ewb-schematic-core');
 node('circle',{cx:14,cy:63,r:3,class:'ewb-schematic-primary'});
 node('circle',{cx:326,cy:63,r:3,class:'ewb-schematic-secondary'});
 txt(59,15,'PRIMARY','ewb-schematic-label');txt(281,15,'SECONDARY','ewb-schematic-label');
 txt(59,33,volts('primary'),'ewb-schematic-value ewb-schematic-primary-text');
 txt(281,33,volts('secondary'),'ewb-schematic-value ewb-schematic-secondary-text');
 txt(170,23,rating,'ewb-schematic-value');
 if(data.primaryCurrentA!=null)txt(59,84,data.primaryCurrentA+' A','ewb-schematic-value');
 if(data.secondaryCurrentA!=null)txt(281,84,data.secondaryCurrentA+' A','ewb-schematic-value');
 txt(170,116,input.phases?input.phases+'-phase · functional single-line':'Functional single-line','ewb-schematic-label');
 wrap.append(svg,el('small','','Winding connections and grounding are not specified. Not an installation wiring diagram.'));
 return wrap;
}

function equipmentDiagram(kind,items){
 const motor=/^motor/.test(kind),cap=kind==='capacitor bank';
 if(!motor&&!cap)return null;
 const wrap=el('div','ewb-result-diagram'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 340 110');svg.setAttribute('role','img');svg.setAttribute('aria-label',motor?'Functional motor symbol and reported worksheet ratings':'Functional capacitor symbol and reported worksheet ratings');svg.classList.add('ewb-transformer-schematic');
 const node=(tag,attrs,text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;svg.append(n);return n};
 const line=(x1,y1,x2,y2)=>node('line',{x1,y1,x2,y2,class:'ewb-schematic-primary'});
 const txt=(x,y,t,cls='ewb-schematic-label')=>node('text',{x,y,'text-anchor':'middle',class:cls},t);
 const lookup=k=>items.find(i=>i.key===k);
 const rating=lookup(motor?'requiredConductorAmpacityA':'capacitorCurrentA')||lookup(motor?'minimumTapAmpacityA':'flaA');
 const other=lookup(motor?'overloadSettingA':'requiredKvar');
 line(22,45,122,45);node('rect',{x:122,y:28,width:96,height:34,rx:6,class:'ewb-schematic-body'});line(218,45,260,45);
 txt(170,41,'Protection /', 'ewb-schematic-label');txt(170,52,'control review','ewb-schematic-label');
 if(motor){node('circle',{cx:280,cy:45,r:20,class:'ewb-schematic-primary ewb-schematic-coil'});txt(280,50,'M','ewb-schematic-value')}
 else{line(260,45,276,45);line(276,25,276,65);line(285,25,285,65);line(285,45,318,45)}
 txt(56,25,'SUPPLY');txt(280,17,motor?'MOTOR':'CAPACITOR');
 if(rating){txt(100,83,rating.label.replace(/ \(A\)$/,''));txt(100,99,String(rating.value)+' '+(rating.unit??unit(rating.key)),'ewb-schematic-value')}
 if(other){txt(252,83,other.label.replace(/ \(A\)$/,''));txt(252,99,String(other.value)+' '+(other.unit??unit(other.key)),'ewb-schematic-value')}
 wrap.append(svg,el('small','','Functional illustration only · connections and equipment selection require verification.'));return wrap;
}

function pairedTable(group){
 const section=el('section','ewb-result-group');section.append(el('h4','',group.title));
 const table=el('table','ewb-result-table');const head=el('thead'),hr=el('tr');
 for(const name of ['Method','Primary','Secondary']){const th=el('th','',name);th.scope='col';hr.append(th)}head.append(hr);table.append(head);
 const body=el('tbody');for(const r of group.rows){const tr=el('tr'),th=el('th','',r.title);th.scope='row';tr.append(th,el('td','',r.primary),el('td','',r.secondary));body.append(tr)}table.append(body);section.append(table);return section;
}
function metricGrid(items){
 const grid=el('div','ewb-result-metrics');
 for(const item of items){const tile=el('div','ewb-result-metric');tile.append(el('small','',item.label.replace(/ \(A\)$/,'')),el('strong','',String(item.value)+(item.unit??unit(item.key)?' '+(item.unit??unit(item.key)):'')));grid.append(tile)}
 return grid;
}
function compare(items,keys,title){
 const values=keys.map(k=>items.find(i=>i.key===k));
 if(values.some(v=>!v||!Number.isFinite(Number(v.value))||Number(v.value)<0))return null;
 const max=Math.max(...values.map(v=>Number(v.value)));if(max<=0)return null;
 const wrap=el('div','ewb-result-compare');wrap.append(el('h4','',title));
 for(const v of values){
  const row=el('div','ewb-result-bar-row'),caption=el('div','ewb-result-bar-caption');
  caption.append(el('span','',v.label),el('strong','',String(v.value)+' '+(v.unit??unit(v.key))));
  const track=el('div','ewb-result-track'),bar=el('div','ewb-result-bar');
  bar.style.width=(Number(v.value)/max*100)+'%';track.append(bar);track.setAttribute('aria-hidden','true');row.append(caption,track);wrap.append(row);
 }
 return wrap;
}
// The fuse or breaker this worksheet sized, drawn under its result. Pages with an answer beside the inputs already show it there.
function deviceViewer(raw,data,input){
 const V=root.EWBDeviceViewer;if(!V||raw.closest('.has-live'))return null;
 const scope=raw.closest('.module,.workspace,.card,section'),got=data&&typeof data==='object'?V.devicesFrom(data,input||{},{dc:raw.id==='o_dcm'}):V.devicesTyped(raw.id,id=>scope?.querySelector('#'+id)?.value??'',raw.textContent);
 if(!got.devices.length&&!got.note)return null;
 const panel=el('section');V.mount(panel).show(got);return panel;
}
function currentInputs(raw){
 const scope=raw.closest('.module,.workspace,.card');if(!scope)return {};
 const read=id=>scope.querySelector('#'+id)?.value;
 if(raw.id==='o_xfmr')return {primaryVoltage:read('x_pv'),secondaryVoltage:read('x_sv'),kva:read('x_kva')};
 return {};
}
// Says what was checked for this calculator: scripts/calculation-register.cjs writes the list.
function checkNote(raw,data){
 const found=root.EWBCalculationStatus?.find(raw.id,data,location.pathname.split('/').pop());if(!found)return null;
 const note=el('p','ewb-check-note'),name=el('strong','',found.status==='PASS'?'Checked':found.status==='FAIL'?'Known problem.':'Unverified.');
 note.dataset.status=found.status;note.append(name,' '+found.text.replace(/^(?:Checked|Unverified\.)\s*/,''));return note;
}
/* The last structured result of one worksheet, for AI Assist. Null once an input or the shown text no longer matches it. */
function print(raw){
 const scope=raw.closest('.workspace,.module,.card')||document.body;
 return JSON.stringify([...scope.querySelectorAll('input,select')].filter(e=>e.id&&!e.closest('.ewb-result-panel,.ewb-project-save')).map(e=>[e.id,e.type==='checkbox'||e.type==='radio'?e.checked:e.value]));
}
function last(id){
 const raw=document.getElementById(id),state=raw&&states.get(raw);
 return state?.data&&raw.isConnected&&raw.textContent===state.lastText&&print(raw)===state.print?JSON.parse(JSON.stringify({data:state.data,input:state.input||null})):null;
}
function view(raw,data,input){
 if(!raw||!raw.isConnected)return;
 let state=states.get(raw);
 if(!state){
  const host=el('section','ewb-result-panel');host.setAttribute('aria-label','Calculation result presentation');
  raw.before(host);
  state={host,mode:'Visual',raw};states.set(raw,state);
 }
 const {host}=state;host.replaceChildren();raw.classList.remove('ewb-result-source-hidden');
 const original=raw.textContent;
 state.lastText=original;
 state.data=data&&typeof data==='object'?data:null;state.input=input;state.print=state.data&&state.startPrint||print(raw);state.startPrint=original==='Calculating…'?print(raw):null;
 if(original==='Calculating…')state.startFields=root.EWBProjectCalculations?.capture(raw);
 // Errors and placeholder text stay visible in their original location.
 if(!original.trim()||/^(Calculation failed:|Check inputs:|Calculating…|Enter the question facts|Run the worksheet)/.test(original.trim())){
  host.hidden=true;state.markStale=null;state.pendingEdit=false;return;
 }
 host.hidden=false;
 const header=el('div','ewb-result-header');header.append(el('h3','','Calculation results'));
 const modes=el('div','ewb-result-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Result view');
 const content=el('div','ewb-result-content'),status=el('p','ewb-result-stale','');
 status.hidden=true;
 let m=model(data);
 const tx=transformerSummary(data);
 const extracted=textMetrics(original);
 const detail=()=>{
  const area=el('div','ewb-result-prose');
  for(const section of textSections(original)){
   if(section.name)area.append(el('h4','',section.name));
   for(const line of section.lines){if(line.trim())area.append(el('div','ewb-result-line',line))}
  }
  return area;
 };
 function paint(){
  modes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===state.mode)));
  content.replaceChildren();raw.classList.toggle('ewb-result-source-hidden',state.mode!=='Raw text');
  content.hidden=state.mode==='Raw text';
  if(state.mode==='Raw text')return;
  if(state.mode==='Detailed'){content.append(detail());return}
  if(tx&&tx.groups.length){
   content.append(diagram(data,input||{}),metricGrid(tx.metrics));
   for(const group of tx.groups)content.append(pairedTable(group));
   if(tx.extras.length)content.append(metricGrid(tx.extras));
   if(m){
    const notes=el('div','ewb-result-notices');notes.append(el('h4','','Verification required'),rows(m.notices));content.append(notes);
    const other=m.groups.flatMap(g=>g.rows).filter(r=>!tx.used.has(r.key));
    if(other.length){const more=el('details','ewb-result-more');more.append(el('summary','','Other reported values'),rows(other));content.append(more)}
   }
   return;
  }
  if(!m){
   const area=detail();
   if(extracted.length){
    if(raw.id==='o_xfmr'&&extracted.some(i=>i.key==='primaryCurrentA')&&extracted.some(i=>i.key==='secondaryCurrentA'))content.append(diagram(Object.fromEntries(extracted.map(i=>[i.key,i.value])),input||currentInputs(raw)));
    const symbol=equipmentDiagram(raw.id==='o_motor'?'motor tap':'',extracted);if(symbol)content.append(symbol);
    content.append(metricGrid(extracted));
    const graph=compare(extracted,['connectedLoadVA','demandLoadVA'],'Connected and demand load')||compare(extracted,['selectedArea','requiredArea'],'Selected and required conductor area');if(graph)content.append(graph);
    const more=el('details','ewb-result-more');more.append(el('summary','','Worked calculation and verification notes'),area);
    const notes=textSections(original).filter(s=>/FINAL|WHY|REFERENCE|WARNING|RULE PATH|PROTECTION/i.test(s.name));
    if(notes.length){const notice=el('div','ewb-result-notices');notice.append(el('h4','','Review before use'));for(const sec of notes)for(const line of sec.lines)if(line.trim())notice.append(el('p','',line));content.append(notice)}else more.open=true;
    content.append(more);return;
   }
   if(!/^Check inputs:|^Calculation failed:/i.test(original)){
    const highlights=original.split(/\r?\n/).filter(line=>/^(?:Required |Minimum |Maximum |Calculated |Adjusted |Allowable |Feeder load|Feeder OCPD|Planning footprint|Neutral current|Total |Result:)/i.test(line)&&line.length<=180).slice(0,4);
    if(highlights.length){const grid=el('div','ewb-result-metrics');for(const line of highlights)grid.append(el('div','ewb-result-metric',line));content.append(grid)}
   }
   content.append(area);return
  }
  if(m.transformer)content.append(diagram(data,input||{}));
  else if(m.kind!=='worksheet')content.append(el('div','ewb-result-kind',m.kind.replace(/^./,c=>c.toUpperCase())+' · reported worksheet values'));
  if(m.metrics.length)content.append(metricGrid(m.metrics));
  const all=[...m.metrics,...m.groups.flatMap(g=>g.rows),...m.notices];
  const symbol=equipmentDiagram(m.kind,all);if(symbol)content.prepend(symbol);
  const graph=compare(all,['connectedLoadVA','demandLoadVA'],'Connected and demand load')||compare(all,['requiredLoadA','adjustedAmpacityA'],'Required and adjusted ampacity');if(graph)content.append(graph);
  for(const group of m.groups){const sec=el('div','ewb-result-group');sec.append(el('h4','',group.name),rows(group.rows));content.append(sec)}
  if(m.notices.length){const notes=el('div','ewb-result-notices');notes.append(el('h4','','References, assumptions and verification'),rows(m.notices));content.append(notes)}
 }
 for(const name of ['Visual','Detailed','Raw text']){const b=el('button','',name);b.type='button';b.addEventListener('click',()=>{state.mode=name;paint()});modes.append(b)}
 header.append(modes);const checked=checkNote(raw,data);host.append(...[header,checked,status,content].filter(Boolean));paint();
 const devices=deviceViewer(raw,data,input);if(devices)host.append(devices);
 const projectAction=root.EWBProjectCalculations?.attach(host,raw,data,input,state.startFields);state.startFields=null;
 state.markStale=()=>{projectAction?.invalidate();if(devices)devices.hidden=true;status.hidden=false;status.textContent='Inputs changed — calculate again before using these results.'};
 if(state.pendingEdit){state.pendingEdit=false;state.markStale()}
}
function inputChanged(event){
 const target=event.target;if(!target.matches('input,select,textarea')||target.closest('.ewb-result-panel'))return;
 if(target.getAttribute('aria-invalid'))markField(target,'');
 const area=target.closest('.workspace')||target.closest('.card');
 if(!area)return;
 area.querySelectorAll('pre.result,.out[id^="o_"]').forEach(raw=>{const state=states.get(raw);if(!state)return;if(state.markStale)state.markStale();else if(raw.textContent==='Calculating…')state.pendingEdit=true});
}
document.addEventListener('input',inputChanged);
document.addEventListener('change',inputChanged);
// Support legacy and dynamically inserted result nodes that do not call show().
 // Ignore our own DOM updates and do not replace richer typed API results.
 const observer=new MutationObserver(records=>{
  const changed=new Set();
  for(const record of records){
   const node=record.target.nodeType===1?record.target:record.target.parentElement;
   const raw=node?.closest(resultSelector);if(raw)changed.add(raw);
  }
  for(const raw of changed)if(states.get(raw)?.lastText!==raw.textContent)view(raw);
 });
 observer.observe(document.body,{subtree:true,childList:true,characterData:true});
 root.EWBResults=Object.freeze({show:view,last,readNumber,finite});
})(typeof window==='undefined'?globalThis:window);
