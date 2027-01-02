#!/usr/bin/env python3
"""Package shared offline worksheets for WKWebView file URLs; keep hosted originals unchanged."""
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from html.parser import HTMLParser
import shutil

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/"portal/src/main/resources/static"
OUT=ROOT/"ios-client/GeneratedWorksheets"
PAGES=["electrician-calculator.html","hardware-lookup.html","circuit-visual.html","pull-box-calcs.html","conduit-fill.html","bend-calcs.html","bender-calibration.html","burial-depth.html","strut-rack-builder.html","motor-starter-selector.html","receptacle-planner.html","termination-torque.html","existing-service-capacity.html","panel-load-balancing.html","industrial-commissioning.html","overhead-layout.html","calculators.html","guided-calculators.html","advanced-calculations.html","power-design.html","service-mast-planner.html","soil-resistivity.html","box-fill.html","cable-tray-planner.html","wire-connector-selector.html","circuit-sizing.html","one-line.html","conductor-weight.html","sag-tension.html","pole-guy.html","transformer-taps.html","transformer-connections.html","service-voltage.html","unit-conversions.html","grounding-bonding.html","fuse-selector.html","receptacle-selector.html","power-quality.html","splitter-planner.html","home-circuits.html","lighting-control.html","relay-trainer.html","complete-circuit.html","part-finder.html","lightning.html","news.html","plan-takeoff.html","installation-route.html","transformer-loads.html","transformer-install.html","generator-install.html","calculation-report.html","health-safety.html","worker-timesheets.html","field-workflows.html","field-suite.html","equipment-checks.html","troubleshooting-kb.html","fire-alarm.html"]
ASSETS=["app-output.js","calculation-flag.js","hardware-lookup.js","hardware-data.js","hardware-art.js","ai-assist.js","ai-assist-engine.js","ai-assist-tools.js","ai-assist-workflows.js","worksheet-visuals.js","electrical-assistant-design-drafts.js","electrical-assistant-wire-groups.js","electrical-assistant-fill-draft.js","electrical-assistant-bend-draft.js","field-workflow-return.js","bend-view-3d.js","workbench-theme.js","workbench-themes.css","readable-daylight.css","tool-directory.json","account-sync.js","burial-depth.js","burial-depth-math.js","underground-appendix.js","strut-rack-builder.js","strut-rack-math.js","motor-drive-selector.js","equipment-visual.js","installation-planner-math.js","installation-planner-view.js","termination-torque.js","industrial-commissioning-math.js","overhead-layout.js","overhead-layout-math.js","project-calculation-records.js","calculation-results.css","offline-calculators.js","calculation-results.js","calculation-status.js","worksheet-actions.js","electrical-assistant-transformer-apply.js","electrical-assistant-box-draft.js","power-design.js","power-design.css","soil-resistivity.js","box-fill-engine.js","box-fill-field.js","cable-tray-math.js","cable-tray-planner.js","wire-connector-selector.js","circuit-review-math.js","circuit-project-print.js","circuit-project-archive.js","one-line.css","one-line.js","one-line-engine.js","one-line-studies.js","one-line-reports.js","one-line-exchange.js","one-line-etap.js","one-line-panels.js","one-line-takeoff.js","one-line-branch.js","one-line-rules.js","one-line-schedule.js","one-line-model.js","one-line-panel-designer.js","one-line-panel-designer.css","utility-math.js","utility-tools.js","utility-tools.css","unit-conversions.js","grounding-math.js","grounding-bonding.js","fuse-math.js","device-viewer.js","receptacle-data.js","receptacle-selector.js","power-quality.js","power-quality.css","fuse-selector.js","splitter-planner.js","splitter-link.js","home-circuits.js","lighting-control.js","lighting-wiring.js","relay-trainer.js","relay-trainer-engine.js","relay-trainer.css","lighting-control-math.js","lighting-control.css","calc-engine.js","calc-modules.js","complete-circuit.js","part-finder.js","part-finder-engine.js","suggested-parts.js","barcode-reader-core.js","lightning.js","lightning-math.js","plan-takeoff.css","plan-takeoff.js","plan-takeoff-engine.js","plan-circuits.js","one-line-plan.js","plan-route-engine.js","plan-route-3d.js","plan-route-pdf.js","plan-route-sample.js","plan-route-walk.js","plan-route.js","installation-route.css","installation-route.js","transformer-loads.js","generator-install-engine.js","generator-install.js","one-line-standby.js","transformer-install-engine.js","transformer-install.js","calculation-report.js","saved-records.js","saved-records.css","worksheet-keep.js","health-safety.js","health-safety-math.js","worker-timesheet.js","field-workflow-engine.js","field-workflow-ui.js","equipment-checks.js","drawing-read.js","drawing-read.css","drawing-read-engine.js","fire-alarm.js","fire-alarm-math.js"]

