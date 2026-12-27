(function(){
'use strict';
// Pure calibration math: image rectangle and measured two-point reference.
// Never derives electrical clearances or silently applies a plan dimension.
function calibrateReference({widthPx,heightPx,a,b,knownM,stepM,lengthM=null}){
 const valid=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 if(!valid(widthPx,1,10000)||!valid(heightPx,1,10000)||widthPx*heightPx>16000000)throw Error('Image dimensions exceed the local preview limits.');
 if(!a||!b||![a,b].every(p=>valid(p.x,0,widthPx)&&valid(p.y,0,heightPx)))throw Error('Mark both reference points inside the plan.');
 if(!valid(knownM,.01,160))throw Error('Enter the real length from A to B, from 0.01 to 160 m.');
 if(lengthM!==null&&!valid(lengthM,.01,160))throw Error('Enter a room length from 0.01 to 160 m, or leave it blank.');
 if(![.05,.1,.25,.5,1].includes(stepM))throw Error('Choose a supported grid spacing.');
 const pixels=Math.hypot(b.x-a.x,b.y-a.y);
 if(pixels<10)throw Error('Choose reference points at least 10 pixels apart.');
 const scale=knownM/pixels, rawWidthM=widthPx*scale, rawHeightM=lengthM??heightPx*scale;
 const columns=Math.round(rawWidthM/stepM), rows=Math.round(rawHeightM/stepM);
 if(columns<2||columns>160||rows<2||rows>160)throw Error('Calibrated dimensions exceed 2–160 grid cells. Select another grid spacing.');
 const widthM=columns*stepM,heightM=rows*stepM;
 const deltaWidthM=widthM-rawWidthM,deltaHeightM=heightM-rawHeightM;
 if(Math.abs(deltaWidthM)>rawWidthM*.02||Math.abs(deltaHeightM)>rawHeightM*.02)
   throw Error('Rounded grid would change a dimension by more than 2%. Use a finer grid or check the reference.');
 return {scale,pixels,rawWidthM,rawHeightM,widthM,heightM,columns,rows,deltaWidthM,deltaHeightM};
}
// Local PDF preview limits: no file upload, full viewer, scripts or interactive annotations.
const PDF_MAX_BYTES=12*1024*1024, PDF_MAX_PAGES=100, PDF_MAX_PIXELS=4000000, PDF_MAX_EDGE=2600;
function pdfViewportScale(width,height){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Invalid PDF page dimensions.');
 const scale=Math.min(3,PDF_MAX_EDGE/Math.max(width,height),Math.sqrt(PDF_MAX_PIXELS/(width*height)));
 if(!Number.isFinite(scale)||scale<=0||Math.min(width,height)*scale<32)throw Error('PDF page is too narrow for a reliable preview.');
 return scale;
}
/** Size a photo is opened at. It has to stay inside the limits pdfCropBox checks, or no room could be chosen on it. */
function pictureSize(width,height){
 const k=Math.min(1,PDF_MAX_EDGE/Math.max(width,height),Math.sqrt(PDF_MAX_PIXELS/(width*height)));
 return {w:Math.max(1,Math.floor(width*k)),h:Math.max(1,Math.floor(height*k))};
}
function pdfCropBox(width,height,a,b){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<32||height<32||width*height>PDF_MAX_PIXELS||width>PDF_MAX_EDGE||height>PDF_MAX_EDGE||
    !a||!b||![a,b].every(p=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<=width&&p.y<=height))throw Error('Mark two crop corners inside the rendered page.');
 const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);
 if(w<32||h<32)throw Error('Choose a crop at least 32 × 32 pixels.');
 return {x,y,w,h};
}
// Local two-page vector PDF: no Autodesk, source-drawing bytes, or additional network request.
function buildConceptPdf(request,option,bankWidthM,illustrative=false){
 const g=request?.geometry,t=option?.takeoff;
 const number=(n,min=0,max=1e7)=>{if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)throw Error('Invalid reviewed route data.');return n};
 const count=n=>{number(n);if(!Number.isInteger(n))throw Error('Invalid reviewed quantity.');return n};
 const ascii=s=>String(s??'').replace(/[^\x20-\x7e]/g,'?');
 const esc=s=>ascii(s).replace(/[\\()]/g,'\\$&');
 const n=v=>Number(v.toFixed(3)).toString();
 const fixed=(v,d=2)=>number(v).toFixed(d);
 if(!request?.dimensionsConfirmed||!g||!t||!Array.isArray(option.pipes)||!Array.isArray(t.bySize)||
    option.pipes.length<1||option.pipes.length>24||t.bySize.length<1||t.bySize.length>24)throw Error('Generate a reviewed measured route first.');
 const width=number(g.columns,2,160)*number(g.stepM,.05,1),height=number(g.rows,2,160)*g.stepM;
 if(!Number.isInteger(g.columns)||!Number.isInteger(g.rows))throw Error('Invalid measured grid.');
 const walls=request.walls??[],obstacles=g.obstacles??[];
 if(!Array.isArray(walls)||!Array.isArray(obstacles)||walls.length+obstacles.length>50)throw Error('Invalid reviewed restrictions.');
 const pages=[];
 const draw=[];
 const text=(x,y,size,value,color='0.10 0.16 0.23')=>draw.push(color+' rg BT /F1 '+size+' Tf '+n(x)+' '+n(y)+' Td ('+esc(value)+') Tj ET');
 const line=(x,y,a,b,color='0.19 0.25 0.32',weight=1)=>draw.push(color+' RG '+n(weight)+' w '+n(x)+' '+n(y)+' m '+n(a)+' '+n(b)+' l S');
 const rect=(x,y,w,h,fill,stroke='0.19 0.25 0.32')=>draw.push(fill+' rg '+stroke+' RG 0.6 w '+[x,y,w,h].map(n).join(' ')+' re B');
 function header(title,page){
  text(32,558,12,'ELECTRICAL WORKBENCH | CONCEPT EXPORT');
  text(32,531,25,title);
  text(32,509,12,'NOT REVIT-GENERATED  |  NOT FOR CONSTRUCTION OR CODE APPROVAL','0.73 0.13 0.12');
  line(32,497,810,497,'0.70 0.75 0.80');
  line(32,47,810,47,'0.70 0.75 0.80');
  text(32,29,9,'Local measured concept only. Confirm actual installation, code and manufacturer requirements.');
  text(765,29,9,page+' / 2');
 }
 header('Proposed conduit route',1);
 const scale=Math.min(530/width,386/height),x0=42+(530-width*scale)/2,y0=98+(386-height*scale)/2;
 const point=(x,y)=>[x0+number(x,0,width+1e-6)*scale,y0+(height-number(y,0,height+1e-6))*scale];
 const gridPoint=p=>point(number(p?.x,0,g.columns)*g.stepM,number(p?.y,0,g.rows)*g.stepM);
 rect(x0,y0,width*scale,height*scale,'0.97 0.98 0.99');
 for (const o of obstacles){
  const a=gridPoint({x:o.x1,y:o.y1}),b=gridPoint({x:o.x2,y:o.y2});
  rect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(1,Math.abs(a[0]-b[0])),Math.max(1,Math.abs(a[1]-b[1])),'0.98 0.84 0.52','0.62 0.35 0.09');
 }
 for(const w of walls){const a=gridPoint(w.start),b=gridPoint(w.end);line(...a,...b,'0.19 0.25 0.32',1.6)}
 for(const [i,p] of option.pipes.entries()){
  if(!Array.isArray(p.points)||p.points.length<2||p.points.length>65)throw Error('Invalid reviewed centreline.');
  const points=bentPath(p).map(v=>point(v.x,v.y));
  const stroke=i%2?'0.67 0.12 0.36':'0.03 0.32 0.56';
  draw.push(stroke+' RG 0.9 w '+points.map((v,k)=>v.map(n).join(' ')+(k?' l':' m')).join(' ')+' S');
 }
 for(const [p,label,c] of [[g.start,'A','0.03 0.32 0.56'],[g.end,'B','0.09 0.36 0.22']]){
  const [x,y]=gridPoint(p);rect(x-3,y-3,6,6,c,c);text(x+5,y+5,10,label,c);
 }
 const run=option.run;
 for(const p of run?.pullPoints??[]){
  const [x,y]=point(p.position.x,p.position.y);rect(x-4,y-4,8,8,'1 1 1','0.45 0.10 0.55');text(x+6,y-10,9,'P'+count(p.number),'0.45 0.10 0.55');
 }
 text(42,76,10,'Plan fitted to page; not a print scale. Source image/PDF is deliberately not included.');
 line(42,61,58,61,'0.03 0.32 0.56',1.4);text(63,58,9,'Conduit paths / A start / B end');
 rect(265,57,12,8,'0.98 0.84 0.52','0.62 0.35 0.09');text(282,58,9,'Keep-out');
 line(365,61,381,61,'0.19 0.25 0.32',1.6);text(386,58,9,'Wall');
 line(584,75,584,484,'0.70 0.75 0.80');
 text(603,468,13,illustrative?'ILLUSTRATIVE INPUT':'MEASURED INPUT');
 text(603,445,11,'Room: '+fixed(width)+' x '+fixed(height)+' m');
 text(603,427,11,'Grid: '+fixed(g.stepM)+' m');
 text(603,409,11,'Clearance: '+fixed(g.clearanceM)+' m');
 text(603,391,11,'Edge gap: '+fixed(request.edgeGapM,3)+' m');
 text(603,373,11,'Bank: '+fixed(number(bankWidthM)*1000,1)+' mm');
 text(603,342,13,'SELECTED CONCEPT');
 text(603,321,11,ascii(option.preference).slice(0,32));
 text(603,303,11,option.pipes.length+(option.pipes.length===1?' conduit':' conduits'));
 text(603,273,24,fixed(t.totalCentrelineM)+' m');
 text(603,257,10,'Aggregate centreline length');
 text(603,229,16,count(t.straightStockPieces)+' stock pieces');
 text(603,204,16,count(t.straightCouplings)+' straight couplings');
 text(603,179,16,count(t.individualSupportClamps)+' individual clamps');
 if(run)text(603,161,10,count(run.bendsPerConduit)+' x 90 deg per conduit | '+(run.pullStatus==='WITHIN_ENTERED_LIMITS'?run.pullPoints.length+' pull pt':'pulls not checked'));
 text(603,144,10,'Excludes bends, fittings and waste.');
 text(603,128,10,'Support positions are preliminary.');
 text(603,112,10,'See quantity and limitation sheet.');
 pages.push(draw.splice(0).join('\n')+'\n');
 header('Preliminary material quantities',2);
 text(32,478,10,(illustrative?'Illustrative dimensions':'Confirmed inputs')+' and calculated straight-run quantities. No cut list, bend radii or rack design.');
 const cols=[36,244,278,345,410,474,540,608,670,742];
 rect(32,445,778,24,'0.90 0.94 0.97');
 ['Conduit group','Qty','OD mm','Stock m','Span m','End m','Length m','Pieces','Couplings','Clamps'].forEach((v,i)=>text(cols[i],454,9,v));
 t.bySize.forEach((s,i)=>{
  const y=433-i*13.7,inp=s.input??{};
  if(i%2===0)rect(32,y-4,778,13.7,'0.97 0.98 0.99','0.97 0.98 0.99');
  const values=[ascii(inp.label).slice(0,36),count(s.conduitCount),fixed(number(inp.outsideDiameterM)*1000,1),
   fixed(inp.stockLengthM,3),fixed(inp.maxSupportSpacingM,3),fixed(inp.maxEndDistanceM,3),fixed(s.totalCentrelineM),
   count(s.straightStockPieces),count(s.straightCouplings),count(s.individualSupportClamps)];
  values.forEach((v,j)=>text(cols[j],y,9,v));
 });
 if(t.developedM!=null)text(32,106,10,'Bent length from entered radii: '+fixed(t.developedM)+' m; at least '+count(t.minimumBentPieces)+' stock lengths before waste. Pull points do not size boxes.');
 text(32,94,10,'Straight estimates exclude actual bend geometry, fittings, waste and reuse. Clamps are not rack spans.');
 text(32,78,10,'Confirm elevations, obstacles, hidden services, bend radius, pull limits, structural supports and applicable CEC/OESC.');
 text(32,62,9,'Non-ASCII label characters are represented as ?. This export does not contain the imported source drawing.');
 pages.push(draw.splice(0).join('\n')+'\n');
 // All content is ASCII; byte and character offsets are identical. No actions, links or embedded files.
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [4 0 R 6 0 R] /Count 2 >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(const [i,content] of pages.entries()){
  objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>');
  objs.push('<< /Length '+content.length+' >>\nstream\n'+content+'endstream');
 }
 let pdf='%PDF-1.4\n% Workbench concept\n',offsets=[0];
 objs.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
 const xref=pdf.length;
 pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
 for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';
 pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 if(pdf.length>524288)throw Error('Concept PDF exceeds the local export limit.');
 return new TextEncoder().encode(pdf);
}
// Follow a pipe through its measured bend radius; without one the corners stay sharp.
function bentPath(pipe){
 const pts=pipe.points,radius=pipe.bendRadiusM;
 if(!(radius>0))return pts;
 const out=[pts[0]];
 for(let i=1;i<pts.length-1;i++){
  const c=pts[i],ux=Math.sign(c.x-pts[i-1].x),uy=Math.sign(c.y-pts[i-1].y),vx=Math.sign(pts[i+1].x-c.x),vy=Math.sign(pts[i+1].y-c.y);
  const ox=c.x+(vx-ux)*radius,oy=c.y+(vy-uy)*radius;
  for(let k=0;k<=6;k++){const t=Math.PI/2*k/6,a=Math.sin(t)*radius,b=Math.cos(t)*radius;out.push({x:ox+ux*a-vx*b,y:oy+uy*a-vy*b})}
 }
 out.push(pts[pts.length-1]);return out;
}
// Plain-language bend and pull result. States only what was calculated against the entered limits.
function describeRun(option){
 const run=option?.run,t=option?.takeoff;
 if(!run)return null;
 const plural=(n,w)=>n+' '+w+(n===1?'':'s');
 const bends=run.bendsPerConduit?plural(run.bendsPerConduit,'bend')+' ('+run.bendDegrees+'°)':'no bends';
 const pulls={NOT_CHECKED:'pull points not checked',COULD_NOT_PLACE:'bends are too close together to place pull points within your limits'}[run.pullStatus]
  ??(run.pullPoints.length?plural(run.pullPoints.length,'pull point')+' needed for your limits':'no extra pull point needed for your limits');
 const bent=t?.developedM!=null?'Bent length '+t.developedM.toFixed(2)+' m, at least '+t.minimumBentPieces+' stock lengths before waste.':'Enter a bend radius for each size to get bent length.';
 const sections=run.sections.map(s=>{
  const p=run.pullPoints[s.number-1];
  const at=p?' to pull point '+p.number+' ('+p.position.x.toFixed(2)+', '+p.position.y.toFixed(2)+' m'+(p.heightM!=null?', '+p.heightM.toFixed(2)+' m high':'')+'; '+(p.reason==='BEND_LIMIT'?'bend limit':'length limit')+')':' to end';
  return 'Section '+s.number+at+': '+s.lengthM.toFixed(2)+' m · '+s.bendDegrees+'° of bends';
 });
 return {headline:'Each conduit: '+bends+' · longest '+run.longestConduitM.toFixed(2)+' m · '+pulls+'.',bent,sections,
  warn:run.pullStatus==='COULD_NOT_PLACE'};
}
// Compare the calculations already returned for the same measured request. No ranking,
// rerouting or assumption that fewer pieces/corners means safer or compliant.
function compareRouteOptions(options,selectedIndex){
 if(!Array.isArray(options)||options.length>10||!Number.isInteger(selectedIndex)||selectedIndex<0||selectedIndex>=options.length)
  throw Error('Invalid route comparison.');
 return options.map((option,index)=>{
  const t=option?.takeoff,label=option?.preference;
  if(typeof label!=='string'||!label.trim()||label.length>160||!t||
     !Number.isFinite(t.totalCentrelineM)||t.totalCentrelineM<0||
     ![t.straightStockPieces,t.straightCouplings,t.individualSupportClamps].every(n=>Number.isSafeInteger(n)&&n>=0))
   throw Error('Invalid route comparison quantities.');
  return {index,label,selected:index===selectedIndex,centrelineM:t.totalCentrelineM,
   stock:t.straightStockPieces,couplings:t.straightCouplings,clamps:t.individualSupportClamps,
   ...(option.run?{bends:option.run.bendsPerConduit,pullPoints:option.run.pullStatus==='WITHIN_ENTERED_LIMITS'?option.run.pullPoints.length:null}:{})};
 });
}
// A row is a size group within one alternative, never a total across alternatives.
// Text from user-entered labels is quoted and spreadsheet formula-neutralized.
function buildRouteQuantitiesCsv(request,options,selectedIndex,illustrative=false){
 if(request?.dimensionsConfirmed!==true||typeof illustrative!=='boolean')throw Error('Confirm the current route measurements first.');
 const compared=compareRouteOptions(options,selectedIndex);
 const csvText=value=>{
  if(typeof value!=='string'||!value.trim()||value.length>200||/[\x00-\x1f\x7f]/.test(value))throw Error('Invalid CSV label.');
  const safe=/^\s*[=+\-@]/.test(value)?"'"+value:value;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 const number=(value,positive=false)=>{
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||(positive&&value===0)||value>100000000)throw Error('Invalid CSV quantity.');
  return String(Number(value.toFixed(6)));
 };
 const count=(n,positive=false)=>{if(!Number.isSafeInteger(n)||(positive&&n===0))throw Error('Invalid CSV count.');return number(n,positive)};
 const rows=['option_index,selected,measurement_basis,route_preference,size_group,trade_label,conduit_count,centreline_m,stock_length_m,stock_pieces,straight_couplings,individual_support_clamps,outside_diameter_mm,max_support_span_m,max_end_distance_m,limitations,bends_per_conduit,bend_radius_mm,bent_length_m,minimum_bent_stock_pieces,pull_points_per_conduit'];
 const limitations=csvText('Preliminary straight estimates; excludes bends, fittings, waste and reuse; alternatives are mutually exclusive; not Revit or code/structural approval.');
 for(const row of compared){
  const groups=options[row.index].takeoff.bySize;
  if(!Array.isArray(groups)||!groups.length||groups.length>24)throw Error('Invalid quantity groups.');
  let length=0,stock=0,couplings=0,clamps=0,pipeCount=0;
  for(const [i,g] of groups.entries()){
   const input=g?.input;
   if(!input)throw Error('Missing group specification.');
   const cells=[row.index+1,row.selected?'yes':'no',csvText(illustrative?'illustrative-input':'operator-confirmed-input'),csvText(row.label),i+1,csvText(input.label),
    count(g.conduitCount,true),number(g.totalCentrelineM,true),number(input.stockLengthM,true),count(g.straightStockPieces),count(g.straightCouplings),count(g.individualSupportClamps),
    number(input.outsideDiameterM*1000,true),number(input.maxSupportSpacingM,true),number(input.maxEndDistanceM,true),limitations,
    row.bends==null?'':count(row.bends),input.bendRadiusM==null?'':number(input.bendRadiusM*1000,true),
    g.developedM==null?'':number(g.developedM,true),g.minimumBentPieces==null?'':count(g.minimumBentPieces,true),row.pullPoints==null?'':count(row.pullPoints)];
   rows.push(cells.join(','));
   length+=g.totalCentrelineM;stock+=g.straightStockPieces;couplings+=g.straightCouplings;clamps+=g.individualSupportClamps;pipeCount+=g.conduitCount;
  }
  if(pipeCount>24||Math.abs(length-row.centrelineM)>1e-6||stock!==row.stock||couplings!==row.couplings||clamps!==row.clamps||options[row.index].pipes?.length!==pipeCount)throw Error('Inconsistent option takeoff.');
 }
 return '\ufeff'+rows.join('\r\n')+'\r\n';
}
if(typeof module==='object'&&module.exports){module.exports={calibrateReference,pdfViewportScale,pdfCropBox,pictureSize,buildConceptPdf,compareRouteOptions,buildRouteQuantitiesCsv,bentPath,describeRun};return}
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const measureIds=['width','height','step','clearance','gap'];
const heightIds=['runHeight','startHeight','endHeight'],runIds=[...heightIds,'maxBend','maxPull'];
const read=id=>$(id).value===''?NaN:Number($(id).value);
let start=null,end=null,obstacles=[],walls=[],vias=[],pending=null,mode='start',history=[],result=null,lastRequest=null,generation=0,sample=false;
let measureStage='room',activeSizeIndex=0;
function showMeasureStage(stage,focus=false){
 if(!['room','conduits'].includes(stage))return;
 measureStage=stage;$('roomSetup').hidden=stage!=='room';$('conduitSetup').hidden=stage!=='conduits';
 document.querySelectorAll('[data-measure-stage]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.measureStage===stage)));
 if(stage==='conduits')refreshSizeGroups();
 if(focus&&!$('measure').hidden){
  document.querySelector('[data-measure-stage="'+stage+'"]').focus({preventScroll:true});
  window.scrollTo(0,0);$('panel').scrollTop=0;
 }
}
function sizeRows(){return Array.from($('sizes').children)}
function sizeRowValid(row){
 return Array.from(row.querySelectorAll('input')).every(i=>i.checkValidity()&&(i.value.trim()||!i.required));
}
function refreshSizeGroups(){
 const rows=sizeRows();
 activeSizeIndex=Math.max(0,Math.min(activeSizeIndex,rows.length-1));
 const picker=$('sizePicker');picker.replaceChildren();
 let count=0,quantitiesValid=true;
 rows.forEach((row,index)=>{
  row.hidden=index!==activeSizeIndex;
  const quantity=row.querySelector('[data-key="quantity"]'),label=row.querySelector('[data-key="label"]').value.trim();
  const quantityValid=quantity.value!==''&&quantity.checkValidity();
  if(quantityValid)count+=Number(quantity.value);else quantitiesValid=false;
  const option=document.createElement('option');option.value=String(index);
  option.textContent=(index+1)+' · '+(label||'New size')+(quantityValid?' · '+quantity.value+' conduit'+(Number(quantity.value)===1?'':'s'):'');
  picker.append(option);
  const remove=row.querySelector('.remove-size');remove.disabled=rows.length<=1;remove.hidden=rows.length<=1;
 });
 if(rows.length)picker.value=String(activeSizeIndex);
 $('addSize').disabled=rows.length>=24;
 $('sizeSummary').textContent=rows.length+' size'+(rows.length===1?'':'s')+' · '+(quantitiesValid?count+' of 24 conduits':'quantity incomplete');
}
function showSizeGroup(index){
 if(!Number.isInteger(index)||index<0||index>=sizeRows().length)return;
 activeSizeIndex=index;refreshSizeGroups();$('sizeStatus').textContent='';
}

const calibrationIds=['calAx','calAy','calBx','calBy','calDistance'];
let localImage=null,calToken=0,calPoint='a',appliedCalibration=false,calResult=null;
const pageQuery=new URLSearchParams(location.search),platformAndroid=pageQuery.get('platform')==='android';
// Older installed Android apps cannot open a file on this page. Newer ones say that they can.
const drawingsOff=platformAndroid&&pageQuery.get('drawing')!=='1',touch=matchMedia('(pointer:coarse)').matches&&!(location.protocol==='https:'&&/iPhone|iPad|iPod/.test(navigator.userAgent)&&!/Safari\//.test(navigator.userAgent));
let stepChosen=false;
let drawingStage='files';
const drawingPanels={files:'drawingFiles',crop:'drawingCrop',scale:'drawingScale'};
function drawingStageAvailable(stage){
 return stage==='files'||(stage==='crop'&&!$('pdfControls').hidden)||(stage==='scale'&&!$('calControls').hidden);
}
function syncDrawingStage(){
 if(!drawingStageAvailable(drawingStage))drawingStage=drawingStageAvailable('crop')?'crop':'files';
 for(const [stage,panel] of Object.entries(drawingPanels))$(panel).hidden=stage!==drawingStage;
 document.querySelectorAll('[data-drawing-stage]').forEach(button=>{
  const stage=button.dataset.drawingStage;
  button.disabled=!drawingStageAvailable(stage);
  button.setAttribute('aria-pressed',String(stage===drawingStage));
 });
 syncStage();
}
function showDrawingStage(stage,focus=false){
 if(!drawingStageAvailable(stage))return;
 drawingStage=stage;syncDrawingStage();
 if(focus&&!$('plan').hidden){
  document.querySelector('[data-drawing-stage="'+stage+'"]').focus({preventScroll:true});
  window.scrollTo(0,0);$('panel').scrollTop=0;
 }
}
function drawingSummary(){
 $('drawingSummary').hidden=!appliedCalibration;
 $('drawingSummary').textContent=appliedCalibration?'Drawing overlay applied. Check the room size against a real measurement.':'';
 $('openDrawing').textContent=appliedCalibration?'Edit the drawing':'Open a drawing';$('takePhoto').hidden=!touch||appliedCalibration;$('planPhoto').hidden=!touch;$('typeSize').textContent=appliedCalibration?'Room size from the drawing':'Or type the room size'
}

function detachCalibration(){
 if(appliedCalibration){appliedCalibration=false;invalidate();clearMarkers();render();$('calStatus').textContent='Overlay removed; verify dimensions again.';drawingSummary()}
}
function resetCalibration(){
 detachCalibration();calToken++;localImage=null;calPoint='a';calResult=null;
 $('calFile').value='';$('calControls').hidden=true;$('calDrawing').replaceChildren();
 for(const id of calibrationIds)$(id).value='';$('calLength').value='';stepChosen=false;
 $('calConfirm').checked=false;$('calApply').disabled=true;$('calStatus').textContent='';$('calExact').open=false;$('calGridStep').value=$('step').value;syncDrawingStage();
}
function calibrationChanged(){
 detachCalibration();$('calConfirm').checked=false;previewCalibration();
}
function previewCalibration(){
 calResult=null;$('calApply').disabled=true;
 const svg=$('calDrawing');svg.replaceChildren();
 if(!localImage)return;
 const {widthPx:w,heightPx:h,data}=localImage;
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.style.aspectRatio=w+' / '+h;
 add(svg,'image',{href:data,x:0,y:0,width:w,height:h});
 const a={x:read('calAx'),y:read('calAy')},b={x:read('calBx'),y:read('calBy')};
 const inside=p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h;
 const size=Math.max(w,h)/130;
 if(inside(a)&&inside(b))add(svg,'line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#075985','stroke-width':size});
 for(const [p,label] of [[a,'A'],[b,'B']])if(inside(p)){
   add(svg,'circle',{cx:p.x,cy:p.y,r:size*1.6,fill:'#075985',stroke:'#fff','stroke-width':size*.35});
   add(svg,'text',{x:p.x,y:p.y+size*.65,'text-anchor':'middle','font-size':size*2,fill:'#fff','font-weight':'bold'},label);
 }
 try{
  const fit=stepM=>calibrateReference({widthPx:w,heightPx:h,a,b,knownM:read('calDistance'),stepM,lengthM:$('calLength').value===''?null:read('calLength')});
  // Until a grid is chosen by hand, one that fits the room is picked.
  try{calResult=fit(read('calGridStep'))}catch(e){const other=!stepChosen&&/grid/.test(e.message)&&[.1,.25,.5,.05,1].find(step=>{try{return fit(step)}catch{return false}});if(!other)throw e;$('calGridStep').value=String(other);calResult=fit(other)}
  const r=calResult,delta=n=>(n>0?'+':'')+(n*1000).toFixed(0)+' mm';
  $('calStatus').textContent='From the drawing: '+r.rawWidthM.toFixed(3)+' × '+r.rawHeightM.toFixed(3)+' m. Grid '+r.widthM.toFixed(3)+' × '+r.heightM.toFixed(3)+' m ('+delta(r.deltaWidthM)+' width, '+delta(r.deltaHeightM)+' length).';
  $('calApply').disabled=!$('calConfirm').checked;
 }catch(e){$('calStatus').textContent=e.message}
}
async function loadLocalImage(file){
 resetPdf();resetCalibration();
 if(!file)return;
 const token=pdfToken;$('pdfControls').hidden=false;$('pdfPageLabel').hidden=true;$('pdfRemove').textContent='Remove picture';showDrawingStage('crop',true);
 if(/hei[cf]/i.test(file.type+file.name)){$('pdfStatus').textContent='HEIC photos cannot be read here. Take the photo from this page, or save it as JPEG.';return}
 if(!(['image/png','image/jpeg','image/webp'].includes(file.type)||file.type===''&&/\.(png|jpe?g|webp)$/i.test(file.name))||file.size>40*1024*1024||!file.size){$('pdfStatus').textContent='Choose a PNG, JPEG or WebP picture up to 40 MB.';return}
 $('pdfStatus').textContent='Opening the picture…';
 try{
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
  if(token!==pdfToken)return;
  const img=new Image();img.src=data;await img.decode();
  if(token!==pdfToken)return;
  // Large phone photos are made smaller, which keeps the drawing readable and the page quick.
  const size=pictureSize(img.naturalWidth,img.naturalHeight),canvas=document.createElement('canvas');
  canvas.width=size.w;canvas.height=size.h;
  if(Math.min(canvas.width,canvas.height)<32)throw Error('The picture is too small.');
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,canvas.width,canvas.height);
  cropType=/jpe?g/i.test(file.type+file.name)?'image/jpeg':'image/png';pdfCanvas=canvas;pdfPageData=canvas.toDataURL(cropType,.9);
  for(const [id,v] of [['pdfAx',0],['pdfAy',0],['pdfBx',canvas.width],['pdfBy',canvas.height]])$(id).value=v;
  $('pdfCropControls').hidden=false;$('pdfStatus').textContent='';previewPdfCrop();syncStage();
 }catch(e){if(token===pdfToken)$('pdfStatus').textContent='This picture could not be opened. '+(e instanceof Error?e.message:'Choose another one.')}
}
const pdfCropIds=['pdfAx','pdfAy','pdfBx','pdfBy'];
const pdfAssets='/installation-route/pdfjs/', pdfBuiltins='/webjars/pdfjs-dist/6.5.438/';
let pdfToken=0,pdfTask=null,pdfDoc=null,pdfRender=null,pdfCanvas=null,pdfPageData=null,pdfCropPoint='a',cropType='image/png',roomCorners=null;
function resetPdfCrop(){
 roomCorners=null;
 if(localImage?.source==='pdf')resetCalibration();
 pdfCanvas=null;pdfPageData=null;pdfCropPoint='a';
 for(const id of pdfCropIds)$(id).value='';
 $('pdfDrawing').replaceChildren();$('pdfCropControls').hidden=true;$('pdfUse').disabled=true;syncStage();
}
function resetPdf(){
 pdfToken++;if(pdfRender){try{pdfRender.cancel()}catch{}pdfRender=null}
 if(pdfTask){try{Promise.resolve(pdfTask.destroy()).catch(()=>{})}catch{}}
 pdfTask=null;pdfDoc=null;resetPdfCrop();
 $('pdfFile').value='';$('pdfPage').replaceChildren();$('pdfPage').disabled=true;$('pdfControls').hidden=true;$('pdfStatus').textContent='';syncDrawingStage();
}
function boundedPdfPromise(promise,ms=20000){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PDF preview timed out. Try a simpler exported page.')),ms)})]).finally(()=>clearTimeout(timer));
}
async function loadLocalPdf(file){
 resetPdf();resetCalibration();
 if(!file)return;
 const token=pdfToken;cropType='image/png';$('pdfPageLabel').hidden=false;$('pdfRemove').textContent='Close PDF';$('pdfControls').hidden=false;showDrawingStage('crop',true);
 if((file.type!=='application/pdf'&&!(file.type===''&&/\.pdf$/i.test(file.name)))||!file.size||file.size>PDF_MAX_BYTES){$('pdfStatus').textContent='Choose a PDF up to 12 MB.';return}
 $('pdfStatus').textContent='Opening PDF locally…';
 try{
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(token!==pdfToken)return;
  // Require the PDF header; do not trust extension alone.
  if(new TextDecoder('ascii').decode(bytes.subarray(0,5))!=='%PDF-')throw Error('This file does not have a PDF header.');
  // The iPhone app opens this page from a file, so it brings the same reader with it.
  const packed=await window.EWBPackedPdf?.(),lib=packed||await boundedPdfPromise(import(pdfAssets+'pdf.mjs'));
  if(token!==pdfToken)return;
  if(lib.version!=='6.5.438')throw Error('Unexpected PDF renderer version.');
  if(!packed)lib.GlobalWorkerOptions.workerSrc=pdfAssets+'pdf.worker.mjs';
  pdfTask=lib.getDocument({data:bytes,enableXfa:false,disableFontFace:true,useSystemFonts:false,useWasm:false,
    isEvalSupported:false,maxImageSize:16000000,canvasMaxAreaInBytes:16000000,disableWorkerRendering:true,
    ...(packed?{useSystemFonts:true,disableFontFace:false}:{cMapUrl:pdfBuiltins+'cmaps/',standardFontDataUrl:pdfBuiltins+'standard_fonts/',iccUrl:pdfBuiltins+'iccs/'})});
  // Cancel password-protected documents; no password collection or upload.
  const task=pdfTask;task.onPassword=()=>{try{Promise.resolve(task.destroy()).catch(()=>{})}catch{}};
  const doc=await boundedPdfPromise(task.promise);
  if(token!==pdfToken)return;
  if(!Number.isInteger(doc.numPages)||doc.numPages<1||doc.numPages>PDF_MAX_PAGES)throw Error('Preview supports 1–100 pages.');
  pdfDoc=doc;
  for(let n=1;n<=doc.numPages;n++){const option=document.createElement('option');option.value=n;option.textContent='Page '+n+' of '+doc.numPages;$('pdfPage').append(option)}
  $('pdfPage').disabled=false;
  await renderLocalPdfPage(1,lib.AnnotationMode?.DISABLE??0);
 }catch(e){
  if(token!==pdfToken)return;
  resetPdf();$('pdfControls').hidden=false;showDrawingStage('crop');$('pdfStatus').textContent='Cannot preview this PDF locally. '+(e instanceof Error?e.message:'Try an unencrypted PDF or exported PNG.');
 }
}
async function renderLocalPdfPage(number,annotationMode=0){
 if(!pdfDoc||!Number.isInteger(number)||number<1||number>pdfDoc.numPages)return;
 const token=++pdfToken;
 if(pdfRender){try{pdfRender.cancel()}catch{}pdfRender=null}
 resetPdfCrop();$('pdfStatus').textContent='Rendering page '+number+' locally…';
 try{
  const page=await boundedPdfPromise(pdfDoc.getPage(number));if(token!==pdfToken)return;
  const base=page.getViewport({scale:1}),scale=pdfViewportScale(base.width,base.height),viewport=page.getViewport({scale});
  const canvas=document.createElement('canvas');canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
  // Annotation mode 0: no link/form overlays or annotation interaction.
  const render=page.render({canvas,viewport,annotationMode,background:'#ffffff'});pdfRender=render;
  await boundedPdfPromise(render.promise);if(token!==pdfToken)return;
  pdfRender=null;pdfCanvas=canvas;pdfPageData=canvas.toDataURL('image/png');
  $('pdfCropControls').hidden=false;previewPdfCrop();syncStage();
  $('pdfStatus').textContent='Page '+number+' of '+pdfDoc.numPages+'. Drag a box around the room.';
 }catch(e){
  if(token!==pdfToken)return;
  if(pdfRender){try{pdfRender.cancel()}catch{}pdfRender=null}
  resetPdfCrop();$('pdfStatus').textContent='Cannot render page locally. '+(e instanceof Error?e.message:'Export the page as an image instead.');
 }
}
function readPdfCrop(){
 if(!pdfCanvas)throw Error('Open a PDF page first.');
 return pdfCropBox(pdfCanvas.width,pdfCanvas.height,{x:read('pdfAx'),y:read('pdfAy')},{x:read('pdfBx'),y:read('pdfBy')});
}
function previewPdfCrop(){
 const svg=$('pdfDrawing');svg.replaceChildren();$('pdfUse').disabled=true;if(!pdfCanvas)return;
 const w=pdfCanvas.width,h=pdfCanvas.height,stroke=Math.max(w,h)/200;
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.style.aspectRatio=w+' / '+h;
 add(svg,'image',{href:pdfPageData,x:0,y:0,width:w,height:h});
 for(const [prefix,label] of [['pdfA','A'],['pdfB','B']]){
  const x=read(prefix+'x'),y=read(prefix+'y');
  if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<=w&&y>=0&&y<=h)add(svg,'circle',{cx:x,cy:y,r:stroke*2,fill:'#075985',stroke:'white','stroke-width':stroke*.5});
 }
 try{
  const box=readPdfCrop();
  const q=roomCorners||[[box.x,box.y],[box.x+box.w,box.y],[box.x+box.w,box.y+box.h],[box.x,box.y+box.h]].map(([x,y])=>({x,y})),path=q.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join('')+'Z';
  svg.querySelectorAll('circle').forEach(c=>c.remove());
  add(svg,'path',{d:'M0 0H'+w+'V'+h+'H0Z'+path,fill:'#0f172a','fill-opacity':.42,'fill-rule':'evenodd'});
  add(svg,'path',{d:path,fill:'#facc15','fill-opacity':.14,stroke:'#075985','stroke-width':stroke});
  // Round corners stay finger size at any zoom.
  const m=svg.getScreenCTM(),dot=m&&m.a?Math.min(11/m.a,Math.max(w,h)/14):stroke*3;
  if(window.EWBDrawing)for(const p of q)add(svg,'circle',{cx:p.x,cy:p.y,r:dot,fill:'#075985',stroke:'#fff','stroke-width':dot*.25});
  $('pdfUse').disabled=false;
 }catch{}
}
function pdfCropEdited(){
 roomCorners=null;roomChanged();
}
function roomChanged(){
 // A new crop must not leave the previous scale, overlay or route confirmed.
 if(localImage?.source==='pdf')resetCalibration();
 previewPdfCrop();
}
function usePdfCrop(){
 let box;try{box=readPdfCrop()}catch(e){$('pdfStatus').textContent=e.message;return}
 const canvas=document.createElement('canvas');
 if(roomCorners){
  const D=window.EWBDrawing;if(!D.convex(roomCorners)){$('pdfStatus').textContent='The corners cross over each other. Drag them back around the room.';return}
  const size=D.flatSize(roomCorners,4e6);if(size.w<32||size.h<32){$('pdfStatus').textContent='Drag the corners farther apart.';return}
  const flat=D.flatten(pdfCanvas.getContext('2d').getImageData(0,0,pdfCanvas.width,pdfCanvas.height).data,pdfCanvas.width,pdfCanvas.height,roomCorners,size);
  canvas.width=flat.w;canvas.height=flat.h;canvas.getContext('2d').putImageData(new ImageData(flat.data,flat.w,flat.h),0,0);
 }else{canvas.width=box.w;canvas.height=box.h;canvas.getContext('2d').drawImage(pdfCanvas,box.x,box.y,box.w,box.h,0,0,box.w,box.h)}
 const data=canvas.toDataURL(cropType,.9);
 resetCalibration();localImage={data,widthPx:canvas.width,heightPx:canvas.height,source:'pdf'};$('calControls').hidden=false;
 // The first guess for the known length is the room's own width.
 for(const [id,v] of [['calAx',0],['calAy',canvas.height/2],['calBx',canvas.width],['calBy',canvas.height/2]])$(id).value=Math.round(v);previewCalibration();
 $('pdfStatus').textContent='';showDrawingStage('scale',true);
}
function applyCalibration(){
 if(!localImage||!calResult||!$('calConfirm').checked)return;
 const r=calResult;
 if(sample){sample=false;$('sampleNotice').hidden=true;$('sizes').replaceChildren();activeSizeIndex=0;sizeRow();$('clearance').value='';$('gap').value=''}
 // Format precise grid multiples, not binary floating-point tails.
 $('step').value=$('calGridStep').value;$('width').value=r.widthM.toFixed(3);$('height').value=r.heightM.toFixed(3);
 appliedCalibration=true;invalidate();clearMarkers();gridInfo();render();
 $('calStatus').textContent+=' Applied; mark endpoints and restrictions again.';
 $('calConfirm').checked=false;$('calApply').disabled=true;drawingSummary();showMeasureStage('room');tab('measure');$('measureTab').focus({preventScroll:true});
}

