'use strict';
/* Offline cache for public static Field Suite worksheets only.
   Never cache authenticated API responses, user photos, account pages, or credentials. */
const NAME='ew-field-suite-static-v74';
const ASSETS=['/hardware-lookup.html','/hardware-lookup.js','/hardware-data.js','/hardware-art.js','/receptacle-selector.html','/calculation-status.js','/receptacle-selector.js','/receptacle-data.js','/part-finder.html','/part-finder.js','/part-finder-engine.js','/barcode-reader-core.js','/splitter-planner.html','/splitter-planner.js','/splitter-link.js','/calc-engine.js','/circuit-review-math.js','/calc-modules.js','/complete-circuit.html','/complete-circuit.js','/home-circuits.html','/home-circuits.js','/burial-depth-math.js','/transformer-loads.html','/transformer-loads.js','/calculation-report.html','/calculation-report.js','/saved-records.js','/saved-records.css','/lightning.html','/lightning.js','/lightning-math.js','/equipment-checks.html','/equipment-checks.js','/wire-connector-selector.html','/wire-connector-selector.js','/electrician-calculator.html','/field-suite.html','/drawing-read.js','/drawing-read.css','/drawing-read-engine.js','/text-reader.js','/plan-takeoff.html','/plan-takeoff.css','/plan-takeoff.js','/plan-takeoff-engine.js','/pdf-reader.js','/pdf-reader-worker.js','/pdf-reader-jbig2.js','/pdf-reader-jpeg2000.js','/troubleshooting-kb.html','/bend-calcs.html','/bend-view-3d.js','/bender-calibration.html','/pull-box-calcs.html','/account-sync.js','/conduit-fill.html','/circuit-visual.html','/worksheet-visuals.js','/workbench-theme.js','/workbench-themes.css','/readable-daylight.css','/one-line.html','/one-line.css','/one-line.js','/one-line-engine.js','/one-line-studies.js','/one-line-reports.js','/one-line-exchange.js','/one-line-etap.js','/one-line-panels.js','/one-line-takeoff.js','/one-line-branch.js','/one-line-rules.js','/one-line-model.js','/one-line-schedule.js','/one-line-panel-designer.js','/one-line-panel-designer.css','/ai-assist.js','/ai-assist-engine.js','/ai-assist-tools.js','/ai-assist-workflows.js','/offline-calculators.js','/utility-math.js','/fire-alarm-math.js','/fire-alarm.js','/fire-alarm.html','/fuse-math.js','/device-viewer.js','/fuse-selector.js','/fuse-selector.html','/grounding-math.js','/grounding-bonding.js','/grounding-bonding.html','/utility-tools.js','/utility-tools.css','/conductor-weight.html','/sag-tension.html','/pole-guy.html','/transformer-taps.html','/transformer-connections.html','/service-voltage.html','/unit-conversions.html','/unit-conversions.js','/power-quality.html','/power-quality.css','/power-quality.js'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(NAME).then(cache=>Promise.all(ASSETS.map(path=>fetch(path,{credentials:'same-origin',cache:'reload'}).then(response=>{if(response.ok&&!response.redirected&&new URL(response.url).pathname===path)return cache.put(path,response)}).catch(()=>null)))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('ew-field-suite-static-')&&key!==NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||req.mode==='navigate'&&!ASSETS.includes(new URL(req.url).pathname))return;
 const url=new URL(req.url);
 if(url.origin!==self.location.origin||!ASSETS.includes(url.pathname))return;
 event.respondWith(fetch(req).then(response=>{
  if(response.ok&&response.type==='basic'&&!response.redirected&&new URL(response.url).pathname===url.pathname){
   const clone=response.clone();
   caches.open(NAME).then(cache=>cache.put(req,clone)).catch(()=>{});
  }
  return response;
 }).catch(()=>caches.match(req).then(cached=>cached||caches.match(req,{ignoreSearch:true})).then(cached=>cached||Response.error())));
});
