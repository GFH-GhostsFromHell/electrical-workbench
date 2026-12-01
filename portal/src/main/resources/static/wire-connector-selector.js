/* Manufacturer-sourced, intentionally partial copper splice catalog. */
(function(root){'use strict'; const api=(function build(){
 const base="https://idealelectricalinc.com/en-ca/product/", chart="https://p1.aprimocdn.net/idealindustries/f0068711-d824-407c-80be-b3f000750144/ied-web_product-assets_resources_UL%20ListedWireCombinations1_Original%20file.pdf", wingChart="https://p1.aprimocdn.net/idealindustries/f1025db2-8529-4f3d-aa61-b3f000755104/ied-web_product-assets_wire-connectors_resources_UL-listed-wire-combinations_Original%20file.pdf";
 const key=a=>a.slice().sort((a,b)=>a-b).join(",");
 const repeat=(g,min,max)=>Array.from({length:max-min+1},(_,i)=>Array(min+i).fill(g));
 const mixed=(a,b,min,max)=>Array.from({length:max-min+1},(_,i)=>[a,...Array(min+i).fill(b)]);
 const twist=(id,name,category,color,slug,rows,low=[],source=chart,page=2,strip="See manufacturer instructions")=>({id,name,category,color,url:base+slug+"/",source,page,strip,rows:rows.map(key),low:low.map(key),mark:"UL combination chart; confirm Canadian approval marking on actual product",types:["solid","stranded"]});
 const range=(id,name,category,color,slug,ports,solid,stranded,mark,amps=null)=>({id,name,category,color,url:base+slug+"/",source:base+slug+"/",ports,solid,stranded,volts:600,mark,amps,strip:"Use the manufacturer's strip gauge and instructions"});
 const products=[
 twist("74B","IDEAL 74B yellow","round","#e4b100","wire-nut-74b-wire-connectors",[
 ...repeat(12,2,3),...repeat(14,2,4),...repeat(16,2,5),...repeat(18,2,5),...repeat(20,3,6),[10,12],...mixed(10,14,1,2),...mixed(10,16,1,4),...mixed(10,18,1,4),...mixed(12,14,1,3),...mixed(12,16,1,4),...mixed(12,18,1,4),[12,12,14],[12,12,14,14],[14,14,14,14,18]],[[10,12,12]],chart,2,"#16 and smaller: 11.5 mm; larger: 9.5 mm"),
 twist("76B","IDEAL 76B red","round","#d23e37","wire-nut-76b-wire-connectors",[
 ...repeat(10,2,2),...repeat(12,2,4),...repeat(14,2,5),...repeat(16,4,6),...mixed(10,12,1,2),...mixed(10,14,1,3),...mixed(10,16,1,5),...mixed(8,14,1,2),[8,12],...mixed(12,14,1,4),[10,10,14],[12,12,14],[12,12,14,14],[12,12,14,14,14]],[[10,10,10],[12,12,12,12,12],[6,12],[6,14],[8,10],[8,12,12],[10,12,12,12],[10,14,14,14,14]],chart,3,"#16 and smaller: 13 mm; larger: 11.5 mm"),
 twist("343","IDEAL Twister ProFLEX Mini 343","wing","#df792c","twister-proflex-mini-wire-connectors",[
 ...repeat(22,2,6),...repeat(20,2,6),...repeat(18,2,5),...repeat(16,2,4),...repeat(14,2,4),...repeat(12,2,3),...mixed(12,14,1,2),...mixed(12,16,1,3),...mixed(12,18,1,5),[12,12,14],[12,12,16],[12,12,18],[12,12,18,18]],[],wingChart,4,"11 mm"),
 twist("344","IDEAL Twister PRO 344","wing","#aa4235","twister-pro-344-wire-connectors",[
 ...repeat(10,2,4),...repeat(12,2,5),...repeat(14,2,6),...repeat(16,2,6),...repeat(18,2,6),...repeat(20,3,6),...repeat(22,4,6),[6,10],...mixed(6,12,1,2),...mixed(8,10,1,2),...mixed(8,12,1,3),...mixed(8,14,1,4),...mixed(10,12,1,4),...mixed(10,14,1,5),...mixed(12,14,1,5)],[],wingChart,4,"13 mm"),
 ...[2,3,5].map(n=>range("30-10L3"+n,"IDEAL In-Sure 10 AWG · "+n+" port","lever","#1682b6","in-sure-lever-wire-connectors-10-awg-"+n+"-port",n,[10,22],[10,22],"cULus; manufacturer Canada page")),
 range("30-1039","IDEAL In-Sure 30 A · 3 port","push","#2454c5","in-sure-push-in-wire-connectors-3-port-30a",3,[10,14],[10,12],"CSA and cULus; manufacturer Canada page",30)
 ];
 const gauges=[6,8,10,12,14,16,18,20,22,24];
 function select(wires,{voltage,material,environment,category="all",current=null}={}){
  if(!Array.isArray(wires)||wires.length<2||wires.length>8||material!=="cu"||environment!=="dry"||!Number.isFinite(voltage)||voltage<=0||voltage>600||wires.some(w=>!w||!gauges.includes(w.gauge)||!["solid","stranded"].includes(w.type))||(current!==null&&(!Number.isFinite(current)||current<=0)))return [];
  const k=key(wires.map(w=>w.gauge));
  return products.flatMap(p=>{
    if(category!=="all"&&category!==p.category)return [];
    let max;
    if(p.ports){if(wires.length>p.ports||wires.some(w=>w.gauge<p[w.type][0]||w.gauge>p[w.type][1])||(p.amps!==null&&current!==null&&current>p.amps))return [];max=p.volts;}
    else{max=p.rows.includes(k)?600:p.low.includes(k)?300:0;if(p.id==="343"&&k==="12,12,12,12"&&wires.every(w=>w.type==="solid"))max=600;}
    if(max<voltage)return [];
    return [{...p,maxVoltage:max,unusedPorts:p.ports?p.ports-wires.length:null}];
  }).sort((a,b)=>(a.unusedPorts??0)-(b.unusedPorts??0));
 }
 return {gauges,products,select};
})(); if(typeof module==='object'&&module.exports)module.exports=api; else root.EWBConnectorSelector=api;})(typeof window!=='undefined'?window:globalThis);
