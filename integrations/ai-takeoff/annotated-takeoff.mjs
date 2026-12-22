// Offline experiment. Not wired to a Workbench route, provider, or calculation engine.
import planner from '../../portal/src/main/resources/static/installation-route.js';
import {checkGraphicSelection,findGraphicMatches} from './graphic-symbol-matching.mjs';
// Coordinates are PDF.js scale-1 viewport points, origin top left; NOT site metres.
const MAX_PAGES = 100, MAX_ITEMS = 20000, MAX_TOTAL = 100000, MAX_TEXT = 512;
const CATEGORIES = new Set(['receptacle', 'lighting', 'fire-alarm', 'panel', 'equipment']);
const TAG = /^([A-Z]{1,8})-([0-9]{1,6})$/;
const PLAN_LABEL = /^([A-Z]{1,8}-[0-9]{1,6})(?:\s+([A-Z][A-Z0-9-]{0,11}):([0-9]{1,3}))?$/;
const PANEL = /^[A-Z][A-Z0-9-]{0,11}$/;
const fail = msg => { throw new Error(msg); };
const SHA256 = /^[0-9a-f]{64}$/;
export async function sha256Hex(bytes) {
  if (!(bytes instanceof Uint8Array)) fail('Expected byte array to hash.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
}
const finite = Number.isFinite;
const validCircuit = n => Number.isInteger(n) && n >= 1 && n <= 999;
const circuitNumber = value => /^\d{1,3}$/.test(value) && validCircuit(Number(value)) ? Number(value) : null;
function checkedLegend(legend) {
  const entries = Object.entries(legend ?? {});
  if (!entries.length || entries.length > 16 || entries.some(([prefix, category]) => !/^[A-Z]{1,8}$/.test(prefix) || !CATEGORIES.has(category))) fail('Explicit tag legend required.');
  return Object.fromEntries(entries.sort(([a],[b])=>a.localeCompare(b)));
}
function checkedRegion(s, viewport) {
  const { x, y, w, h } = s.region ?? {};
  if (![x, y, w, h, viewport.width, viewport.height].every(finite) || viewport.width > 20000 || viewport.height > 20000 || x < 0 || y < 0 || w < 10 || h < 10 || x + w > viewport.width || y + h > viewport.height) fail('Selection must be inside the scale-1 page viewport.');
  if (s.kind === 'schedule') {
    if (!PANEL.test(s.panel ?? '') || !Array.isArray(s.columns) || s.columns.length !== 2 || !s.columns.every(finite) || !(x < s.columns[0] && s.columns[0] < s.columns[1] && s.columns[1] < x+w)) fail('Explicit schedule panel and three column regions required.');
  }
  return { x, y, w, h };
}
const inRegion = (r, x, y) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;

// Reject rotated/vertical text rather than guessing its row. Page rotation is
// applied by the viewport; cropped title/legend text cannot enter selected plan.
function positioned(item, viewport, region) {
  if (typeof item.str !== 'string' || !item.str.trim()) return null;
  if (item.str.length > MAX_TEXT) return { unsupported: true };
  const m = item.transform, v = viewport.transform;
  if (!Array.isArray(m) || m.length !== 6 || !m.every(finite) || !finite(item.width) || !finite(item.height) || item.width < 0 || item.height < 0) return { unsupported: true };
  const [x, y] = viewport.convertToViewportPoint(m[4], m[5]);
  if (!inRegion(region, x, y)) return null;
  const dx = v[0]*m[0] + v[2]*m[1], dy = v[1]*m[0] + v[3]*m[1];
  if (item.dir === 'ttb' || !(dx > 0) || Math.abs(dy) > dx*.02) return { unsupported: true };
  const width = item.width * viewport.scale, height = item.height * viewport.scale;
  if (!inRegion(region, x+width, y-height)) return { unsupported: true };
  return { text: item.str.trim().replace(/\s+/g, ' '), x, y, width };
}
// The existing measured-route calibrator is the authority. Points are crop-relative
// scale-1 PDF viewport points (not raster pixels), and grid rounding is reported
// separately. We never turn a tag position into a physical route or length.
function checkedCalibration(selection,region) {
  if (selection.calibration===undefined) return null;
  const c=selection.calibration;
  if(selection.kind!=='plan'||!c||c.confirmed!==true) fail('Confirm a known two-point plan reference explicitly.');
  const {a,b,knownM,stepM}=c;
  const result=planner.calibrateReference({widthPx:region.w,heightPx:region.h,a,b,knownM,stepM});
  return {confirmed:true,a:{x:a.x,y:a.y},b:{x:b.x,y:b.y},knownM,stepM,...result,method:'operator-confirmed-two-point-reference'};
}
function checkedRevision(revision) {
  if(revision===undefined) return null;
  if(typeof revision!=='string'||!revision.trim()||revision.length>80||/[\x00-\x1f\x7f]/.test(revision))fail('Invalid drawing revision label.');
  return revision.trim();
}
async function readSelection(page, selection, budget) {
  const viewport = page.getViewport({ scale: 1 });
  const region = checkedRegion(selection, viewport), items = [];
  let pageItems = 0, unsupported = 0;
  const reader = page.streamTextContent({ includeMarkedContent: false }).getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const item of value.items) {
        if (++pageItems > MAX_ITEMS || ++budget.items > MAX_TOTAL) fail('Text item limit exceeded; narrow the document.');
        const positionedItem = positioned(item, viewport, region);
        if (positionedItem?.unsupported) unsupported++;
        else if (positionedItem) items.push(positionedItem);
      }
    }
  } catch (error) { await reader.cancel().catch(() => {}); throw error; }
  finally { reader.releaseLock(); }
  items.sort((a,b) => a.y-b.y || a.x-b.x);
  return { items, unsupported, region, pageWidth: viewport.width, pageHeight: viewport.height };
}
function planCandidates(items, selection, legend) {
  const devices = [], unmatched = [];
  for (const item of items) {
    const match = PLAN_LABEL.exec(item.text), tag = match?.[1], category = tag && legend[TAG.exec(tag)[1]];
    const circuit = match?.[2] ? circuitNumber(match[3]) : null;
    if (!category || (match?.[2] && circuit === null)) { unmatched.push(item); continue; }
    devices.push({ id: `D${selection.page}-${devices.length+1}`, page: selection.page, x: item.x, y: item.y, sourceText: item.text, tag, category,
      reference: match[2] ? { panel: match[2], circuit } : null, evidence: 'explicit-vector-text-tag', status: 'unreviewed' });
  }
  return { devices, unmatched };
}
function scheduleCandidates(items, selection) {
  const rows = [], unmatched = [], groups = [];
  for (const item of items) {
    const row = groups.at(-1);
    // Compare with the first baseline, never chain drift across adjacent rows.
    if (row && Math.abs(item.y-row.y) <= 2) row.items.push(item);
    else groups.push({y:item.y, items:[item]});
  }
  const [desc, breaker] = selection.columns;
  for (const group of groups) {
    const cells = [[], [], []]; let crosses = false;
    for (const item of group.items) {
      const col = item.x < desc ? 0 : item.x < breaker ? 1 : 2;
      if (col < 2 && item.x+item.width > selection.columns[col]) crosses = true;
      cells[col].push(item.text);
    }
    const values = cells.map(cell=>cell.join(' ')), [ckt, description, rating] = values;
    if (values.join('|').toUpperCase() === 'CKT|DESCRIPTION|BREAKER' && !crosses) continue;
    const circuit = circuitNumber(ckt);
    if (crosses || cells[0].length !== 1 || cells[2].length !== 1 || circuit === null || !description || description.length > 120 || !/^(?:[1-9]\d{0,3}\s?A|--)$/.test(rating)) { unmatched.push({y:group.y, cells:values}); continue; }
    rows.push({id:`S${selection.page}-${rows.length+1}`, page:selection.page, y:group.y, panel:selection.panel, circuit,
      description, breakerLabel:rating, sourceCells:values, evidence:'explicit-vector-schedule-row', status:'unreviewed'});
  }
  return {rows, unmatched};
}

