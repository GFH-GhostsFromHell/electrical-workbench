/* Home: search as you type, the last tools and project, favourites, and today's information.
   Everything here is the person's own or public. A part without an answer stays hidden or keeps its plain link. */
(function(){
 'use strict';
 var tools=window.EWBTaskCatalog,state=window.EWBToolState,icon=window.EWBToolIcon,$=function(id){return document.getElementById(id);};
 if(!tools||!state||!icon||!$('dashboardRecent'))return;
 var KINDS=[['installation','Installation'],['calculations','Calculations'],['utility','Powerline'],['engineering','Engineering'],['troubleshooting','Troubleshooting'],['testing','Testing'],['projects','Projects'],['safety','Safety'],['reference','Code']];
 var kindName=Object.fromEntries(KINDS),aliases=window.EWBToolAliases||{},canonical=function(id){return window.EWBCanonicalToolId(id);};
 var offered=tools.filter(function(t){return !aliases[t.id]||canonical(t.id)===t.id;});
 function el(name,cls,text){var n=document.createElement(name);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
 function words(title,note){var s=el('span');s.append(el('strong',null,title),el('small',null,note));return s;}
 function byId(id){return tools.find(function(t){return t.id===id;});}
 function open(a,id){a.addEventListener('click',function(){state.visit(id);});return a;}

 /* ---- browse ---- */
 KINDS.forEach(function(k){
  var n=offered.filter(function(t){return t.category===k[0];}).length;if(!n)return;
  var a=el('a');a.href='/start.html?category='+k[0];a.append(icon({id:'',category:k[0]}),el('b',null,k[1]),' ',el('small',null,String(n)));$('dashKinds').append(a);
 });

 /* ---- search as you type ---- */
 var input=$('toolFinderSearch'),list=$('dashResults'),status=$('dashResultsStatus'),at=-1;
 function find(text){
  var parts=text.trim().toLowerCase().split(/\s+/).filter(Boolean);if(!parts.length)return[];
  function score(t){var name=t.name.toLowerCase();return parts.every(function(p){return name.includes(p);})?0:parts.some(function(p){return name.includes(p);})?1:2;}
  return offered.filter(function(t){var all=(t.name+' '+t.description+' '+t.keywords).toLowerCase();return parts.every(function(p){return all.includes(p);});}).map(function(t){return[score(t),t];}).sort(function(a,b){return a[0]-b[0]||a[1].name.localeCompare(b[1].name);}).map(function(x){return x[1];});
 }
 function close(){list.hidden=true;at=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
 function mark(i){var rows=[].slice.call(list.children);at=i;rows.forEach(function(r,n){r.setAttribute('aria-selected',String(n===i));});if(i<0)input.removeAttribute('aria-activedescendant');else input.setAttribute('aria-activedescendant',rows[i].id);}
 function show(){
  var found=find(input.value),top=found.slice(0,6);list.replaceChildren();
  if(!input.value.trim()){status.textContent='';close();return;}
  top.forEach(function(t,i){var a=open(el('a'),t.id);a.id='dashResult'+i;a.href=t.path;a.tabIndex=-1;a.setAttribute('role','option');a.setAttribute('aria-selected','false');a.append(icon(t),words(t.name,t.description));list.append(a);});
  status.textContent=found.length?found.length+' matching tools':'No matching tools';
  if(!top.length){close();return;}
  at=-1;input.removeAttribute('aria-activedescendant');list.hidden=false;input.setAttribute('aria-expanded','true');
 }
 input.addEventListener('input',show);input.addEventListener('focus',function(){if(input.value.trim())show();});
 input.addEventListener('keydown',function(e){
  var n=list.children.length;if(list.hidden){return;}
  if(e.key==='ArrowDown'){e.preventDefault();mark((at+1)%n);}
  else if(e.key==='ArrowUp'){e.preventDefault();mark(at<=0?n-1:at-1);}
  else if(e.key==='Escape'){e.preventDefault();close();}
  else if(e.key==='Enter'&&at>=0){e.preventDefault();list.children[at].click();}
 });
 document.addEventListener('pointerdown',function(e){if(!$('dashboardTaskSearch').contains(e.target))close();});
 $('dashboardTaskSearch').addEventListener('focusout',function(e){if(e.relatedTarget&&!$('dashboardTaskSearch').contains(e.relatedTarget))close();});

 /* ---- your own work ---- */
 var project=null,grid=$('dashboardFavorites'),common=[].slice.call(grid.children);
 var STAR='M12 2.8L14.9 8.7L21.4 9.6L16.7 14.2L17.8 20.7L12 17.6L6.2 20.7L7.3 14.2L2.6 9.6L9.1 8.7Z';
 common.forEach(function(a){var t=offered.find(function(x){return x.path===a.getAttribute('href');});if(t)open(a,t.id);});
 function render(){
  var s=state.snapshot(),recent=$('dashboardRecent');recent.replaceChildren();
  s.recent.map(byId).filter(Boolean).slice(0,project?2:3).forEach(function(t){var a=open(el('a','resume'),t.id);a.href=t.path;a.append(icon(t),words(t.name,kindName[t.category]||'Tool'));recent.append(a);});
  if(project){var p=el('a','resume');p.href='/field-suite.html#projects';p.append(icon({id:'',category:'projects'}),words(project.name,project.when?'Project, saved '+project.when:'Saved project'));recent.insertBefore(p,recent.children[1]||null);}
  $('dashResume').hidden=!recent.children.length;
  /* Favourites come first in the same eight places, so Home does not grow. */
  var pinned=s.favourites.map(byId).filter(Boolean).slice(0,8),paths=pinned.map(function(t){return t.path;});
  grid.replaceChildren();
  pinned.forEach(function(t){var a=open(el('a','field-job'),t.id),i=el('span');a.href=t.path;i.setAttribute('aria-hidden','true');var d=icon(t);d.setAttribute('class','ewb-icon');i.append(d);
   var star=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');star.setAttribute('viewBox','0 0 24 24');star.setAttribute('class','pin');star.setAttribute('role','img');star.setAttribute('aria-label','Favourite');path.setAttribute('d',STAR);star.append(path);
   a.append(i,el('strong',null,t.name),star);grid.append(a);});
  common.filter(function(a){return !paths.includes(a.getAttribute('href'));}).slice(0,Math.max(0,8-pinned.length)).forEach(function(a){grid.append(a);});
 }
 function day(value){var d=new Date(value);return isNaN(d)?'':d.toLocaleDateString('en-CA',{month:'long',day:'numeric'});}
 function get(url){return fetch(url,{credentials:'same-origin',signal:AbortSignal.timeout(15000)}).then(function(r){if(!r.ok)throw Error(String(r.status));return r.json();});}
 get('/api/profile').then(function(p){
  state.init(p.username);render();window.addEventListener('ewb-tool-state-change',render);
  return get('/api/sync/projects').then(function(rows){
   var last=rows.filter(function(r){return !r.deleted&&r.data;}).sort(function(a,b){return String(b.updatedAt).localeCompare(String(a.updatedAt));})[0];
   var name=last&&String(last.data.name||last.data.title||last.data.project||'').trim();
   if(name){project={name:name.slice(0,80),when:day(last.updatedAt)};render();}
  });
 }).catch(function(){});

 /* ---- today ---- */
 $('todayTitle').textContent=new Date().toLocaleDateString('en-CA',{weekday:'long',month:'long',day:'numeric'});
 var CLOUD='M7 18.5A4.2 4.2 0 0 1 6.6 10.1A5.6 5.6 0 0 1 17.3 9.2A4.7 4.7 0 0 1 17 18.5Z',HIGH='M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5Z';
 var SKY={clear:'M12 7.5A4.5 4.5 0 1 1 12 16.5A4.5 4.5 0 1 1 12 7.5M12 2V4M12 20V22M2 12H4M20 12H22M4.9 4.9L6.3 6.3M17.7 17.7L19.1 19.1M4.9 19.1L6.3 17.7M17.7 6.3L19.1 4.9',night:'M19.5 14.5A8 8 0 0 1 9.5 4.5A8 8 0 1 0 19.5 14.5Z',cloudy:CLOUD,fog:HIGH+'M4 18H20M7 21.5H17',rain:HIGH+'M8 17.5L7 20.5M12.5 17.5L11.5 20.5M17 17.5L16 20.5',snow:HIGH+'M8 18V18.1M12 20.5V20.6M16 18V18.1M8 21.5V21.6M16 21.5V21.6'};
 get('/api/public/weather').then(function(w){
  if(!w||!SKY[w.sky]||!w.words)return;
  var row=$('todayWeather'),i=el('span'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');
  i.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',SKY[w.sky==='clear'&&w.night?'night':w.sky]);svg.append(p);i.append(svg);
  var text=el('span','today-words'),source=el('a',null,'Environment Canada'),small=el('small');source.href='https://weather.gc.ca/en/location/index.html?coords=43.65,-79.38';source.target='_blank';source.rel='noopener';
  small.append(w.place+', ',source);text.append(el('strong',null,(typeof w.celsius==='number'?String(w.celsius).replace('-','\u2212')+' \u00b0C, ':'')+w.words),small);row.replaceChildren(i,text);row.hidden=false;
 }).catch(function(){});
 get('/api/public/news/electrical').then(function(n){
  var item=n&&Array.isArray(n.items)&&n.items.find(function(x){return x&&typeof x.title==='string'&&x.title.trim();});if(!item)return;
  var text=$('todayNews').querySelector('.today-words');text.querySelector('strong').textContent=item.title.trim();text.querySelector('small').textContent=[item.type,item.dateLabel].filter(Boolean).join(', ')||'Code updates';
 }).catch(function(){});
})();
