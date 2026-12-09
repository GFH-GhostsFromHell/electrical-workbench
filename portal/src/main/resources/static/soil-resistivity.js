(function(root){
'use strict';
function positive(value,name){if(value===null||value===undefined||String(value).trim()===''||!Number.isFinite(Number(value))||Number(value)<=0)throw new Error(name+' must be a positive finite number');return Number(value);}
function resistivity(s,r){return 2*Math.PI*positive(s,'Spacing')*positive(r,'Resistance');}
function solve(mode,a,b){a=positive(a,'First input');b=positive(b,'Second input');switch(mode){case 'rho':return resistivity(a,b);case 'spacing':return a/(2*Math.PI*b);case 'resistance':return a/(2*Math.PI*b);case 'vi':return a/(b/1000);default:throw new Error('Unknown calculation');}}
function survey(rows){if(!rows.length)throw new Error('Enter at least one reading');const data=rows.map(row=>({spacing:positive(row.spacing,'Spacing'),resistance:positive(row.resistance,'Resistance'),rho:resistivity(row.spacing,row.resistance)})).sort((a,b)=>a.spacing-b.spacing);if(new Set(data.map(d=>d.spacing)).size!==data.length)throw new Error('Spacing must be unique in each direction');const values=data.map(d=>d.rho),min=Math.min(...values),max=Math.max(...values);return {data,min,max,ratio:max/min};}
const api={resistivity,solve,survey};if(typeof module==='object'&&module.exports)module.exports=api;root.EWBSoil=api;
})(typeof window!=='undefined'?window:globalThis);
