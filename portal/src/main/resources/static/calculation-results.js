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
 ['minimumTapAmpacityA','Required tap ampacity',/^Required tap ampacity = ([\d.]+) A$/i,'A'],
 ['minimumCircuitAmpacityA','Supply ampacity',/^Supply ampacity ([\d.]+) A · maximum OCPD/i,'A'],
 ['requiredConductorAmpacityA','Conductor ampacity',/^(?:Worksheet conductor ampacity|Required ampacity) = ([\d.]+) A$/i,'A'],
 ['neutralCurrentA','Calculated neutral current',/^Calculated neutral current = ([\d.]+) A$/i,'A'],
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

if(typeof module==='object'&&module.exports){module.exports={model,textSections,unit,textMetrics};return;}
const states=new WeakMap();
const resultSelector='pre.result[id^="o_"],.out[id^="o_"]';
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function value(v){
 if(v===null)return 'null';
 if(typeof v==='object')return JSON.stringify(v,null,2);
 return String(v);
}
function rows(items){
 const dl=el('dl','ewb-result-rows');
 for(const item of items){const row=el('div','ewb-result-row');row.append(el('dt','',item.label),el('dd','',value(item.value)));dl.append(row)}
 return dl;
}
function diagram(data,input){
 // A topology-neutral functional block, not a winding or installation drawing.
 const d=el('div','ewb-result-transformer');
 const voltage=(side)=>{const key=side+'Voltage',kv=side+'Kv';return own(input,key)?String(input[key])+' V':own(input,kv)?String(input[kv])+' kV':''};
 const left=el('div','ewb-result-terminal');left.append(el('small','','Primary'),el('strong','',voltage('primary')));
 const right=el('div','ewb-result-terminal');right.append(el('small','','Secondary'),el('strong','',voltage('secondary')));
 const centre=el('div','ewb-result-device','Transformer');
 if(own(input,'kva'))centre.append(el('small','',String(input.kva)+' kVA'));
 else if(own(input,'mva'))centre.append(el('small','',String(input.mva)+' MVA'));
 d.append(left,el('span','ewb-result-link'),centre,el('span','ewb-result-link'),right);
 const wrap=el('div','ewb-result-diagram');wrap.append(d,el('small','','Functional view only · winding connections not specified'));return wrap;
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
function currentInputs(raw){
 const scope=raw.closest('.module,.workspace,.card');if(!scope)return {};
 const read=id=>scope.querySelector('#'+id)?.value;
 if(raw.id==='o_xfmr')return {primaryVoltage:read('x_pv'),secondaryVoltage:read('x_sv'),kva:read('x_kva')};
 return {};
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
  if(!m){
   const area=detail();
   if(extracted.length){
    if(raw.id==='o_xfmr'&&extracted.some(i=>i.key==='primaryCurrentA')&&extracted.some(i=>i.key==='secondaryCurrentA'))content.append(diagram({},input||currentInputs(raw)));
    content.append(metricGrid(extracted));
    const graph=compare(extracted,['connectedLoadVA','demandLoadVA'],'Connected and demand load')||compare(extracted,['selectedArea','requiredArea'],'Selected and required conductor area');if(graph)content.append(graph);
    content.append(area);return;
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
  const graph=compare(all,['connectedLoadVA','demandLoadVA'],'Connected and demand load')||compare(all,['requiredLoadA','adjustedAmpacityA'],'Required and adjusted ampacity');if(graph)content.append(graph);
  for(const group of m.groups){const sec=el('div','ewb-result-group');sec.append(el('h4','',group.name),rows(group.rows));content.append(sec)}
  if(m.notices.length){const notes=el('div','ewb-result-notices');notes.append(el('h4','','References, assumptions and verification'),rows(m.notices));content.append(notes)}
 }
 for(const name of ['Visual','Detailed','Raw text']){const b=el('button','',name);b.type='button';b.addEventListener('click',()=>{state.mode=name;paint()});modes.append(b)}
 header.append(modes);host.append(header,status,content);paint();
 state.markStale=()=>{status.hidden=false;status.textContent='Inputs changed — calculate again before using these results.'};
 if(state.pendingEdit){state.pendingEdit=false;state.markStale()}
}
function inputChanged(event){
 const target=event.target;if(!target.matches('input,select,textarea'))return;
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
 root.EWBResults=Object.freeze({show:view});
})(typeof window==='undefined'?globalThis:window);
