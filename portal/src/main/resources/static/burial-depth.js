(function(){
'use strict';
const M=window.EWBBurialDepth;
const $=id=>document.getElementById(id);
const fields=['voltage','kind','area','method','owner','condition','diameter','bedding','approvedMinimum','plannedCover','protection'];
const LENGTHS=['diameter','bedding','approvedMinimum','plannedCover'],KEEP='ewb.burial.unit.v1';
let unit='mm',exact={};
try{if(localStorage.getItem(KEEP)==='in')unit='in';}catch(e){/* millimetres */}
let latest=null;
const inch=mm=>Math.ceil(mm/25.4*2-1e-6)/2;
const format=(mm,u=unit)=>u==='in'?inch(mm)+' in':Math.ceil(mm-1e-6)+' mm';
/* What a person entered is shown as entered, never rounded up to look deeper. */
const entered=mm=>unit==='in'?Number((mm/25.4).toFixed(1))+' in':Number(mm.toFixed(1))+' mm',atMost=mm=>unit==='in'?Math.floor(mm/25.4*2+1e-6)/2+' in':Math.floor(mm+1e-6)+' mm';
const other=mm=>format(mm,unit==='in'?'mm':'in');
const across=mm=>unit==='in'?Number((mm/25.4).toFixed(2))+' in':Number(mm.toFixed(1))+' mm';
const both=mm=>Number(mm.toFixed(1))+' mm / '+(mm/25.4).toFixed(1)+' in';
/* Fields hold the unit on screen; everything worked out, saved and exported is in mm. A value nobody retyped keeps its exact size. */
function length(id){const v=$(id).value.trim();if(v===''||unit==='mm')return v;return exact[id]?.shown===v?exact[id].mm:Number(v)*25.4;}
function put(id,mm){if(mm===''){$(id).value='';return;}const shown=String(Number(unit==='in'?(mm/25.4).toFixed(2):Number(mm).toFixed(1)));exact[id]={shown,mm:Number(mm)};$(id).value=shown;}
function setUnit(next){const old=LENGTHS.map(id=>[id,length(id)]);unit=next;old.forEach(([id,mm])=>put(id,mm));document.querySelectorAll('[data-unit]').forEach(e=>{e.textContent=next;});document.querySelectorAll('[data-unit-pick]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.unitPick===next)));try{localStorage.setItem(KEEP,next);}catch(e){/* this visit only */}}
/* Conduit is picked by trade size; cable by its own diameter. */
let cableMm=25;
function sized(changed){
 const duct=$('method').value==='raceway',pick=$('conduitSize').value;
 if(changed==='method'){if(!duct)put('diameter',cableMm);}
 if(duct&&pick!=='other'&&changed)put('diameter',M.conduitOdMm[pick]);
 $('sizeRow').hidden=!duct;$('diameterRow').hidden=duct&&pick!=='other';$('diameterSay').textContent=duct?'Outside diameter':'Cable outside diameter';$('beddingSay').textContent=duct?'Bedding below':'Sand below';
}
function read(){
 return M.calculate({
  voltage:$('voltage').value,kind:$('kind').value,area:$('area').value,method:$('method').value,
  owner:$('owner').value,condition:$('condition').value,protection:$('protection').value,diameter:length('diameter'),
  bedding:length('bedding'),approvedMinimum:length('approvedMinimum'),
  plannedCover:length('plannedCover')
 });
}
const words=id=>$(id).selectedOptions[0].textContent;
function siteNow(){$('siteNow').textContent=[words('owner'),words('condition'),words('kind')].join(' · ');}
/* A cutaway of the trench. Every depth, the conduit, the sand, the protection's overhang and the gas spacing share one scale. It works nothing out. */
function drawTrench(r){
 const own=r.plannedCoverMm!==null,cover=own?r.plannedCoverMm:r.referenceCoverMm,direct=r.method!=='raceway',gas=r.condition==='shared',road=r.area==='vehicular',dig=cover+r.diameterMm+r.beddingMm;
 const G=84,DX=44,DY=-36,X0=12,X1=262,deepest=Math.max(dig,r.estimatedTrenchBottomMm),k=Math.min(184/deepest,gas?.28:9),floor=G+deepest*k,B=Math.max(floor+8,230),y=mm=>G+mm*k;
 const size=Math.max(4,r.diameterMm*k/2),tiny=size>r.diameterMm*k/2+.01,cx=gas?144:172,top=y(cover),cy=top+size,under=y(cover+r.diameterMm),low=y(dig),half=Math.min(66,Math.max(38,size+24)),L=cx-half,gasX=cx+size+M.gasGapMm*k+7,R=gas?Math.min(X1-4,gasX+13):cx+half;
 const f=v=>Number(v.toFixed(2)),box=(x,yy,w,h,fill,more='')=>h>.4?`<rect x="${f(x)}" y="${f(yy)}" width="${f(w)}" height="${f(h)}" fill="${fill}" ${more}/>`:'',skew=(a,b,yy,fill)=>`<path d="M${f(a)} ${f(yy)}H${f(b)}l${DX} ${DY}H${f(a+DX)}z" fill="${fill}"/>`;
 const art=[`<defs><pattern id="bdSoil" width="26" height="22" patternUnits="userSpaceOnUse"><rect width="26" height="22" fill="#a67a52"/><circle cx="5" cy="6" r="1.7" fill="#8a6040"/><circle cx="18" cy="14" r="2.2" fill="#b98d64"/><circle cx="12" cy="19" r="1.2" fill="#7d5636"/><circle cx="23" cy="4" r="1.3" fill="#c19a72"/></pattern><pattern id="bdFill" width="18" height="16" patternUnits="userSpaceOnUse"><rect width="18" height="16" fill="#c9a274"/><circle cx="4" cy="5" r="1.3" fill="#b08657"/><circle cx="13" cy="11" r="1.6" fill="#dbb98f"/></pattern><pattern id="bdSand" width="8" height="7" patternUnits="userSpaceOnUse"><rect width="8" height="7" fill="#f2e2ad"/><circle cx="2" cy="2" r=".8" fill="#d9c27c"/><circle cx="6" cy="5" r=".8" fill="#e3cf8f"/></pattern><pattern id="bdStone" width="12" height="9" patternUnits="userSpaceOnUse"><rect width="12" height="9" fill="#9b9d9e"/><circle cx="3" cy="3" r="2.2" fill="#c3c5c6"/><circle cx="9" cy="6" r="2.4" fill="#b1b4b5"/></pattern><radialGradient id="bdPipe" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#a9b6c0"/></radialGradient></defs>`];
 // the block of ground
 art.push(`<path d="M${X1} ${G}l${DX} ${DY}V${B+DY}l${-DX} ${-DY}z" fill="#7c5638"/>`,box(X0,G,X1-X0,B-G,'url(#bdSoil)'),box(L,G,R-L,low-G,'url(#bdFill)'));
 if(direct)art.push(box(L,Math.max(G,top-r.sandMm*k),R-L,low-Math.max(G,top-r.sandMm*k),'url(#bdSand)'));else if(r.beddingMm>0)art.push(box(L,under,R-L,low-under,'url(#bdSand)'));
 art.push(road?box(X0,G+7,X1-X0,11,'url(#bdStone)')+box(X0,G,X1-X0,7,'#3d454c')+`<path d="M${X1} ${G}l${DX} ${DY}v18l${-DX} ${-DY}z" fill="#33393f"/>`:box(X0,G,X1-X0,9,'#5b3d26')+`<path d="M${X1} ${G}l${DX} ${DY}v9l${-DX} ${-DY}z" fill="#452d1b"/>`);
 art.push(skew(X0,X1,G,road?'#59636b':'#67a860'),skew(L,R,G,road?'#6b757d':'#86bd78'),`<path d="M${f(L)} ${G}l${DX} ${DY}M${f(R)} ${G}l${DX} ${DY}" stroke="#fff" stroke-opacity=".7" stroke-width="1.5" stroke-dasharray="5 4"/>`);
 art.push(road?`<g transform="translate(${gas?232:246} 24)"><path d="M2 26V16l12-3 9-11h30l12 11 10 3v10z" fill="#c4472f"/><path d="M25 5h11v8H18zM39 5h12l8 8H39z" fill="#dcecf5"/><circle cx="18" cy="26" r="7" fill="#1d262d"/><circle cx="60" cy="26" r="7" fill="#1d262d"/><circle cx="18" cy="26" r="3" fill="#aab4bb"/><circle cx="60" cy="26" r="3" fill="#aab4bb"/></g>`:[[34,76],[62,58],[92,70],[250,64],[282,54],[226,78]].map(([a,b])=>`<path d="M${a} ${b}l-4-8m4 8v-11m0 11l5-8" stroke="#2f6d35" stroke-width="2" fill="none" stroke-linecap="round"/>`).join(''));
 art.push(box(L,G,R-L,low-G,'none','stroke="#5b3d26" stroke-width="1.5" stroke-dasharray="6 4"'));
 // tape, protection, then the wiring
 const tapeY=y(r.markerTapeMm);art.push(`<rect class="tape" x="${f(L+5)}" y="${f(tapeY-2.5)}" width="${f(R-L-10)}" height="5" fill="#d3271a"/><path d="M${f(L+9)} ${f(tapeY)}H${f(R-9)}" stroke="#ffd84a" stroke-width="1.6" stroke-dasharray="7 5"/>`);
 const guard=M.protections[r.protection];if(guard){const h=Math.max(5,guard.thickMm*k),w=size+Math.max(4,M.protectionOverhangMm*k),at=Math.max(G+1,(direct?top-r.sandMm*k:top-3)-h);art.push(box(cx-w,at,w*2,h,r.protection==='plank'?'#7d8a4d':'#b9bec2','class="guard" stroke="#3b4650" stroke-width="1.2"'),r.protection==='slab'?`<path d="M${f(cx)} ${f(at)}v${f(h)}" stroke="#3b4650" stroke-width="1.2"/>`:'');}
 const wire=(a,b,c)=>`<circle cx="${f(cx+a*size)}" cy="${f(cy+b*size)}" r="${f(size*.27)}" fill="${c}"/>`,three=wire(-.33,-.22,'#1c1c1c')+wire(.33,-.22,'#b3261e')+wire(0,.36,'#1f4fa3');
 art.push(r.method==='raceway'?`<circle class="pipe" cx="${cx}" cy="${f(cy)}" r="${f(size)}" fill="url(#bdPipe)" stroke="#2f4252" stroke-width="2"/>${three}`:r.method==='armoured'?`<circle class="pipe" cx="${cx}" cy="${f(cy)}" r="${f(size)}" fill="#1c2730" stroke="#0e161c"/><circle cx="${cx}" cy="${f(cy)}" r="${f(size*.84)}" fill="#c6d0d7" stroke="#5c6b76" stroke-width="1.5" stroke-dasharray="3 2"/>${three}`:`<circle class="pipe" cx="${cx}" cy="${f(cy)}" r="${f(size)}" fill="#29353f" stroke="#0e161c"/>${three}`);
 if(gas)art.push(`<circle class="gas" cx="${f(gasX)}" cy="${f(cy)}" r="7" fill="#f2c21a" stroke="#6a5200" stroke-width="2"/><path class="dim" d="M${f(cx+size)} ${f(cy)}H${f(gasX-7)}"/><path class="d" d="M${f(cx+size+1)} ${f(cy)}H${f(gasX-8)}m-5-4l5 4l-5 4M${f(cx+size+6)} ${f(cy-4)}l-5 4l5 4"/>`);
 // measurements
 const tag=({at,row,wide,rows,say,go,fine,cls=''})=>{const h=rows.length>1?37:23;return `<g class="tag ${cls}"${go?` data-go="${go}" role="button" tabindex="0" aria-label="${say}"`:''}><rect x="${f(at)}" y="${f(row-h/2)}" width="${wide}" height="${h}" rx="6"/>${rows.map((t,i)=>`<text x="${f(at+wide/2)}" y="${f(row+(rows.length>1?(i?13:-1):4.5))}" text-anchor="middle" class="${rows.length>1&&!i?'big':fine?'fine':''}">${t}</text>`).join('')}</g>`;};
 const arrow=L-14;art.push(`<path class="dim" d="M${f(arrow)} ${G+1}V${f(top)}"/><path class="d cover" d="M${f(arrow)} ${G}V${f(top)}M${f(arrow-4)} ${G+7}l4-7l4 7M${f(arrow-4)} ${f(top-7)}l4 7l4-7M${f(arrow-6)} ${f(top)}H${cx}"/>`);
 if(own)art.push(`<path class="need" d="M${X0} ${f(y(r.referenceCoverMm))}H${X1}"/>`);
 art.push(tag({at:4,row:Math.max(G+22,(G+top)/2),wide:Math.min(80,arrow-10),rows:[own?entered(cover):format(cover),own?'yours':other(cover)],go:own?'plannedCover':'approvedMinimum',say:`${own?entered(cover):format(cover)}${own?' yours, your planned cover':' '+other(cover)+', cover needed'}. Change it.`,cls:own?(r.deltaMm<0?'bad':'good'):''}));
 const notes=[{y:tapeY,from:R-5,rows:['Tape '+format(r.markerTapeMm)]},{y:cy,from:gas?gasX+7:cx+size,rows:[(r.method==='raceway'&&$('conduitSize').value!=='other'?'Size '+$('conduitSize').value:'Ø '+across(r.diameterMm))],go:r.method==='raceway'?'conduitSize':'diameter',say:r.method==='raceway'&&$('conduitSize').value!=='other'?`Size ${$('conduitSize').value} conduit. Change it.`:`Ø ${across(r.diameterMm)}, outside diameter. Change it.`},{y:(under+low)/2,from:R,rows:[(direct?'Sand under ':'Bed ')+entered(r.beddingMm)],fine:direct,go:'bedding',say:`${direct?'Sand under':'Bed'} ${entered(r.beddingMm)}. Change it.`,cls:r.sandShort?'bad':''},{y:low,from:R,rows:['Dig '+format(dig)]}];
 if(own)notes.push({y:y(r.referenceCoverMm),from:X1,rows:['Need '+format(r.referenceCoverMm)]});if(direct)notes.push({y:Math.max(G+4,top-r.sandMm*k/2),from:R,rows:['Sand over '+format(r.sandMm)],fine:true});if(gas)notes.push({y:cy-14,from:(cx+gasX)/2,rows:['Gas '+format(M.gasGapMm)]});
 notes.sort((a,b)=>a.y-b.y);let last=G-38;for(const n of notes){n.row=Math.max(last+26,n.y);last=n.row;}let limit=276;for(const n of [...notes].reverse()){n.row=Math.min(n.row,limit);limit=n.row-26;}
 for(const n of notes)art.push(`<path class="lead-line" d="M${f(n.from)} ${f(n.y)}L${f(Math.max(n.from,272))} ${f(n.y)}L288 ${f(n.row)}"/>`);for(const n of notes)art.push(tag({at:288,wide:109,...n}));
 art.push(`<text x="12" y="24" class="big">Finished grade</text><path d="M66 30L78 ${G+DY+18}" class="lead-line"/>`);
 const svg=$('diagram');svg.innerHTML=art.join('');
 // Fonts differ between devices: a label too wide for its box is set smaller, never cut off.
 svg.querySelectorAll('.tag').forEach(t=>{const room=t.querySelector('rect').width.baseVal.value-8;t.querySelectorAll('text').forEach(e=>{const wide=e.getBBox().width;if(wide>room)e.style.fontSize=Math.floor(parseFloat(getComputedStyle(e).fontSize)*room/wide*10)/10+'px';});});
 svg.setAttribute('aria-label',`Trench cutaway. ${own?'Your cover is '+entered(cover)+'; ':''}${format(r.referenceCoverMm)} of cover is needed from finished grade to the top. Marker tape at about ${format(r.markerTapeMm)}. Dig to ${format(dig)}.`);
 $('scaleSay').textContent=['Depths',tiny?'':(direct?'cable':'conduit')+' size',direct?'sand':'',gas?'gas spacing':''].filter(Boolean).join(', ').replace(/, ([^,]*)$/,' and $1')+' are to scale.'+(tiny?' The '+(direct?'cable':'conduit')+' is drawn larger so it can be seen.':'')+' Trench width and surface layers are for illustration. Tap a measurement to change it.';
}
$('diagram').addEventListener('click',e=>goTo(e.target.closest('[data-go]')));
$('diagram').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const at=e.target.closest('[data-go]');if(at){e.preventDefault();goTo(at);}}});
function goTo(at){if(!at)return;const field=$(at.dataset.go).closest('[hidden]')?$('diameter'):$(at.dataset.go);field.focus();field.select?.();field.scrollIntoView({block:'center'});}
function update(){
 try{
  latest=read();const r=latest;
  $('codeCover').textContent=both(r.table53CoverMm);$('reliefOut').textContent=r.protectionReliefMm?both(r.protectionReliefMm):'Nothing';
  for(const [id,mm] of [['requiredCover',r.referenceCoverMm],['trenchBottom',r.estimatedTrenchBottomMm],['tapeDepth',r.markerTapeMm]]){$(id).textContent=format(mm);$(id+'Other').textContent=other(mm);}
  $('coverSay').textContent=r.approvedMinimumMm!==null&&r.referenceCoverMm===r.approvedMinimumMm?'Cover needed, site minimum':r.protectionReliefMm?'Cover needed, with protection':'Cover needed, grade to top';
  $('classification').textContent=(r.classification==='high'?'HIGH voltage':'Low / extra-low voltage')+' ('+r.kind.toUpperCase()+')';
  $('areaOut').textContent=r.area==='vehicular'?'Vehicular':'Non-vehicular';
  $('diameterOut').textContent=both(r.diameterMm);
  $('beddingOut').textContent=both(r.beddingMm);
  drawTrench(r);siteNow();
  window.EWBAppendixLayout.update(r);
  const delta=r.deltaMm;
  $('difference').textContent=delta===null?'Not entered':delta<0?format(-delta)+' below planning reference':delta===0?'Exactly at planning reference':atMost(delta)+' above planning reference';
  if(r.status==='below-reference')$('status').textContent='Planned cover is less than the reference requirement.';
  else if(r.status==='at-or-above-reference')$('status').textContent='Planned cover meets the reference depth only — full design verification still required.';
  else $('status').textContent='';
  $('flag').classList.toggle('notice',r.needsEngineering||r.sandShort||r.status==='below-reference');
  $('flag').textContent=r.owner==='utility'?'Utility engineering review required':r.classification==='high'?'High-voltage design review required':r.status==='below-reference'?'Planned cover below reference':r.sandShort?'Not enough sand below the cable':'CEC Table 53 reference — verify installation';
  $('alerts').replaceChildren();$('cautions').replaceChildren();
  r.alerts.forEach((msg,i)=>{const li=document.createElement('li'),say=document.createElement('span');say.textContent=msg;li.append(say);$(i<r.warningCount?'cautions':'alerts').append(li);});
  if(r.status==='below-reference'){
    const li=document.createElement('li');
    li.textContent='Do not proceed using the entered cover: the proposed burial depth is '+format(-r.deltaMm)+' less than the larger of the CEC reference and the entered approved minimum.';
    $('cautions').prepend(li);
  }
 }catch(e){
  latest=null;
  window.EWBAppendixLayout.update(null);
  $('cautions').replaceChildren();$('scaleSay').textContent='';for(const id of ['requiredCoverOther','trenchBottomOther','tapeDepthOther'])$(id).textContent='';
  for(const id of ['tapeDepth','reliefOut','codeCover','requiredCover','trenchBottom','classification','areaOut','diameterOut','beddingOut','difference'])$(id).textContent='—';
  $('diagram').replaceChildren();
  $('status').textContent='Check the inputs: '+e.message;
  $('flag').textContent='Calculation unavailable until inputs are corrected';
  $('flag').classList.add('notice');
  $('alerts').replaceChildren();
 }
}
fields.forEach(id=>{const field=$(id);for(const type of ['input','change'])field.addEventListener(type,()=>{if(id==='method')sized('method');if(id==='diameter'&&$('method').value!=='raceway'&&Number(length('diameter'))>0)cableMm=Number(length('diameter'));update();});});
$('conduitSize').addEventListener('change',()=>{sized('size');update();if($('conduitSize').value==='other')$('diameter').focus();});
document.querySelectorAll('[data-unit-pick]').forEach(b=>b.addEventListener('click',()=>{setUnit(b.dataset.unitPick);update();}));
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
 Object.entries({voltage:'600',kind:'ac',area:'ordinary',method:'raceway',owner:'private',condition:'normal',protection:'none',conduitSize:'53',approvedMinimum:'',plannedCover:''}).forEach(([id,value])=>{$(id).value=value;});
 cableMm=25;put('bedding',75);sized('size');syncVoltageButtons();update();
});
function recordFields(){
 const ids=[...fields,'conduitSize','appendixArrangement','appendixMaterial','appendixCable','appendixAmps','appendixLoad','appendixMaxCover','appendixConfirmed'];
 return Object.fromEntries(ids.map(id=>{const input=$(id),label=input.labels?.[0]?.cloneNode(true);label?.querySelectorAll('input,select,textarea').forEach(e=>e.remove());return [id,{label:label?.textContent.trim()||id,type:input.type,value:input.type==='checkbox'?input.checked:input.value}]}));
}
$('burialPrepareRecord').addEventListener('click',()=>{
 window.EWBProjectCalculations?.prepareField($('burialRecordHost'),()=>{
  if(!latest)throw Error('Correct the burial inputs before saving.');
  const r=read(),appendix=window.EWBAppendixLayout.snapshot();
  if(JSON.stringify(r)!==JSON.stringify(latest))throw Error('Update the burial review before saving.');
  const mathSteps=[{formula:'Planning cover = max(Table 53 reference − protection relief, entered approved minimum or zero)',substitution:'max('+r.table53CoverMm+' − '+r.protectionReliefMm+', '+(r.approvedMinimumMm??0)+')',result:r.referenceCoverMm,unit:'mm'},{formula:'Reference excavation bottom = planning cover + outside diameter + bottom bedding',substitution:r.referenceCoverMm+' + '+r.diameterMm+' + '+r.beddingMm,result:r.estimatedTrenchBottomMm,unit:'mm'}];
  if(r.plannedCoverMm!==null)mathSteps.push({formula:'Planned excavation bottom = planned cover + diameter + bedding',substitution:r.plannedCoverMm+' + '+r.diameterMm+' + '+r.beddingMm,result:r.plannedTrenchBottomMm,unit:'mm'},{formula:'Cover margin = planned cover − planning cover',substitution:r.plannedCoverMm+' − '+r.referenceCoverMm,result:r.deltaMm,unit:'mm'});
  if(appendix?.result?.marginA!==undefined)mathSteps.push({formula:'Entered table ampacity − required current',substitution:appendix.input.amps+' − '+appendix.input.load,result:appendix.result.marginA,unit:'A'});
  const raw=['UNDERGROUND BURIAL REVIEW — PRELIMINARY PLANNING',r.voltage+' V '+r.kind.toUpperCase()+' · '+r.classification+' · '+r.area+' · '+r.method,'Table 53 reference: '+both(r.table53CoverMm),'Planning cover: '+both(r.referenceCoverMm),'Reference excavation bottom: '+both(r.estimatedTrenchBottomMm),'Marker tape: about '+both(r.markerTapeMm)+' below finished grade',...(r.protection==='none'?[]:['Protection above: '+M.protections[r.protection].name+', '+(r.protectionReliefMm?r.protectionReliefMm+' mm less cover':'no reduction taken')]),'Planned cover: '+(r.plannedCoverMm===null?'Not entered':both(r.plannedCoverMm)),'Status: '+$('status').textContent,'Appendix D: '+$('appendixResult').textContent,'CALCULATION STEPS',...mathSteps.map(m=>m.formula+' = '+m.substitution+' = '+m.result+' '+m.unit),'VERIFICATION REMINDERS',...Array.from(document.querySelectorAll('#cautions li,#alerts li')).map(li=>li.textContent)].join('\n');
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
  ['Protection above',r.protection],['Reduction for protection (mm)',r.protectionReliefMm],
  ['Planning cover (mm)',r.referenceCoverMm],['Marker tape, about (mm)',r.markerTapeMm],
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
sized();setUnit(unit);
update();
})();
