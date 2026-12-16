/* Cable tray planning geometry only; never assigns structural ratings. */
(function(g){'use strict';
function support(x){const {length,span,stock,first,last,width,clearance,drop}=x;const nums=[length,span,stock,first,last,width,clearance,drop];if(nums.some(v=>!Number.isFinite(v))||length<=0||span<=0||stock<=0||width<=0||drop<=0||first<0||last<0||clearance<0||first+last>=length)throw Error("Enter valid dimensions; end setbacks must leave a positive supported length.");const covered=length-first-last;const bays=Math.ceil(covered/span-1e-10);if(bays<1||bays>10000||length/stock>10000)throw Error("Run too large for a single worksheet.");const pitch=covered/bays;const count=bays+1;const stations=Array.from({length:count},(_,i)=>first+i*pitch);const cross=width+2*clearance;const sections=Math.ceil(length/stock-1e-10);return {bays,count,pitch,stations,cross,sections,splices:sections-1,rods:2*count,rodLength:2*count*drop,strutLength:count*cross,nuts:4*count,washers:4*count};}
function bend(x){const {angle,radius,offset}=x;if(![30,45,90].includes(angle)||!Number.isFinite(radius)||radius<=0||!Number.isFinite(offset)||offset<0)throw Error("Enter a positive centreline radius and nonnegative offset.");const a=angle*Math.PI/180;const tangent=radius*Math.tan(a/2);const arc=radius*a;const minOffset=2*radius*(1-Math.cos(a));let straight=null,advance=null;if(offset+1e-9>=minOffset){straight=Math.max(0,(offset-minOffset)/Math.sin(a));advance=2*radius*Math.sin(a)+straight*Math.cos(a);}return {tangent,arc,minOffset,straight,advance};}
function fabrication(x) {
  const {angle,radius,width,height,direction,mode,legA,legB,stock,segments}=x;
  if (![angle,radius,width,height,legA].every(Number.isFinite)||angle<1||angle>90||radius<=0||width<=0||height<=0||legA<0||!['horizontal','up','down'].includes(direction)||!['corner','tangent','stock'].includes(mode)||![0,1,2,3,4,5,6].includes(segments)) throw Error('Enter an angle from 1–90°, positive radius, width and height, and a valid first leg.');
  const inner=direction==='horizontal'?radius-width/2:direction==='up'?radius-height:radius;
  const outer=direction==='horizontal'?radius+width/2:direction==='down'?radius+height:radius;
  if(inner<=0)throw Error('Inside radius must be positive: increase the radius or reduce the tray width/height.');
  const a=angle*Math.PI/180, t=radius*Math.tan(a/2), step=segments?a/segments:0, q=segments?radius*Math.tan(step/2):0;
  const developed=segments?2*segments*q:radius*a, gain=2*t-developed;
  const A=mode==='corner'?legA-t:legA;
  let B=mode==='stock'?stock-A-developed:mode==='corner'?legB-t:legB;
  if(!Number.isFinite(A)||!Number.isFinite(B)||A< -1e-9||B< -1e-9)throw Error('Not enough straight leg or stock for this bend and radius.');
  B=Math.max(0,B);
  const first=Math.max(0,A), length=first+developed+B;
  if(mode!=='stock'&&(!Number.isFinite(stock)||stock<=0))throw Error('Enter a positive available stock length.');
  if(length<=0||!Number.isFinite(length))throw Error('Invalid developed length.');
  const endX=first+radius*Math.sin(a)+B*Math.cos(a), endY=radius*(1-Math.cos(a))+B*Math.sin(a);
  const samples=[{x:0,y:0,heading:0},{x:first,y:0,heading:0}];
  if(segments){
    for(let i=0;i<segments;i++){
      const h=i*step, bis=h+step/2;
      samples.push({x:first+radius*Math.sin(h)+q*Math.cos(h),y:radius*(1-Math.cos(h))+q*Math.sin(h),heading:bis,miter:1/Math.cos(step/2)});
    }
  }else{
    for(let i=1;i<24;i++){let h=a*i/24;samples.push({x:first+radius*Math.sin(h),y:radius*(1-Math.cos(h)),heading:h});}
  }
  samples.push({x:first+radius*Math.sin(a),y:radius*(1-Math.cos(a)),heading:a},{x:endX,y:endY,heading:a});
  const points=samples.filter((p,i)=>i===0||Math.hypot(p.x-samples[i-1].x,p.y-samples[i-1].y)>1e-10);
  return {angle,radius,width,height,direction,segments,first,last:B,developed,gain,tangent:t,inner,outer,length,stock,remaining:stock-length,markStart:first,markEnd:first+developed,cornerA:first+t,cornerB:B+t,endX,endY,points,segmentTurns:segments?Array.from({length:segments},(_,i)=>first+q*(2*i+1)):[]};
}
const api={support,bend,fabrication};if(typeof module==='object'&&module.exports)module.exports=api;else g.EWBCableTray=api;
})(typeof window==='object'?window:globalThis);
