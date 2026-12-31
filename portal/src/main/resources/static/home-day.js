/* Home shows a different job site each day, in the chosen theme's version. It changes at midnight on this device's clock,
   and the apps use the same order, so they all show the same place on the same day. High Contrast has no picture. */
(function(w){'use strict';
 const PLACES=['nuclear','winery','highrise','satellite','hospital','mine','school','switchyard','care','solar','factory','water'];
 const THEMES=['daylight','midnight','workshop'];
 // Whole days on the calendar, so a clock change in spring or fall never skips or repeats a picture.
 const place=date=>PLACES[Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/864e5)%PLACES.length];
 const midnight=now=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
 const file=(date,theme)=>THEMES.includes(theme)?'/home-days/'+place(date)+'-'+theme+'.webp':null;
 const api={PLACES,place,midnight,file};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 const html=w.document.documentElement;let shown,timer;
 function show(){
  const now=new Date(),path=file(now,html.dataset.ewbTheme);
  clearTimeout(timer);timer=setTimeout(show,midnight(now)-now+500);
  if(path===shown)return;
  shown=path;
  if(!path){html.style.removeProperty('--scene');return;}
  html.style.setProperty('--scene','url("'+path+'")');
  // If today's picture cannot be loaded, the page's own line of towers shows instead.
  const today=new Image();today.onerror=()=>{if(shown===path){html.style.removeProperty('--scene');shown=undefined;}};
  // Tomorrow's is fetched once today's is in, so it is there at midnight, with or without a connection.
  today.onload=()=>{new Image().src=file(midnight(new Date()),html.dataset.ewbTheme)||path;};
  today.src=path;
 }
 show();
 new MutationObserver(show).observe(html,{attributes:true,attributeFilter:['data-ewb-theme']});
 // A sleeping computer or phone stops the timer, so look again when the page comes back.
 w.document.addEventListener('visibilitychange',()=>{if(!w.document.hidden)show();});w.addEventListener('pageshow',show);w.addEventListener('focus',show);
})(typeof window!=='undefined'?window:globalThis);
