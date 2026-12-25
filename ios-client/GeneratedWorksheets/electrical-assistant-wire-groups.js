'use strict';
((g)=>{
 // New drafts carry an ordered list. Accept prior one-group sessions only if no list is present.
 function groups(d,max){
  if(!d||typeof d!=='object')return null;
  const rows=Object.hasOwn(d,'groups')?d.groups:[{count:d.count,awg:d.awg}];
  if(!Array.isArray(rows)||rows.length<1||rows.length>5)return null;
  const seen=new Set();let total=0;const clean=[];
  for(const r of rows){
   if(!r||!Number.isInteger(r.count)||r.count<1||r.count>max||![6,8,10,12,14].includes(r.awg)||seen.has(r.awg)||(total+=r.count)>max)return null;
   seen.add(r.awg);clean.push({count:r.count,awg:r.awg});
  }
  return clean;
 }
 function box(d){return groups(d,999)}
 function fill(d){return d&&[16,21,27,53].includes(d.tradeMm)?groups(d,200):null}
 function describe(rows){return rows.map(r=>r.count+' × #'+r.awg+' AWG').join(' + ')}
 g.EWBAssistantWireGroups={box,fill,describe};
 if(typeof module==='object'&&module.exports)module.exports=g.EWBAssistantWireGroups;
})(typeof window==='undefined'?globalThis:window);
