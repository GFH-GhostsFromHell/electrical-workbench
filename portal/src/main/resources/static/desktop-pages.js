/* Local-first records for the desktop pages. Buckets and field names match the JavaFX workspace,
   and existing account-sync.js handles the signed-in account. Works offline without an account. */
(function(w){'use strict';
const KEY='ewb.records.v1.',d=w.document;
// Projects are shared with the existing field-suite worksheets, which already own this key.
const keyOf=b=>b==='projects'?'ew.fieldSuite.projects.v1':KEY+b;
const id=x=>d.getElementById(x);
const uuid=()=>'w'+(w.crypto&&w.crypto.randomUUID?w.crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9-]/g,'');
function raw(b){const t=w.localStorage.getItem(keyOf(b));if(!t)return [];const v=JSON.parse(t);if(!Array.isArray(v))throw Error('Saved '+b+' records are not readable. They were not changed.');return v;}
function list(b){try{return raw(b)}catch(e){return []}}
// Fails loudly on a corrupt or full store; never replaces unreadable data.
function write(b,rows){w.localStorage.setItem(keyOf(b),JSON.stringify(rows));if(w.EWAccountSync)w.EWAccountSync.run();}
function add(b,rec){const rows=raw(b);rows.push({...rec,_syncId:uuid()});write(b,rows);}
function update(b,sid,patch){write(b,raw(b).map(r=>(r._syncId||r.id)===sid?{...r,...patch}:r));}
function remove(b,sid){write(b,raw(b).filter(r=>(r._syncId||r.id)!==sid));}
let listening=false;
function sync(buckets,refresh){if(!w.EWAccountSync)return;const s=id('sync');if(!listening){listening=true;w.EWAccountSync.onStatus(m=>{if(s)s.textContent=!(w.chrome&&w.chrome.webview)?m:m.replace('Offline changes kept on this device. Sign in to sync','Saved on this PC. Sign in from Online workspace to sync.');});}buckets.forEach(b=>w.EWAccountSync.register(b,keyOf(b),refresh));}
// The same rules as parseEntry in calculation-results.js: "1,500" is 1500 and anything unclear is null. Tested against number-entry-cases.txt.
function number(t){t=String(t??'').trim().replace(/[\u00a0\u202f]/g,' ').replace(/^\u2212/,'-');if(/^[+-]?[1-9]\d{0,2}(?:([ ,])\d{3})(?:\1\d{3})*(?:\.\d+)?$/.test(t))t=t.replace(/[ ,]/g,'');else if(/^[+-]?0?,\d+$/.test(t))t=t.replace(',','.');if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t))return null;const v=Number(t);return Number.isFinite(v)?v:null}
// The field then shows the number that was used, so the picture, saved copy and printout match it.
function entry(field){const t=String(field.value).trim(),v=number(t);if(v!==null&&Number(t)!==v)field.value=String(v);return v}
function num(el,name,min){const t=String(id(el).value).trim();if(!t)throw Error('Enter '+name+'.');const v=entry(id(el));if(v===null)throw Error('Check '+name+': enter one number only, without units or letters.');if(min!==undefined&&v<min)throw Error(name[0].toUpperCase()+name.slice(1)+' must be '+min+' or more.');return v;}
function pos(el,name){const v=num(el,name);if(v<=0)throw Error(name[0].toUpperCase()+name.slice(1)+' must be greater than zero.');return v;}
const pad=n=>String(n).padStart(2,'0');
const iso=x=>x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate());
const today=()=>iso(new Date());
// Local time, like JavaFX records. toISOString() would show tomorrow's date in the evening.
const stamp=()=>{const x=new Date();return iso(x)+'T'+pad(x.getHours())+':'+pad(x.getMinutes())+':'+pad(x.getSeconds())};
function date(s){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');if(!m)return null;const x=new Date(+m[1],m[2]-1,+m[3]);return iso(x)===s?x:null;}
function mustDate(el,name){const x=date(id(el).value);if(!x)throw Error('Enter '+name+'.');return x;}
function addMonths(x,n){const last=new Date(x.getFullYear(),x.getMonth()+n+1,0).getDate();return new Date(x.getFullYear(),x.getMonth()+n,Math.min(x.getDate(),last));}
function addDays(x,n){return new Date(x.getFullYear(),x.getMonth(),x.getDate()+n);}
function days(s){const x=date(s);if(!x)return null;const t=date(today());return Math.round((Date.UTC(x.getFullYear(),x.getMonth(),x.getDate())-Date.UTC(t.getFullYear(),t.getMonth(),t.getDate()))/864e5);}
function due(s){const n=days(s);return n===null?'Not set':n<0?'Overdue by '+(-n)+' day'+(n===-1?'':'s'):n===0?'Due today':n+' day'+(n===1?'':'s')+' left';}
function table(host,cols,rows,empty){host.textContent='';if(!rows.length){const p=d.createElement('p');p.className='hint';p.textContent=empty;host.append(p);return;}
 const box=d.createElement('div');box.className='scroll';box.tabIndex=0;box.setAttribute('role','region');box.setAttribute('aria-label','Table: '+cols.map(c=>c[0]).filter(Boolean).join(', '));const t=d.createElement('table'),h=t.createTHead().insertRow();cols.forEach(c=>{const x=d.createElement('th');x.scope='col';x.textContent=c[0];h.append(x)});const b=t.createTBody();
 rows.forEach(r=>{const tr=b.insertRow();cols.forEach(c=>{const v=c[1](r),td=tr.insertCell();if(v instanceof w.Node)td.append(v);else td.textContent=v==null?'':v;})});box.append(t);host.append(box);}
function button(text,fn,cls){const b=d.createElement('button');b.type='button';b.textContent=text;if(cls)b.className=cls;b.onclick=fn;return b;}
function removeButton(b,label,refresh){return r=>button('Delete',()=>{if(w.confirm('Delete this '+label+'? If you sync, it is also removed from your account.')){remove(b,r._syncId||r.id);refresh();}});}
function say(el,text,kind){const x=id(el);x.className='msg'+(kind?' '+kind:'');x.textContent=text;}
function run(btn,out,fn){id(btn).onclick=()=>{try{fn()}catch(e){say(out,e.name==='QuotaExceededError'?'Local storage is full. Export a backup, then delete old records or photos.':e.message,'bad')}};}
function save(text,name,type){const a=d.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
function csv(rows,cols){const q=v=>{let s=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};return '\ufeff'+[cols.map(q)].concat(rows.map(r=>cols.map(c=>q(typeof r[c]==='object'&&r[c]?JSON.stringify(r[c]):r[c])))).map(r=>r.join(',')).join('\r\n');}
function tabs(){const bs=[...d.querySelectorAll('.tabs [data-tab]')];function show(n){if(!bs.some(b=>b.dataset.tab===n))n=bs[0].dataset.tab;bs.forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===n));d.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==n);try{w.history.replaceState(null,'','#'+n)}catch(e){}}
 bs.forEach(b=>{b.type='button';b.setAttribute('role','tab');b.onclick=()=>show(b.dataset.tab)});w.addEventListener('hashchange',()=>show(w.location.hash.slice(1)));show(w.location.hash.slice(1));}
w.Desk={id,list,add,update,remove,sync,entry,num,pos,today,stamp,iso,date,mustDate,addMonths,addDays,days,due,table,button,removeButton,say,run,save,csv,tabs,KEY,keyOf};
})(window);
