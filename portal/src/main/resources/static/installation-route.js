(function(){
'use strict';
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const measureIds=['width','height','step','clearance','gap'];
const read=id=>$(id).value===''?NaN:Number($(id).value);
let start=null,end=null,obstacles=[],walls=[],pending=null,mode='start',history=[],result=null,lastRequest=null,generation=0,sample=false;
const example={width:16,height:10,step:.1,clearance:50,gap:20,start:{x:25,y:11},end:{x:135,y:88},
 walls:[[0,40,20,40],[30,40,160,40],[0,60,130,60],[140,60,160,60],[50,0,50,40],[100,0,100,40],[50,60,50,100],[100,60,100,100]],
 obstacles:[[70,55,90,59],[50,0,100,40],[50,60,100,100]],
 sizes:[{label:'21 mm (3/4 in) EMT - illustrative OD',quantity:6,diameter:23.4,stock:3.048,spacing:1.5,end:.3},{label:'27 mm (1 in) EMT - illustrative OD',quantity:4,diameter:29.5,stock:3.048,spacing:1.5,end:.3}]};
function grid(){
 const step=read('step'),w=read('width'),h=read('height'),c=w/step,r=h/step;
 return Number.isFinite(c)&&Number.isFinite(r)&&Math.abs(c-Math.round(c))<1e-7&&Math.abs(r-Math.round(r))<1e-7&&c>=2-1e-7&&r>=2-1e-7&&c<=160+1e-7&&r<=160+1e-7?{columns:Math.round(c),rows:Math.round(r),stepM:step}:null;
}
function tab(id){
 for(const panel of ['measure','route','results'])$(panel).hidden=panel!==id;
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===id)));
 if(id==='route')render();
 if(id==='results')showResult();
}
function invalidate(){
 generation++;result=null;lastRequest=null;$('confirmed').checked=false;$('calculate').disabled=false;
 $('routeStatus').textContent='';$('resultStatus').textContent='Measurements or markers changed. Generate a new route.';
 $('result').hidden=true;
}
function clearMarkers(){start=end=pending=null;obstacles=[];walls=[];history=[];setMode('start');}
function gridInfo(){
 const g=grid();$('gridInfo').textContent=g?g.columns+' × '+g.rows+' grid · '+read('width')+' × '+read('height')+' m':'Use exact multiples of the grid spacing (2–160 cells each way).';
}
function setMode(next){mode=next;pending=null;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));render()}
function mark(p){
 const g=grid();if(!g||!Number.isInteger(p.x)||!Number.isInteger(p.y)||p.x<0||p.y<0||p.x>g.columns||p.y>g.rows){$('markStatus').textContent='Point is outside the measured grid or not on a grid intersection.';return}
 if((mode==='obstacle'||mode==='wall')&&pending){
  if((mode==='wall'&&pending.x!==p.x&&pending.y!==p.y)||(pending.x===p.x&&pending.y===p.y)){ $('markStatus').textContent='Choose a distinct opposite point. Walls must be horizontal or vertical.';return}
  if(walls.length+obstacles.length>=50){$('markStatus').textContent='Maximum 50 walls and keep-outs combined.';return}
 }
 invalidate();
 if(mode==='start'||mode==='end'){
   const key=mode;history.push({key,previous:key==='start'?start:end});
   if(key==='start'){start=p;setMode('end')}else{end=p;setMode('obstacle')}
 }else if(!pending){pending=p}
 else{
   if(mode==='wall'){history.push({key:'wall'});walls.push({start:pending,end:p})}
   else{history.push({key:'obstacle'});obstacles.push({x1:pending.x,y1:pending.y,x2:p.x,y2:p.y})}
   pending=null;
 }
 render();
}
function sizeRow(s={}){
 const row=document.createElement('div');row.className='size';
 const fields=document.createElement('div');fields.className='fields';
 const defs=[['label','Trade size / label','text',null,null],['quantity','Quantity','number',1,24],['diameter','Outside dia. (mm)','number',10,200],['stock','Stock length (m)','number',.5,12],['spacing','Max support span (m)','number',.1,6],['end','Max end distance (m)','number',.025,3]];
 for(const [key,title,type,min,max] of defs){
  const label=document.createElement('label');label.textContent=title;const input=document.createElement('input');
  input.type=type;input.dataset.key=key;input.required=true;
  if(type==='number'){input.min=min;input.max=max;input.step=key==='quantity'?'1':'any'}else input.maxLength=36;
  input.value=s[key]??'';input.addEventListener('input',invalidate);label.append(input);fields.append(label);
 }
 row.append(fields);
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove size';remove.addEventListener('click',()=>{if($('sizes').children.length>1){row.remove();invalidate()} });row.append(remove);$('sizes').append(row);
}
function specInputs(){
 const out=[];
 for(const row of $('sizes').children){
  const fields=Array.from(row.querySelectorAll('input'));
  if(fields.some(i=>!i.value.trim()||!i.checkValidity()))return null;
  const v=Object.fromEntries(fields.map(i=>[i.dataset.key,i.type==='number'?Number(i.value):i.value.trim()]));
  out.push({label:v.label,quantity:v.quantity,outsideDiameterM:v.diameter/1000,stockLengthM:v.stock,maxSupportSpacingM:v.spacing,maxEndDistanceM:v.end});
 }
 return out.length&&out.reduce((n,s)=>n+s.quantity,0)<=24?out:null;
}
function measured(){
 const g=grid();const conduits=specInputs();
 if(!g||!conduits||measureIds.some(id=>!$(id).checkValidity()||$(id).value===''))return null;
 return {g,conduits};
}
function body(){
 const m=measured();if(!m||!start||!end||pending||!$('confirmed').checked)return null;
 return {geometry:{...m.g,start,end,obstacles:obstacles.slice(),clearanceM:read('clearance')/1000,racewayWidthM:.01,kind:'CONDUIT'},
     walls:walls.slice(),conduits:m.conduits,edgeGapM:read('gap')/1000,dimensionsConfirmed:true};
}
function init(isSample){
 invalidate();sample=isSample;$('sampleNotice').hidden=!sample;
 for(const id of measureIds)$(id).value=sample?example[id]:(id==='step'?'0.25':'');
 $('sizes').replaceChildren();if(sample)example.sizes.forEach(sizeRow);else sizeRow();
 clearMarkers();
 if(sample){start={...example.start};end={...example.end};walls=example.walls.map(([x,y,a,b])=>({start:{x,y},end:{x:a,y:b}}));obstacles=example.obstacles.map(([x1,y1,x2,y2])=>({x1,y1,x2,y2}));setMode('obstacle')}
 gridInfo();render();tab('measure');
}
function add(svg,tag,attrs,text){
 const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;svg.append(e);return e;
}
function renderTo(svg,option){
 svg.replaceChildren();const g=grid();if(!g){svg.removeAttribute('viewBox');svg.style.removeProperty('aspect-ratio');return}
 const w=g.columns,h=g.rows,s=Math.max(w,h)/180;
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 svg.style.aspectRatio=w+' / '+h;
 add(svg,'rect',{x:0,y:0,width:w,height:h,fill:'#f4f8fb',stroke:'#415c70','stroke-width':s*.9});
 const interval=Math.max(1,Math.ceil(Math.max(w,h)/40));
 for(let x=0;x<=w;x+=interval)add(svg,'line',{x1:x,y1:0,x2:x,y2:h,stroke:'#cbd5e1','stroke-width':s*.16});
 for(let y=0;y<=h;y+=interval)add(svg,'line',{x1:0,y1:y,x2:w,y2:y,stroke:'#cbd5e1','stroke-width':s*.16});
 for(const o of obstacles)add(svg,'rect',{x:Math.min(o.x1,o.x2),y:Math.min(o.y1,o.y2),width:Math.max(s*.5,Math.abs(o.x1-o.x2)),height:Math.max(s*.5,Math.abs(o.y1-o.y2)),fill:'#fbbf24',stroke:'#92400e','stroke-width':s*.5});
 for(const wall of walls)add(svg,'line',{x1:wall.start.x,y1:wall.start.y,x2:wall.end.x,y2:wall.end.y,stroke:'#334155','stroke-width':s*.9});
 if(option)for(const p of option.pipes)add(svg,'polyline',{points:p.points.map(pt=>(pt.x/g.stepM)+','+(pt.y/g.stepM)).join(' '),fill:'none',stroke:p.number%2?'#075985':'#be185d','stroke-width':Math.max(s*.26,Math.min(s*.55,p.outsideDiameterM/g.stepM))});
 for(const [p,c,letter] of [[start,'#075985','A'],[end,'#166534','B'],[pending,'#92400e','?']])if(p){
  add(svg,'circle',{cx:p.x,cy:p.y,r:s*2.8,fill:c,stroke:'#fff','stroke-width':s*.5});
  add(svg,'text',{x:p.x,y:p.y+s*1.1,'text-anchor':'middle','font-size':s*3,fill:'#fff','font-weight':'bold'},letter);
 }
}
function render(){
 renderTo($('drawing'),null);
 if(!grid()){$('markStatus').textContent='Enter valid room dimensions first.';return}
 $('markStatus').textContent=(start?'Start set':'Set start')+' · '+(end?'End set':'Set end')+' · '+(obstacles.length+walls.length)+' restrictions. '+(pending?'Mark opposite point.':'Tap to mark '+mode+'.');
}
function selected(){return result?.options?.[Number($('options').value)]}
function showResult(){
 const opt=selected();$('result').hidden=!opt;if(!opt)return;
 $('routeOptionLabel').hidden=result.options.length<2;
 const t=opt.takeoff;
 $('length').textContent=t.totalCentrelineM.toFixed(2)+' m';$('sticks').textContent=t.straightStockPieces;
 $('couplings').textContent=t.straightCouplings;$('clamps').textContent=t.individualSupportClamps;
 $('sizeTakeoff').replaceChildren();
 for(const s of t.bySize){const p=document.createElement('p');p.textContent=s.input.label+': '+s.conduitCount+' pipes · '+s.totalCentrelineM.toFixed(2)+' m · '+s.straightStockPieces+' pieces · '+s.straightCouplings+' couplings · '+s.individualSupportClamps+' clamps';$('sizeTakeoff').append(p)}
 $('notice').textContent=result.notice;
 $('resultStatus').textContent='Bank width: '+(result.bankWidthM*1000).toFixed(1)+' mm · '+opt.preference+' · '+opt.pipes.length+' pipes';
 renderTo($('resultDrawing'),opt);
}
async function calculate(){
 const payload=body();if(!payload){$('routeStatus').textContent='Enter valid measured values, both endpoints, complete markers and confirm dimensions first.';return}
 const token=++generation;result=null;lastRequest=null;$('result').hidden=true;$('calculate').disabled=true;$('routeStatus').textContent='Calculating…';$('resultStatus').textContent='Calculating a new route…';
 try{
  const r=await fetch('/api/installation-route/revit-draft',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
  if(token!==generation)return;
  if(!r.ok){$('resultStatus').textContent='No new route was created. Return to Mark route.';$('routeStatus').textContent=r.status===403?'Active Tier 4 access required.':r.status===400?'Invalid measured geometry, pipe bank or clearances. Review your inputs.':'Routing service unavailable. No new route was created.';return}
  const data=await r.json();if(token!==generation)return;
  if(!Array.isArray(data.options))throw new Error('unexpected result');
  result=data;lastRequest=payload;$('options').replaceChildren();
  data.options.forEach((o,i)=>{const op=document.createElement('option');op.value=i;op.textContent=o.preference;$('options').append(op)});
  $('resultStatus').textContent=data.options.length?'Route calculated.':'No feasible candidate on this measured layout. '+(data.rejectedCandidates||[]).join(' ');
  $('routeStatus').textContent='';tab('results');
 }catch{if(token===generation){$('routeStatus').textContent='Connection or service unavailable. No new route was created.';$('resultStatus').textContent='No new route was created. Return to Mark route.'}}
 finally{if(token===generation)$('calculate').disabled=false}
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(pending)invalidate();setMode(b.dataset.mode)}));
for(const id of measureIds)$(id).addEventListener('input',()=>{invalidate();if(['width','height','step'].includes(id))clearMarkers();gridInfo();render()});
$('sample').addEventListener('click',()=>init(true));$('new').addEventListener('click',()=>init(false));
$('addSize').addEventListener('click',()=>{if($('sizes').children.length<24){sizeRow();invalidate()}});
$('next').addEventListener('click',()=>{if(measured())tab('route');else $('gridInfo').textContent='Complete valid room, clearance, gap and conduit inputs (maximum 24 pipes).'});
$('drawing').addEventListener('click',e=>{const m=$('drawing').getScreenCTM();if(m){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());mark({x:Math.round(p.x),y:Math.round(p.y)})}});
$('addPoint').addEventListener('click',()=>{const g=grid(),x=read('px')/g?.stepM,y=read('py')/g?.stepM;if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x-Math.round(x))>1e-7||Math.abs(y-Math.round(y))>1e-7){$('markStatus').textContent='Use exact multiples of the grid spacing.';return}mark({x:Math.round(x),y:Math.round(y)})});
$('undo').addEventListener('click',()=>{invalidate();if(pending)pending=null;else{const old=history.pop();if(old?.key==='wall')walls.pop();else if(old?.key==='obstacle')obstacles.pop();else if(old?.key==='start')start=old.previous;else if(old?.key==='end')end=old.previous}render()});
$('reset').addEventListener('click',()=>{invalidate();clearMarkers();render()});
$('confirmed').addEventListener('change',()=>{if(!$('confirmed').checked)invalidate()});
$('calculate').addEventListener('click',calculate);$('options').addEventListener('change',showResult);
$('change').addEventListener('click',()=>{setMode('obstacle');tab('route')});
$('export').addEventListener('click',()=>{const opt=selected();if(!opt||!lastRequest)return;const url=URL.createObjectURL(new Blob([JSON.stringify(opt.draft,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='conduit-route-revit-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
if(new URLSearchParams(location.search).get('platform')==='android'){
 document.querySelector('header nav a').hidden=true;
 $('export').hidden=true;
 document.querySelector('.download').hidden=true;
 const note=document.createElement('p');note.textContent='Use the app’s Sample PDF button to save the genuine Revit sample. Draft JSON export is available in the web portal.';
 $('samplePdf').append(note);
}
init(false);
})();
