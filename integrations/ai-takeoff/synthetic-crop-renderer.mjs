// Synthetic-only Node adapter. Browser-local rendering is a separate integration
// gate; use the exact approved PDF.js package and temporary CI canvas library.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
export function createSyntheticCropRenderer(pdfjsRoot){
 const require=createRequire(resolve(pdfjsRoot,'legacy/build/pdf.mjs'));
 const {createCanvas}=require('@napi-rs/canvas');
 return async (page,region,scale)=>{
  const width=region.w*scale,height=region.h*scale;
  const canvas=createCanvas(width,height),canvasContext=canvas.getContext('2d');
  const viewport=page.getViewport({scale});
  await page.render({canvas,canvasContext,viewport,transform:[1,0,0,1,-region.x*scale,-region.y*scale],background:'rgb(255,255,255)'}).promise;
  return {width,height,data:canvasContext.getImageData(0,0,width,height).data};
 };
}
