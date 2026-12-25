'use strict';
// CEC 12-3034 planning arithmetic; see docs/BOX_FILL_FIELD_TOOL.md.
(function(g){
function calculate(input){
 const {rows,studs,hickeys,devices,deep,volume,extension,table23}=input;
 const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=999;
 if(![studs,hickeys,devices].every(count)||!Number.isFinite(volume)||volume<=0||!Number.isFinite(extension)||extension<0||!rows.every(x=>count(x.n)&&count(x.pairs)&&Number.isFinite(x.ml)&&x.ml>0)||!deep.every(x=>Number.isFinite(x)&&x>2.54))throw Error("Check quantities, volume and depth (deep devices must exceed 2.54 cm).");
 if(deep.length>devices)throw Error("Count each deep device in the device straps too.");
 const active=rows.filter(x=>x.n>0);
 if(!active.length)throw Error("Enter at least one countable insulated conductor.");
 const largest=active[0]; // rows in descending physical size order
 const wire=rows.reduce((s,x)=>s+x.n*x.ml,0), splice=rows.reduce((s,x)=>s+x.pairs*x.ml,0);
 const fixture=(studs+hickeys)*largest.ml, straps=2*(devices-deep.length)*largest.ml, deepMl=deep.reduce((s,x)=>s+Math.max(32*x,2*largest.ml),0); // a deep device takes its own volume instead of two wires
 const required=wire+splice+fixture+straps+deepMl, available=volume+extension;
 const same=active.length===1&&rows.every(x=>!x.pairs||x===largest)&&deep.length===0&&extension===0;
 const equivalent=largest.n+rows.reduce((s,x)=>s+x.pairs,0)+studs+hickeys+2*devices;
 if(table23!==null&&(!same||!count(table23)))throw Error("Table 23 count requires one gauge, no extension or deep devices, and a valid table count.");
 return {wire,splice,fixture,straps,deepMl,required,available,remaining:available-required,same,equivalent,table23,tablePass:table23===null?null:equivalent<=table23};
}
 function searchBoxes(catalog,query){
 const normalize=s=>String(s).toLowerCase().replace(/½/g," 1/2").replace(/⅛/g," 1/8").replace(/×/g,"x").replace(/(\d)\s*x\s*(\d)/g,"$1x$2").replace(/[^a-z0-9]+/g," ").trim();
 const aliases={device:"device box single gang 1 gang switch receptacle outlet gangable",utility:"utility box handy box surface switch receptacle",octagon:"octagon octagonal octo ceiling light fixture box",square:"square junction box splice box"};
 const q=normalize(query), compact=s=>normalize(s).replace(/ /g,"");
 return catalog.map((box,index)=>({box,index})).filter(({box:v})=>{
 const family=v[0],size=v[3]===4.6875?"4 11/16 4-11/16 41116 2100":family==="square"?"1900 4x4 four inch square":family==="octagon"?"4 inch 4in":family==="device"?"3x2":"4x2";
 const depth=v[5]>=2?"deep":"shallow";
 const hay=normalize([v[1],v[2].replace(/\bdeep\b/gi,""),family,aliases[family],size,depth,"ABB Iberville",v[6]+" cubic inches"].join(" "));
 return !q||compact(v[1]).includes(compact(q))||q.split(" ").every(term=>hay.split(" ").includes(term)||(!["deep","shallow"].includes(term)&&hay.includes(term)));
 });
}
 g.EWBBoxFill={calculate,searchBoxes,catalog:[["device","1104-CRT","3 × 2 × 2½ in device",2,3,2.5,12.5],["utility","2020-CRT","4 × 2⅛ × 1⅞ in utility",2.125,4,1.875,14],["octagon","54151LA-CRT","4 in octagon, 1½ in deep",4,4,1.5,15],["square","52151K-CRT","4 in square, 1½ in deep",4,4,1.5,21],["octagon","CI54171-KSSX-1","4 in octagon, 2⅛ in deep",4,4,2.125,21],["square","52171K-CRT","4 in square, 2⅛ in deep",4,4,2.125,30],["square","CI72151-K","4-11/16 in square, 1½ in deep",4.6875,4.6875,1.5,30],["square","72171-1-CRT","4-11/16 in square, 2⅛ in deep",4.6875,4.6875,2.125,42]]};if(typeof module==='object'&&module.exports)module.exports=g.EWBBoxFill;
})(typeof window==='undefined'?globalThis:window);
