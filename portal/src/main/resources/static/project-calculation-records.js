/* Save exact worksheet snapshots to private account projects. No formula changes. */
(function(root){
'use strict';
const allowed=new Set(['/calculators.html','/guided-calculators.html','/advanced-calculations.html','/power-design.html','/bend-calcs.html','/pull-box-calcs.html','/burial-depth.html','/strut-rack-builder.html','/existing-service-capacity.html','/panel-load-balancing.html']);
function snapshot(raw,data,request,fields,meta){
 if(!meta||!allowed.has(meta.page)||!fields||!Object.keys(fields).length||typeof raw!=='string'||!raw.trim()||/^(?:Calculating|Calculation failed|Check inputs|Invalid |Enter the question facts|Run the worksheet|Error:)/i.test(raw.trim()))throw Error('Run the worksheet before saving.');
 return JSON.parse(JSON.stringify({kind:'projectCalculation',schemaVersion:1,page:meta.page,route:meta.route,title:meta.title,calculatedAt:meta.calculatedAt,buildCommit:meta.buildCommit||null,codeEditionReported:data?.edition??null,inputs:fields,request:request??null,reportedResults:data??null,rawResult:raw,mathEvidence:data?'Reported structured result and original worksheet text; intermediate math only where supplied by the calculator.':'Original worksheet output; intermediate math only where supplied by the calculator.',codeComplianceVerified:false}));
}
function sameInputs(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function record(s,project,user,id,notes){
 if(!s||!project||!project.id||!user||!id)throw Error('Select an existing account project.');
 const out={...s,id,projectId:project.id,projectName:project.name,createdBy:user,savedAt:new Date().toISOString(),notes:String(notes||'').trim()};
 if(JSON.stringify(out).length>63000)throw Error('Record is too large to save without truncation. Export the original worksheet separately.');
 return out;
}
if(typeof module==='object'&&module.exports){module.exports={snapshot,sameInputs,record};return}
const $=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
async function json(url,options){const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options}).catch(()=>{throw Error('Connect to the internet and sign in to use account projects.')});if(!r.ok)throw Error(r.status===401||r.status===403?'Sign in to your account.':'Request failed (HTTP '+r.status+').');return r.json()}
async function account(){const p=await json('/api/profile');if(!p.username)throw Error('Sign in to your account.');return p.username}
async function projects(){return (await json('/api/sync/projects')).filter(r=>!r.deleted&&r.data&&typeof r.data.name==='string').map(r=>({id:r.id,name:r.data.name}));}
const uid=()=> 'calc-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
let buildCommit=null;
json('/api/public/build-info').then(b=>{if(/^[a-f0-9]{40}$/.test(b.commit))buildCommit=b.commit}).catch(()=>{});
function capture(raw){
 const area=raw.closest('.workspace')||raw.closest('.card')||raw.closest('.module,.pane');
 const fields={};if(!area)return fields;
 for(const input of area.querySelectorAll('input,select,textarea')){
  if(input.disabled||!input.id||input.closest('.ewb-result-panel')||/password|file|hidden|email/i.test(input.type)||/password|secret|token|email/i.test(input.id))continue;
  const label=input.labels?.[0]||input.closest('label')||input.closest('.field')?.querySelector('label');
  fields[input.id]={label:(label?.textContent||input.id).trim(),type:input.type,value:input.type==='checkbox'||input.type==='radio'?input.checked:input.value};
 }
 return fields;
}
// Packaged pages with no route to the account service cannot save to an account project.
// The iPhone app opens pages from files, where the address starts with the folder they are in.
const pageName='/'+location.pathname.split('/').pop();
const detached=location.protocol==='file:'||/(^|\.)appassets\.androidplatform\.net$/.test(location.hostname);
/** The phone editions have no account projects, so the same exact snapshot is kept in the list the Calculation Report reads. */
const DEVICE_KEY='ewb.records.v1.calculationRecords';
/** When the app passes sync requests on, calculations join the saved designs, which the account accepts without a project. Written the way worksheet-keep.js writes them. */
const REPORTS='ewb.records.v1.designReports',inApp=detached&&!!(root.EWBAccount||root.EWBAccountSend),here=(document.currentScript?.src||'').replace(/[^/]*$/,'');
const asReport=r=>({_syncId:r._syncId||r.id,id:r.id,saved:r.savedAt,tool:'project-calculation',page:r.page,title:r.title||'Calculation',result:r.rawResult,inputs:JSON.stringify(r.inputs||{}),...(r.projectName?{project:r.projectName}:{}),...(r.notes?{notes:r.notes}:{}),codeComplianceVerified:false});
function reports(){const t=localStorage.getItem(REPORTS),v=t?JSON.parse(t):[];if(!Array.isArray(v))throw Error('Saved work could not be read. It was not changed.');return v}
let syncing=null;
function toAccount(){if(!inApp)return;syncing||=new Promise((ok,no)=>{if(root.EWAccountSync)return ok();const s=document.createElement('script');s.src=here+'account-sync.js';s.onload=ok;s.onerror=()=>{syncing=null;no()};document.head.append(s)});syncing.then(()=>{root.EWAccountSync.register('designReports',REPORTS);root.EWAccountSync.run()}).catch(()=>{/* it is still on the phone */})}
/** Calculations kept before the app could sync move over once. Ids stay the same, so repeating this adds nothing. */
function moveOlder(){if(!inApp)return;try{const old=JSON.parse(localStorage.getItem(DEVICE_KEY)||'[]');if(!Array.isArray(old)||!old.length)return;const now=reports(),have=new Set(now.map(x=>x._syncId));localStorage.setItem(REPORTS,JSON.stringify(now.concat(old.map(asReport).filter(x=>!have.has(x._syncId)))));localStorage.removeItem(DEVICE_KEY)}catch(e){/* they stay where they are */}}
moveOlder();
const kept=()=>inApp?reports().filter(x=>x.tool==='project-calculation').map(x=>({...x,savedAt:x.saved,rawResult:x.result,projectName:x.project})):deviceList();
function keepOne(item){if(!inApp){localStorage.setItem(DEVICE_KEY,JSON.stringify(deviceList().concat(item)));return}const out=asReport(item);if(JSON.stringify(out).length>60000)throw Error('This calculation is too large to keep in your account. Print it instead.');localStorage.setItem(REPORTS,JSON.stringify(reports().concat(out)));toAccount()}
function dropOne(id){if(!inApp){localStorage.setItem(DEVICE_KEY,JSON.stringify(deviceList().filter(x=>x.id!==id)));return}localStorage.setItem(REPORTS,JSON.stringify(reports().filter(x=>x.id!==id)));toAccount()}
function deviceList(){const t=localStorage.getItem(DEVICE_KEY),v=t?JSON.parse(t):[];if(!Array.isArray(v))throw Error('Saved calculations could not be read. They were not changed.');return v}
function keepOnDevice(host,raw,shot,fields,readFields){
 const wrap=$('div','ewb-project-save'),open=$('button','ewb-project-open','Save this calculation'),panel=$('div','ewb-project-form'),status=$('p','ewb-project-status','');
 const job=$('input'),notes=$('textarea'),save=$('button','','Save on this device'),saved=$('div'),link=$('a','','Open the calculation report');
 open.type=save.type='button';panel.hidden=true;status.setAttribute('role','status');link.href='/calculation-report.html';
 job.type='text';job.maxLength=120;job.placeholder='Job or project (optional)';job.setAttribute('aria-label','Job or project');
 notes.maxLength=2000;notes.placeholder='Equipment tag, circuit, location or assumptions (optional)';notes.setAttribute('aria-label','Calculation notes');
 panel.append(job,notes,save,saved,link);wrap.append(open,panel,status);host.append(wrap);
 let stale=false;
 const valid=()=>!stale&&raw.isConnected&&raw.textContent===shot.rawResult&&sameInputs(fields,readFields());
 function invalidate(){stale=true;save.disabled=true;status.textContent='Inputs changed. Recalculate before saving a new record.'}
 function draw(){
  let rows;try{rows=kept().filter(r=>r.page===shot.page).reverse()}catch(e){status.textContent=e.message;return}
  saved.replaceChildren(...rows.slice(0,20).map(r=>{const d=$('details'),s=$('summary','',String(r.savedAt||'').slice(0,10)+' '+(r.title||'Calculation')+(r.projectName?', '+r.projectName:'')),t=$('pre','',r.rawResult||''),drop=$('button','','Delete');
   t.style.whiteSpace='pre-wrap';drop.type='button';drop.setAttribute('aria-label','Delete '+s.textContent);
   drop.addEventListener('click',()=>{if(!confirm('Delete this saved calculation?'))return;try{dropOne(r.id);status.textContent='Deleted.';draw()}catch(e){status.textContent=e.message}});
   d.append(s,t,drop);return d}));
 }
 open.addEventListener('click',()=>{panel.hidden=!panel.hidden;if(!panel.hidden){draw();toAccount();if(!valid())invalidate()}});
 save.addEventListener('click',()=>{
  if(!valid()){invalidate();return}
  try{
   const id=uid(),item={...shot,id,_syncId:id,savedAt:new Date().toISOString(),notes:notes.value.trim()};if(job.value.trim())item.projectName=job.value.trim();
   keepOne(item);
   save.disabled=true;status.textContent='Saved on this device. It can go in the calculation report.'+(inApp?' It goes to your account when you are online.':'');draw();
  }catch(e){status.textContent=(e.name==='QuotaExceededError'?'This device is out of storage. Delete old records, then try again.':e.message)+' Not saved.'}
 });
 if(!valid())invalidate();
 return {invalidate};
}
function attach(host,raw,data,request,startFields,source){
 const readFields=source?.capture||(()=>capture(raw));
 const fields=startFields||readFields(),area=raw.closest('.workspace')||raw.closest('.module,.pane,.card');
 let savedSnapshot;
 try{savedSnapshot=snapshot(raw.textContent,data,request,fields,{page:pageName,route:pageName+location.search+location.hash,title:source?.title||area?.querySelector('h2,h3')?.textContent||document.title,calculatedAt:new Date().toISOString(),buildCommit})}catch(e){return null}
 if(detached)return keepOnDevice(host,raw,savedSnapshot,fields,readFields);
 const wrap=$('div','ewb-project-save'),button=$('button','ewb-project-open','Save calculation to project'),status=$('p','ewb-project-status',''),panel=$('div','ewb-project-form');
 button.type='button';panel.hidden=true;status.setAttribute('role','status');
 const select=$('select');select.setAttribute('aria-label','Select project');
 const notes=$('textarea');notes.placeholder='Equipment tag, circuit, location, assumptions or inspector notes (optional)';notes.maxLength=2000;notes.setAttribute('aria-label','Calculation notes');
 const save=$('button','','Save exact calculation');save.type='button';save.disabled=true;
 const link=$('a','','Create or view projects');link.href='/project-calculations.html';
 panel.append(select,notes,save,link);wrap.append(button,panel,status);host.append(wrap);
 let user=null,list=[],stale=false,busy=false,pending=null;
 function valid(){return !stale&&raw.isConnected&&raw.textContent===savedSnapshot.rawResult&&sameInputs(fields,readFields())}
 function invalidate(){stale=true;button.disabled=true;save.disabled=true;status.textContent='Inputs changed. Recalculate before saving a new record.'}
 button.addEventListener('click',async()=>{
  if(!valid()){invalidate();return}
  panel.hidden=!panel.hidden;if(panel.hidden)return;
  save.disabled=true;status.textContent='Loading account projects…';
  try{
   user=await account();list=await projects();
   select.replaceChildren(new Option('Select project',''),...list.map(p=>new Option(p.name,p.id)));
   let last=null;try{last=localStorage.getItem('ewb.calculationProject.'+encodeURIComponent(user))}catch(_){}if(list.some(p=>p.id===last))select.value=last;
   status.textContent=list.length?'Choose the project to retain this exact result.':'Create a project first using the link above.';
   save.disabled=!select.value||!valid();
  }catch(e){status.textContent=e.message}
 });
 select.addEventListener('change',()=>{save.disabled=!select.value||busy||!valid()});
 save.addEventListener('click',async()=>{
  if(busy||!valid()){if(!valid())invalidate();return}
  const project=list.find(p=>p.id===select.value);if(!project)return;
  busy=true;save.disabled=true;
  try{
   if(await account()!==user)throw Error('Account changed. Reopen this worksheet before saving.');
   if(!valid())throw Error('Inputs changed before saving. Recalculate.');
   const key=project.id+'|'+notes.value;
   if(!pending||pending.key!==key)pending={key,value:record(savedSnapshot,project,user,uid(),notes.value)};
   const item=pending.value;
   const response=await json('/api/sync/calculationRecords/batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({records:[{id:item.id,revision:0,data:item,deleted:false}]})});
   const accepted=response.accepted?.some(r=>r.id===item.id);
   const identical=response.conflicts?.some(r=>r.id===item.id&&!r.deleted&&JSON.stringify(r.data)===JSON.stringify(item));
   if(!accepted&&!identical)throw Error('The server did not confirm this record. Retry without closing the worksheet.');
   try{localStorage.setItem('ewb.calculationProject.'+encodeURIComponent(user),project.id)}catch(_){}
   status.textContent='Saved to '+project.name+' · '+item.id;
   panel.hidden=true;button.disabled=true;pending=null;
  }catch(e){status.textContent=e.message+' Not confirmed saved.';save.disabled=!valid()}
  finally{busy=false}
 });
 if(!valid())invalidate();
 return {invalidate};
}
// Field layout tools generate a complete report from their current engine state.
function prepareField(host,read,capture){
 host.replaceChildren();
 try{
  const value=read();
  const raw=$('pre','','');raw.hidden=true;raw.textContent=value.raw;
  const actionHost=$('div');host.append(raw,actionHost);
  const action=attach(actionHost,raw,value.evidence,null,value.fields,{title:value.title,capture:()=>{try{return capture?capture():read().fields}catch(_){return {}}}});
  if(!action)throw Error('No valid layout to save.');
  actionHost.querySelector('.ewb-project-open').click();
 }catch(error){host.replaceChildren($('p','ewb-project-status',error.message))}
}
root.EWBProjectCalculations={attach,capture,account,projects,json,prepareField};
})(typeof window==='undefined'?globalThis:window);
