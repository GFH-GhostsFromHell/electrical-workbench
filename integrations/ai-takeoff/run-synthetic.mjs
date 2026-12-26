// Reproducible, isolated synthetic example. Does not accept user PDFs or make network requests.
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {extractAnnotatedTakeoff,reviewAnnotatedTakeoff,sha256Hex} from './annotated-takeoff.mjs';
import {syntheticCondoPdf,fixtureSelections,fixtureLegend,fixtureGraphicsSelections} from './synthetic-condo.mjs';
import {assemblyEstimateHandoff} from './assembly-estimate-handoff.mjs';
import {desktopEstimateHandoff} from './desktop-estimate-handoff.mjs';
import {reviewedQuantityCsv} from './reviewed-quantity-export.mjs';
import {createSyntheticCropRenderer} from './synthetic-crop-renderer.mjs';
const [mode,output,reviewFile,estimateConfig]=process.argv.slice(2);
const graphics=mode?.endsWith('-graphics'),reviewMode=mode?.startsWith('review');
if(!['extract','review','extract-graphics','review-graphics'].includes(mode)||!output||(reviewMode&&!reviewFile)||(!reviewMode&&estimateConfig))throw Error('Usage: node run-synthetic.mjs extract[-graphics] OUTPUT_DIR | review[-graphics] OUTPUT_DIR REVIEW_JSON [ESTIMATE_CONFIG_JSON]');
const root=process.env.PDFJS_ROOT;
if(!root||!process.env.PDFJS_EXPECTED_VERSION)throw Error('PDFJS_ROOT and PDFJS_EXPECTED_VERSION are required. Use the approved renderer version in CI; local legacy renderer is synthetic-only.');
const lib=await import(pathToFileURL(resolve(root,'legacy/build/pdf.mjs')).href);
if(lib.version!==process.env.PDFJS_EXPECTED_VERSION)throw Error('Unexpected renderer version.');
const bytes=syntheticCondoPdf();
const task=lib.getDocument({data:bytes.slice(),enableXfa:false,disableFontFace:true,useSystemFonts:false,useWasm:false,isEvalSupported:false,maxImageSize:16000000,standardFontDataUrl:resolve(root,'standard_fonts')+'/'});
let draft;
try{draft=await extractAnnotatedTakeoff(await task.promise,graphics?fixtureGraphicsSelections:fixtureSelections,fixtureLegend,{sourceSha256:await sha256Hex(bytes),...(graphics?{revision:'G1',renderSymbolCrop:createSyntheticCropRenderer(root)}:{})});}finally{await task.destroy();}
const json=(filename,value)=>writeFile(join(output,filename),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
await mkdir(output,{recursive:true});
if(!reviewMode){
 await writeFile(join(output,'synthetic-condo.pdf'),bytes,{flag:'wx'});
 await json('draft.json',draft);
 await json('review-template.json',{reviewKey:draft.reviewKey,devices:draft.devices.map(({id,tag})=>({id,action:'pending',reason:'',...(tag===null?{tag:'',reference:null}:{})})),schedule:draft.schedule.map(({id})=>({id,action:'pending',reason:''})),additions:[]});
 console.log(`${draft.devices.length} device candidates, ${draft.schedule.length} schedule candidates; no accepted quantities.`);
}else{
 const review=JSON.parse(await readFile(reviewFile,'utf8'));
 // Pending values are represented by omitted decisions; no blanket auto-accept.
 if(!Array.isArray(review.devices)||!Array.isArray(review.schedule))throw Error('Expected device and schedule decision arrays.');
 const report=reviewAnnotatedTakeoff(draft,{...review,devices:review.devices.filter(x=>x.action!=='pending'),schedule:review.schedule.filter(x=>x.action!=='pending')});
 const csv=reviewedQuantityCsv(report);
 const {csv:estimateCsv,...estimateMetadata}=desktopEstimateHandoff(report);
 const config=estimateConfig?JSON.parse(await readFile(estimateConfig,'utf8')):null;
 const assembly=estimateConfig?assemblyEstimateHandoff(report,config?.assemblies,config?.catalogue):null;
 await json('reviewed-report.json',report);
 await writeFile(join(output,'reviewed-quantities.csv'),csv,{flag:'wx'});
 await writeFile(join(output,'desktop-estimate.csv'),estimateCsv,{flag:'wx'});
 await json('desktop-estimate-metadata.json',estimateMetadata);
 if(assembly){
  const {csv:assemblyCsv,...assemblyMetadata}=assembly;
  await json('assembly-estimate-metadata.json',assemblyMetadata);
  if(assemblyCsv!==null)await writeFile(join(output,'assembly-estimate.csv'),assemblyCsv,{flag:'wx'});
 }
 console.log(JSON.stringify({reviewedCounts:report.reviewedCounts,pendingDeviceReviews:report.pendingDeviceReviews,pendingScheduleReviews:report.pendingScheduleReviews,coverage:report.coverage}));
}
