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
const api = { circuits, validCircuits };
if (node) module.exports = api; else root.EWBPlanCircuitList = api;
})(typeof window !== 'undefined' ? window : globalThis);
