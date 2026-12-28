/* Electrical Workbench account sync for browser-based field tools.
 * Local-first. Never overwrites a concurrent change without retaining a conflict backup.
 * Authenticated via the portal's same-origin secure session cookie.
 */
(function(){
'use strict';
const PREFIX='ewb.sync.v1.';
const busy=new Set(), pending=new Set();
const messageHandlers=[];
function notify(message){messageHandlers.forEach(fn=>{try{fn(message)}catch(_){}})}
function uuid(){return 'w'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_.:-]/g,'')}
function parse(key){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch(_){return []}}
function hash(value){return JSON.stringify(value)}
function bucketKey(bucket){return PREFIX+bucket}
// A worksheet packed in a phone app has no network of its own. The app passes these requests on with its sign-in, which the page never sees.
// iPhone answers with a promise. Android answers by calling EWBAccountReply.
const waiting=new Map();let asked=0;
if(window.EWBAccount)window.EWBAccountReply=(id,status,body)=>{const done=waiting.get(id);waiting.delete(id);if(done)done({status,body})};
const inApp=!!(window.EWBAccount||window.EWBAccountSend);
function throughApp(url,options){
 const body=(options&&options.body)||'';if(window.EWBAccountSend)return window.EWBAccountSend(url,body);
 return new Promise((done,fail)=>{const id=++asked;waiting.set(id,done);setTimeout(()=>{if(waiting.delete(id))fail(Error('no answer'))},90000);window.EWBAccount.send(id,url,body)});
}
const request=async(url,options)=>{if(!inApp)return fetch(url,{credentials:'same-origin',cache:'no-store',...options});const reply=await throughApp(url,options);if(!reply.status)throw Error('no connection');return new Response(reply.body,{status:reply.status})};
async function json(url,options){
 const res=await request(url,options).catch(()=>{throw Error('no connection. Your work is saved on this device')});
 if(!res.ok)throw Error(res.status===401?'Sign in to sync':res.status===403?'Account has no sync access':'Sync HTTP '+res.status);
 return res.json();
}
function backup(bucket,rows){try{
 const key='ewb.sync.conflicts.'+bucket;
 const prior=JSON.parse(localStorage.getItem(key)||'[]');
 const combined=(Array.isArray(prior)?prior:[]).concat(rows).slice(-100);
 localStorage.setItem(key,JSON.stringify(combined))
}catch(_){}}
async function syncArray(bucket,key,onApplied){
 if(busy.has(bucket)){pending.add(bucket);return}
 busy.add(bucket);
 try{
  const original=parse(key);
  const previous=(()=>{try{return JSON.parse(localStorage.getItem(bucketKey(bucket))||'{}')}catch(_){return {}}})();
  const local=original.map(row=>{
    if(!row||typeof row!=='object')return null;
    const copy={...row};
    if(!copy._syncId)copy._syncId=copy.id ? String(copy.id).replace(/[^A-Za-z0-9_.:-]/g,'_') :uuid();
    return copy;
  }).filter(Boolean);
  const duplicates=new Set();
  for(const row of local){if(duplicates.has(row._syncId))row._syncId=uuid();duplicates.add(row._syncId)}
  const remote=await json('/api/sync/'+encodeURIComponent(bucket));
  const remoteMap=new Map(remote.map(r=>[r.id,r]));
  const localMap=new Map(local.map(row=>[row._syncId,row]));
  const push=[],conflictIDs=new Set();
  for(const row of local){
    const id=row._syncId,base=previous[id],server=remoteMap.get(id),changed=!base||hash(row)!==base.data;
    if(!server){push.push({id,revision:0,data:row,deleted:false});continue}
    if(changed&&!base){
      if(hash(row)!==hash(server.data)){
        conflictIDs.add(id);
        backup(bucket,[{id,local:row,server,reason:'first-sync-difference',at:new Date().toISOString()}]);
      }
      continue;
    }
    if(changed&&base&&server.revision!==base.revision){
      conflictIDs.add(id);
      backup(bucket,[{id,local:row,server,reason:'concurrent-edit',at:new Date().toISOString()}]);continue
    }
    if(changed){push.push({id,revision:server.revision,data:row,deleted:false})}
  }
  // Explicit user deletion is identified relative to last successful mirror.
  for(const [id,base] of Object.entries(previous)){
    if(localMap.has(id)||base.deleted)continue;
    const server=remoteMap.get(id);
    if(server&&!server.deleted){
      if(server.revision===base.revision)push.push({id,revision:server.revision,data:server.data,deleted:true});
      else backup(bucket,[{id,server,reason:'deleted-while-remote-edited',at:new Date().toISOString()}])
    }
  }
  let result={accepted:[],conflicts:[]};
  if(push.length){
    for(let start=0;start<push.length;start+=200){
      const response=await json('/api/sync/'+encodeURIComponent(bucket)+'/batch',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({records:push.slice(start,start+200)})
      });
      result.accepted.push(...response.accepted);
      result.conflicts.push(...response.conflicts);
    }
  }
  if(result.conflicts.length){
    result.conflicts.forEach(x=>conflictIDs.add(x.id));
    backup(bucket,result.conflicts.map(x=>({id:x.id,server:x,local:localMap.get(x.id),reason:'revision-conflict',at:new Date().toISOString()})));
  }
  const fresh=await json('/api/sync/'+encodeURIComponent(bucket));
  const finalMap=new Map();
  const changedIds=new Set(push.map(x=>x.id));
  for(const row of local){
    const base=previous[row._syncId],server=fresh.find(x=>x.id===row._syncId);
    if(!server||conflictIDs.has(row._syncId)){finalMap.set(row._syncId,row);continue}
    if(!server.deleted&&(!base||changedIds.has(row._syncId)||!base.data||hash(row)===base.data)){
      finalMap.set(row._syncId,{...(server.data||row),_syncId:row._syncId})
    }else if(!server.deleted){
      // Keep local unsynchronized edits visible; they are in conflict backup too.
      finalMap.set(row._syncId,row)
    }
  }
  for(const record of fresh){if(record.deleted)continue;if(!finalMap.has(record.id))finalMap.set(record.id,{...record.data,_syncId:record.id})}
  // A new local save may happen while HTTP requests are in flight. Never replace
  // data that changed after this sync began; queue another sync instead.
  if(hash(parse(key))!==hash(original)){
    pending.add(bucket);
    notify('New local changes detected during sync; preserving and retrying.');
    return;
  }
  const next=Array.from(finalMap.values());
  const mirror={};for(const record of fresh){
    mirror[record.id]=conflictIDs.has(record.id)
      ? (previous[record.id]||{revision:0,deleted:false,data:''})
      :{revision:record.revision,deleted:record.deleted,data:hash({...record.data,_syncId:record.id})};
  }
  localStorage.setItem(bucketKey(bucket),JSON.stringify(mirror));
  const changed=hash(next)!==hash(original);
  if(changed){localStorage.setItem(key,JSON.stringify(next));if(onApplied)onApplied(next)}
  const note=conflictIDs.size?'Synced with '+conflictIDs.size+' conflict(s); local backups retained.':'Synced '+fresh.filter(x=>!x.deleted).length+' records.';
  notify(note);
 }catch(err){notify('Offline changes kept on this device. '+(err.message||'Sync failed'))}
 finally{busy.delete(bucket);if(pending.has(bucket)){pending.delete(bucket);setTimeout(()=>syncArray(bucket,key,onApplied),1500)}}
}
const jobs=[];
function register(bucket,key,onApplied){
 if(jobs.some(x=>x.bucket===bucket&&x.key===key))return;
 const job={bucket,key,onApplied};jobs.push(job);syncArray(bucket,key,onApplied);
}
function run(){for(const j of jobs)syncArray(j.bucket,j.key,j.onApplied)}
globalThis.EWAccountSync={inApp,list:bucket=>json('/api/sync/'+encodeURIComponent(bucket)),register,run,onStatus:fn=>messageHandlers.push(fn),conflictKey:bucket=>'ewb.sync.conflicts.'+bucket};
window.addEventListener('online',run);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)run()});
setInterval(run,60000);
})();