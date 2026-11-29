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
  $('diagramCover').textContent=format(r.referenceCoverMm);
  $('diagramDiameter').textContent='Ø '+format(r.diameterMm);
  $('diagramBedding').textContent='Bedding '+format(r.beddingMm);
  $('diagramBottom').textContent='Excavation: '+format(r.estimatedTrenchBottomMm);
  window.EWBAppendixLayout.update(r);
  const delta=r.deltaMm;
  $('difference').textContent=delta===null?'Not entered':delta<0?Math.abs(Math.round(delta))+' mm below planning reference':delta===0?'Exactly at planning reference':Math.round(delta)+' mm above planning reference';
  if(r.status==='below-reference')$('status').textContent='Planned cover is less than the reference requirement.';
  else if(r.status==='at-or-above-reference')$('status').textContent='Planned cover meets the reference depth only — full design verification still required.';
  else $('status').textContent='Baseline cover and trench-bottom estimate ready.';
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
  for(const id of ['codeCover','requiredCover','trenchBottom','classification','areaOut','diameterOut','beddingOut','difference','diagramCover','diagramDiameter','diagramBedding','diagramBottom'])$(id).textContent='—';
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
