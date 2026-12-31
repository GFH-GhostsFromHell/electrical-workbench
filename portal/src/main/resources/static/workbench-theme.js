/* Electrical Workbench appearance: local preference only, no account data. */
(function(w) {
 'use strict';
 const KEY='ewb.theme.v1', TOUCH='ewb.touchTargets.v1';
 function readTouch(){try{return (w.localStorage.getItem(TOUCH)??w.localStorage.getItem('ew.fieldSuite.large.v1'))==='1';}catch(e){return false;}}
 function applyTouch(){w.document.documentElement.classList.toggle('ewb-large-targets',readTouch());const box=w.document.getElementById('ewb-large-targets');if(box)box.checked=readTouch();}
 function setTouch(on){try{w.localStorage.setItem(TOUCH,on?'1':'0');}catch(e){}applyTouch();}
 const choices=[
  ['system','Follow device','Use system light/dark','#e8f1fa','#13283a'],
  ['daylight','Daylight','Bright, cool and readable','#ffffff','#14557b'],
  ['midnight','Midnight','Low-glare dark','#15283b','#86c8e4'],
  ['workshop','Warm Workshop','Soft paper and earth tones','#fffaf2','#74411e'],
  ['contrast','High Contrast','Maximum text separation','#050505','#ffe15c']
 ];
 const ids=choices.map(x=>x[0]);
 function read(){try{const x=w.localStorage.getItem(KEY);return ids.includes(x)?x:'daylight';}catch(e){return 'daylight';}}
 let selection=read();
 const dark=()=>Boolean(w.matchMedia&&w.matchMedia('(prefers-color-scheme: dark)').matches);
 const resolved=()=>selection==='system'?(dark()?'midnight':'daylight'):selection;
 function apply(){
  const html=w.document.documentElement;
  html.dataset.ewbTheme=resolved();html.dataset.ewbPreference=selection;
  html.style.colorScheme=['midnight','contrast'].includes(resolved())?'dark':'light';
  w.document.querySelectorAll('input[name="ewb-appearance"]').forEach(r=>r.checked=r.value===selection);
  const current=w.document.getElementById('ewb-theme-current');
  if(current)current.textContent=choices.find(x=>x[0]===selection)[1];
 }
 function set(value){
  if(!ids.includes(value))return false;
  selection=value;try{w.localStorage.setItem(KEY,value);}catch(e){}
  apply();w.dispatchEvent(new CustomEvent('ewb-theme-change',{detail:{preference:selection,theme:resolved()}}));return true;
 }
 w.EWBTheme={get:()=>selection,current:resolved,set,bar,options:choices.map(x=>({id:x[0],name:x[1]}))};
 apply();applyTouch(); // apply before the rest of the page paints
 /* Pages without their own header get the same bar as the rest. The apps draw their own, and the sign-in card stands alone. */
 function bar(){
  const d=w.document,old=d.getElementById('ewb-top-row');if(old)return old;
  if(w.self!==w.top||d.querySelector('.shell,.wrap > .top,.ol-top')||d.documentElement.dataset.app||w.EWBPages||/ElectricalWorkbenchApp/.test(w.navigator?.userAgent||''))return null;
  const row=d.createElement('div'),home=d.createElement('a');row.id='ewb-top-row';row.className='ewb-bar no-print';home.className='ewb-bar-home';home.href='/start.html';
  // Drawn here, not loaded: the phone apps pack these pages without the website's picture files. Same shapes as favicon.svg.
  home.innerHTML='<svg class="ewb-mark" viewBox="0 0 512 512" width="32" height="32" aria-hidden="true"><rect width="512" height="512" rx="100" fill="#06254B"/><path fill="#FFFFFF" d="M110 143H261L235 192H151L139 219H212L188 265H117L105 296H178L159 343H33Z"/><path fill="#FFAA00" d="M322 143H369L378 246L427 143H477L397 343H344L329 247L292 343H230L275 246Z"/><path fill="#15CDEB" d="M275 139L208 263H256L185 404L286 246H275Z"/></svg>Electrical Workbench';
  row.append(home);d.body.prepend(row);return row;
 }
 function mount(){
  if(w.document.getElementById('ewb-theme-button'))return;
  const container=w.document.querySelector('.top-actions')||w.document.querySelector('header nav')||w.document.querySelector('header .toplinks')||bar();
  const host=w.document.createElement('div');host.id='ewb-theme-host';
  if(!container)host.className='ewb-theme-floating';
  const button=w.document.createElement('button');
  button.id='ewb-theme-button';button.type='button';button.innerHTML='<svg class="ewb-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px"><path d="M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18V21M12 8l5.5-3M12 12.5l8.8-2.5M12 17l8-1.5"/></svg><span class="ewb-theme-word">Theme</span>';
  button.setAttribute('aria-controls','ewb-theme-panel');button.setAttribute('aria-expanded','false');
  const panel=w.document.createElement('section');
  panel.id='ewb-theme-panel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Appearance settings');
  const title=w.document.createElement('h2');title.textContent='Appearance';
  const message=w.document.createElement('p');message.textContent='Choose a theme. It stays saved on this device across the workbench.';
  const status=w.document.createElement('p');status.textContent='Selected: ';
  const current=w.document.createElement('strong');current.id='ewb-theme-current';status.append(current);
  const group=w.document.createElement('fieldset');
  const legend=w.document.createElement('legend');legend.textContent='Colour theme';group.append(legend);
  choices.forEach(item=>{
   const label=w.document.createElement('label');label.className='ewb-theme-option';
   const input=w.document.createElement('input');input.type='radio';input.name='ewb-appearance';input.value=item[0];
   input.addEventListener('change',()=>{if(input.checked)set(item[0]);});
   const swatches=w.document.createElement('span');swatches.className='ewb-theme-swatches';swatches.setAttribute('aria-hidden','true');
   [item[3],item[4]].forEach(color=>{const mark=w.document.createElement('i');mark.style.background=color;swatches.append(mark);});
   const words=w.document.createElement('span');
   const strong=w.document.createElement('strong');strong.textContent=item[1];
   const small=w.document.createElement('small');small.textContent=item[2];
   words.append(strong,small);label.append(input,swatches,words);group.append(label);
  });
  const done=w.document.createElement('button');done.id='ewb-theme-done';done.type='button';done.textContent='Done';
  function close(){panel.hidden=true;button.setAttribute('aria-expanded','false');button.focus();}
  done.addEventListener('click',close);
  button.addEventListener('click',()=>{
   panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));
   if(!panel.hidden)panel.querySelector('input:checked')?.focus();
  });
  w.document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close();});
  w.document.addEventListener('click',e=>{if(!panel.hidden&&!host.contains(e.target))close();});
  const touchLabel=w.document.createElement('label');touchLabel.className='ewb-theme-option';
  const touch=w.document.createElement('input');touch.id='ewb-large-targets';touch.type='checkbox';touch.checked=readTouch();touch.addEventListener('change',()=>setTouch(touch.checked));
  const touchText=w.document.createElement('span');touchText.textContent='Large touch targets (field / gloves)';touchLabel.append(touch,touchText);
  panel.append(title,message,status,group,touchLabel,done);host.append(button,panel);
  (container||w.document.body).append(host);apply();
 }
 if(w.document.readyState==='loading')w.document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
 if(w.matchMedia){
  const query=w.matchMedia('(prefers-color-scheme: dark)');
  if(query.addEventListener)query.addEventListener('change',()=>{if(selection==='system')apply();});
  else if(query.addListener)query.addListener(()=>{if(selection==='system')apply();});
 }
 // The website's menu (workbench-sidebar.js decides where it shows). Its room is kept while the file loads, so the page does not jump.
 if(w.self===w.top&&!w.EWBPages&&!w.document.documentElement.dataset.app&&!w.chrome?.webview&&/^https?:$/.test(w.location.protocol)&&!/\.androidplatform\.net$/.test(w.location.hostname)&&!/ElectricalWorkbenchApp|; wv\)|AppleWebKit(?!.*Safari\/)/.test(w.navigator?.userAgent||'')&&!['/','/index.html','/account.html'].includes(w.location.pathname)){
  const html=w.document.documentElement;let known=null,size=null;try{known=w.sessionStorage.getItem('ewb.sidebar.who.v1');size=w.localStorage.getItem('ewb.sidebar.v1');}catch(e){}
  if(known){html.classList.add('ewb-side');html.style.setProperty('--ewb-side',size==='small'||(size!=='full'&&w.innerWidth<1280)?'64px':'248px');}
  const menu=w.document.createElement('script');menu.src='/workbench-sidebar.js';w.document.head.append(menu);
 }
 // The public website only. usage.js asks before anything is counted; the apps have their own setting.
 if(w.location.hostname==='electricalworkbench.ca'&&w.self===w.top&&!w.EWBPages&&!/; wv\)/.test(w.navigator.userAgent)){const s=w.document.createElement('script');s.src='/usage.js';s.async=true;w.document.head.append(s);}
 // A closed section marked data-print-open holds entries that belong on the printout.
 let opened=[];
 w.addEventListener('beforeprint',()=>{const shut=[...w.document.querySelectorAll('details[data-print-open]:not([open])')];shut.forEach(e=>{e.open=true;});opened.push(...shut);});
 w.addEventListener('afterprint',()=>{opened.forEach(e=>{e.open=false;});opened=[];});
 w.addEventListener('storage',e=>{if(e.key===KEY){selection=read();apply();}else if(e.key===TOUCH)applyTouch();});
})(window);
