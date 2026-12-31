/*
 * Checked symbols on the runs of a plan, as branch circuits for the Panel Designer. No page code here.
 * Apart from plan-route-engine.js, because counting and circuits are open to every account and routes are not.
 */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, engine = () => node ? require('./plan-takeoff-engine.js') : root.EWBPlan;
const good = (n, zero) => typeof n === 'number' && Number.isFinite(n) && (zero ? n >= 0 : n > 0), round = (n, k = 1000) => Math.round(n * k) / k;

/* ---------- Reviewed symbols to circuits ---------- */

const deviceType = (t, name) => t.kind === 'light' ? 'light' : t.kind === 'box' ? 'jbox' : t.kind === 'switch' ? /\b(4|four)[ -]?way/i.test(name) ? 'switch4' : /\b(3|three)[ -]?way/i.test(name) ? 'switch3' : 'switch1' : /gfc?i/i.test(name) ? 'gfci' : /split/i.test(name) ? 'split' : /t[ -]?slot|20 ?a\b/i.test(name) ? 'tslot' : 'recept';
/** The runs of one page as branch circuits. Every symbol on them must have been checked, and the list is made again from the marks each time. */
function circuits(S, n, now = Date.now()) {
  const E = engine(), page = S.pages?.[n], out = []; if (!page?.runs?.length) throw Error('Plan the runs first.'); let open = 0;
  page.runs.forEach((run, i) => { const marks = run.stops.map(id => page.marks.find(k => k.id === id)).filter(Boolean), types = marks.map(k => S.types.find(t => t.id === k.type)); if (types.some(t => !['receptacle', 'light', 'switch', 'box'].includes(t?.kind))) throw Error('Run ' + (i + 1) + ' has a symbol that does not belong on a branch circuit here. Fire alarm and data stay on their own systems.'); open += marks.filter((k, j) => !E.markReviewed(k, types[j])).length; if (!marks.length) return;
    let legs = null; if (good(page.scale) && page.panel && S.set) { const s = S.set, up = t => page.wall ? 0 : s.up[t.kind] ?? .4; legs = E.runTakeoff({ panel: { ...page.panel, up: page.wall ? 0 : s.up.panel }, stops: marks.map((k, j) => ({ x: k.x + k.w / 2, y: k.y + k.h / 2, up: up(types[j]) })) }, { ...s, ...(page.wall ? { through: 'wall' } : {}), perPx: page.scale, end: s.method === 'bx' ? s.endBx : s.endEmt }).legs; }
    out.push({ name: String(run.name || (types.some(t => t.kind === 'receptacle') ? 'Receptacles' : 'Lights') + ' ' + (i + 1)).slice(0, 60), kind: types.some(t => t.kind === 'light' || t.kind === 'switch') && !types.some(t => t.kind === 'receptacle') ? 'light' : 'recept', devices: marks.map((k, j) => ({ id: k.id, type: deviceType(types[j], types[j].name), name: types[j].name, lenM: legs ? round(legs[j].length, 100) : null })) }); });
  if (open) throw Error('Check the ' + open + ' unreviewed ' + (open === 1 ? 'symbol' : 'symbols') + ' on these runs first.'); const data = { circuitVersion: 1, made: now, plan: String(S.name || '').trim() || 'Plan', page: n + 1, lengths: good(page.scale) ? 'scaled' : 'none', circuits: out }; if (!validCircuits(data, now)) throw Error('These runs could not be sent.'); return data;
}
const KINDS = ['recept', 'split', 'tslot', 'gfci', 'light', 'switch1', 'switch3', 'switch4', 'jbox'];
/** Checked again where it is received. A list older than ten minutes is refused. */
function validCircuits(q, now = Date.now()) { if (q?.circuitVersion !== 1 || typeof q.plan !== 'string' || !q.plan.trim() || !Number.isFinite(q.made) || q.made > now || now - q.made >= 600000 || !['scaled', 'none'].includes(q.lengths) || !Array.isArray(q.circuits) || !q.circuits.length || q.circuits.length > 84) return false; const ids = new Set(); return q.circuits.every(c => typeof c?.name === 'string' && !!c.name.trim() && ['recept', 'light'].includes(c.kind) && Array.isArray(c.devices) && c.devices.length > 0 && c.devices.length <= 60 && c.devices.every(d => typeof d?.id === 'string' && !!d.id && !ids.has(d.id) && !!ids.add(d.id) && KINDS.includes(d.type) && (d.lenM === null && q.lengths === 'none' || q.lengths === 'scaled' && good(d.lenM, true)))); }
// Count only: no drawing pixels, coordinates, measured route or equipment ratings
// leave the Plan Takeoff tool. Advanced on-plan routing keeps its existing gate.
const LIGHT_COUNT_KEY = 'ewb.planTakeoff.lighting.v1', LIGHT_TTL = 600000;
function regularGrid(marks) {
  const median = a => [...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
  const tolX = Math.max(.5, median(marks.map(p=>p.w))*.6), tolY = Math.max(.5, median(marks.map(p=>p.h))*.6);
  const points = marks.map(p=>({x:p.x+p.w/2,y:p.y+p.h/2})).sort((a,b)=>a.y-b.y || a.x-b.x);
  const bands = [];
  for (const p of points) {
    const band = bands.at(-1);
    if (band && Math.abs(p.y-band[0].y)<=tolY) band.push(p); else bands.push([p]);
  }
  if (bands.length>20 || bands[0].length>40 || bands.some(b=>b.length!==bands[0].length)) return null;
  bands.forEach(b=>b.sort((a,z)=>a.x-z.x));
  const xs = bands[0].map(p=>p.x), ys = bands.map(b=>b.reduce((s,p)=>s+p.y,0)/b.length);
  const uniform = (a,tol) => {
    const gaps=a.slice(1).map((v,i)=>v-a[i]); if (!gaps.length) return true;
    const m=median(gaps); return m>tol*1.5 && gaps.every(g=>g>tol*1.5&&Math.abs(g-m)<=Math.max(tol,m*.2));
  };
  if (!uniform(xs,tolX)||!uniform(ys,tolY)||bands.some(b=>b.some((p,i)=>Math.abs(p.x-xs[i])>tolX))) return null;
  return { rows:bands.length, columns:xs.length };
}
/** One selected, human-checked ordinary-light symbol type on the active page.
 * Review means the symbol was checked, not that the entire drawing is complete.
 */
function lightingCount(state, pageIndex, typeId, now=Date.now()) {
  const page=state?.pages?.[pageIndex], t=state?.types?.find(q=>q.id===typeId);
  if (!Number.isSafeInteger(pageIndex)||pageIndex<0||!page||t?.kind!=='light') throw Error('Choose an ordinary lighting symbol type on this page.');
  const marks=(Array.isArray(page.marks)?page.marks:[]).filter(k=>k.type===typeId), E=engine();
  if (!marks.length||marks.length>800) throw Error('Choose 1–800 fixtures of one type for this layout.');
  if (new Set(marks.map(k=>k.id)).size!==marks.length||marks.some(k=>!E.markReviewed(k,t))) throw Error('Check every symbol of this lighting type on the current page first.');
  const q={lightingCountVersion:1,made:now,page:pageIndex+1,fixtureType:String(t.name).trim().slice(0,60),count:marks.length,grid:regularGrid(marks)};
  if (!validLightingCount(q,now)) throw Error('This fixture count could not be passed on.');
  return q;
}
function validLightingCount(q, now=Date.now()) {
  const n=q?.count, g=q?.grid;
  return q?.lightingCountVersion===1 && Number.isFinite(q.made)&&q.made<=now&&now-q.made<LIGHT_TTL &&
    Number.isSafeInteger(q.page)&&q.page>0&&typeof q.fixtureType==='string'&&q.fixtureType.trim().length>0&&q.fixtureType.length<=60&&
    Number.isSafeInteger(n)&&n>=1&&n<=800&&(g===null||Number.isSafeInteger(g?.rows)&&g.rows>=1&&g.rows<=20&&Number.isSafeInteger(g?.columns)&&g.columns>=1&&g.columns<=40&&g.rows*g.columns===n);
}
const api = { circuits, validCircuits, lightingCount, validLightingCount, LIGHT_COUNT_KEY };
if (node) module.exports = api; else root.EWBPlanCircuitList = api;
})(typeof window !== 'undefined' ? window : globalThis);
