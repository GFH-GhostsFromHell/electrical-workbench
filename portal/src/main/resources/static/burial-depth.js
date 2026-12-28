(function(){
'use strict';
const M=window.EWBBurialDepth;
const $=id=>document.getElementById(id);
const fields=['voltage','kind','area','method','owner','condition','diameter','bedding','approvedMinimum','plannedCover'];
let latest=null;
function format(mm){return Math.round(mm)+' mm';}
function feet(mm){return (mm/25.4).toFixed(1)+' in';}
function both(mm){return format(mm)+' / '+feet(mm);}
function read(){
 return M.calculate({
  voltage:$('voltage').value,kind:$('kind').value,area:$('area').value,method:$('method').value,
  owner:$('owner').value,condition:$('condition').value,diameter:$('diameter').value,
  bedding:$('bedding').value,approvedMinimum:$('approvedMinimum').value,
  plannedCover:$('plannedCover').value
 });
}
const words=id=>$(id).selectedOptions[0].textContent;
function siteNow(){$('siteNow').textContent=[words('owner'),words('condition'),words('kind')].join(' · ');}
/* The section is drawn from the numbers above it: every depth uses one scale. It works nothing out. */
function drawTrench(r){
 const grade=44,floor=216,deepest=Math.max(r.estimatedTrenchBottomMm,r.plannedTrenchBottomMm||0),k=(floor-grade)/deepest,y=mm=>grade+mm*k,own=r.plannedCoverMm!==null;
 const size=Math.max(3.5,r.diameterMm*k/2),tiny=size>r.diameterMm*k/2+.01,left=96,right=own?262:236,x=own?140:166;
 const pipe=(cx,top)=>{const cy=top+size;return r.method==='raceway'?`<circle cx="${cx}" cy="${cy}" r="${size}" fill="#f4f7f9" stroke="#33495b" stroke-width="2"/>`+[[-.35,-.25],[.35,-.25],[0,.4]].map(([a,b],i)=>`<circle cx="${cx+a*size}" cy="${cy+b*size}" r="${size*.26}" fill="${['#1c1c1c','#b3261e','#1f4fa3'][i]}"/>`).join(''):r.method==='armoured'?`<circle cx="${cx}" cy="${cy}" r="${size}" fill="#aebac4" stroke="#33495b" stroke-width="2" stroke-dasharray="3 2"/><circle cx="${cx}" cy="${cy}" r="${size*.6}" fill="#1c2a35"/>`:`<circle cx="${cx}" cy="${cy}" r="${size}" fill="#1c2a35"/>`;};
 const tag=(go,at,row,wide,text,say,cls='')=>`<g data-go="${go}" role="button" tabindex="0" aria-label="${say}"><rect x="${at}" y="${row-15}" width="${wide}" height="22" rx="5"/><text x="${at+wide/2}" y="${row}" text-anchor="middle" class="${cls}">${text}</text></g>`;
 const top=y(r.referenceCoverMm),under=y(r.referenceCoverMm+r.diameterMm),bottom=y(r.estimatedTrenchBottomMm);
 let rows=[Math.max(top+4,grade+24),0,0];rows[1]=Math.max(rows[0]+26,(top+under)/2+4);rows[2]=Math.max(rows[1]+26,(under+bottom)/2+4);if(rows[2]>212){rows=[212-52,212-26,212];}
 const surface=r.area==='vehicular'?`<rect y="38" width="360" height="7" fill="#4b5660"/><path d="M272 36V27l12-2l7-10h27l9 10l11 3v8z" fill="#31566f"/><circle cx="286" cy="36" r="5" fill="#16232d"/><circle cx="324" cy="36" r="5" fill="#16232d"/>`:`<rect y="40" width="360" height="5" fill="#2f7d4f"/><path d="M12 40l-3-7m3 7V31m0 9l4-7M324 40l-3-7m3 7V31m0 9l4-7M344 40l-3-7m3 7V31m0 9l4-7" stroke="#2f7d4f" stroke-width="2" fill="none"/>`;
 const svg=$('diagram');svg.setAttribute('aria-label',`Trench cross-section. ${format(r.referenceCoverMm)} from finished grade to the top, ${format(r.estimatedTrenchBottomMm)} to the bottom of the trench.${own?` Your planned cover is ${format(r.plannedCoverMm)}.`:''}`);
 svg.innerHTML=`<rect y="44" width="360" height="182" fill="#c39a6e"/><rect x="${left}" y="44" width="${right-left}" height="${y(deepest)-44}" fill="#dcbf97"/><rect x="${left}" y="${under}" width="${(own?(left+right)/2:right)-left}" height="${bottom-under}" fill="#f0e3b8"/>${surface}<text x="12" y="20" class="big">Finished grade</text>
<path d="M${left+6} ${y(r.referenceCoverMm*.45)}H${right-6}" stroke="#c2281a" stroke-width="3" stroke-dasharray="9 4"/>
${pipe(x,top)}
<path class="d" d="M${left-14} 46V${top}M${left-18} 51l4-6l4 6M${left-18} ${top-5}l4 6l4-6M${left-20} ${top}H${x+size}"/>${tag('approvedMinimum',4,(grade+top)/2+4,74,format(r.referenceCoverMm),`Cover needed ${format(r.referenceCoverMm)}. Set a utility or site minimum.`,'big')}
${own?(()=>{const p=y(r.plannedCoverMm);return `<rect x="${(left+right)/2}" y="${y(r.plannedCoverMm+r.diameterMm)}" width="${(right-left)/2}" height="${r.beddingMm*k}" fill="#f0e3b8"/>${pipe(222,p)}<path class="own" d="M196 ${p}H${right+4}"/>`;})():''}
${own?tag('plannedCover',right+6,Math.min(Math.max(y(r.plannedCoverMm)+4,62),rows[0]-24>62?212:212),88,'Yours '+Math.round(r.plannedCoverMm),`Your planned cover ${format(r.plannedCoverMm)}. Change it.`,'own-text'):tag('diameter',right+10,rows[0],108,'Outside '+format(r.diameterMm),`Outside ${format(r.diameterMm)}, the diameter. Change it.`)+tag('bedding',right+10,rows[1],108,'Bedding '+format(r.beddingMm),`Bedding ${format(r.beddingMm)}. Change it.`)}
<text x="${own?right+8:right+12}" y="${own?218:Math.max(rows[2],0)}">${own?'Dig '+format(r.plannedTrenchBottomMm):'Dig '+format(r.estimatedTrenchBottomMm)}</text>${tiny?'<text x="12" y="218">Cable drawn larger</text>':''}`;
}
$('diagram').addEventListener('click',e=>goTo(e.target.closest('[data-go]')));
$('diagram').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const at=e.target.closest('[data-go]');if(at){e.preventDefault();goTo(at);}}});
function goTo(at){if(!at)return;const field=$(at.dataset.go);field.focus();field.select();field.scrollIntoView({block:'center'});}
function update(){
 try{
  latest=read();const r=latest;
  $('codeCover').textContent=format(r.table53CoverMm);
  $('requiredCover').textContent=format(r.referenceCoverMm);
  $('trenchBottom').textContent=format(r.estimatedTrenchBottomMm);
  $('classification').textContent=(r.classification==='high'?'HIGH voltage':'Low / extra-low voltage')+' ('+r.kind.toUpperCase()+')';
  $('areaOut').textContent=r.area==='vehicular'?'Vehicular':'Non-vehicular';
  $('diameterOut').textContent=both(r.diameterMm);
  $('beddingOut').textContent=both(r.beddingMm);
  drawTrench(r);siteNow();
  window.EWBAppendixLayout.update(r);
  const delta=r.deltaMm;
  $('difference').textContent=delta===null?'Not entered':delta<0?Math.abs(Math.round(delta))+' mm below planning reference':delta===0?'Exactly at planning reference':Math.round(delta)+' mm above planning reference';
  if(r.status==='below-reference')$('status').textContent='Planned cover is less than the reference requirement.';
  else if(r.status==='at-or-above-reference')$('status').textContent='Planned cover meets the reference depth only — full design verification still required.';
  else $('status').textContent='';
  $('flag').classList.toggle('notice',r.needsEngineering||r.status==='below-reference');
  $('flag').textContent=r.owner==='utility'?'Utility engineering review required':r.classification==='high'?'High-voltage design review required':r.status==='below-reference'?'Planned cover below reference':'CEC Table 53 reference — verify installation';
  $('alerts').replaceChildren();
  r.alerts.forEach(msg=>{const li=document.createElement('li');li.textContent=msg;$('alerts').append(li);});
  if(r.status==='below-reference'){
    const li=document.createElement('li');
    li.textContent='Do not proceed using the entered cover: the proposed burial depth is '+Math.round(-r.deltaMm)+' mm less than the larger of the CEC reference and the entered approved minimum.';
    $('alerts').prepend(li);
  }
 }catch(e){
  latest=null;
  window.EWBAppendixLayout.update(null);
  for(const id of ['codeCover','requiredCover','trenchBottom','classification','areaOut','diameterOut','beddingOut','difference'])$(id).textContent='—';
  $('diagram').replaceChildren();
  $('status').textContent='Check the inputs: '+e.message;
  $('flag').textContent='Calculation unavailable until inputs are corrected';
  $('flag').classList.add('notice');
  $('alerts').replaceChildren();
 }
}
fields.forEach(id=>{const field=$(id);field.addEventListener('input',update);field.addEventListener('change',update);});
document.querySelectorAll('[data-volt]').forEach(b=>b.addEventListener('click',()=>{
 $('voltage').value=b.dataset.volt;
 syncVoltageButtons();update();
}));
function syncVoltageButtons(){
 document.querySelectorAll('[data-volt]').forEach(b=>
  b.setAttribute('aria-pressed',String(Number(b.dataset.volt)===Number($('voltage').value))));
}
$('voltage').addEventListener('input',syncVoltageButtons);
$('reset').addEventListener('click',()=>{
 Object.entries({voltage:'600',kind:'ac',area:'ordinary',method:'raceway',owner:'private',condition:'normal',diameter:'63',bedding:'75',approvedMinimum:'',plannedCover:''}).forEach(([id,value])=>{$(id).value=value;});
 syncVoltageButtons();update();
});
function recordFields(){
 const ids=[...fields,'appendixArrangement','appendixMaterial','appendixCable','appendixAmps','appendixLoad','appendixMaxCover','appendixConfirmed'];
 return Object.fromEntries(ids.map(id=>{const input=$(id),label=input.labels?.[0]?.cloneNode(true);label?.querySelectorAll('input,select,textarea').forEach(e=>e.remove());return [id,{label:label?.textContent.trim()||id,type:input.type,value:input.type==='checkbox'?input.checked:input.value}]}));
}
$('burialPrepareRecord').addEventListener('click',()=>{
 window.EWBProjectCalculations?.prepareField($('burialRecordHost'),()=>{
  if(!latest)throw Error('Correct the burial inputs before saving.');
  const r=read(),appendix=window.EWBAppendixLayout.snapshot();
  if(JSON.stringify(r)!==JSON.stringify(latest))throw Error('Update the burial review before saving.');
  const mathSteps=[{formula:'Planning cover = max(Table 53 reference, entered approved minimum or zero)',substitution:'max('+r.table53CoverMm+', '+(r.approvedMinimumMm??0)+')',result:r.referenceCoverMm,unit:'mm'},{formula:'Reference excavation bottom = planning cover + outside diameter + bottom bedding',substitution:r.referenceCoverMm+' + '+r.diameterMm+' + '+r.beddingMm,result:r.estimatedTrenchBottomMm,unit:'mm'}];
  if(r.plannedCoverMm!==null)mathSteps.push({formula:'Planned excavation bottom = planned cover + diameter + bedding',substitution:r.plannedCoverMm+' + '+r.diameterMm+' + '+r.beddingMm,result:r.plannedTrenchBottomMm,unit:'mm'},{formula:'Cover margin = planned cover − planning cover',substitution:r.plannedCoverMm+' − '+r.referenceCoverMm,result:r.deltaMm,unit:'mm'});
  if(appendix?.result?.marginA!==undefined)mathSteps.push({formula:'Entered table ampacity − required current',substitution:appendix.input.amps+' − '+appendix.input.load,result:appendix.result.marginA,unit:'A'});
  const raw=['UNDERGROUND BURIAL REVIEW — PRELIMINARY PLANNING',r.voltage+' V '+r.kind.toUpperCase()+' · '+r.classification+' · '+r.area+' · '+r.method,'Table 53 reference: '+both(r.table53CoverMm),'Planning cover: '+both(r.referenceCoverMm),'Reference excavation bottom: '+both(r.estimatedTrenchBottomMm),'Planned cover: '+(r.plannedCoverMm===null?'Not entered':both(r.plannedCoverMm)),'Status: '+$('status').textContent,'Appendix D: '+$('appendixResult').textContent,'CALCULATION STEPS',...mathSteps.map(m=>m.formula+' = '+m.substitution+' = '+m.result+' '+m.unit),'VERIFICATION REMINDERS',...Array.from($('alerts').children).map(li=>li.textContent)].join('\n');
  return {title:'Underground burial and ampacity review',raw,fields:recordFields(),evidence:{kind:'burialLayout',reference:'CEC 2024 Rule 12-012 / Table 53; Appendix D screening; Section 36 where applicable',burial:r,appendix,mathSteps,limitations:'Preliminary burial reference and user-entered ampacity screen only. Confirm locates, installation conditions, licensed code tables and engineering requirements before excavation or concealment.'}};
 },recordFields);
});
$('print').addEventListener('click',()=>{if(latest)window.print();});
$('csv').addEventListener('click',()=>{
 if(!latest)return;
 const r=latest,metadata=[
  ['Category','Detail'],
  ['Electrical Workbench','Underground Burial Depth — preliminary planning only'],
  ['Voltage',r.voltage+' '+r.kind.toUpperCase()],
  ['Voltage class',r.classification],['Traffic',r.area],['Method',r.method],['Ownership',r.owner],['Condition',r.condition],
  ['CEC 2024 Table 53 reference (mm)',r.table53CoverMm],
  ['Approved site/utility minimum (mm)',r.approvedMinimumMm===null?'Not entered':r.approvedMinimumMm],
  ['Planning cover (mm)',r.referenceCoverMm],
  ['Outside diameter (mm)',r.diameterMm],['Bottom bedding (mm)',r.beddingMm],
  ['Estimated excavation bottom (mm)',r.estimatedTrenchBottomMm],
  ['Planned cover (mm)',r.plannedCoverMm===null?'Not entered':r.plannedCoverMm],
  ['Status',r.status],['High voltage / utility review required',r.needsEngineering?'YES':'Check general installation'],
  ...r.alerts.map(a=>['Verification reminder',a])
 ];
 const csv=metadata.map(row=>row.map(s=>'"'+String(s).replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='burial-depth-planning.csv';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
});
update();
})();
