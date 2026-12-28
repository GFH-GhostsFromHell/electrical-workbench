'use strict';
// Draws the box. One scene in inches (x right, y down, z from the back wall to the opening) is seen by three cameras,
// so Front, Side and 3D always show the same contents. Positions are illustrative; sizes of the box are nominal.
window.EWBBoxPicture=(()=>{
const WIRE={6:['#2f3742',.17],8:['#7a5cc0',.145],10:['#f08a24',.12],12:['#f4cf3a',.1],14:['#f7f8fa',.085]},EDGE='#28323e',W=400,H=320,SHOWN=24;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
/** How many of each gauge are drawn: every gauge at least once, about 24 in all. */
function shown(rows){const total=rows.reduce((s,r)=>s+r.n,0);return rows.filter(r=>r.n>0).map(r=>({g:r.g,n:r.n,draw:total<=SHOWN?r.n:Math.max(1,Math.floor(r.n*SHOWN/total))}));}
function entries(w,h,octagon){
 const spread=(n,step)=>[...Array(n)].map((_,i)=>(i-(n-1)/2)*step).sort((a,b)=>Math.abs(a)-Math.abs(b)||a-b);
 const across=octagon?spread(2,.9):spread(Math.max(2,Math.floor(w)),Math.min(1,w/2.1)),down=octagon?[0]:spread(Math.max(1,Math.floor(h/1.3)),1.15);
 const top=across.map(x=>({x,y:-h/2,nx:0,ny:-1})),bottom=across.map(x=>({x,y:h/2,nx:0,ny:1})),sides=down.flatMap(y=>[{x:-w/2,y,nx:-1,ny:0},{x:w/2,y,nx:1,ny:0}]);
 return [...top.slice(0,2),...bottom.slice(0,2),...top.slice(2),...bottom.slice(2),...sides];
}
/** view: front, side or three. input: the entered contents, or null for an empty box. pick: {kind, gauge} to outline. */
function render({box,view='front',turn=35,input=null,pick={},over=false}){
 const [family,,,w,h,d]=box,octagon=family==='octagon',k=Math.min(200/h,225/w)*(view==='front'?1:.9);
 const yaw=view==='side'?Math.PI/2:view==='three'?-turn*Math.PI/180:0,tilt=view==='three'?.42:0,far=view==='side'?400:view==='three'?16:11;
 const cam=(x,y,z)=>{const c=z-d/2,X=x*Math.cos(yaw)+c*Math.sin(yaw),q=c*Math.cos(yaw)-x*Math.sin(yaw),Y=y*Math.cos(tilt)+q*Math.sin(tilt),near=q*Math.cos(tilt)-y*Math.sin(tilt),f=far/(far-near);return [W/2+X*f*k,H/2+Y*f*k,near,f];};
 const pts=a=>a.map(v=>cam(...v).slice(0,2).map(n=>n.toFixed(1)).join(',')).join(' ');
 const poly=(a,fill,extra='')=>`<polygon points="${pts(a)}" fill="${fill}" stroke="${EDGE}" stroke-width="1.2" stroke-linejoin="round" ${extra}/>`;
 const rope=(a,color,width,extra='')=>`<polyline points="${pts(a)}" fill="none" stroke="${color}" stroke-width="${width.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
 const picked=(kind,gauge)=>pick.kind===kind&&(gauge===undefined||pick.gauge===gauge),HALO='class="box-halo"';
 const part=(kind,gauge,near,body)=>({near,svg:`<g data-kind="${kind}"${gauge?` data-gauge="${gauge}"`:''}>${body}</g>`});
 const x=w/2,y=h/2,c=octagon?w*.29:0,rim=c?[[-x+c,-y],[x-c,-y],[x,-y+c],[x,y-c],[x-c,y],[-x+c,y],[-x,y-c],[-x,-y+c]]:[[-x,-y],[x,-y],[x,y],[-x,y]];
 const facing=a=>{const q=a.map(v=>cam(...v));return q.reduce((s,p,i)=>{const n=q[(i+1)%q.length];return s+p[0]*n[1]-n[0]*p[1];},0)>0;};
 // ---- the box: walls seen from inside are drawn first, walls in front of the contents last and see-through ----
 const behind=[],before=[],lid=[];
 const back=rim.map(v=>[...v,0]),backInside=facing(back);
 const discs=octagon?[[0,0],[-.8,0],[.8,0],[0,-.8],[0,.8]]:w>=3.5?[[0,0],[-1.15,-1.15],[1.15,-1.15],[-1.15,1.15],[1.15,1.15]]:[[0,-h*.27],[0,h*.27]];
 const ring=(cx,cy,r)=>[...Array(20)].map((_,i)=>[cx+r*Math.cos(i*Math.PI/10),cy+r*Math.sin(i*Math.PI/10),.01]);
 (backInside?behind:before).push(poly(back,backInside?'#b3bec9':'#cdd6de',backInside?'':'fill-opacity=".3"')+discs.map(([a,b])=>`<polygon points="${pts(ring(a,b,.42))}" fill="none" stroke="#7f8d9b" stroke-width="1.1"/>`).join(''));
 rim.forEach((a,i)=>{const b=rim[(i+1)%rim.length],wall=[[...a,0],[...b,0],[...b,d],[...a,d]],inside=!facing(wall),nx=b[1]-a[1],ny=a[0]-b[0],len=Math.hypot(nx,ny),light=Math.round(196+(ny/len)*-26+(nx/len)*14);
  (inside?behind:before).push(poly(wall,`rgb(${light-14},${light-4},${light+5})`,inside?'':view==='side'?'fill-opacity=".16" stroke-dasharray="5 4"':'fill-opacity=".34"'));});
 lid.push(`<polygon points="${pts(rim.map(v=>[...v,d]))}" fill="none" stroke="${over?'#d92d20':EDGE}" stroke-width="${over?4.5:3}" stroke-linejoin="round" pointer-events="none"/>`);
 for(const [a,b] of octagon?[[-1.75,0],[1.75,0]]:w>=3.5?[[-x+.3,y-.3],[x-.3,-y+.3]]:[[0,-y+.16],[0,y-.16]]){const q=cam(a,b,d);if(view!=='side')lid.push(`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(.13*k*q[3]).toFixed(1)}" fill="#dfe5ea" stroke="${EDGE}" pointer-events="none"/>`);}
 // ---- contents ----
 const items=[],outside=[],outsideNear=[],tags=[];let note='',outline='';
 if(input){
  const list=shown(input.rows),drawn=list.reduce((s,r)=>s+r.draw,0),total=list.reduce((s,r)=>s+r.n,0),slots=entries(w,h,octagon),size=Math.max(2,Math.ceil(drawn/slots.length)),units=Math.min(input.devices,2);
  const bw=units?Math.min(1.3,w*.6/units):0,bh=Math.min(2.6,h*.8),half=units*bw/2+(units-1)*.06;
  const loads=[],taken=[];let slot=0;
  for(const r of list){for(let done=0;done<r.draw;done+=size)loads.push({g:r.g,n:Math.min(size,r.draw-done),total:r.n,first:done===0,at:slots[slot++%slots.length]});}
  let left=0,right=0,placed=0;const leftAll=loads.reduce((s,l)=>s+(l.at.x<0||l.at.nx<0?l.n:0),0),rightAll=drawn-leftAll;
  for(const load of loads){const e=load.at,[color,thick]=WIRE[load.g],hot=picked('wire',load.g),z0=d*.42,out=m=>[e.x+e.nx*m,e.y+e.ny*m,z0];
   const q=cam(...out(.3)),c0=cam(e.x,e.y,z0),nearSide=q[2]>c0[2]+.01&&view!=='front';
   (nearSide?outsideNear:outside).push(`<g data-kind="wire" data-gauge="${load.g}">${hot?rope([out(0),out(.62)],'',.42*k+7,HALO):''}${rope([out(0),out(.62)],EDGE,.42*k)}${rope([out(0),out(.6)],color,.42*k-2.4)}${rope([out(.02),out(.13)],EDGE,.62*k)}${rope([out(.03),out(.12)],'#9aa7b4',.62*k-2.4)}</g>`);
   if(load.first&&view==='front'){const p=cam(...out(.86)),label='#'+load.g+' × '+load.total,wide=label.length*7.4+12,py=Math.max(12,Math.min(H-12,p[1])),fit=v=>Math.max(wide/2+2,Math.min(W-wide/2-2,v)),clear=v=>taken.every(q=>Math.abs(q.y-py)>22||Math.abs(q.x-v)>=(q.wide+wide)/2+3);let px=fit(p[0]+e.nx*wide*.36);
    for(let s=0;s<W&&!clear(px);s+=4){const a=fit(p[0]+(e.x<0?-s:s)),b=fit(p[0]+(e.x<0?s:-s));px=clear(a)?a:b;}
    taken.push({x:px,y:py,wide});
    tags.push(`<g data-kind="wire" data-gauge="${load.g}"><rect x="${(px-wide/2).toFixed(1)}" y="${(py-10.5).toFixed(1)}" width="${wide.toFixed(1)}" height="21" rx="10.5" class="box-tag${hot?' is-picked':''}"/><text x="${px.toFixed(1)}" y="${(py+4.8).toFixed(1)}" text-anchor="middle" class="box-tag-text">${label}</text></g>`);}
   for(let i=0;i<load.n;i++){
    const shift=(i-(load.n-1)/2)*.15,start=[e.x+(e.ny?shift:0),e.y+(e.nx?shift:0),z0],isLeft=e.x<0||e.nx<0,s=isLeft?-1:1;let end,pull;
    if(units){const n=isLeft?left++:right++,all=isLeft?leftAll:rightAll,room=Math.max(.12,x-half-.1),lane=all>1?n/(all-1):.5;end=[s*half*.86,(e.ny?-e.ny*(lane*.7-.2):lane-.5)*bh*.82,d*.42];pull=[s*(half+room*(.45+.5*((n*5)%7)/7)),end[1],d*(.3+.35*((n*3)%5)/5)];}
    else{const a=(placed/Math.max(1,drawn))*Math.PI*2+Math.PI*1.25,m=Math.min(w,h)*.13;end=[Math.cos(a)*m,Math.sin(a)*m,d*.8];pull=[Math.cos(a)*m*2.6,Math.sin(a)*m*2.6,d*.35];}
    placed++;const bend=[start[0]-e.nx*.75*Math.min(1,w/3),start[1]-e.ny*.7*Math.min(1,h/3),d*.35],path=[];
    for(let j=0;j<=16;j++){const u=j/16,v=1-u;path.push([0,1,2].map(m=>v*v*v*start[m]+3*v*v*u*bend[m]+3*v*u*u*pull[m]+u*u*u*end[m]));}
    const near=cam(...path[9])[2],body=thick*k*1.12;
    items.push(part('wire',load.g,near,(hot?rope(path,'',body+7,HALO):'')+rope(path,EDGE,body+2.2)+rope(path,color,body)+(units?'':rope(path.slice(-3),EDGE,body*.8+1.6)+rope(path.slice(-3),'#c8793a',body*.8))+rope(path,'transparent',16)));
   }}
  if(drawn<total)note=`Showing ${drawn} of ${total} wires`;
  // Fixture stud and hickey sit on the back wall, beside a device when there is one.
  const lift=units?-y*.74:0,stem=(cx,cy,len,color,wide)=>{const a=[cx,cy,0],b=[cx,cy,len],q=cam(...b),rr=(wide*k*q[3]/2).toFixed(1);return rope([a,b],EDGE,wide*k+2)+rope([a,b],color,wide*k)+`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${rr}" fill="${color}" stroke="${EDGE}" stroke-width="1.4"/><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(rr*.45).toFixed(1)}" fill="none" stroke="${EDGE}"/>`;};
  const halo=(cx,cy,z,m)=>{const q=cam(cx,cy,z);return `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(m*k).toFixed(1)}" fill="none" ${HALO} stroke-width="5"/>`;};
  if(input.studs)items.push(part('studs','',cam(0,lift,d*.7)[2]+.2,(picked('studs')?halo(0,lift,d*.6,.3):'')+stem(0,lift,d*.6,'#e2e7ec',.36)));
  if(input.hickeys){const hx=input.studs?.55:0,q=cam(hx,lift,d*.7),m=.24*k*q[3];items.push(part('hickeys','',q[2]+.25,(picked('hickeys')?halo(hx,lift,d*.7,.36):'')+`<rect x="${(q[0]-m).toFixed(1)}" y="${(q[1]-m*.8).toFixed(1)}" width="${(m*2).toFixed(1)}" height="${(m*1.6).toFixed(1)}" rx="${(m*.5).toFixed(1)}" fill="#c9a24b" stroke="${EDGE}" stroke-width="1.6"/><rect x="${(q[0]-m*.45).toFixed(1)}" y="${(q[1]-m*.38).toFixed(1)}" width="${(m*.9).toFixed(1)}" height="${(m*.76).toFixed(1)}" rx="2" fill="#5d4a1c"/>`));}
  // Two insulated caps for each entered pair.
  const capRows=input.rows.filter(r=>r.pairs>0),caps=capRows.flatMap(r=>Array(Math.min(r.pairs*2,capRows.length>1?4:8)).fill(r.g)).slice(0,8),capTotal=capRows.reduce((s,r)=>s+r.pairs*2,0);
  const lane=units?Math.min(x-.24,(x+half)/2+.06):x*.55;
  caps.forEach((g,i)=>{const s=i%2?1:-1,cx=s*lane,cy=(octagon?.5:.76)*y-Math.floor(i/2)*.68*Math.min(1,h/3.6),z=d*.85,q=cam(cx,cy,z),m=.19*k*q[3],[color,thick]=WIRE[g],X=q[0],Y=q[1];
   items.push(part('pairs',g,q[2]+1,(picked('pairs',g)?`<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${(m*1.75).toFixed(1)}" fill="none" ${HALO} stroke-width="5"/>`:'')+[-.42,.42].map(o=>{const line=`M${(X+o*m).toFixed(1)} ${(Y+m*.8).toFixed(1)}c0 ${(m*.6).toFixed(1)} ${(-s*m*.2).toFixed(1)} ${(m*.9).toFixed(1)} ${(-s*m*.7).toFixed(1)} ${(m*1.15).toFixed(1)}`;return `<path d="${line}" fill="none" stroke="${EDGE}" stroke-width="${(thick*k+2).toFixed(1)}"/><path d="${line}" fill="none" stroke="${color}" stroke-width="${(thick*k).toFixed(1)}" stroke-linecap="round"/>`;}).join('')+`<path d="M${(X-m*.45).toFixed(1)} ${(Y-m*1.2).toFixed(1)}q${(m*.45).toFixed(1)} ${(-m*.35).toFixed(1)} ${(m*.9).toFixed(1)} 0l${(m*.5).toFixed(1)} ${(m*2.3).toFixed(1)}h${(-m*1.9).toFixed(1)}z" fill="#d8433b" stroke="${EDGE}" stroke-width="1.4" stroke-linejoin="round"/>${[-.35,0,.35].map(o=>`<path d="M${(X+o*m*.8).toFixed(1)} ${(Y-m*.9).toFixed(1)}L${(X+o*m*1.5).toFixed(1)} ${(Y+m*.7).toFixed(1)}" stroke="#8f211b" stroke-width="1.2"/>`).join('')}`));});
  if(caps.length<capTotal)note+=(note?' · ':'Showing ')+caps.length+' of '+capTotal+' caps';
  // Devices: a strap across the opening with a plain body, because it may be a switch, a receptacle, a dimmer or anything else. The body depth is only to scale when a deep device was entered.
  for(let u=0;u<units;u++){
   const cx=units===1?0:(u?1:-1)*(bw/2+.06),deep=input.deep[u]?input.deep[u]/2.54:0,depth=deep||Math.min(1,d*.55),z1=d+.06,z0=d-depth,a=bw/2,b=bh/2,sy=Math.min(y+.18,b+.42),hot=picked('devices');
   const q=[[cx-a,-b],[cx+a,-b],[cx+a,b],[cx-a,b]],front=q.map(v=>[...v,z1+.12]),rear=q.map(v=>[...v,z0]);let body='';
   if(hot)body+=`<polygon points="${pts(q.map(v=>[...v,z1]))}" fill="none" ${HALO} stroke-width="9" stroke-linejoin="round"/>`;
   if(view!=='front'){if(facing(rear)===false)body+=poly(rear,'#d5dae0');q.forEach((v,i)=>{const n=q[(i+1)%4],side=[[...v,z0],[...n,z0],[...n,z1+.12],[...v,z1+.12]];if(facing(side))body+=poly(side,i%2?'#dfe3e8':'#c8ced6',deep||view!=='side'?'':'stroke-dasharray="4 3"');});}
   const strap=[[cx-a*.62,-sy,z1],[cx+a*.62,-sy,z1],[cx+a*.62,sy,z1],[cx-a*.62,sy,z1]];
   body+=poly(strap,'#cfd6dd');
   if(view==='side')body+=rope([[cx,-sy,z1],[cx,sy,z1]],EDGE,5);
   if(facing(front)){
    body+=poly(front,'#fbfbf8');
    for(const e of [-1,1]){const m=cam(cx,e*(b+sy)/2,z1);body+=`<circle cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="${(.07*k).toFixed(1)}" fill="#8b98a5" stroke="${EDGE}"/>`;}
    const m=cam(cx,0,z1+.13),wide=Math.abs(cam(cx+a,0,z1+.12)[0]-cam(cx-a,0,z1+.12)[0]);body+=`<text x="${m[0].toFixed(1)}" y="${(m[1]+4.5).toFixed(1)}" text-anchor="middle" fill="${EDGE}" style="font:700 ${Math.min(13.5,wide/4).toFixed(1)}px system-ui,sans-serif">Device</text>`;
   }
   items.push(part('devices','',cam(cx,0,z1)[2]+(facing(front)?6:0)+(yaw?u*1e-3:0),body));}
  // No device: an outline in the front view shows where one would go, and is a place to tap to add it.
  if(!units&&view==='front'){const a=Math.min(1.3,w*.6)/2,b=Math.min(2.6,h*.8)/2,hot=picked('devices'),q=[[-a,-b],[a,-b],[a,b],[-a,b]].map(v=>[...v,d]),m=cam(0,b,d),wide=78;
   outline=`<g data-kind="devices"><polygon points="${pts(q)}" fill="transparent" ${hot?HALO+' stroke-width="4"':`stroke="${EDGE}" stroke-width="1.6"`} stroke-dasharray="6 5" stroke-linejoin="round"/></g>`;
   tags.push(`<g data-kind="devices"><rect x="${(m[0]-wide/2).toFixed(1)}" y="${(m[1]-10.5).toFixed(1)}" width="${wide}" height="21" rx="10.5" class="box-tag${hot?' is-picked':''}"/><text x="${m[0].toFixed(1)}" y="${(m[1]+4.8).toFixed(1)}" text-anchor="middle" class="box-tag-text">No device</text></g>`);}
  if(units<input.devices)note+=(note?' · ':'Showing ')+units+' of '+input.devices+' devices';
 }
 items.sort((a,b)=>a.near-b.near);
 let dims='';
 if(view==='side'){const a=cam(0,y,0),b=cam(0,y,d),q=cam(0,-y,0),yy=a[1]+(input&&outside.length+outsideNear.length>2?44:20),xx=a[0]-22,arrow=(x1,y1,x2,y2)=>`<path d="M${x1} ${y1}L${x2} ${y2}" class="box-dim" marker-start="url(#boxArrow)" marker-end="url(#boxArrow)"/>`;
  dims=`<defs><marker id="boxArrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" class="box-dim-head"/></marker></defs>`+arrow(a[0],yy,b[0],yy)+`<text x="${(a[0]+b[0])/2}" y="${yy+18}" text-anchor="middle" class="box-text">${d} in deep</text>`+arrow(xx,q[1],xx,a[1])+`<text x="${xx-8}" y="${H/2+5}" text-anchor="end" class="box-text">${h} in</text><text x="${a[0]-10}" y="${q[1]-12}" text-anchor="end" class="box-text">Back</text><text x="${b[0]+14}" y="${q[1]-12}" class="box-text">Opening</text>`;}
 const empty=input?'':`Empty box`;
 const words=input?'Contents: '+[...shown(input.rows).map(r=>r.n+' number '+r.g+' wires'),...[['pairs','connector caps',input.rows.reduce((s,r)=>s+r.pairs*2,0)],['devices','devices',input.devices],['studs','fixture studs',input.studs],['hickeys','hickeys',input.hickeys]].filter(v=>v[2]).map(v=>v[2]+' '+v[1]),...(input.devices?[]:['no device'])].join(', '):empty;
 return {note,svg:`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${view==='three'?'3D':view==='side'?'Side':'Front'} view of an open ${w} by ${h} by ${d} inch box. ${words}. Not a wiring diagram.`)}">${outside.join('')}${behind.join('')}${outline}${items.map(i=>i.svg).join('')}${before.join('').replace(/<polygon /g,'<polygon pointer-events="none" ')}${lid.join('')}${outsideNear.join('')}${tags.join('')}${dims}</svg>`};
}
return {render,WIRE};
})();
(()=>{const $=id=>document.getElementById(id), {catalog,calculate,searchBoxes}=window.EWBBoxFill, k=16.387064, gauges=[['6',73.7],['8',45.1],['10',36.9],['12',28.7],['14',24.6]];
let mode='front',last=null,previewIndex=null;function setBoxPage(page){$('boxLayout').dataset.page=page;$('boxInputsTab').setAttribute('aria-pressed',String(page==='inputs'));$('boxPreviewTab').setAttribute('aria-pressed',String(page==='preview'));if(page==='preview')draw();} $('boxInputsTab').onclick=()=>setBoxPage('inputs');$('boxPreviewTab').onclick=()=>setBoxPage('preview');const model=$('model');model.add(new Option('Custom marked volume','custom'));catalog.forEach((b,i)=>model.add(new Option(b[2]+' · '+b[1],i)));model.value='3';
$('wires').innerHTML=gauges.map(([g,v])=>'<tr><th scope="row">#'+g+'</th><td><input aria-label="#'+g+' count" id="n'+g+'" type="number" min="0" value="'+(g==='14'?4:0)+'"></td><td><input aria-label="#'+g+' connector pairs" id="p'+g+'" type="number" min="0" value="0"></td><td><input aria-label="#'+g+' allowance" id="a'+g+'" type="number" min="0.1" step="any" value="'+v+'"></td></tr>').join('');
const number=id=>$(id).value.trim()===''?NaN:Number($(id).value), fmt=x=>x.toFixed(1), current=()=>model.value==='custom'?null:catalog[Number(model.value)];
const quickKinds={wire:'conductors',pairs:'connector pairs',devices:'device straps',studs:'fixture studs',hickeys:'hickeys'};
// What takes up the room: the same figures as the worked calculation, as a bar and a list to tap.
function describe(input,r){
 const paint=g=>window.EWBBoxPicture.WIRE[g][0];
 const full=Math.max(r.required,r.available),bar=document.createElement('div'),note=document.createElement('small'),g=$('quickGauge').value,row=input.rows.find(x=>x.g===g);
 $('summary').className=r.remaining<0||r.tablePass===false?'over':'fits';bar.className='fill-bar';bar.setAttribute('aria-hidden','true');
 for(const [name,ml,colour] of [...input.rows.map(x=>['wire',x.n*x.ml,paint(x.g)]),['pairs',r.splice],['devices',r.straps],['fixture',r.fixture],['deep',r.deepMl]])if(ml>0){const part=document.createElement('span');part.className='c-'+name;part.setAttribute('style','width:'+(ml/full*100).toFixed(2)+'%'+(colour?';background:'+colour:''));bar.append(part);}
 const room=row&&r.remaining>=0?Math.floor(r.remaining/row.ml+1e-9):0;
 note.textContent=r.remaining<0?'Use a bigger box, or take something out.':r.tablePass===false?'Recheck the table limit.':'By volume, room for '+room+' more #'+g+'.';
 $('summary').append(bar,note);
 const list=$('contentsList');list.replaceChildren();const largest=input.rows.find(x=>x.n>0);
 const add=(count,name,ml,kind,colour,gauge)=>{if(!count)return;const b=document.createElement('button'),i=document.createElement('i'),t=document.createElement('span'),v=document.createElement('b');b.type='button';i.className='c-'+colour;if(kind==='wire')i.setAttribute('style','background:'+paint(gauge));t.textContent=count+' × '+name;v.textContent=fmt(ml)+' mL';b.setAttribute('aria-pressed',String($('quickKind').value===kind&&(!gauge||$('quickGauge').value===gauge)));b.onclick=()=>chooseQuick(kind,gauge);b.append(i,t,v);list.append(b);};
 for(const x of input.rows){add(x.n,'#'+x.g+' conductor',x.n*x.ml,'wire','wire',x.g);add(x.pairs,'#'+x.g+' connector pair',x.pairs*x.ml,'pairs','pairs',x.g);}
 add(input.devices,'device strap',r.straps+r.deepMl,'devices','devices');add(input.studs,'fixture stud',input.studs*largest.ml,'studs','fixture');add(input.hickeys,'hickey',input.hickeys*largest.ml,'hickeys','fixture');
}
function quickField(){const kind=$('quickKind').value,g=$('quickGauge').value;return kind==='wire'?'n'+g:kind==='pairs'?'p'+g:kind;}
function quickRefresh(){
 const kind=$('quickKind').value,g=$('quickGauge').value,usesGauge=kind==='wire'||kind==='pairs',n=number(quickField());
 $('boxQuickEditor').hidden=$('contentsList').hidden=previewIndex!==null;
 $('quickGauge').disabled=!usesGauge;$('quickCount').textContent=Number.isSafeInteger(n)&&n>=0?n:'—';
 $('quickCountLabel').textContent=(usesGauge?'#'+g+' ':'')+quickKinds[kind];
 $('quickMinus').disabled=previewIndex!==null||!Number.isSafeInteger(n)||n<=0||n>999;
 $('quickPlus').disabled=previewIndex!==null||!Number.isSafeInteger(n)||n<0||n>=999;
}
function quickAdjust(delta){
 const el=$(quickField()),n=number(el.id);
 if(previewIndex!==null||!Number.isSafeInteger(n)||n<0||n>999||n+delta<0||n+delta>999)return;
 el.value=String(n+delta);el.dispatchEvent(new Event('input',{bubbles:true}));
 $('quickContentStatus').textContent='Updated '+$('quickCountLabel').textContent+'. Review the preliminary fill result.';
}
function chooseQuick(kind,gauge){
 if(!Object.prototype.hasOwnProperty.call(quickKinds,kind))return;
 $('quickKind').value=kind;if(gauge&&gauges.some(([g])=>g===gauge))$('quickGauge').value=gauge;
 $('quickContentStatus').textContent='Selected '+(kind==='wire'||kind==='pairs'?'#'+$('quickGauge').value+' ':'')+quickKinds[kind]+'. Use − / + to change count.';
 if(last)update();else draw();
}
$('quickKind').onchange=()=>chooseQuick($('quickKind').value);
$('quickGauge').onchange=()=>chooseQuick($('quickKind').value,$('quickGauge').value);
$('quickMinus').onclick=()=>quickAdjust(-1);$('quickPlus').onclick=()=>quickAdjust(1);
$('changeBox').onclick=()=>{setBoxPage('inputs');model.focus();};
// Tapping any drawn wire, cap, device, stud or hickey picks it for the − and + buttons.
let dragged=false;
$('view').addEventListener('click',event=>{
 if(dragged||previewIndex!==null||!last)return;
 const hit=event.target.closest('[data-kind]');
 if(hit)chooseQuick(hit.dataset.kind,hit.dataset.gauge);
});
$('view').addEventListener('pointerdown',event=>{
 dragged=false;if(mode!=='three')return;const from=event.clientX,start=number('rotation');
 const move=e=>{if(Math.abs(e.clientX-from)>5)dragged=true;if(dragged){$('rotation').value=String(Math.max(-75,Math.min(75,start+(e.clientX-from)*.5)));draw();}};
 const stop=()=>{for(const [name,f] of [['pointermove',move],['pointerup',stop],['pointercancel',stop]])window.removeEventListener(name,f);};
 for(const [name,f] of [['pointermove',move],['pointerup',stop],['pointercancel',stop]])window.addEventListener(name,f);
});
function selectBox(){if(!$('boxAssistantReview').hidden)$('boxAssistantConfirmed').checked=false;previewIndex=null;$('showContents').checked=true;const b=current();if(b){$('vol').value=(b[6]*k).toFixed(3);$('family').value=b[0];}$('t23').value='';update();}
function update(){try{if(!$('boxAssistantReview').hidden&&!$('boxAssistantConfirmed').checked)throw Error('Review all imported and other box inputs, then confirm before calculating.');const rows=gauges.map(([g])=>({g,n:number('n'+g),pairs:number('p'+g),ml:number('a'+g)}));const deep=$('deep').value.trim()?$('deep').value.split(',').map(x=>x.trim()?Number(x):NaN):[];const input={rows,studs:number('studs'),hickeys:number('hickeys'),devices:number('devices'),deep,volume:number('vol'),extension:number('ext'),table23:$('t23').value.trim()||$('t23').validity?.badInput?number('t23'):null};if(deep.length>input.devices)throw Error('Include each deep device in strap count.');if(rows.some(x=>x.pairs&&x.ml>Math.max(...rows.filter(z=>z.n).map(z=>z.ml))))throw Error('Connector pair gauge cannot exceed largest entered wire; include relevant conductor or review.');const r=calculate(input);last={input,r};$('summary').removeAttribute('data-no-answer');let status=r.remaining<0?'Volume estimate exceeded':r.tablePass===false?'Table 23 count exceeded':r.tablePass===true?'Entered Table 23 count fits (unverified)':r.remaining<0?'Volume exceeded':'Preliminary volume estimate fits';$('summary').textContent='';const strong=document.createElement('strong');strong.textContent=status;$('summary').append(strong,document.createElement('br'),document.createTextNode(fmt(r.required)+' / '+fmt(r.available)+' mL · '+fmt(Math.abs(r.remaining))+' mL '+(r.remaining<0?'over':'remaining')+(r.same&&r.tablePass===null?' · check Table 23':'')));describe(input,r);$('boxPlainExplanation').textContent=r.remaining<0?'The entered allowances use more volume than the marked capacity. Review inputs or select a suitable larger enclosure.':r.tablePass===false?'The entered standard-box count limit is exceeded, even if the volume estimate fits. Recheck the applicable table.':'The entered allowances fit the estimated volume. This does not establish code compliance or physical fit. Verify the actual box, allowances and applicable Table 23.';$('math').textContent=['Insulated conductors: '+fmt(r.wire),'Connector pairs: '+fmt(r.splice),'Fixture studs / hickeys: '+fmt(r.fixture),'Device straps: '+fmt(r.straps),'Deep device deduction: '+fmt(r.deepMl),'Total required: '+fmt(r.required),'Available: '+fmt(r.available),r.same?'Single gauge equivalents: '+r.equivalent:'Mixed/volume method'].join('\n');const candidates=catalog.filter(b=>($('family').value==='any'||b[0]===$('family').value)&&b[6]*k>=r.required).sort((a,b)=>a[6]-b[6]);$('suggest').replaceChildren();for(const b of candidates.slice(0,4)){let a=document.createElement('a');a.href='https://el-sales.ca.abb.com/retail/?part='+encodeURIComponent(b[1]);a.target='_blank';a.rel='noopener';a.textContent=b[2]+' · '+b[1]+' · '+b[6]+' in³ / '+fmt(b[6]*k)+' mL';$('suggest').append(a)}if(!candidates.length)$('suggest').textContent='No matching catalog box. Choose a larger marked enclosure or compatible marked extension.';draw();}catch(e){last=null;$('summary').setAttribute('data-no-answer','');$('summary').textContent=e.message;$('summary').className='';$('contentsList').replaceChildren();$('boxPlainExplanation').textContent='No valid screening result. Complete and review the inputs.';$('math').textContent='';$('suggest').textContent='';draw();}}
function renderCatalog(){const matches=searchBoxes(catalog,$('catalogSearch').value);$('catalogCount').textContent=matches.length+' matching models · preview before selecting';$('catalogResults').replaceChildren();for(const {box:b,index} of matches){const row=document.createElement('div');row.className='catalog-result';const btn=document.createElement('button');btn.type='button';btn.textContent=b[2]+' · '+b[1];const detail=document.createElement('small');detail.textContent=b[6]+' in³ · '+fmt(b[6]*k)+' mL';btn.append(detail);btn.onclick=()=>{previewIndex=index;$('showContents').checked=false;setBoxPage('preview');draw();$('previewInfo').scrollIntoView({block:'nearest',behavior:'smooth'});};const link=document.createElement('a');link.href='https://el-sales.ca.abb.com/retail/?part='+encodeURIComponent(b[1]);link.textContent='ABB ↗';link.target='_blank';link.rel='noopener';row.append(btn,link);$('catalogResults').append(row);}if(!matches.length)$('catalogResults').textContent='No local match. Try a shorter part number or common box name. Not a live manufacturer search.';}
$('catalogSearch').addEventListener('input',renderCatalog);$('usePreview').onclick=()=>{if(previewIndex!==null){model.value=String(previewIndex);selectBox();setBoxPage('inputs');}};$('showContents').onchange=draw;
function draw(){
 quickRefresh();const selected=previewIndex===null?current():catalog[previewIndex],box=selected||['square','','',4,4,2.125],contents=last&&previewIndex===null&&$('showContents').checked;
 $('previewInfo').textContent=selected?selected[2]+' · '+selected[1]+' · '+selected[6]+' in³':'Your own box volume, drawn as a 4 in square box';
 $('usePreview').hidden=previewIndex===null;$('showContents').disabled=previewIndex!==null;
 const picture=window.EWBBoxPicture.render({box,view:mode,turn:number('rotation'),input:contents?last.input:null,pick:{kind:$('quickKind').value,gauge:$('quickGauge').value},over:Boolean(contents)&&last.r.remaining<0});
 $('view').innerHTML=picture.svg;$('boxPictureNote').textContent=picture.note||(previewIndex!==null?'Empty box from the catalogue':last?'':'Fix the entry above to see the contents.');
}
function setMode(v){mode=v;for(const [id,m] of [['two','front'],['side','side'],['three','three']])$(id).setAttribute('aria-pressed',String(v===m));$('rotLabel').hidden=v!=='three';draw();}$('two').onclick=()=>setMode('front');$('side').onclick=()=>setMode('side');$('three').onclick=()=>setMode('three');model.onchange=selectBox;document.querySelectorAll('input,select').forEach(el=>{if(el!==model&&!['catalogSearch','showContents','quickKind','quickGauge'].includes(el.id))el.addEventListener('input',()=>{if(el.id==='rotation')draw();else{if(el.id!=='boxAssistantConfirmed'&&!$('boxAssistantReview').hidden)$('boxAssistantConfirmed').checked=false;if(el.id==='vol')model.value='custom';if(['vol','ext','deep'].includes(el.id)||el.id.startsWith('n')||el.id.startsWith('a'))$('t23').value='';update();}})});renderCatalog();selectBox();setBoxPage('preview');window.EWBApplyBoxAssistantDraft=d=>{const rows=window.EWBAssistantWireGroups?.box(d);if(!rows)return false;for(const [g] of gauges){$('n'+g).value=String(rows.find(r=>String(r.awg)===g)?.count||0);$('p'+g).value='0';}for(const id of ['studs','hickeys','devices','ext'])$(id).value='0';$('deep').value='';$('t23').value='';$('vol').value='';model.value='custom';$('boxAssistantReview').hidden=false;$('boxAssistantConfirmed').checked=false;setBoxPage('inputs');selectBox();return true;};
})();
