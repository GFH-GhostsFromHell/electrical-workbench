(function(root){
'use strict';
const num=(v,name,min=0,max=1000)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Invalid '+name);return v};
const whole=(v,name,max=100)=>{num(v,name,0,max);if(!Number.isInteger(v))throw Error('Enter whole '+name);return v};
const round=n=>Math.round(n*1000)/1000;
function segments(length,excluded=[]){
 num(length,'wall length',0.001,100);
 if(!Array.isArray(excluded)||excluded.length>100)throw Error('Invalid exclusions');
 const xs=excluded.map(([a,b])=>{num(a,'opening start',0,length);num(b,'opening end',0,length);if(b<=a)throw Error('Opening end must exceed start');return [a,b]}).sort((a,b)=>a[0]-b[0]);
 const out=[];let p=0;for(const [a,b] of xs){if(a>p)out.push([p,a]);p=Math.max(p,b)}if(p<length)out.push([p,length]);return out;
}
function coverage(length,excluded=[],radius=1.8,minimum=.9){
 num(radius,'coverage radius',.001,10);num(minimum,'minimum usable length',0,10);
 const spans=segments(length,excluded),points=[];
 for(const [a,b] of spans){const l=b-a;if(l+1e-9<minimum)continue;const count=Math.max(1,Math.ceil(l/(2*radius)-1e-10));for(let i=0;i<count;i++)points.push(a+l*(i+.5)/count)}
 return {spans,points,radius,minimum};
}
function room(l,width,walls,kind='room'){
 num(l,'length',.1,100);num(width,'width',.1,100);
 if(!['room','kitchen'].includes(kind)||!Array.isArray(walls)||walls.length!==4)throw Error('Four wall records required');
 const lengths=[l,width,l,width],out=[];
 for(let i=0;i<4;i++){const wall=walls[i];if(!wall||!['wall','counter','skip'].includes(wall.type))throw Error('Invalid wall type');if(kind==='room'&&wall.type==='counter')throw Error('Use kitchen mode for counter spacing');const radius=wall.type==='counter'?.9:1.8,min=wall.type==='counter'?.3:.9;
 const result=wall.type==='skip'?{spans:[],points:[],radius,minimum:min}:coverage(lengths[i],wall.exclusions,radius,min);
 for(const p of result.points){const [x,y]=[[p,0],[l,p],[l-p,width],[0,width-p]][i];out.push({wall:i,markM:round(p),x,y,type:wall.type})}
 }
 return {length:l,width,points:out,count:out.length};
}
function hallway(length,width){
 num(length,'hall length',.1,100);num(width,'hall width',.1,100);
 // Conservative rectilinear path from any point to a receptacle on one continuous wall.
 const radius=4.5-width;if(radius<=0)throw Error('Hall too wide for this one-wall model; manually evaluate cord paths');
 const n=Math.ceil(length/(2*radius)-1e-10);if(n>200)throw Error('Too many positions; review hall geometry');
 const points=Array.from({length:n},(_,i)=>({wall:0,markM:round(length*(i+.5)/n),x:length*(i+.5)/n,y:0,type:'wall'}));
 return {length,width,points,count:n,radius,worstPathM:width+length/(2*n)};
}
function island(long,short,fixed){num(long,'continuous long dimension',0,20);num(short,'continuous short dimension',0,20);if(short>long)throw Error('Enter long dimension first');return fixed&&long>=.6&&short>=.3?1:0}
function mast(v){
 for(const k of ['roof','upper','middle','lower','attachment','head','meter','span','offset'])num(v[k],k,0,100);
 num(v.amps,'service rating',1,2000);whole(v.supports,'support assemblies',50);whole(v.guys,'guy assemblies',50);
 if(!(v.head>v.attachment&&v.attachment>=v.upper&&v.upper>v.middle&&v.middle>v.lower&&v.lower>v.meter&&v.roof>=v.upper&&v.head>v.roof))throw Error('Check heights: head above roof and attachment; upper support below roof; lower support above meter entry.');
 if(v.tension!==null)num(v.tension,'weather-loaded tension',0,10000);
 const headRise=round(v.head-v.attachment),clamp=round(v.attachment-v.upper),exposed=round(v.head-v.roof),supportGap=round(v.upper-v.lower),raceway=round(v.head-v.meter);
 const overhead=typeof module!=='undefined'&&module.exports?require('./overhead-layout-math.js'):root.OverheadLayoutMath;
 const guy=overhead.mastGuying(v.span,Number((v.attachment-v.upper).toFixed(9)),v.tension);
 const findings=[];
 if(v.head-v.attachment<.15-1e-9||v.head-v.attachment>.3+1e-9||v.offset>.6)findings.push('Review service-head emergence location (Ontario 6-116).');
 if(v.attachment-v.roof<1-1e-9)findings.push('Review attachment height above roof penetration against Specification 28.');
 if(v.upper-v.middle>.25+1e-9||v.middle-v.lower<.9-1e-9)findings.push('Review intermediate and lower support spacing against Specification 28 drawing.');
 if(guy==='required'&&v.guys===0)findings.push('Guying trigger exceeded but no guy assembly entered.');
 if(guy==='unknown')findings.push('Weather-loaded tension is unknown; confirm with utility.');
 if(v.supports<3)findings.push('Confirm full support arrangement against Specification 28.');
 return {headRise,clamp,exposed,supportGap,raceway,guy,findings};
}
const api={segments,coverage,room,hallway,island,mast};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.InstallationPlannerMath=api;
})(globalThis);
