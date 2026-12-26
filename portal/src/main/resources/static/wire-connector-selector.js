/* Manufacturer-sourced, intentionally partial copper splice catalog. */
(function(root){'use strict'; const api=(function build(){
 const base="https://idealelectricalinc.com/en-ca/product/", chart="https://p1.aprimocdn.net/idealindustries/f0068711-d824-407c-80be-b3f000750144/ied-web_product-assets_resources_UL%20ListedWireCombinations1_Original%20file.pdf", wingChart="https://p1.aprimocdn.net/idealindustries/f1025db2-8529-4f3d-aa61-b3f000755104/ied-web_product-assets_wire-connectors_resources_UL-listed-wire-combinations_Original%20file.pdf";
 const key=a=>a.slice().sort((a,b)=>a-b).join(",");
 const repeat=(g,min,max)=>Array.from({length:max-min+1},(_,i)=>Array(min+i).fill(g));
 const mixed=(a,b,min,max)=>Array.from({length:max-min+1},(_,i)=>[a,...Array(min+i).fill(b)]);
 const twist=(id,name,category,color,slug,rows,low=[],source=chart,page=2,strip="See manufacturer instructions")=>({id,name,category,color,url:base+slug+"/",source,page,strip,rows:rows.map(key),low:low.map(key),mark:"UL combination chart; confirm Canadian approval marking on actual product",types:["solid","stranded"]});
 const range=(id,name,category,color,slug,ports,solid,stranded,mark,amps=null)=>({id,name,category,color,url:base+slug+"/",source:base+slug+"/",ports,solid,stranded,volts:600,mark,amps,strip:"Use the manufacturer's strip gauge and instructions"});

 const span=(n,g,min,max,choices)=>choices.flatMap(h=>Array.from({length:max-min+1},(_,i)=>[...Array(n).fill(g),...Array(min+i).fill(h)]));
 const canSpec="https://p1.aprimocdn.net/idealindustries/079e52f5-df0b-4716-a8b9-b3f000756ceb/ied-web_product-assets_wire-connectors_twist-on_specifications_IDEAL_Can-Twist-Wire-Connectors_Specifications_Original%20file.pdf";
 const abbSpec="https://tnb.ca.abb.com/en/pdf-catalogues/wire-termination/wire-connectors/A_Wire_Termination.pdf";
 const abbPage="https://tnb.ca.abb.com/en/products/marrette-wire-connectors/";
 const exact=(id,name,category,color,url,source,page,rows,opts={})=>({id,name,category,color,url,source,page,rows:[...new Set(rows.map(key))],low:[],strip:"Follow package instructions",mark:"Manufacturer chart; verify Canadian approval mark on actual connector",volts:600,...opts});
 const abb=(id,name,category,color,page,rows,opts={})=>exact("ABB-"+id,"ABB Marrette "+name,category,color,abbPage,abbSpec,page,rows,opts);
 const canRows=[
 ...repeat(10,2,3),[10,8],...repeat(12,2,3),...mixed(12,10,1,2),[12,8],[12,12,10],...repeat(14,2,5),...mixed(14,10,1,2),
 [14,12,10],[14,12,12,10],...span(2,14,1,2,[12,10]),[14,14,8],[14,14,12,10],...span(3,14,1,1,[10,12]),[14,14,14,12,12],...span(4,14,1,1,[10,12]),
 ...repeat(16,2,6),...mixed(16,14,1,4),...mixed(16,12,1,4),...mixed(16,10,1,2),[16,12,10],[16,16,14,12],[16,16,14,12,12],[16,16,14,14,12],[16,16,12,10],
 ...span(2,16,1,4,[14]),...span(2,16,1,3,[12]),...span(2,16,1,2,[10]),...span(3,16,1,3,[14]),...span(3,16,1,2,[12,10]),[16,16,16,14,12],[16,16,16,14,10],
 ...span(4,16,1,2,[14,12]),[16,16,16,16,10],[16,16,16,16,12,10],[16,16,16,16,16,14],
 ...repeat(18,2,6),...mixed(18,10,1,2),...mixed(18,16,1,4),...mixed(18,14,1,4),...mixed(18,12,1,4),...span(2,18,1,4,[16,14]),...span(2,18,1,2,[10]),...span(3,18,1,3,[16,14,12]),...span(3,18,1,2,[10]),...span(4,18,1,2,[16,14,12]),[18,18,18,18,10],...span(5,18,1,1,[16,14]),
 ...repeat(20,2,6),...span(1,20,1,4,[18,16,14]),...span(2,20,1,3,[18,16,14]),...span(3,20,1,2,[18,16,14]),
 ...repeat(22,3,6),...mixed(22,20,2,5),...mixed(22,18,1,5),...mixed(22,16,1,5),...span(2,22,1,4,[20,18,16]),...span(3,22,1,3,[20,18,16]),...span(4,22,1,2,[20,18,16]),[22,18,16],[22,20,16],[22,20,16,16]
 ];
 const wago=(series,n)=>{const large=series===6,id="221-"+series+"1"+n,limits=large?[10,20]:[12,24];return {id,name:"WAGO "+id+" · "+n+" port",category:"lever",color:"#ef7925",url:"https://www.wago.com/ca-en/electrical-interconnections/installation-terminal-blocks-and-connectors/221",source:"https://www.wago.com/ca-en/ca-products/ca-electrical-interconnections/ca-installation-terminal-blocks-and-connectors/ca-221",ports:n,solid:limits,stranded:limits,fine:limits,volts:600,amps:large?30:20,strip:large?"12–14 mm":"11 mm",mark:"North American UL ratings; verify Canadian approval mark"}};
 const abbLever=(prefix,n)=>({id:"ABB-"+prefix+n,name:"ABB Marrette PRO-Snap "+(prefix==="CLTC"?"Classic":"Compact")+" · "+n+" port",category:"lever",color:prefix==="CLTC"?"#ef7925":"#2185b6",url:abbPage,source:abbSpec,page:prefix==="CLTC"?24:25,ports:n,solid:[12,28],stranded:[12,28],volts:600,amps:null,strip:"Follow package strip gauge",mark:"ABB Canada catalog; verify actual approval mark"});
 const newProducts=[
 exact("007","IDEAL CAN-TWIST 007 · Blue","wing","#168ac1",base+"can-twist-wire-connectors/",canSpec,1,canRows,{strip:"1/2 in (13 mm)",stripIn:.5,fixtureVolts:1000,label:{min:[22,22,22],max:[10,10,10]},packs:["IDEAL 30-157, 20 bag","IDEAL 30-107J, 175 jar","IDEAL 30-307R, 300 tub"],mark:"CSA C22.2 No. 188; copper only",temperature:"105°C",retail:"https://www.homedepot.ca/product/ideal-can-twist-wire-connector-300-pack/1000665625",retailModel:"30-307R · 300 pack",solidOnlyRows:[[12,12,12,12],[22,20]].map(key),solidGaugeRows:[{keys:mixed(14,12,1,3).map(key),gauge:14}]}),
 exact("007XT","IDEAL CAN-TWIST XT · Black","wing","#222222",base+"can-twist-wire-connectors/","https://cdn.gescan.com/PIM_Docs/Docs/STEP_ASSETS_PDF/13048754.pdf",1,[[22,22,22],[14,14,14]],{solidOnlyRows:[[12,12,12,12]].map(key),temperature:"150°C",mark:"CSA C22.2 No. 188; older manufacturer sheet, confirm current product"}),
 abb("933","PRO-BLU 933 · Blue","wing","#167dbc",42,[...repeat(16,2,6),...repeat(14,2,5),...repeat(12,2,4),[10,10],...mixed(14,12,1,4),...mixed(14,10,1,2),...span(2,14,1,2,[12]),...span(3,14,1,2,[12]),...span(4,14,1,1,[12,10]),[14,14,10],[14,14,14,10],...mixed(12,10,1,2),[12,12,10],[12,12,12,10]],{solidOnlyRows:[[10,10,10]].map(key),temperature:"105°C"}),
 abb("833","833 · Yellow","wing","#e2b527",40,[...repeat(14,2,5),...repeat(12,2,4),...repeat(10,2,3),...mixed(14,12,2,4),[14,10,10],...span(2,14,1,3,[12]),...span(2,14,1,2,[10]),[14,14,8],...span(3,14,1,2,[12]),[14,14,14,10],[14,14,14,8],[14,14,14,14,12],[14,14,14,14,10],[12,10,10],[12,12,10],[12,12,8],[12,12,12,10]],{temperature:"105°C"}),
 abb("331","XTP 331 · Orange","round","#ef7b24",33,[...repeat(18,2,5),...repeat(16,2,4),...repeat(14,2,3),...mixed(18,16,1,3),...mixed(18,14,1,2),...span(2,18,1,2,[16]),[18,18,14,14],[18,18,18,14],...span(3,18,1,2,[16]),...mixed(16,14,1,2),[16,16,14],[16,16,16,14]],{temperature:"105°C"}),
 abb("333","XTP 333 · Yellow","round","#e3b725",34,[...repeat(18,2,6),...repeat(16,3,5),...repeat(14,2,4),[12,12],...mixed(18,12,1,2),...span(2,18,2,4,[16]),...span(2,18,1,2,[14]),[18,18,12],[18,18,18,12],[16,12],[16,12,12],[14,12],[14,12,12],[14,10],[14,14,12],[14,14,10],[12,10]],{temperature:"105°C"}),
 abb("335","XTP 335 · Red","round","#c93636",35,[...repeat(18,5,6),...repeat(16,2,6),...repeat(14,2,5),...repeat(12,2,4),[10,10,10],...mixed(14,12,1,4),...mixed(14,10,1,2),...mixed(12,10,1,2),[12,12,10],[12,12,12,10],...span(2,14,1,3,[12]),...span(2,14,1,2,[10]),...span(3,14,1,2,[12]),[14,14,14,10],...span(4,14,1,2,[12]),[14,14,14,14,14,12]],{temperature:"105°C"}),
 abb("330","XTP 330 · Blue","round","#2185b6",33,[[22,20],[22,18],[22,16],[22,14],...repeat(22,3,5),...repeat(20,2,5),...repeat(18,2,4),...repeat(16,2,3),[16,14],...mixed(18,16,1,2),[18,14]],{volts:300,temperature:"105°C"}),
 abb("739","Type II 739 · Blue","wing","#2465a6",37,[...repeat(6,2,2),...repeat(8,2,3),...repeat(10,2,5),...repeat(12,3,6),...repeat(14,5,6),[8,6],[10,6],[10,8],[10,8,8],[10,10,8],[10,10,6],[10,10,10,8],[12,6],[12,8,8],[12,10,10],[12,10,10,10,10],[12,12,10],[12,12,10,10],[12,12,8,8],[12,12,6],[12,12,12,10],[12,12,12,10,10],[12,12,12,12,10]],{temperature:"105°C"}),
 ...[4,6].flatMap(s=>[2,3,5].map(n=>wago(s,n))),
 ...["CLTC","LTC"].flatMap(p=>[2,3,4,5].map(n=>abbLever(p,n)))
 ];


 const guide="https://idealelectricalinc.com/en-ca/contractors-guide-to-wire-connectors/";
 const port=(id,name,category,color,n,solid,stranded,opts={})=>({id,name,category,color,url:guide,source:guide,ports:n,solid,stranded,volts:600,amps:null,strip:"Use actual connector strip gauge",mark:"Verify Canadian approval mark and exact package instructions",...opts});
 const extraProducts=[
 ...[[32,2,"#c93b32"],[33,3,"#e77b27"],[34,4,"#e4b100"],[87,5,"#888888"],[88,6,"#2154ab"],[90,8,"#222222"]].map(([m,n,color])=>port("IDEAL-"+m,"IDEAL In-Sure "+m+" · "+n+" port","push",color,n,[12,20],null,{...(m<=34?{strip:"1/2 in (12.7 mm)",stripIn:.5,packs:["IDEAL 30-10"+m+"R, 100 tub"]}:{}),mark:"Solid only in selector; stranded requires verified strand count (≤19)"})),
 ...[2,3,5].map(n=>port("IDEAL-L2"+n,"IDEAL In-Sure L2"+n+" · "+n+" port","lever","#1682b6",n,[12,24],[12,24])),
 ...[2,3,4,5,6,8].map(n=>port("ABB-PIC"+n,"ABB Marrette PRO-Snap PIC"+n+" · "+n+" port","push","#888888",n,[12,24],null,{url:abbPage,source:abbSpec,page:23,mark:"Solid only in selector; ABB specifies tinned stranded conductors"})),
 port("IDEAL-42","IDEAL SpliceLine 42 · in-line","inline","#e77b27",2,[12,20],null,{mark:"Solid only in selector; stranded requires verified strand count (≤19)"}),
 port("ABB-LTLC2","ABB Marrette PRO-Snap LTLC2 · in-line","inline","#2185b6",2,[12,24],[14,22],{url:abbPage,source:abbSpec,page:26,temperature:"90°C"}),
 abb("1SH","1SH · insulated set screw","mechanical","#333333",30,[[18,14],[18,14,14],[18,14,14,14],...repeat(18,2,8),[18,18,14],[18,18,14,14],[18,18,18,14],[16,14],...repeat(16,2,5),[16,16,14],...repeat(14,2,3),[12,12]],{temperature:"150°C",mark:"Insulated cap and insert assembly only; verify torque and instructions"}),
 abb("WP33","WP33 · weatherproof","wing","#167dbc",43,[[20,20],...repeat(18,2,4),...repeat(16,2,4),...repeat(14,2,3),...repeat(12,2,3),[12,14],[12,14,14],[12,16,16],[12,16,16,16],[10,18],[10,18,18],...mixed(10,16,1,3),[10,14],[10,14,14],[10,12]],{environments:["dry","wet"],temperature:"105°C",mark:"ABB WP sealed connector; verify wet location approval and actual installation method"}),
 abb("WP39","WP39 · weatherproof","wing","#167dbc",45,[...repeat(16,3,5),...repeat(14,2,5),...repeat(12,2,4),...repeat(10,2,4),[8,8],[10,14],[10,14,14],[10,14,14,14],[10,12],[10,12,12],[10,12,12,12],[10,10,14],[10,10,14,14],[10,10,12]],{environments:["dry","wet"],temperature:"105°C",mark:"ABB WP sealed connector; verify wet location approval and actual installation method"})
 ];

 
 const burialChart="https://beta.idealind.com/content/dam/electrical/assets/WireTermination/P-5560%20IDEAL%20UL%20Approved%20Wire%20Combination%20Listing03.05.21.pdf";
 const burial=(id,slug,page,strip,rows,opts={})=>exact("UG-"+id,"IDEAL UnderGround "+id,"burial","#68737e",base+slug+"/",burialChart,page,rows,{strip,environments:["dry","wet","burial"],mark:"Manufacturer UL chart; confirm Canadian certification and direct-burial markings on package",...opts});
 const burialProducts=[
 burial("60","underground-60-wire-connectors",9,"1/2 in", [...repeat(10,2,2),...repeat(12,2,3),...repeat(14,2,4),[16,16],[18,18],[12,8],[12,10],[12,12,10],...mixed(14,10,1,2),[14,10,12],[14,14,12],[14,14,10],[14,14,14,12],[16,10,10],...span(1,16,1,3,[12,14]),...span(2,16,1,2,[12,14]),[16,16,12,14],[16,16,10],...span(3,16,1,2,[14]),[16,16,16,12],...span(1,18,1,3,[12,14,16]),...span(2,18,1,2,[10,12,14,16]),...span(3,18,1,2,[16,14]),[18,18,18,10],...span(1,20,1,4,[16,18])],{solidGaugeRows:[{keys:[[14,12],[14,12,12]].map(key),gauge:14}]}),
 burial("64","underground-64-wire-connectors-50-bx",10,"5/8 in", [...repeat(16,2,4),...repeat(14,2,5),...repeat(12,2,3),...repeat(10,2,3),...span(1,18,1,4,[16,14,12]),...mixed(18,10,1,2),...span(2,18,1,3,[16,14,12]),...span(2,18,1,2,[10]),...span(3,18,1,2,[16,14,12,10]),...span(1,16,1,4,[14,12]),...mixed(16,10,1,2),...span(2,16,1,4,[14]),...span(2,16,1,3,[12]),...span(2,16,1,2,[10]),...span(3,16,1,3,[14]),...span(3,16,1,2,[12,10]),...mixed(14,10,1,2),...span(2,14,1,2,[12,10]),[14,14,8],[14,14,14,12],[14,14,14,10],[14,14,14,12,12],[14,14,14,14,12],[14,14,14,14,10],...mixed(12,10,1,2),[12,8],[12,12,10],[10,8]],{solidOnlyRows:[...repeat(22,3,4),...repeat(20,3,4),...repeat(18,2,4),[12,12,12,12]].map(key),solidGaugeRows:[{keys:[[14,12],[14,12,12,12]].map(key),gauge:14}]}),
 burial("66","underground-66-wire-connectors-50-bx",10,"1 in",[ [6,6],...repeat(8,2,3),...repeat(10,2,5),...repeat(12,3,6),...mixed(6,8,1,2),...mixed(6,10,1,3),...mixed(6,12,1,5),...mixed(6,14,1,4),[6,6,10],[6,6,12],...span(2,6,1,2,[14]),...mixed(8,10,1,4),...span(1,8,1,5,[12,14]),...span(2,8,1,2,[10]),...span(2,8,1,3,[12]),...span(2,8,1,4,[14]),...span(3,8,1,2,[14]),...mixed(10,12,2,4),...mixed(10,14,3,5),...span(2,10,1,4,[12,14]),...span(3,10,1,3,[12,14]),...span(4,10,1,2,[12,14]),...mixed(12,14,4,5),...span(2,12,2,4,[14]),...span(3,12,1,3,[14]),[12,12,12,12,14]])
 ];

 // Package labels photographed by the owner in a Canadian store, 2026-12-25. A label prints only its smallest and
 // largest combination. Anything between them is reported as "range", never as a listed combination.
 const wireTwist="https://evolt.ca/files/attachments/8209/pdf_brochure_id737.pdf", wingTwist="https://assets.testequity.com/te1/Documents/pdf/Ideal/Ideal_WT52-SK_Specs-Sheet_0924.pdf";
 const labelled=(id,name,category,color,source,min,max,stripIn,strip,packs,opts={})=>({id,name,category,color,url:guide,source,rows:[min,max].map(key),low:[],volts:600,strip,stripIn,temperature:"105°C",fixtureVolts:1000,label:{min,max},packs,mark:"Copper to copper only. CSA mark shown on the package",...opts});
 const ce="Commercial Electric / IDEAL ";
 const assorted="Commercial Electric 150 assortment (50 orange, 75 yellow, 25 red)";
 const labelProducts=[
 labelled("C3",ce+"C3 · Orange","round","#ee6a32",wireTwist,[18,18],[14,14,14],.375,"3/8 in (9.5 mm)",[assorted,"Commercial Electric 25 bag"]),
 labelled("C4",ce+"C4 · Yellow","round","#f0cf2e",wireTwist,[14,18,18],[10,14,14],.5,"1/2 in (12.7 mm)",[assorted,"Commercial Electric 20 bag"]),
 labelled("C6",ce+"C6 · Red","round","#b3263a",wireTwist,[16,16,18,18],[10,10,10],.5,"1/2 in (12.7 mm)",[assorted]),
 labelled("WT51","IDEAL WingTwist WT51 · Yellow","wing","#f0cf2e",wingTwist,[18,18],[12,12,12],.375,"3/8 in (10 mm)",["IDEAL 30-5152R, 150 jar with red WT52"],{turns:"Stop when about two twists show in the wires outside the connector."}),
 labelled("WT52","IDEAL WingTwist WT52 · Red","wing","#c9263a",wingTwist,[14,14],[12,12,12,12,12],.5,"1/2 in (13 mm)",["IDEAL 30-5152R, 150 jar with yellow WT51"],{turns:"Stop when about two twists show in the wires outside the connector."}),
 labelled("WT54",ce+"WT54 · Blue","wing","#2f49b8",wingTwist,[12,12,12],[6,6],.625,"5/8 in (15.8 mm)",["Commercial Electric 15 tub, 1000 663 555"])
 ];

 const products=[
 ...labelProducts,
 ...burialProducts,
 ...extraProducts,
 ...newProducts,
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
 const gauges=[6,8,10,12,14,16,18,20,22,24,26,28];
 // Nominal copper area. IDEAL Canada publishes the C3, C4 and C6 ranges this way (1.64 to 6.26, 3.74 to 9.42, 4.25 to 15.78 mm²).
 const area=g=>Math.PI/4*(0.127*92**((36-g)/39))**2;
 const totalArea=list=>list.reduce((sum,g)=>sum+area(g),0);
 const sizeSpan=l=>{const all=[...l.min,...l.max];return [Math.min(...all),Math.max(...all)]};
 // Six is the most conductors any twist-on chart in this catalog lists for the same size.
 const inLabelRange=(p,list)=>{const [big,small]=sizeSpan(p.label),t=totalArea(list);return list.length<=6&&list.every(g=>g>=big&&g<=small)&&t>=totalArea(p.label.min)-1e-9&&t<=totalArea(p.label.max)+1e-9};
 const labelIds=new Set(labelProducts.map(p=>p.id));
 function select(wires,{voltage,material,environment,category="all",current=null}={}){
  if(!Array.isArray(wires)||wires.length<2||wires.length>8||material!=="cu"||!["dry","wet","burial"].includes(environment)||!Number.isFinite(voltage)||voltage<=0||voltage>600||wires.some(w=>!w||!gauges.includes(w.gauge)||!["solid","stranded","fine"].includes(w.type))||(current!==null&&(!Number.isFinite(current)||current<=0)))return [];
  const k=key(wires.map(w=>w.gauge));
  return products.flatMap(p=>{
    if(category!=="all"&&category!==p.category)return [];
    if(!(p.environments??["dry"]).includes(environment))return [];
    let max,match=p.ports?"ports":"listed";
    if(p.ports){if(wires.length>p.ports||wires.some(w=>!p[w.type]||w.gauge<p[w.type][0]||w.gauge>p[w.type][1])||(p.amps!==null&&current!==null&&current>p.amps))return [];max=p.volts;}
    else{if(wires.some(w=>w.type==="fine"))return [];max=p.rows.includes(k)?(p.volts??600):p.low.includes(k)?300:0;
     if(!max&&labelIds.has(p.id)&&inLabelRange(p,wires.map(w=>w.gauge))){max=p.volts;match="range";}
     if(p.solidOnlyRows?.includes(k)){if(!wires.every(w=>w.type==="solid"))return [];max=p.volts??600;}
     if(p.solidGaugeRows?.some(r=>r.keys.includes(k))){if(wires.some(w=>w.gauge===p.solidGaugeRows.find(r=>r.keys.includes(k)).gauge&&w.type!=="solid"))return [];max=p.volts??600;}
     if(p.id==="343"&&k==="12,12,12,12"&&wires.every(w=>w.type==="solid"))max=600;}
    if(max<voltage)return [];
    return [{...p,match,maxVoltage:max,unusedPorts:p.ports?p.ports-wires.length:null}];
  }).sort((a,b)=>(a.unusedPorts??0)-(b.unusedPorts??0));
 }

 // Independent terminal workflow: catalog dimensions are screening data, not approval.
 const abbUrl=id=>"https://empower.abb.com/ecatalog/ec/EN_CA/p/"+id;
 const ref=(id,name,kind,range,detail,options={})=>({id,name,kind,range,detail,url:abbUrl(id),material:"cu",...options});
 const industrial=[
 ref("95104","King AlumiConn 3-port","alcu",[10,18],"300 V; 105°C; one conductor per port; not reusable",{url:"https://www.kinginnovation.com/en/p/95104/3-Pt-Al-Cu-Wire-Connects-2-Pack",instructions:"https://www.kinginnovation.com/-/media/inriver/50100-46-AW%20AlumiConn%20REV%20Q.pdf?modified=20261020161946",ports:3,material:"mixed",volts:300,strip:"5/16 in",tool:"Calibrated inch-pound torque screwdriver",approval:"cULus per manufacturer sheet"}),
 ref("65","IDEAL Twister Al/Cu purple","alcu",[10,18],"600 V; single use; never aluminum-to-aluminum",{url:"https://idealelectricalinc.com/product/twister-al-cu-wire-connectors/",instructions:burialChart+"#page=10",material:"mixed",volts:600,strip:"1/2 in",approval:"CSA C22.2 No.188 per manufacturer"}),
 ref("IPL4-3","Polaris IPL4-3 insulated multi-tap","multitap",[4,12],"600 V; 3 ports; copper/aluminum Class B/C. Product page title and body differ on minimum wire size. Use narrower published range; verify actual model before use.",{url:"https://www.nsiindustries.com/product/3-port-black-multi-tap-pre-insulated-connector-4-14-gauge/",instructions:"https://assets.nsiindustries.com/DAMRoot/Original/0/POL_BLK-VT_MCH_ProdInstall_DIGITAL.pdf",ports:3,material:"mixed",volts:600,strip:"11/16 in per 2025 instructions",tool:"1/8 in hex; calibrated torque wrench",approval:"cULus family instructions; confirm model"}),
 ref("6HPW","Blackburn 6HPW split bolt","splitbolt",null,"Copper/aluminum/ACSR; main and tap ranges must be verified separately",{material:"mixed"}),
 ref("2CA","Blackburn 2CA split bolt","splitbolt",null,"Copper/aluminum; main and tap ranges must be verified separately",{material:"mixed"}),
 ref("RCC21","Sta-Kon RCC21 nylon butt splice","butt",[10,12],"Yellow; maximum insulation diameter 0.210 in",{ports:2,tool:"Verify listed crimp tool and die"}),
 ref("2RC10X","Sta-Kon 2RC10X vinyl butt splice","butt",[10,12],"Yellow; maximum insulation diameter 0.250 in",{ports:2,tool:"Verify listed crimp tool and die"}),
 ref("2C-10","Sta-Kon 2C-10 bare butt splice","butt",[10,12],"Uninsulated; requires suitable insulation system",{ports:2,tool:"Verify listed crimp tool and die"}),
 ref("RC2217","Sta-Kon RC2217 insulated locking fork","fork",[10,12],"Yellow; maximum insulation diameter 0.220 in",{stud:"#8",tool:"Verify listed crimp tool and die"}),
 ref("C10-14FL","Sta-Kon C10-14FL bare locking fork","fork",[10,12],"Uninsulated copper",{stud:"1/4 in",tool:"Verify listed crimp tool and die"}),
 ref("C485","Sta-Kon C485 bare rectangular ring","ring",[10,12],"Uninsulated copper",{stud:"#4",tool:"Verify listed crimp tool and die"}),
 ref("G2-14","Sta-Kon G2-14 tubular ring","ring",[2,2],"2 AWG copper",{stud:"1/4 in",tool:"Verify listed crimp tool and die"}),
 ref("216-208","WAGO 216-208 insulated ferrule","ferrule",[10,10],"6 mm² / AWG 10; DIN 46228 Part 4; yellow",{url:"https://www.wago.com/ca-en/accessories/ferrule/p/216-208",tool:"Verify ferrule crimp profile and receiving terminal acceptance"}),
 ref("256-30695-263","Color Keyed 256-30695-263 compression lug","compression",[10,14],"Copper; one hole; uninsulated; component catalog maximum 35 kV is not a system rating",{stud:"1/4 in",tool:"Catalog die code ERG2002; verify tool combination",approval:"CSA file 622302 per ABB"}),
 ref("ADR6004S-AR","Blackburn ADR6004S-AR mechanical lug","lug",null,"AL9CU; #4 AWG to 600 kcmil; no pad; equipment fit must be checked",{url:"https://empower.abb.com/ecatalog/ec/EN_NA/p/ADR6004S-AR",material:"mixed",tool:"Verify manufacturer torque"}),
 ref("CULL4-14","Blackburn CULL4-14 lay-in grounding lug","ground",[4,14],"Copper; stud diameter 0.22 in; verify bonding application",{stud:"0.22 in",tool:"Verify manufacturer torque"})
 ];
 function industrialSearch({kind="all",gauge=null,material="all",stud="all"}={}){
  if(gauge!==null&&(!Number.isInteger(gauge)||gauge<1||gauge>28))return [];
  return industrial.filter(p=>(kind==="all"||p.kind===kind)&&(material==="all"||p.material===material||(p.material==="mixed"&&["cu","al"].includes(material)))&&(stud==="all"||p.stud===stud)&&(gauge===null||(p.range&&gauge>=p.range[0]&&gauge<=p.range[1]))).map(p=>({...p,referenceOnly:true}));
 }
 function mixedSplice(wires,{voltage,environment,kind="all"}={}){
  if(!Array.isArray(wires)||wires.length<2||wires.length>3||!Number.isFinite(voltage)||voltage<=0||environment!=="dry"||wires.some(w=>!w||!["cu","al"].includes(w.material)||!["solid","stranded"].includes(w.type)||!Number.isInteger(w.gauge)))return [];
  const al=wires.filter(w=>w.material==="al"),cu=wires.filter(w=>w.material==="cu"),out=[];
  if((kind==="all"||kind==="alcu")&&voltage<=300&&wires.every(w=>w.material==="al"?w.type==="solid"&&[10,12].includes(w.gauge):w.gauge>=10&&w.gauge<=18))out.push({...industrial[0],torques:wires.map(w=>w.material==="al"&&w.gauge===12?10:15),referenceOnly:false});
  // Conservative subset of the published model 65 Al/Cu chart; solid-only scope.
  if((kind==="all"||kind==="alcu")&&voltage<=600&&al.length===1&&cu.length>=1&&al.every(w=>[10,12].includes(w.gauge)&&w.type==="solid")&&cu.every(w=>w.type==="solid"&&[12,14,16,18].includes(w.gauge)&&w.gauge===cu[0].gauge))out.push({...industrial[1],referenceOnly:false});
  return out;
 }

 return {gauges,products,area,totalArea,select,industrial,industrialSearch,mixedSplice};
})(); if(typeof module==='object'&&module.exports)module.exports=api; else root.EWBConnectorSelector=api;})(typeof window!=='undefined'?window:globalThis);