const example={width:16,height:10,step:.1,clearance:50,gap:20,start:{x:25,y:11},end:{x:135,y:88},
 walls:[[0,40,20,40],[30,40,160,40],[0,60,130,60],[140,60,160,60],[50,0,50,40],[100,0,100,40],[50,60,50,100],[100,60,100,100]],
 obstacles:[[70,55,90,59],[50,0,100,40],[50,60,100,100]],
 sizes:[{label:'21 mm (3/4 in) EMT - illustrative OD',quantity:6,diameter:23.4,stock:3.048,spacing:1.5,end:.3},{label:'27 mm (1 in) EMT - illustrative OD',quantity:4,diameter:29.5,stock:3.048,spacing:1.5,end:.3}]};
function grid(){
 const step=read('step'),w=read('width'),h=read('height'),c=w/step,r=h/step;
 return Number.isFinite(c)&&Number.isFinite(r)&&Math.abs(c-Math.round(c))<1e-7&&Math.abs(r-Math.round(r))<1e-7&&c>=2-1e-7&&r>=2-1e-7&&c<=160+1e-7&&r<=160+1e-7?{columns:Math.round(c),rows:Math.round(r),stepM:step}:null;
}
function tab(id){
 if(id==='plan'&&drawingsOff)return;
 const previous=document.querySelector('[data-tab][aria-pressed=true]')?.dataset.tab;
 for(const panel of ['plan','measure','route','results'])$(panel).hidden=panel!==id;
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===id)));
 if(id==='route')render();
 if(id==='results')showResult();
 if(id==='plan')syncDrawingStage();
 if(previous!==id){window.scrollTo(0,0);$('panel').scrollTop=0}
 syncStage();
}
const currentTab=()=>document.querySelector('[data-tab][aria-pressed=true]')?.dataset.tab;
/** The drawing area is shared by every step: it shows the floor plan being set up, the marked room, or the planned route. */
function syncStage(){
 const id=currentTab(),show=id==='plan'&&drawingStage==='crop'&&!$('pdfCropControls').hidden?'pdfDrawing':id==='plan'&&drawingStage==='scale'&&!$('calControls').hidden?'calDrawing':id==='results'&&selected()?'resultDrawing':'drawing';
 const blank=show==='drawing'&&!grid();
 for(const svg of ['drawing','resultDrawing','pdfDrawing','calDrawing'])$(svg).toggleAttribute('hidden',svg!==show||blank);
 $('stageBlank').hidden=!blank;$('routeTools').hidden=$('routeUndo').hidden=id!=='route'||blank;if(id!=='route')$('pointer').hidden=true;
 $('stage').classList.toggle('is-blank',blank);$('stage').classList.toggle('is-marking',id==='route'||show==='pdfDrawing'||show==='calDrawing');
 showReady();
}
/** What is still missing before a route can be planned. Each line opens the step that fixes it. */
function showReady(){
 const list=$('ready');list.replaceChildren();const n=obstacles.length+walls.length;
 for(const [done,text,go] of [[roomReady(),'Room and spacing',()=>{tab('measure');showMeasureStage('room',true)}],[Boolean(specInputs())&&!runProblem(),'Conduit sizes',()=>{tab('measure');showMeasureStage('conduits',true)}],[Boolean(start),'Start (A) marked',()=>setMode('start')],[Boolean(end),'End (B) marked',()=>setMode('end')],[!pending,pending?'Finish the '+(mode==='wall'?'wall':'keep-out')+': mark its other corner':n?n+(n===1?' wall or keep-out':' walls and keep-outs')+' marked':'Walls and keep-outs, if there are any',()=>setMode('obstacle')]]){
  const item=document.createElement('li'),button=document.createElement('button');button.type='button';button.className='secondary';button.dataset.done=String(done);
  button.textContent=text;const state=document.createElement('span');state.textContent=done?'Done':'Needed';button.append(state);if(text.startsWith('Walls and keep-outs, if'))state.textContent='Optional';button.addEventListener('click',go);item.append(button);list.append(item);
 }
}
function invalidate(){
 generation++;result=null;lastRequest=null;$('confirmed').checked=false;$('calculate').disabled=false;
 $('routeStatus').textContent='';$('resultStatus').textContent='Something changed. Plan the route again.';
 $('result').hidden=true;$('routeComparison').hidden=true;$('routeComparison').open=false;$('comparisonRows').replaceChildren();syncStage();
}
function clearMarkers(){start=end=pending=null;obstacles=[];walls=[];vias=[];history=[];setMode('start');}
function gridInfo(){
 const g=grid();$('gridInfo').textContent=g?g.columns+' × '+g.rows+' grid · '+read('width')+' × '+read('height')+' m':'Each side must divide evenly by the grid spacing, up to 160 squares.';
}
function setMode(next){mode=next;pending=null;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));render()}
function mark(p){
 const g=grid();if(!g||!Number.isInteger(p.x)||!Number.isInteger(p.y)||p.x<0||p.y<0||p.x>g.columns||p.y>g.rows){$('markStatus').textContent='Point is outside the measured grid or not on a grid intersection.';return}
 if((mode==='obstacle'||mode==='wall')&&pending){
  if((mode==='wall'&&pending.x!==p.x&&pending.y!==p.y)||(pending.x===p.x&&pending.y===p.y)){ $('markStatus').textContent='Choose a different second point. Walls must run straight across or straight down.';return}
  if(walls.length+obstacles.length>=50){$('markStatus').textContent='Maximum 50 walls and keep-outs combined.';return}
 }
 if(mode==='via'&&(vias.length>=4||[start,end,...vias].some(q=>q&&q.x===p.x&&q.y===p.y))){$('markStatus').textContent=vias.length>=4?'Maximum 4 pass-through points.':'Choose a point away from the other markers.';return}
 invalidate();
 if(mode==='via'){history.push({key:'via'});vias.push(p)}
 else if(mode==='start'||mode==='end'){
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
 const defs=[['label','Trade size / label','text',null,null],['quantity','Quantity','number',1,24],['diameter','Outside dia. (mm)','number',10,200],['stock','Stock length (m)','number',.5,12],['spacing','Max support span (m)','number',.1,6],['end','Max end distance (m)','number',.025,3],['radius','Bend radius to centre (mm, optional)','number',30,1500]];
 for(const [key,title,type,min,max] of defs){
  const label=document.createElement('label');label.textContent=title;const input=document.createElement('input');
  input.type=type;input.dataset.key=key;input.required=key!=='radius';
  if(type==='number'){input.min=min;input.max=max;input.step=key==='quantity'?'1':'any'}else input.maxLength=36;
  input.value=s[key]??'';input.addEventListener('input',()=>{invalidate();refreshSizeGroups();$('sizeStatus').textContent=''});label.append(input);fields.append(label);
 }
 row.append(fields);
 const remove=document.createElement('button');remove.type='button';remove.className='secondary remove-size';remove.textContent='Remove this size';
 remove.addEventListener('click',()=>{if(sizeRows().length>1){const index=sizeRows().indexOf(row);row.remove();if(index<activeSizeIndex)activeSizeIndex--;invalidate();refreshSizeGroups();$('sizeStatus').textContent='';$('sizePicker').focus({preventScroll:true})}});
 row.append(remove);$('sizes').append(row);refreshSizeGroups();return row;
}
function specInputs(){
 const out=[];
 for(const row of $('sizes').children){
  const fields=Array.from(row.querySelectorAll('input'));
  if(!sizeRowValid(row))return null;
  const v=Object.fromEntries(fields.map(i=>[i.dataset.key,i.type!=='number'?i.value.trim():i.value===''?null:Number(i.value)]));
  out.push({label:v.label,quantity:v.quantity,outsideDiameterM:v.diameter/1000,stockLengthM:v.stock,maxSupportSpacingM:v.spacing,maxEndDistanceM:v.end,bendRadiusM:v.radius===null?null:v.radius/1000});
 }
 return out.length&&out.reduce((n,s)=>n+s.quantity,0)<=24?out:null;
}
function optional(id){return $(id).value===''?null:Number($(id).value)}
// Returns a message for the first optional input that cannot be used as entered.
function runProblem(){
 if(runIds.some(id=>!$(id).checkValidity()))return 'Check the heights and pull limits.';
 const heights=heightIds.filter(id=>$(id).value!=='').length;
 if(heights&&heights<3)return 'Enter the run, start and end heights together, or leave all three blank.';
 const radii=sizeRows().filter(row=>row.querySelector('[data-key="radius"]').value!=='').length;
 if(radii&&radii<sizeRows().length)return 'Enter a bend radius for every group, or leave them all blank.';
 return '';
}
function roomReady(){
 return Boolean(grid())&&measureIds.every(id=>$(id).checkValidity()&&$(id).value!=='');
}
function measured(){
 const g=grid();const conduits=specInputs();
 if(!roomReady()||!conduits)return null;
 return {g,conduits};
}
function body(){
 const m=measured();if(!m||!start||!end||pending||runProblem()||!$('confirmed').checked)return null;
 return {geometry:{...m.g,start,end,obstacles:obstacles.slice(),clearanceM:read('clearance')/1000,racewayWidthM:.01,kind:'CONDUIT'},
     walls:walls.slice(),conduits:m.conduits,edgeGapM:read('gap')/1000,dimensionsConfirmed:true,
     run:{waypoints:vias.slice(),runHeightM:optional('runHeight'),startHeightM:optional('startHeight'),endHeightM:optional('endHeight'),maxBendDegrees:optional('maxBend'),maxPullLengthM:optional('maxPull')}};
}
function init(isSample){
 resetPdf();resetCalibration();invalidate();sample=isSample;$('sampleNotice').hidden=!sample;
 $('drawingFirst').hidden=sample||drawingsOff;$('typeSize').hidden=sample;
 for(const id of measureIds)$(id).value=sample?example[id]:(id==='step'?'0.25':'');
 for(const id of runIds)$(id).value=id==='maxBend'?'360':'';$('runDetails').open=false;
 $('calGridStep').value=$('step').value;drawingStage='files';syncDrawingStage();drawingSummary();
 $('sizes').replaceChildren();activeSizeIndex=0;if(sample)example.sizes.forEach(sizeRow);else sizeRow();
 $('sizeStatus').textContent='';showMeasureStage('room');
 clearMarkers();
 if(sample){start={...example.start};end={...example.end};walls=example.walls.map(([x,y,a,b])=>({start:{x,y},end:{x:a,y:b}}));obstacles=example.obstacles.map(([x1,y1,x2,y2])=>({x1,y1,x2,y2}));setMode('obstacle')}
 gridInfo();render();tab('measure');
}
function add(svg,tag,attrs,text){
 const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;svg.append(e);return e;
}
function renderTo(svg,option){
 svg.replaceChildren();const g=grid();if(!g){svg.removeAttribute('viewBox');svg.style.removeProperty('aspect-ratio');return}
 const w=g.columns,h=g.rows,s=Math.max(w,h)/180*($('stage').clientWidth<560?1.7:1); // Larger marks on a phone.
 // The margin holds the room's measurements.
 const edge=s*7,fixed=n=>Number((n*g.stepM).toFixed(3))+' m';
 svg.setAttribute('viewBox',[-edge,-edge,w+edge*2,h+edge*2].join(' '));
 svg.style.aspectRatio=(w+edge*2)+' / '+(h+edge*2);
 add(svg,'rect',{x:0,y:0,width:w,height:h,fill:'#ffffff',stroke:'#415c70','stroke-width':s*.9});
 add(svg,'text',{x:w/2,y:-s*2.4,'text-anchor':'middle','font-size':s*3.6,class:'cr-dim','font-weight':'bold'},fixed(w));
 add(svg,'text',{x:-s*2.4,y:h/2,'text-anchor':'middle','font-size':s*3.6,class:'cr-dim','font-weight':'bold',transform:'rotate(-90 '+(-s*2.4)+' '+h/2+')'},fixed(h));
 if(appliedCalibration&&localImage)add(svg,'image',{href:localImage.data,x:0,y:0,width:w,height:h,preserveAspectRatio:'none',opacity:.64});
 const interval=Math.max(1,Math.ceil(Math.max(w,h)/40));
 for(let x=0;x<=w;x+=interval)add(svg,'line',{x1:x,y1:0,x2:x,y2:h,stroke:'#cbd5e1','stroke-width':s*.16});
 for(let y=0;y<=h;y+=interval)add(svg,'line',{x1:0,y1:y,x2:w,y2:y,stroke:'#cbd5e1','stroke-width':s*.16});
 for(const o of obstacles)add(svg,'rect',{x:Math.min(o.x1,o.x2),y:Math.min(o.y1,o.y2),width:Math.max(s*.5,Math.abs(o.x1-o.x2)),height:Math.max(s*.5,Math.abs(o.y1-o.y2)),fill:'#fbe3a4',stroke:'#a16207','stroke-width':s*.4});
 for(const wall of walls)add(svg,'line',{x1:wall.start.x,y1:wall.start.y,x2:wall.end.x,y2:wall.end.y,stroke:'#334155','stroke-width':s*.9});
 if(option)for(const p of option.pipes)add(svg,'polyline',{points:bentPath(p).map(pt=>(pt.x/g.stepM)+','+(pt.y/g.stepM)).join(' '),fill:'none',stroke:p.number%2?'#075985':'#be185d','stroke-width':Math.max(s*.26,Math.min(s*.55,p.outsideDiameterM/g.stepM))});
 vias.forEach((p,i)=>{
  add(svg,'rect',{x:p.x-s*2,y:p.y-s*2,width:s*4,height:s*4,transform:'rotate(45 '+p.x+' '+p.y+')',fill:'#0f766e',stroke:'#fff','stroke-width':s*.5});
  add(svg,'text',{x:p.x,y:p.y+s*1.1,'text-anchor':'middle','font-size':s*3,fill:'#fff','font-weight':'bold'},String(i+1));
 });
 for(const [p,c,letter] of [[start,'#075985','A'],[end,'#166534','B'],[pending,'#92400e','?']])if(p){
  add(svg,'circle',{cx:p.x,cy:p.y,r:s*2.8,fill:c,stroke:'#fff','stroke-width':s*.5});
  add(svg,'text',{x:p.x,y:p.y+s*1.1,'text-anchor':'middle','font-size':s*3,fill:'#fff','font-weight':'bold'},letter);
 }
 for(const q of option?.run?.pullPoints??[]){
  const x=q.position.x/g.stepM;let y=q.position.y/g.stepM;
  // A pull point in a drop shares its plan position with A or B: keep both labels readable.
  if([start,end].some(p=>p&&Math.hypot(p.x-x,p.y-y)<s*5.5))y+=y>h/2?-s*6:s*6;
  add(svg,'rect',{x:x-s*3,y:y-s*2.6,width:s*6,height:s*5.2,fill:'#6b21a8',stroke:'#fff','stroke-width':s*.5});
  add(svg,'text',{x,y:y+s*1.1,'text-anchor':'middle','font-size':s*3,fill:'#fff','font-weight':'bold'},'P'+q.number);
 }
}
function render(){
 renderTo($('drawing'),null);syncStage();
 if(!grid()){$('markStatus').textContent='Enter valid room dimensions first.';return}
 const say={start:'Mark where the run starts.',end:'Mark where the run ends.',obstacle:'Mark two opposite corners of an area to stay out of.',wall:'Mark both ends of a wall. The run goes through its openings.',via:'Mark a point the run must pass through, in order.'};
 $('markStatus').textContent=pending?(mode==='wall'?'Now mark the other end of the wall.':'Now mark the opposite corner.'):say[mode]+(vias.length?' '+vias.length+' pass-through set.':'');
}
function selected(){return result?.options?.[Number($('options').value)]}
function renderComparison(){
 const details=$('routeComparison'),list=$('comparisonRows');list.replaceChildren();
 details.hidden=true;
 if(result.options.length<2){details.open=false;return}
 try{
  for(const row of compareRouteOptions(result.options,Number($('options').value))){
   const item=document.createElement('li'),heading=document.createElement('strong'),values=document.createElement('span');
   heading.textContent=row.label+(row.selected?' — selected':'');
   if(row.selected)item.setAttribute('aria-current','true');
   values.textContent=row.centrelineM.toFixed(2)+' m · '+row.stock+' stock pieces · '+row.couplings+' couplings · '+row.clamps+' clamps'+(row.bends==null?'':' · '+row.bends+' bends each')+(row.pullPoints==null?'':' · '+row.pullPoints+' pull points');
   item.append(heading,values);list.append(item);
  }
  details.hidden=false;
 }catch{list.replaceChildren();details.open=false}
}
function showResult(){
 const opt=selected();$('result').hidden=!opt;if(!opt)return;
 $('routeOptionLabel').hidden=result.options.length<2;
 renderComparison();
 const t=opt.takeoff;
 $('length').textContent=t.totalCentrelineM.toFixed(2)+' m';$('sticks').textContent=t.straightStockPieces;
 $('couplings').textContent=t.straightCouplings;$('clamps').textContent=t.individualSupportClamps;
 $('sizeTakeoff').replaceChildren();
 for(const s of t.bySize){const p=document.createElement('p');p.textContent=s.input.label+': '+s.conduitCount+' conduits · '+s.totalCentrelineM.toFixed(2)+' m · '+s.straightStockPieces+' pieces · '+s.straightCouplings+' couplings · '+s.individualSupportClamps+' clamps';$('sizeTakeoff').append(p)}
 const run=describeRun(opt);
 $('runSummary').textContent=run?run.headline:'';$('runSummary').classList.toggle('warning',Boolean(run?.warn));
 $('pullSections').replaceChildren();
 for(const line of run?[run.bent,...run.sections]:[]){const item=document.createElement('li');item.textContent=line;$('pullSections').append(item)}
 $('notice').textContent=result.notice;
 $('resultStatus').textContent='Overall width: '+(result.bankWidthM*1000).toFixed(1)+' mm · '+opt.preference+' · '+opt.pipes.length+' conduits';
 renderTo($('resultDrawing'),opt);syncStage();
}
async function calculate(){
 const payload=body();if(!payload){$('routeStatus').textContent=runProblem()||'Enter valid measured values, both endpoints, complete markers and confirm dimensions first.';return}
 const token=++generation;result=null;lastRequest=null;$('result').hidden=true;$('routeComparison').hidden=true;$('routeComparison').open=false;$('comparisonRows').replaceChildren();$('calculate').disabled=true;$('routeStatus').textContent='Calculating…';$('resultStatus').textContent='Calculating a new route…';
 try{
  const r=await fetch('/api/installation-route/revit-draft',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
  if(token!==generation)return;
  if(!r.ok){
   let detail='';
   if(r.status===400)try{const m=(await r.json())?.message;if(typeof m==='string')detail=m.slice(0,200)}catch{}
   if(token!==generation)return;
   $('resultStatus').textContent='No new route was made. Go back to the Route step.';$('routeStatus').textContent=r.status===403?'Active Tier 4 access required.':r.status===400?detail||'Invalid measured geometry, pipe bank or clearances. Review your inputs.':'Routing service unavailable. No new route was created.';return}
  const data=await r.json();if(token!==generation)return;
  if(!Array.isArray(data.options))throw new Error('unexpected result');
  result=data;lastRequest=payload;$('options').replaceChildren();
  data.options.forEach((o,i)=>{const op=document.createElement('option');op.value=i;op.textContent=o.preference;$('options').append(op)});
  $('resultStatus').textContent=data.options.length?'Route calculated.':'No feasible candidate on this measured layout. '+(data.rejectedCandidates||[]).join(' ');
  $('routeStatus').textContent='';tab('results');
 }catch{if(token===generation){$('routeStatus').textContent='Connection or service unavailable. No new route was created.';$('resultStatus').textContent='No new route was made. Go back to the Route step.'}}
 finally{if(token===generation)$('calculate').disabled=false}
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(pending)invalidate();setMode(b.dataset.mode)}));
for(const id of measureIds)$(id).addEventListener('input',()=>{invalidate();if(id==='step')$('calGridStep').value=$('step').value;if(['width','height','step'].includes(id)){calibrationChanged();clearMarkers()}gridInfo();render()});
for(const id of runIds)$(id).addEventListener('input',()=>{invalidate();$('sizeStatus').textContent=''});
$('calGridStep').addEventListener('change',()=>{stepChosen=true;calibrationChanged()});$('calLength').addEventListener('input',calibrationChanged);
const snapPlan=()=>{$('calPhoto').value='';$('calPhoto').click()};$('planPhoto').addEventListener('click',snapPlan);$('takePhoto').addEventListener('click',snapPlan);
$('calPhoto').addEventListener('change',()=>{const file=$('calPhoto').files[0];if(file){tab('plan');loadLocalImage(file)}});
document.querySelectorAll('[data-drawing-stage]').forEach(button=>button.addEventListener('click',()=>showDrawingStage(button.dataset.drawingStage,true)));
$('openDrawing').addEventListener('click',()=>{tab('plan');$('drawingTab').focus({preventScroll:true})});
$('backToMeasure').addEventListener('click',()=>{tab('measure');$('measureTab').focus({preventScroll:true})});
$('pdfFile').addEventListener('change',()=>loadLocalPdf($('pdfFile').files[0]));
$('pdfRemove').addEventListener('click',resetPdf);
$('pdfPage').addEventListener('change',()=>renderLocalPdfPage(read('pdfPage')));
for(const id of pdfCropIds)$(id).addEventListener('input',pdfCropEdited);
$('pdfWhole').addEventListener('click',()=>{if(!pdfCanvas)return;for(const [id,v] of [['pdfAx',0],['pdfAy',0],['pdfBx',pdfCanvas.width],['pdfBy',pdfCanvas.height]])$(id).value=v;pdfCropEdited()});
// Drag to draw a box, drag a round corner to move it, or tap two opposite corners.
{
 const svg=$('pdfDrawing');let hold=null;
 const at=e=>{const m=svg.getScreenCTM();if(!m)return null;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());return {x:Math.min(pdfCanvas.width,Math.max(0,Math.round(p.x))),y:Math.min(pdfCanvas.height,Math.max(0,Math.round(p.y))),out:p.x<0||p.y<0||p.x>pdfCanvas.width||p.y>pdfCanvas.height,k:m.a}};
 const corners=()=>{if(roomCorners)return roomCorners;try{const b=readPdfCrop();return [{x:b.x,y:b.y},{x:b.x+b.w,y:b.y},{x:b.x+b.w,y:b.y+b.h},{x:b.x,y:b.y+b.h}]}catch{return null}};
 const box=(a,b)=>{for(const [id,v] of [['pdfAx',a.x],['pdfAy',a.y],['pdfBx',b.x],['pdfBy',b.y]])$(id).value=v};
 svg.addEventListener('pointerdown',e=>{
  if(!pdfCanvas||e.button)return;const p=at(e);if(!p)return;const q=window.EWBDrawing&&corners();let n=-1,best=26/p.k;
  if(q)q.forEach((c,i)=>{const d=Math.hypot(c.x-p.x,c.y-p.y);if(d<best){best=d;n=i}});
  if(n<0&&p.out)return;hold={n,q:n<0?null:q.map(c=>({...c})),from:p,x:e.clientX,y:e.clientY,moved:false};try{svg.setPointerCapture(e.pointerId)}catch{}
 });
 svg.addEventListener('pointermove',e=>{
  if(!hold||!pdfCanvas)return;if(!hold.moved&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)<6)return;hold.moved=true;const p=at(e);if(!p)return;
  if(hold.n>=0){hold.q[hold.n]={x:p.x,y:p.y};const xs=hold.q.map(c=>c.x),ys=hold.q.map(c=>c.y);box({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)});roomCorners=hold.q}
  else{roomCorners=null;box(hold.from,p)}
  roomChanged();
 });
 svg.addEventListener('pointercancel',()=>{hold=null});
 svg.addEventListener('pointerup',e=>{
  const had=hold;hold=null;if(!had||had.moved||had.n>=0||!pdfCanvas){if(had?.moved)pdfCropPoint='a';return}
  const prefix=pdfCropPoint==='a'?'pdfA':'pdfB';if(pdfCropPoint==='a'){$('pdfBx').value='';$('pdfBy').value=''}$(prefix+'x').value=had.from.x;$(prefix+'y').value=had.from.y;
  pdfCropPoint=pdfCropPoint==='a'?'b':'a';pdfCropEdited();
 });
}
$('pdfUse').addEventListener('click',usePdfCrop);
$('calFile').addEventListener('change',()=>loadLocalImage($('calFile').files[0]));
$('calRemove').addEventListener('click',resetCalibration);
for(const id of calibrationIds)$(id).addEventListener('input',calibrationChanged);
$('calConfirm').addEventListener('change',previewCalibration);
$('calApply').addEventListener('click',applyCalibration);
$('calDrawing').addEventListener('click',e=>{
 if(!localImage)return;
 const matrix=$('calDrawing').getScreenCTM();if(!matrix)return;
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
 if(p.x<0||p.y<0||p.x>localImage.widthPx||p.y>localImage.heightPx)return;
 const prefix=calPoint==='a'?'calA':'calB';
 $(prefix+'x').value=p.x.toFixed(2);$(prefix+'y').value=p.y.toFixed(2);
 calPoint=calPoint==='a'?'b':'a';calibrationChanged();
});
$('blankSample').addEventListener('click',()=>init(true));$('blankPlan').addEventListener('click',()=>$('openDrawing').click());
$('sample').addEventListener('click',()=>init(true));$('new').addEventListener('click',()=>init(false));
document.querySelectorAll('[data-measure-stage]').forEach(button=>button.addEventListener('click',()=>showMeasureStage(button.dataset.measureStage,true)));
$('sizePicker').addEventListener('change',()=>showSizeGroup(Number($('sizePicker').value)));
$('addSize').addEventListener('click',()=>{if(sizeRows().length<24){const row=sizeRow();showSizeGroup(sizeRows().length-1);invalidate();row.querySelector('[data-key="label"]').focus({preventScroll:true})}});
$('roomNext').addEventListener('click',()=>{
 if(roomReady())showMeasureStage('conduits',true);
 else $('gridInfo').textContent='Complete valid room, clearance and gap inputs first.';
});
$('next').addEventListener('click',()=>{
 if(!roomReady()){showMeasureStage('room',true);$('gridInfo').textContent='Complete valid room, clearance and gap inputs first.';return}
 if(!specInputs()){
  const bad=sizeRows().findIndex(row=>!sizeRowValid(row));
  if(bad>=0){showSizeGroup(bad);$('sizeStatus').textContent='Complete all required inputs for size '+(bad+1)+'.'}
  else $('sizeStatus').textContent='Reduce the total quantity to a maximum of 24 conduits.';
  return;
 }
 if(runProblem()){$('sizeStatus').textContent=runProblem();if(runIds.some(id=>!$(id).checkValidity())||heightIds.some(id=>$(id).value!==''))$('runDetails').open=true;return}
 tab('route');document.querySelector('[data-tab="route"]').focus({preventScroll:true});
});
$('drawing').addEventListener('click',e=>{const m=currentTab()==='route'&&$('drawing').getScreenCTM();if(m){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());mark({x:Math.round(p.x),y:Math.round(p.y)})}});
// Shows where a mark will land before it is placed.
$('drawing').addEventListener('pointermove',e=>{
 const g=grid(),m=currentTab()==='route'&&e.pointerType!=='touch'&&$('drawing').getScreenCTM();$('drawing').querySelector('.ghost')?.remove();$('pointer').hidden=true;if(!g||!m)return;
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),x=Math.round(p.x),y=Math.round(p.y);if(x<0||y<0||x>g.columns||y>g.rows)return;
 const s=Math.max(g.columns,g.rows)/180*($('stage').clientWidth<560?1.7:1);add($('drawing'),'circle',{class:'ghost',cx:x,cy:y,r:s*1.6,fill:'none',stroke:'#075985','stroke-width':s*.6,'pointer-events':'none'});
 $('pointer').textContent=Number((x*g.stepM).toFixed(3))+' m across, '+Number((y*g.stepM).toFixed(3))+' m down';$('pointer').hidden=false;
});
$('drawing').addEventListener('pointerleave',()=>{$('drawing').querySelector('.ghost')?.remove();$('pointer').hidden=true});
if(!drawingsOff){
 const stage=$('stage');stage.addEventListener('dragover',e=>{e.preventDefault();stage.classList.add('is-drop')});stage.addEventListener('dragleave',e=>{if(!stage.contains(e.relatedTarget))stage.classList.remove('is-drop')});
 stage.addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('is-drop');const file=e.dataTransfer.files[0];if(!file)return;tab('plan');if(file.type==='application/pdf'||/\.pdf$/i.test(file.name))loadLocalPdf(file);else loadLocalImage(file)});
}
let stageWidth=0;new ResizeObserver(()=>{const w=$('stage').clientWidth;if((w<560)!==(stageWidth<560)){render();if(selected())renderTo($('resultDrawing'),selected())}stageWidth=w}).observe($('stage'));
$('addPoint').addEventListener('click',()=>{const g=grid(),x=read('px')/g?.stepM,y=read('py')/g?.stepM;if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x-Math.round(x))>1e-7||Math.abs(y-Math.round(y))>1e-7){$('markStatus').textContent='Use exact multiples of the grid spacing.';return}mark({x:Math.round(x),y:Math.round(y)})});
$('undo').addEventListener('click',()=>{invalidate();if(pending)pending=null;else{const old=history.pop();if(old?.key==='wall')walls.pop();else if(old?.key==='obstacle')obstacles.pop();else if(old?.key==='via')vias.pop();else if(old?.key==='start')start=old.previous;else if(old?.key==='end')end=old.previous}render()});
$('reset').addEventListener('click',()=>{invalidate();clearMarkers();render()});
$('confirmed').addEventListener('change',()=>{if(!$('confirmed').checked)invalidate()});
$('calculate').addEventListener('click',calculate);$('options').addEventListener('change',showResult);
$('change').addEventListener('click',()=>{setMode('obstacle');tab('route')});
$('export').addEventListener('click',()=>{const opt=selected();if(!opt||!lastRequest)return;const url=URL.createObjectURL(new Blob([JSON.stringify(opt.draft,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='conduit-route-revit-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
// Only the current selected, confirmed result can be exported. No extra fetch; source drawing stays private.
function currentConceptPdf(){
 const opt=selected();if(!opt||!lastRequest||!result)return null;
 return buildConceptPdf(lastRequest,opt,result.bankWidthM,sample);
}
$('exportConceptPdf').addEventListener('click',()=>{
 try{
  const bytes=currentConceptPdf();if(!bytes)return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=url;a.download='workbench-conduit-concept.pdf';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch{$('resultStatus').textContent='Unable to create concept PDF. Review the measured route.'}
});
$('exportQuantitiesCsv').addEventListener('click',()=>{
 try{
  if(!selected()||!lastRequest||!result)return;
  const csv=buildRouteQuantitiesCsv(lastRequest,result.options,Number($('options').value),sample);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='workbench-route-quantities.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch{$('resultStatus').textContent='Unable to export quantities. Review the current route.'}
});
if(platformAndroid){
 // Read only when the native user taps Save plan. No JS interface, credentials, or network route.
 window.EWBCurrentConceptPdf=()=>{
  try{const bytes=currentConceptPdf();if(!bytes)return null;
   let binary='';for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);return btoa(binary);
  }catch{return null}
 };
}
const revitSampleAvailable=document.body.dataset.revitSample==='enabled';
if(revitSampleAvailable){
 $('samplePdf').hidden=false;
 $('samplePdf').addEventListener('toggle',()=>{if($('samplePdf').open&&!$('sampleImage').getAttribute('src'))$('sampleImage').src='/api/installation-route/sample-preview.png'});
 document.querySelector('.download').href='/api/installation-route/sample.pdf';
}
if(platformAndroid){
 document.querySelector('.cr-back').hidden=true;$('blankPlan').hidden=drawingsOff;
 if(drawingsOff){$('localCalibration').hidden=true;$('drawingTab').hidden=true;$('openDrawing').hidden=true;$('drawingFirst').hidden=true;$('typeSize').textContent='Room size'}
 $('export').hidden=true;$('exportConceptPdf').hidden=true;$('exportQuantitiesCsv').hidden=true;
 document.querySelector('.download').hidden=true;
 if(revitSampleAvailable){
  const note=document.createElement('p');note.textContent='Use the app’s Sample PDF button to save the genuine Revit sample. Draft JSON export is available in the web portal.';
  $('samplePdf').append(note);
 }
}
init(false);
// A panel and a device the person just sent from "Count symbols on a plan". Read once; they still measure, confirm and route here.
function takePlanPoints(){
 let got=null;try{got=JSON.parse(sessionStorage.getItem('ewb.planTakeoff.route')||'null');sessionStorage.removeItem('ewb.planTakeoff.route')}catch{}
 const whole=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
 if(!got||!(Math.abs(Date.now()-got.made)<600000)||![.05,.1,.25,.5,1].includes(got.step)||!whole(got.columns,160)||!whole(got.rows,160)||got.columns<2||got.rows<2
   ||![got.start,got.end].every(p=>p&&whole(p.x,got.columns)&&whole(p.y,got.rows))||(got.start.x===got.end.x&&got.start.y===got.end.y))return;
 $('step').value=String(got.step);$('calGridStep').value=$('step').value;$('width').value=(got.columns*got.step).toFixed(3);$('height').value=(got.rows*got.step).toFixed(3);
 for(const key of ['start','end']){mode=key;mark({x:got[key].x,y:got[key].y})}
 invalidate();gridInfo();render();
 $('gridInfo').textContent+=' · Panel and device placed from '+String(got.plan??'').slice(0,60)+'. Check them, then add walls and keep-outs on the Route tab.';
}
takePlanPoints();
})();