/** Consume an already-open local PDF.js document. One explicit region per page.
 * Optional local raster template matches require explicit example/category and a bounded renderer.
 * No automatic scale, OCR, broad symbol classification, network, or inferred associations.
 * This is a synthetic-data prototype, not an arbitrary-PDF intake security boundary.
 */
export async function extractAnnotatedTakeoff(document, selections, tagLegend, {sourceSha256, revision, renderSymbolCrop} = {}) {
  // The intake owner hashes the ORIGINAL file before handing its bytes to PDF.js.
  if (typeof sourceSha256!=='string' || !SHA256.test(sourceSha256)) fail('Original document SHA-256 required.');
  const legend = checkedLegend(tagLegend), revisionLabel=checkedRevision(revision);
  if (!Number.isInteger(document?.numPages) || document.numPages < 1 || document.numPages > MAX_PAGES || typeof document.getPage !== 'function') fail('Expected local PDF document with 1–100 pages.');
  if (!Array.isArray(selections) || !selections.length || selections.length > document.numPages) fail('Choose explicit page regions.');
  const graphicPages=selections.filter(s=>s?.graphics!==undefined);
  if(graphicPages.length>4||graphicPages.some(s=>s.kind!=='plan')||(graphicPages.length&&typeof renderSymbolCrop!=='function'))fail('Graphical matching requires a bounded local renderer and at most four selected plan pages.');
  const seen = new Set();
  for (const s of selections) {
    if (!Number.isInteger(s?.page) || s.page < 1 || s.page > document.numPages || seen.has(s.page) || !['plan','schedule'].includes(s.kind)) fail('Select each page at most once and identify its role.');
    seen.add(s.page);
  }
  const draft = {schemaVersion:2, method:graphicPages.length?'explicit-vector-text-and-local-raster-template':'explicit-vector-text-only', sourceSha256, sourcePages:document.numPages, revision:revisionLabel, legend, selections:[], devices:[], schedule:[], pages:[]};
  const budget = {items:0};
  for (const selection of [...selections].sort((a,b)=>a.page-b.page)) {
    const page = await document.getPage(selection.page);
    const {items, unsupported, region, pageWidth, pageHeight} = await readSelection(page, selection, budget);
    const calibration=checkedCalibration(selection,region);
    if(calibration&&!revisionLabel)fail('A confirmed calibration requires a drawing revision label.');
    const graphics=selection.graphics===undefined?null:checkGraphicSelection(region,selection.graphics,legend);
    const graphical=graphics?findGraphicMatches(await renderSymbolCrop(page,region,graphics.scale),region,graphics):null;
    draft.selections.push({page:selection.page,kind:selection.kind,region,...(graphics?{graphics}:{}),...(calibration?{calibration}:{}),...(selection.kind==='schedule'?{panel:selection.panel,columns:[...selection.columns]}:{})});
    const result = selection.kind === 'plan' ? planCandidates(items, selection, legend) : scheduleCandidates(items, selection);
    draft.devices.push(...(result.devices ?? []));
    if(graphical)graphical.matches.forEach((match,index)=>draft.devices.push({id:`G${selection.page}-${index+1}`,page:selection.page,x:match.x,y:match.y,
      bounds:match.bounds,similarity:match.similarity,isSelectedExample:match.isSelectedExample,sourceText:null,tag:null,category:graphics.category,
      reference:null,evidence:'isolated-raster-shape-template',status:'unreviewed'}));
    draft.schedule.push(...(result.rows ?? []));
    draft.pages.push({page:selection.page, kind:selection.kind, region, pageWidth, pageHeight,
      ...(calibration?{calibration}:{}), textItems:items.length, unsupportedTextItems:unsupported, unmatched:result.unmatched,
      ...(graphical?{graphicalCandidates:graphical.matches.length,inkComponents:graphical.inkComponents}:{}),
      coverage:graphical?graphical.coverage:!items.length?'no-readable-selected-text-manual-review-required':'text-only-manual-coverage-review-required'});
  }
  // Recompute on every extraction; binds review to source bytes, selection,
  // legend and the exact extracted evidence. This is a stale-edit guard, not
  // an authorization signature; keep the live extraction state trusted.
  const reviewKey = await sha256Hex(new TextEncoder().encode(JSON.stringify(draft)));
  return {...draft,reviewKey};
}