# Not served as public files. The portal checks the account before it plans a route, and the app checks before it opens the page.
ELSEWHERE={"installation-route.html":ROOT/"portal/src/main/resources/enterprise/installation-route.html"}
# Tier 3 and up. The page asks for these only when the app has said the account holds them, so without an answer they stay closed.
BY_TIER=["plan-route-engine.js","plan-route-3d.js","plan-route-pdf.js","plan-route-sample.js","plan-route-walk.js","plan-route.js"]
# Files the app makes while packaging.
MADE=["pdf-packed.js","text-reader.js"]
# These open PDFs, and two of them read the lettering in pictures. Both readers start from memory.
PDF_PAGES={"plan-takeoff.html","installation-route.html","one-line.html"}
# This one reads printed words from a photo, so it starts the text reader from memory too, without the PDF reader.
WORD_PAGES={"part-finder.html"}
# The only addresses any packaged page may read. lightning.js names the same four.
MAPS="https://geo.weather.gc.ca https://maps-cartes.services.geo.ca https://tiles.maps.eox.at https://geolocator.api.geo.ca"

def packed_pdf():
    """WebKit does not load script modules from files, so the reader travels as text and is opened from memory."""
    read=lambda name:(SOURCE/name).read_text(encoding="utf-8")
    # The worker opens its two picture decoders as separate files, which WebKit refuses there, so they go inside it.
    decoders=""
    for name in ("pdf-reader-jbig2.js","pdf-reader-jpeg2000.js"):
        code=read(name)
        if code.count("export default function")!=1 or code.count("export ")!=1: raise SystemExit("PDF reader changed: check "+name)
        decoders+=json.dumps(name)+":(()=>{"+code.replace("export default function","return function")+"\n})(),"
    worker,changed=re.subn(r"import\(\s*/\*webpackIgnore: true\*/\s*/\*@vite-ignore\*/\s*`\$\{WasmImage\.#_\}\$\{this\._noWasmFilename\}`\)","({default:EWB_DECODERS[this._noWasmFilename]})",read("pdf-reader-worker.js"))
    if changed!=1 or "import(" in worker: raise SystemExit("PDF reader changed: check how the worker opens its decoders")
    # A plain worker, because that is the one kind both WebKit and Chromium start from memory in a page opened from a file.
    end="export{WorkerMessageHandler};"
    if worker.count(end)!=1: raise SystemExit("PDF reader changed: check the end of the worker")
    worker=worker.replace(end,"").replace("import.meta.url","self.location.href")
    if "import.meta" in worker: raise SystemExit("PDF reader changed: import.meta in the worker")
    text={"reader":read("pdf-reader.js"),"decoders":"const EWB_DECODERS={"+decoders+"};\n","worker":worker,"end":end}
    data=json.dumps(text).replace("</","<\\/")
    return """/* Made by prepare-ios-worksheets.py. PDF.js, copyright Mozilla Foundation, Apache License 2.0. */
(function(){const text="""+data+""";let ready=null;
const at=s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}));
window.EWBPackedPdf=()=>ready||=(async()=>{const lib=await import(at(text.reader));
  // Left to itself the reader starts its worker through a second file, which a page opened from a file may not do.
  const own=await new Promise(done=>{let w=null;const stop=()=>{w?.terminate();done(null)},late=setTimeout(stop,8000);try{w=new Worker(at(text.decoders+text.worker));w.onmessage=()=>{clearTimeout(late);w.onmessage=w.onerror=null;done(w)};w.onerror=()=>{clearTimeout(late);stop()}}catch(e){clearTimeout(late);done(null)}});
  if(!own){lib.GlobalWorkerOptions.workerSrc=at(text.decoders+text.worker+text.end);return lib}
  // Each plan gets a worker of its own, closed with the plan, so opening another right away never meets one that is still closing.
  own.terminate();const from=at(text.decoders+text.worker);
  return {...lib,getDocument(plan){const w=new Worker(from),task=lib.getDocument({...plan,worker:lib.PDFWorker.create({port:w})}),close=task.destroy.bind(task);
    task.destroy=async()=>{try{await close()}finally{w.terminate()}};return task}}})();
})();
"""

