// Local-only, operator-selected isolated shape matching. Not OCR, a trained
// classifier, or assurance all symbols were found. Operates on rendered ink,
// so both vector drawings and raster images can be candidates.
const MAX_PIXELS=2000000, GRID=16, MAX_COMPONENTS=10000, MAX_MATCHES=500;
const SCALE=2, THRESHOLD=160, MIN_SCORE=.85, MIN_SIZE=6, MAX_SIZE=128;
const fail=msg=>{throw Error(msg)};
const finite=Number.isFinite;
export function checkGraphicSelection(region,graphics,legend){
 if(!graphics||typeof graphics!=='object'||!Object.values(legend).includes(graphics.category))fail('Choose a symbol category from the explicit legend.');
 const {x,y,w,h}=graphics.template??{};
 if(![region.x,region.y,region.w,region.h].every(Number.isInteger)||
    region.w*region.h*SCALE*SCALE>MAX_PIXELS)fail('Graphical crop must have whole PDF-point dimensions and at most 2 million rendered pixels.');
 if(![x,y,w,h].every(finite)||x<0||y<0||w<4||h<4||w>64||h>64||x+w>region.w||y+h>region.h)fail('Select one isolated symbol with a small crop-relative example box.');
 return {category:graphics.category,template:{x,y,w,h},scale:SCALE,threshold:THRESHOLD,minOverlap:MIN_SCORE,method:'isolated-raster-ink-shape-template'};
}
const overlap=(a,b)=>{let both=0,either=0;for(let i=0;i<a.length;i++){if(a[i]||b[i])either++;if(a[i]&&b[i])both++;}return either?both/either:0;};
export function findGraphicMatches(raster,region,settings){
 const {width,height,data}=raster??{};
 if(width!==region.w*SCALE||height!==region.h*SCALE||!Number.isInteger(width)||!Number.isInteger(height)||
    width<1||height<1||width*height>MAX_PIXELS||!(data instanceof Uint8Array||data instanceof Uint8ClampedArray)||data.length!==width*height*4)fail('Invalid bounded RGBA crop.');
 // Composite alpha onto white; use luminance, not a guessed vector path format.
 const mask=new Uint8Array(width*height),queue=new Int32Array(width*height);
 for(let i=0;i<mask.length;i++){const j=i*4,alpha=data[j+3]/255,lum=(.2126*data[j]+.7152*data[j+1]+.0722*data[j+2])*alpha+255*(1-alpha);if(lum<=THRESHOLD)mask[i]=1;}
 const t=settings.template,left=t.x*SCALE,top=t.y*SCALE,right=(t.x+t.w)*SCALE,bottom=(t.y+t.h)*SCALE;
 const components=[];let example=null,componentCount=0;
 for(let origin=0;origin<mask.length;origin++){
  if(mask[origin]!==1)continue;
  if(++componentCount>MAX_COMPONENTS)fail('Too many ink components; narrow the selected plan crop.');
  let count=1,head=0,minX=width,minY=height,maxX=-1,maxY=-1,touchesExample=false;
  queue[0]=origin;mask[origin]=2;
  while(head<count){
   const p=queue[head++],x=p%width,y=Math.floor(p/width);
   if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
   if(x>=left&&x<right&&y>=top&&y<bottom)touchesExample=true;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue;
    const nx=x+dx,ny=y+dy;if(nx<0||nx>=width||ny<0||ny>=height)continue;
    const np=ny*width+nx;if(mask[np]===1){mask[np]=2;queue[count++]=np;}
   }
  }
  const w=maxX-minX+1,h=maxY-minY+1,clipped=minX===0||minY===0||maxX===width-1||maxY===height-1;
  const eligible=!clipped&&w>=MIN_SIZE&&h>=MIN_SIZE&&w<=MAX_SIZE&&h<=MAX_SIZE;
  if(touchesExample&&(!eligible||minX<left||minY<top||maxX>=right||maxY>=bottom||example))fail('Example must contain exactly one complete, isolated ink shape.');
  if(!eligible)continue;
  const signature=new Uint8Array(GRID*GRID);
  for(let i=0;i<count;i++){const p=queue[i],x=p%width-minX,y=Math.floor(p/width)-minY;signature[Math.min(GRID-1,Math.floor(y*GRID/h))*GRID+Math.min(GRID-1,Math.floor(x*GRID/w))]=1;}
  const component={x:minX,y:minY,w,h,signature};
  components.push(component);if(touchesExample)example=component;
 }
 if(!example)fail('No complete isolated ink shape inside the example box.');
 const matches=[];
 for(const c of components){
  // Same drawing and orientation only. No arbitrary rotation, scale or
  // merging of multi-part, connected or partially obscured symbols.
  if(Math.abs(c.w/example.w-1)>.2||Math.abs(c.h/example.h-1)>.2)continue;
  const score=overlap(c.signature,example.signature);
  if(score<MIN_SCORE)continue;
  if(matches.length>=MAX_MATCHES)fail('Too many graphical matches; narrow the selected plan crop.');
  matches.push({x:region.x+(c.x+c.w/2)/SCALE,y:region.y+(c.y+c.h/2)/SCALE,
    bounds:{x:region.x+c.x/SCALE,y:region.y+c.y/SCALE,w:c.w/SCALE,h:c.h/SCALE},
    similarity:Math.round(score*1000)/1000,isSelectedExample:c===example});
 }
 return {matches,inkComponents:componentCount,coverage:'isolated-ink-shapes-only-manual-coverage-review-required'};
}