function decisionsFor(items, decisions) {
  if (!Array.isArray(decisions) || decisions.length > items.length) fail('Invalid review decisions.');
  const allowed = new Set(items.map(x=>x.id)), out = new Map();
  for (const item of decisions) {
    if (!allowed.has(item?.id) || out.has(item.id) || !['accept','reject'].includes(item.action)) fail('Each review decision must identify one known item exactly once.');
    if (typeof item.reason !== 'string' || !item.reason.trim() || item.reason.length > 240) fail('Review reason required.');
    out.set(item.id,item);
  }
  return out;
}
function checkTag(tag, legend) {
  const prefix = typeof tag === 'string' && TAG.exec(tag)?.[1];
  if (!prefix || !Object.hasOwn(legend,prefix)) fail('Use an explicit tag in the selected legend.');
  return legend[prefix];
}
function checkReference(ref) {
  if (ref === null) return null;
  if (!ref || !PANEL.test(ref.panel ?? '') || !validCircuit(ref.circuit)) fail('Invalid explicit panel/circuit reference.');
  return {panel:ref.panel,circuit:ref.circuit};
}
const circuitKey = ref => `${ref.panel}:${ref.circuit}`;

/** Recompute the report from a draft plus explicit review decisions. Original
 * evidence is retained; rejected/pending candidates NEVER enter counts. Manual
 * additions must specify a position in a selected plan and a reason. Duplicate
 * accepted tags are excluded until the operator resolves their identity.
 */