def packed_text_reader():
    """A page opened from a file cannot start a worker from a file, and reading a photo without one would freeze the screen. So the reader and its data travel inside text-reader.js."""
    read=lambda name:(SOURCE/name).read_text(encoding="utf-8")
    page=read("text-reader.js")
    def swap(text,old,new):
        if text.count(old)!=1: raise SystemExit("Text reader changed: check "+old)
        return text.replace(old,new)
    libraries=read("text-reader-core.js")+"\n;"+read("text-reader-english.js")
    worker=swap(page,"root.importScripts('text-reader-core.js', 'text-reader-english.js');","")
    page=swap(page," && location.protocol !== 'file:'","")
    page=swap(page,"new Worker(src)","new Worker(EWB_READER.worker())")
    page=swap(page,"s.src = near(f)","s.src = f")
    page=swap(page,"await script('text-reader-core.js'); await script('text-reader-english.js');","await script(EWB_READER.libraries());")
    data=json.dumps({"libraries":libraries,"worker":worker}).replace("</","<\\/")
    return """/* Made by prepare-ios-worksheets.py. Includes Tesseract and its English data, Apache License 2.0, and Leptonica, BSD-2-Clause. */
const EWB_READER=(()=>{const text="""+data+""",at=(...s)=>URL.createObjectURL(new Blob(s,{type:'text/javascript'}));
return {worker:()=>at(text.libraries,'\\n;',text.worker),libraries:()=>at(text.libraries)}})();
"""+page

class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets=[]
        self.frames=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="iframe": self.frames.append(a.get("src") or "")
        if tag=="script" and a.get("src"): self.assets.append(a["src"])
        if tag=="link" and a.get("href") and "stylesheet" in a.get("rel","").lower(): self.assets.append(a["href"])

def dependencies(text):
    parser=References()
    parser.feed(text)
    return parser.assets

def frames(text):
    parser=References()
    parser.feed(text)
    return parser.frames

# Match only script and link attributes, not arbitrary JavaScript strings.
TAG=re.compile(r"<(?:script|link)\b[^>]*>",re.I)
ATTR=re.compile(r"""(\b(?:src|href)\s*=\s*)(["'])([^"']+)\2""",re.I)
def localize(tag):
    def replace(m):
        value=m[3]
        u=urlsplit(value)
        if not u.scheme and not u.netloc and u.path.lstrip("/") in ASSETS:
            # No cache-busting query is needed for immutable bundled files.
            value=u.path.lstrip("/")
        return m[1]+m[2]+value+m[2]
    return ATTR.sub(replace,tag[0])

def by_tier(html):
    """Written while the page is read, so the files keep their place among the other deferred scripts."""
    def ask(m): return "<script>if(window.EWBRoutesOpen===true)document.write("+json.dumps(m[0]).replace("</","<\\/")+")</script>"
    return re.sub(r'<script src="(?:'+"|".join(re.escape(n) for n in BY_TIER)+r')" defer></script>',ask,html)

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    for name in ASSETS:
        shutil.copyfile(SOURCE/name,OUT/name)
    (OUT/"pdf-packed.js").write_text(packed_pdf(),encoding="utf-8")
    (OUT/"text-reader.js").write_text(packed_text_reader(),encoding="utf-8")
    for name in PAGES:
        html=TAG.sub(localize,ELSEWHERE.get(name,SOURCE/name).read_text(encoding="utf-8"))
        if name in PDF_PAGES: html=html.replace("</head>",'<script src="pdf-packed.js"></script></head>',1)
        # The packaged worksheet must never send entered project data to a remote endpoint.
        # A page may show another packaged page inside it, such as the circuit preview. Nothing else can be framed.
        framed=frames(html)
        for ref in framed:
            if ref not in PAGES: raise SystemExit(name+": frames a page that is not packaged "+ref)
        frame_source="'self' file:" if framed else "'none'"
        maps=" "+MAPS if name=="lightning.html" else ""
        modules=" blob:" if name in PDF_PAGES|WORD_PAGES else ""
        policy="default-src 'self' file: data: blob:; script-src 'self' file: 'unsafe-inline' 'unsafe-eval'"+modules+"; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data: blob:"+maps+"; connect-src "+(maps.strip() or "'none'")+"; object-src 'none'; frame-src "+frame_source+"; form-action 'none'"
        html,n=re.subn(r"(<head\b[^>]*>)",lambda m:m[0]+'<meta http-equiv="Content-Security-Policy" content="'+policy+'">',html,count=1,flags=re.I)
        if n!=1: raise SystemExit("Missing document head: "+name)
        for ref in dependencies(html):
            if ref not in ASSETS+MADE: raise SystemExit(name+": missing or nonlocal dependency "+ref)
        html=by_tier(html)
        if any(ref in BY_TIER for ref in dependencies(html)): raise SystemExit(name+": loads a Tier 3 file without asking")
        (OUT/name).write_text(html,encoding="utf-8")
    (OUT/"offline-worksheet-manifest.json").write_text(json.dumps({"pages":PAGES,"assets":ASSETS+MADE},indent=2),encoding="utf-8")
    print("Packaged",len(PAGES),"offline worksheets and",len(ASSETS),"local resources")

if __name__=="__main__": main()
