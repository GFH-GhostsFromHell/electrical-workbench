'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {pdfViewportScale,pdfCropBox,pictureSize,calibrateReference}=require('../../main/resources/static/installation-route.js');
test('render scale preserves source aspect and is bounded by pixel count and long edge',()=>{
 for(const [w,h] of [[400,300],[4000,3000],[3000,4000],[2000,2000],[10000,1000]]){
  const scale=pdfViewportScale(w,h),rw=Math.floor(w*scale),rh=Math.floor(h*scale);
  assert.ok(rw<=2600&&rh<=2600&&rw*rh<=4000000);
  assert.ok(Math.abs(rw/rh-w/h)<.04);
 }
 assert.equal(pdfViewportScale(400,300),3);
});
test('invalid or extremely narrow PDF page dimensions fail closed',()=>{
 for(const [w,h] of [[0,10],[-1,100],[Infinity,1],[1,100000],[NaN,300]])
  assert.throws(()=>pdfViewportScale(w,h));
});
test('crop normalizes reversed corners without resampling',()=>{
 assert.deepEqual(pdfCropBox(1200,900,{x:1100,y:800},{x:100,y:100}),{x:100,y:100,w:1000,h:700});
 assert.deepEqual(pdfCropBox(1200,900,{x:0,y:0},{x:1200,y:900}),{x:0,y:0,w:1200,h:900});
});
test('crop rejects nonintegers, missing, outside-page and too-small corners',()=>{
 for(const [a,b] of [[null,{x:100,y:100}],[{x:-1,y:0},{x:100,y:100}],[{x:0,y:0},{x:1201,y:200}],[{x:0.5,y:0},{x:100,y:100}],[{x:0,y:0},{x:31,y:100}],[{x:0,y:0},{x:100,y:0}]])
  assert.throws(()=>pdfCropBox(1200,900,a,b));
 assert.throws(()=>pdfCropBox(2600,2600,{x:0,y:0},{x:100,y:100}));
});
test('cropped dimensions feed the same operator-calibrated scale math',()=>{
 const c=pdfCropBox(1200,900,{x:100,y:100},{x:1100,y:800});
 const r=calibrateReference({widthPx:c.w,heightPx:c.h,a:{x:100,y:300},b:{x:600,y:300},knownM:5,stepM:.1});
 assert.equal(r.widthM,10);assert.equal(r.heightM,7);assert.equal(r.columns,100);assert.equal(r.rows,70);
});

test('A photo from any phone opens at a size a room can be chosen on',()=>{
 for(const [w,h] of [[4032,3024],[3024,4032],[8064,6048],[4000,2250],[9000,600],[2600,1538],[1200,900],[2001,2001]]){
  const s=pictureSize(w,h);assert.deepEqual(pdfCropBox(s.w,s.h,{x:0,y:0},{x:s.w,y:s.h}),{x:0,y:0,w:s.w,h:s.h},w+' x '+h);
  assert.ok(Math.abs(s.w/s.h-w/h)<.02*w/h);
 }
 assert.deepEqual(pictureSize(1200,900),{w:1200,h:900});
});