export function reviewAnnotatedTakeoff(draft, {reviewKey, devices=[], schedule=[], additions=[]} = {}) {
  if (draft?.schemaVersion !== 2 || !SHA256.test(draft.reviewKey??'') || !SHA256.test(draft.sourceSha256??'') || !Array.isArray(draft.devices) || !Array.isArray(draft.schedule) || !Array.isArray(draft.pages)) fail('Expected extraction draft.');
  if (![devices,schedule,additions].every(Array.isArray)) fail('Expected review decision arrays.');
  if ((reviewKey!==undefined || devices.length || schedule.length || additions.length) && reviewKey!==draft.reviewKey) fail('Review snapshot mismatch; review the current drawing and selection again.');
  const legend = checkedLegend(draft.legend), deviceReview = decisionsFor(draft.devices, devices), scheduleReview = decisionsFor(draft.schedule,schedule);
  const reviewed = draft.devices.map(source => {
    const decision = deviceReview.get(source.id);
    if (!decision) return {...source};
    if (decision.action==='reject') return {...source,status:'rejected',reason:decision.reason};
    const tag = decision.tag ?? source.tag;
    return {...source,originalTag:source.tag,originalReference:source.reference,tag,category:checkTag(tag,legend),reference:checkReference(Object.hasOwn(decision,'reference')?decision.reference:source.reference),status:'accepted',reason:decision.reason};
  });
  if (!Array.isArray(additions) || additions.length > 5000) fail('Manual addition limit exceeded.');
  for (const [i,a] of additions.entries()) {
    const plan = draft.pages.find(p=>p.page===a.page && p.kind==='plan');
    if (!plan || ![a.x,a.y].every(finite) || !inRegion(plan.region,a.x,a.y) || typeof a.reason!=='string' || !a.reason.trim() || a.reason.length>240) fail('Manual additions need a selected plan position and reason.');
    reviewed.push({id:`M${i+1}`,page:a.page,x:a.x,y:a.y,tag:a.tag,category:checkTag(a.tag,legend),reference:checkReference(a.reference??null),evidence:'manual-marker',status:'accepted',reason:a.reason});
  }
  const reviewedSchedule = draft.schedule.map(source => {
    const decision = scheduleReview.get(source.id);
    if (!decision) return {...source};
    if (decision.action==='reject') return {...source,status:'rejected',reason:decision.reason};
    const panel = decision.panel ?? source.panel, circuit = decision.circuit ?? source.circuit;
    const description = decision.description ?? source.description, breakerLabel = decision.breakerLabel ?? source.breakerLabel;
    if (!PANEL.test(panel) || !validCircuit(circuit) || typeof description!=='string' || !description.trim() || description.length>120 || typeof breakerLabel!=='string' || !/^(?:[1-9]\d{0,3}\s?A|--)$/.test(breakerLabel)) fail('Invalid reviewed schedule values.');
    return {...source, panel,circuit,description,breakerLabel,status:'accepted',reason:decision.reason,original:{panel:source.panel,circuit:source.circuit,description:source.description,breakerLabel:source.breakerLabel}};
  });
  const frequencies = new Map(), circuitRows = new Map();
  // Even an unreviewed occurrence of the same tag needs identity resolution.
  for (const d of reviewed.filter(d=>d.status!=='rejected'&&typeof d.tag==='string')) frequencies.set(d.tag,(frequencies.get(d.tag)??0)+1);
  // An unreviewed duplicate row must not silently turn a reference into a match.
  for (const row of reviewedSchedule.filter(r=>r.status!=='rejected')) {
    const key = circuitKey(row); if (!circuitRows.has(key)) circuitRows.set(key,[]); circuitRows.get(key).push(row);
  }
  const counts = {}, countsByPage = {}, associations = [], grouped = new Map();
  for (const d of reviewed) {
    if (d.status!=='accepted') continue;
    if (frequencies.get(d.tag)>1) { d.status='duplicate-needs-review'; continue; }
    counts[d.category]=(counts[d.category]??0)+1;
    const page = countsByPage[d.page]??={}; page[d.category]=(page[d.category]??0)+1;
    const rows = d.reference ? circuitRows.get(circuitKey(d.reference))??[] : [];
    let state = d.category==='fire-alarm' ? 'separate-system-no-power-association' : !d.reference ? 'no-explicit-reference' : rows.length>1 ? 'ambiguous-schedule' : !rows.length ? 'missing-schedule-row' : rows[0].status!=='accepted' ? 'schedule-review-required' : 'explicit-reviewed-match';
    associations.push({deviceId:d.id,tag:d.tag,reference:d.reference,state,scheduleId:state==='explicit-reviewed-match'?rows[0].id:null});
    const pageSelection=draft.selections?.find(p=>p.page===d.page&&p.kind==='plan');
    const cal=pageSelection?.calibration;
    if(cal) d.cropPositionM={x:(d.x-pageSelection.region.x)*cal.scale,y:(d.y-pageSelection.region.y)*cal.scale,kind:'approximate-tag-or-manual-marker-position-from-crop-origin'};
    // Group only accepted reviewed device identifiers, not boxes/cables or guessed circuit loads.
    const key=JSON.stringify([d.page,d.category,state,state==='explicit-reviewed-match'?d.reference:null]);
    let row=grouped.get(key);
    if(!row){row={page:d.page,category:d.category,associationState:state,reference:state==='explicit-reviewed-match'?d.reference:null,unit:'device',quantity:0,sourceDeviceIds:[]};grouped.set(key,row);}
    row.quantity++;row.sourceDeviceIds.push(d.id);
  }
  return {schemaVersion:2,method:draft.method,sourceSha256:draft.sourceSha256,reviewKey:draft.reviewKey,revision:draft.revision??null,reviewedCounts:counts,countsByPage,reviewedDeviceQuantityRows:[...grouped.values()],devices:reviewed,schedule:reviewedSchedule,associations,
    pendingDeviceReviews:reviewed.filter(x=>x.status==='unreviewed').length,
    duplicateDeviceTags:[...frequencies].filter(([,n])=>n>1).map(([tag])=>tag),
    pendingScheduleReviews:reviewedSchedule.filter(x=>x.status==='unreviewed').length,
    coverage:'incomplete-until-operator-verifies-all-symbols-and-pages',
    limitations:[draft.method==='explicit-vector-text-and-local-raster-template'?'Graphical candidates match one isolated operator example only; similarity is not probability. No OCR, automatic identity, or guaranteed coverage. Resolve text/shape overlaps manually.':'Vector text tags only; no graphical symbol detection or OCR.','PDF point locations; optional confirmed crop-relative tag positions are estimates only, not routes or cable lengths.','Printed breaker labels are not electrical sizing or approval.','Fire alarm devices are not assigned to power circuits.']};
}
