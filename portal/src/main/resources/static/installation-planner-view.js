(function(){
'use strict';
const M=window.InstallationPlannerMath,$=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
function node(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e}
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
function table(host,heads,rows){const t=el('table'),h=el('tr');heads.forEach(x=>h.append(el('th',x)));t.append(h);for(const row of rows){const tr=el('tr');row.forEach(x=>tr.append(el('td',String(x))));t.append(tr)}host.replaceChildren(t)}
function download(name,data){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function numeric(data,key){const s=data.get(key);if(typeof s!=='string'||s.trim()==='')throw Error('Enter '+key);return Number(s)}
function print(){window.print()}
function canvas(svg,points,mode,rot){
 svg.replaceChildren();const a=rot*Math.PI/180;
 const project=([x,y,z])=>mode==='3d'?[x*Math.cos(a)-y*Math.sin(a),.42*(x*Math.sin(a)+y*Math.cos(a))-z]:[x,-z];
 const pp=points.map(project),xs=pp.map(p=>p[0]),ys=pp.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),scale=Math.min(510/Math.max(.1,maxX-minX),350/Math.max(.1,maxY-minY));
 const p=v=>{const q=project(v);return [65+(q[0]-minX)*scale,45+(q[1]-minY)*scale]};
 return {line:(a,b,color='#476278',sw=2,dash='')=>{const [x1,y1]=p(a),[x2,y2]=p(b);svg.append(node('line',{x1,y1,x2,y2,stroke:color,'stroke-width':sw,'stroke-dasharray':dash,'stroke-linecap':'round'}))},poly:(a,fill,stroke='#476278')=>svg.append(node('polygon',{points:a.map(v=>p(v).join(',')).join(' '),fill,stroke,'stroke-width':1.5})),dot:(a,color='#007e73')=>{const [cx,cy]=p(a);svg.append(node('circle',{cx,cy,r:6,fill:color,stroke:'#fff','stroke-width':1.5}))},text:(a,t,dx=8,dy=-8)=>{const [x,y]=p(a);svg.append(node('text',{x:x+dx,y:y+dy,fill:'#132d42','font-size':12,'font-weight':'600'},t))}};
}
let mastRecord=null;
if($('mast')){
 const f=$('mast'),out=$('mast-result');
 function drawMast(){
 if(!mastRecord)return;const v=mastRecord.inputs,s=$('mast-view').value,rot=Number($('mast-rotation').value);$('mast-rotation-label').hidden=s!=='3d';
 const c=canvas($('mast-drawing'),[[-1.4,0,0],[2.3,1.2,v.head+.3],[-1.4,1.2,v.head+.3],[2.3,0,0]],s,rot);
 c.poly([[-1,0,0],[1,0,0],[1,0,v.roof],[-1,0,v.roof]],'#c3d2df');
 if(s==='3d'){c.poly([[1,0,0],[1,1.1,0],[1,1.1,v.roof],[1,0,v.roof]],'#a9becf');c.poly([[-1,0,v.roof],[1,0,v.roof],[1,1.1,v.roof+.35],[-1,1.1,v.roof+.35]],'#7b91a5')}
 c.line([-1.2,0,0],[2.1,0,0],'#526879',3);
 c.line([0,0,v.meter],[0,0,v.head],'#536d7d',9);
 c.poly([[-.21,0,v.meter-.45],[.21,0,v.meter-.45],[.21,0,v.meter],[-.21,0,v.meter]],'#e8edf2');
 c.dot([0,0,v.meter-.22],'#59788e');c.text([0,0,v.meter],'Meter entry',15,8);
 for(const [key,label] of [['lower','Lower support'],['middle','Intermediate support'],['upper','Upper support']]){c.line([-.2,0,v[key]],[.2,0,v[key]],'#19364d',7);c.text([0,0,v[key]],label,15,4)}
 c.line([-.25,0,v.roof],[.25,0,v.roof],'#b97716',5);c.text([-.9,0,v.roof],'Roof',0,-8);
 c.dot([0,0,v.attachment]);c.text([0,0,v.attachment],'Attachment '+v.attachment+' m',12,12);
 c.line([0,0,v.head],[.13,0,v.head+.02],'#18384a',8);c.text([0,0,v.head],'Head '+v.head+' m',12,-10);
 c.line([0,0,v.attachment],[2.2,0,v.attachment+.15],'#253746',2,'5 4');c.text([1.45,0,v.attachment+.15],'Supply direction',0,-8);
 if(v.guys>0||mastRecord.result.guy==='required'){c.line([0,0,v.attachment],[-.95,0,v.roof],'#a66c13',3,'5 4');c.text([-.8,0,v.roof+.2],'Guy concept',-10,-12)}
 c.text([-1,0,0],'Finished grade',0,18);
 }
 f.addEventListener('input',()=>{mastRecord=null;$('mast-visual').hidden=true;out.setAttribute('data-no-answer','');out.textContent='Recalculate after changing inputs.'});
 f.addEventListener('submit',e=>{e.preventDefault();try{
 const d=new FormData(f),v={};for(const k of ['roof','upper','middle','lower','attachment','head','meter','span','offset','amps','supports','guys'])v[k]=numeric(d,k);v.tension=d.get('tension')===''?null:numeric(d,'tension');v.utility=String(d.get('utility')||'');v.substrate=d.get('substrate');v.job=d.get('job');
 const r=M.mast(v);
 if(v.substrate==='Fascia')r.findings.push(v.job==='new'?'New fascia attachment not permitted under ESA Bulletin 6-9-4.':'Existing fascia retention requires structural condition and utility acceptance review.');if(['Brick veneer','Unknown'].includes(v.substrate))r.findings.push('Attachment substrate not verified as structural.');if(!v.utility.trim())r.findings.push('Utility-approved service layout reference missing.');
 const rows=[['Service mast / raceway','1 route, '+r.raceway.toFixed(3)+' m geometric vertical length','Approved assembly; actual cut, hubs and allowances TBD'],['Weatherhead / service head','1','Approved for service mast'],['Roof flashing / seal','1','Roof and mast compatibility'],['Attachment assembly','1','Approved clevis / spool / grip system'],['Support assemblies',v.supports,'Entered from layout; fastening and backing TBD'],['Guy assemblies',v.guys,'Entered quantity; confirm requirement and structural anchorage'],['Meter base',1,v.amps+' A entered; confirm approved utility model'],['Consumer service conductors','TBD','Sizing, tails, routing and termination allowances'],['Grounding / bonding and fittings','TBD','Review Section 10 and approved service equipment']];
 mastRecord={schema:'ewb.mast-plan.v1',status:'PLANNING_ONLY',inputs:v,result:r,materials:rows,source:'Ontario 2024 amendments 6-112, 6-116, 6-118, Specification 28; ESA 6-9-4'};
 out.removeAttribute('data-no-answer');out.textContent=['Guying check: '+r.guy,'Upper clamp to attachment: '+r.clamp+' m','Head emergence above attachment: '+r.headRise+' m','Head above roof: '+r.exposed+' m','Vertical raceway route estimate: '+r.raceway+' m',...r.findings,'Utility and structural review required in all cases.'].join('\n');
 table($('mast-materials'),['Item','Quantity / length','Review'],rows);$('mast-visual').hidden=false;drawMast();
 }catch(err){mastRecord=null;$('mast-visual').hidden=true;out.setAttribute('data-no-answer','');out.textContent=err.message}});
 $('mast-view').onchange=drawMast;$('mast-rotation').oninput=drawMast;$('mast-export').onclick=()=>{if(mastRecord)download('mast-planning-record.json',mastRecord)};$('mast-print').onclick=print;
}
let roomRecord=null,photoUrl=null,photoMarks=[];
if($('receptacle-form')){
 const f=$('receptacle-form'),status=$('room-status');
 function options(){const k=f.elements.kind.value;$('wallInputs').hidden=k==='hall';$('kitchenInputs').hidden=k!=='kitchen'}
 options();
 function exclusions(raw){const s=String(raw||'').trim();if(!s)return [];return s.split(',').map(x=>{const m=x.trim().match(/^(\d+(?:\.\d+)?|\.\d+)\s*-\s*(\d+(?:\.\d+)?|\.\d+)$/);if(!m)throw Error('Use start-end intervals such as 0.5-1.4');return [Number(m[1]),Number(m[2])]})}
 function drawRoom(){
 if(!roomRecord)return;const {length:l,width:w,points}=roomRecord.layout,mode=$('room-view').value,rot=Number($('room-rotation').value),height=Math.max(roomRecord.mount,roomRecord.counterHeight,1.4);
 $('room-rotation-label').hidden=mode!=='3d';const svg=$('room-drawing');
 const corners=[[0,0,0],[l,0,0],[l,w,0],[0,w,0]],top=corners.map(([x,y])=>[x,y,height+.2]);
 // 2D floor plan uses y as plotted elevation to display floor geometry.
 if(mode==='2d'){const p=([x,y,z])=>[x,0,-y];const c=canvas(svg,corners.map(p),mode,0);c.poly(corners.map(p),'#dce7ef');for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4],mid=a.map((v,j)=>(v+b[j])/2);c.text(p(mid),'ABCD'[i],-8,-12);if(roomRecord.walls[i])for(const [from,to] of roomRecord.walls[i].exclusions){const len=i%2?w:l;const at=t=>a.map((v,j)=>v+(b[j]-v)*t/len);c.line(p(at(from)),p(at(to)),'#c2852e',9)}}points.forEach((q,i)=>{c.dot(p([q.x,q.y,0]));c.text(p([q.x,q.y,0]),'R'+(i+1),8,14)})}
 else{const c=canvas(svg,[...corners,...top],mode,rot);c.poly(corners,'#dce7ef');for(let i=0;i<4;i++) {const j=(i+1)%4;c.line(corners[i],corners[j],'#476278',3);c.line(top[i],top[j],'#8198ac',1,'5 4');c.line(corners[i],top[i],'#8198ac',1,'5 4')}points.forEach((q,i)=>{const h=q.type==='counter'?roomRecord.counterHeight:roomRecord.mount;c.line([q.x,q.y,0],[q.x,q.y,h],'#8299ac',1,'3 3');c.dot([q.x,q.y,h]);c.text([q.x,q.y,h],'R'+(i+1))})}
 }
 f.addEventListener('input',()=>{roomRecord=null;$('room-result').hidden=true;status.textContent='Recalculate after changes.';options()});
 f.addEventListener('submit',e=>{e.preventDefault();try{
 const d=new FormData(f),kind=d.get('kind'),l=numeric(d,'length'),w=numeric(d,'width'),mount=numeric(d,'mount'),counterHeight=numeric(d,'counterHeight');if(!Number.isFinite(mount)||mount<0||mount>3||!Number.isFinite(counterHeight)||counterHeight<0||counterHeight>3)throw Error('Mounting height must be 0–3 m for this visualization');
 const walls=kind==='hall'?[]:Array.from({length:4},(_,i)=>({type:d.get('type'+i),exclusions:exclusions(d.get('ex'+i))}));const layout=kind==='hall'?M.hallway(l,w):M.room(l,w,walls,kind);
 let extras=[];if(kind==='kitchen'){for(const k of ['fridges','gas']){const n=numeric(d,k);if(!Number.isInteger(n)||n<0||n>20)throw Error('Enter 0–20 appliance counts');if(n)extras.push([k==='fridges'?'Refrigerator':'Gas range',n])}for(const [prefix,name] of [['island','Fixed island'],['pen','Peninsula']]){const n=M.island(numeric(d,prefix+'Long'),numeric(d,prefix+'Short'),true);if(n)extras.push([name,n])}}
 const total=layout.count+extras.reduce((s,r)=>s+r[1],0),schedule=layout.points.map((p,i)=>['R'+(i+1),'ABCD'[p.wall],p.markM.toFixed(3),p.type,p.type==='counter'?counterHeight:mount]);
 const materials=[['Candidate receptacle locations',total,'Device ratings and protection TBD'],['Device boxes',total,'Assumes one box per candidate; box type/fill TBD'],['Cover plates',total,'Assumes one plate per candidate'],['Cable, connectors, staples, breakers','TBD','Route, circuit allocation and wiring method required']];
 roomRecord={schema:'ewb.receptacle-plan.v1',status:'PLANNING_ONLY',roomName:String(d.get('roomName')),kind,walls,layout,mount,counterHeight,extras,total,schedule,materials,source:'CEC 2024 Rule 26-722 baseline; ESA 26-23-8 kitchen interpretation; conservative separate segment layout'};
 $('room-count').textContent=total+' preliminary locations ('+layout.count+' plotted; '+(total-layout.count)+' appliance/island candidates requiring separate placement).';
 table($('room-schedule'),['Mark','Wall','Distance from wall start (m)','Use','Height (m)'],schedule);table($('room-materials'),['Item','Planning quantity','Review'],materials);if(extras.length){const p=el('p',extras.map(x=>x[0]+': '+x[1]).join(' · '));$('room-materials').prepend(p)}
 $('room-result').hidden=false;status.textContent=kind==='hall'?'Conservative unobstructed cord path estimate: '+layout.worstPathM.toFixed(3)+' m. Verify actual paths.':'Candidate positions generated; review all excluded areas, actual wall continuity and legal mounting points.';drawRoom();
 }catch(err){roomRecord=null;$('room-result').hidden=true;status.textContent=err.message}});
 $('room-view').onchange=drawRoom;$('room-rotation').oninput=drawRoom;$('room-export').onclick=()=>{if(roomRecord)download('receptacle-plan.json',{...roomRecord,photoReferenceMarkers:photoMarks.map(p=>({...p})),photoReferenceNote:'Normalized visual positions only; no photo embedded, no inferred scale or geometry.'})};$('room-print').onclick=print;
 $('room-photo').onchange=()=>{if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;$('photo-wrap').hidden=true;photoMarks=[];drawPhotoMarks();const f=$('room-photo').files[0];if(!f)return;if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>8000000){status.textContent='Choose JPEG, PNG or WebP under 8 MB.';return}photoUrl=URL.createObjectURL(f);$('room-photo-preview').src=photoUrl;$('photo-wrap').hidden=false};
 function drawPhotoMarks(){const box=$('photo-marks');box.replaceChildren();for(const m of photoMarks){const pin=el('span',m.label);Object.assign(pin.style,{position:'absolute',left:(m.x*100)+'%',top:(m.y*100)+'%',transform:'translate(-50%,-50%)',color:'#fff',background:'#006d65',padding:'3px 5px',border:'2px solid white',borderRadius:'6px',fontSize:'12px',fontWeight:'bold',whiteSpace:'nowrap'});box.append(pin)}}
 $('room-photo-preview').onclick=e=>{if(!photoUrl||photoMarks.length>=100)return;const box=e.currentTarget.getBoundingClientRect();if(!box.width||!box.height)return;const label=$('photo-label').value.trim()||'R'+(photoMarks.length+1);photoMarks.push({label,x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height});$('photo-label').value='';drawPhotoMarks()};
 $('photo-undo').onclick=()=>{photoMarks.pop();drawPhotoMarks()};
 $('room-photo-clear').onclick=()=>{if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;$('room-photo-preview').removeAttribute('src');$('photo-wrap').hidden=true;photoMarks=[];drawPhotoMarks();$('room-photo').value=''};
}
})();
