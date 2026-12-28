/*
 * AI Assist: connected calculations. Which calculator comes next, which reported values fit it, and what does not add up.
 * No page code, no network, and no electrical sizing. Every number here was entered by the person or reported by a calculator.
 * The only arithmetic is unit conversion and comparisons that use basic power formulas.
 *
 * A trail is what a person chose to carry between calculators: numbers and fixed choices only, never names, notes or project details.
 * ai-assist.js keeps it in the tab (sessionStorage), and asks before any value goes into an input.
 */
(function (root) {
'use strict';
const KEY = 'ewb.flow.trail.v1', HOURS = 2, OFFER_MS = 300000;
const num = (label, unit, max, whole) => ({ label, unit, max, whole: !!whole });
/* Every value that can be carried. Anything else in a stored trail makes the whole trail invalid. */
const FACTS = {
  kva: num('Transformer rating', 'kVA', 1e5), primaryV: num('Primary voltage', 'V', 5e4), secondaryV: num('Secondary voltage', 'V', 5e4), phases: { label: 'Phases', unit: '', values: [1, 3] },
  primaryFlaA: num('Primary full-load current', 'A', 1e5), secondaryFlaA: num('Secondary full-load current', 'A', 1e5),
  primaryOcpdA: num('Primary device, standard size not above the entered limit', 'A', 1e4), secondaryOcpdA: num('Secondary device, standard size not above the entered limit', 'A', 1e4),
  primaryAmpacityA: num('Primary conductor ampacity needed', 'A', 1e5), secondaryAmpacityA: num('Secondary conductor ampacity needed', 'A', 1e5),
  motorFlaA: num('Motor full-load current', 'A', 1e4), motorHp: num('Motor horsepower', 'hp', 1e5), motorV: num('Motor nameplate voltage', 'V', 1e3), supplyV: num('Supply voltage', 'V', 1e3),
  overloadA: num('Overload setting', 'A', 1e5), motorOcpdA: num('Motor branch fuse or breaker', 'A', 1e4), motorAmpacityA: num('Motor conductor ampacity needed', 'A', 1e5), disconnectA: num('Disconnect minimum', 'A', 1e5),
  feederAmpacityA: num('Feeder conductor ampacity needed', 'A', 1e5), feederOcpdA: num('Feeder fuse or breaker', 'A', 1e4), motorCount: num('Motors on the feeder', '', 100, true),
  loadA: num('Load current', 'A', 1e4), voltageV: num('Circuit voltage', 'V', 1e3), lengthM: num('One-way run', 'm', 1e4), designA: num('Load current for sizing', 'A', 1e5), sizingFactor: { label: 'Load-sizing factor', unit: '', values: [1, 1.25] },
  wireAmpacityA: num('Wire ampacity after corrections', 'A', 1e5), tableAmpacityA: num('Entered table ampacity', 'A', 1e5), circuitOcpdA: num('Circuit fuse or breaker', 'A', 1e4), dropPercent: num('Voltage drop', '%', 100), ohmPerKm: num('Wire resistance, from the K factor and area', 'Ω/km', 1e4),
  demandA: num('Calculated service current', 'A', 1e4), panelFeederA: num('Panel feeder load current', 'A', 1e4), panelMainA: num('Panel main breaker', 'A', 1e4), panelRatingA: num('Panel rating', 'A', 1e4), panelSpaces: num('Panel spaces', '', 200, true),
  outRuns: { label: 'Receptacle runs', unit: '', list: true }, lightRuns: { label: 'Lighting runs', unit: '', list: true }
};
/* A step is one real calculator. Several checks can share a page, so the words say which part of the job it covers. */
const STEPS = {
  'transformer-from-loads': 'Size the transformer', 'calc-transformer': 'Primary and secondary protection', 'calc-voltage': 'Conductors and voltage drop', 'bonding-lookup-basis': 'Bonding basis', 'full-path-voltage-drop': 'Voltage drop, whole path', 'one-line': 'Single-line drawing',
  'calc-motors': 'Overload and branch protection', 'calc-drives': 'Starter or drive', 'calc-multi-motor': 'Motor feeder', 'calc-service': 'Demand', 'calc-panel-load-balancing': 'Panel schedule and phase balance', 'symbol-count': 'Count and check devices', quote: 'Material and quote'
};
const FLOWS = [
  { id: 'circuit', name: 'Circuit', steps: ['calc-voltage', 'bonding-lookup-basis', 'full-path-voltage-drop', 'one-line'] },
  { id: 'transformer', name: 'Transformer', steps: ['transformer-from-loads', 'calc-transformer', 'calc-voltage', 'bonding-lookup-basis', 'full-path-voltage-drop', 'one-line'] },
  { id: 'motor', name: 'Motor', steps: ['calc-motors', 'calc-voltage', 'calc-drives', 'calc-multi-motor', 'one-line'] },
  { id: 'panel', name: 'Panel', steps: ['calc-service', 'calc-panel-load-balancing', 'calc-voltage', 'bonding-lookup-basis', 'full-path-voltage-drop', 'one-line'] },
  { id: 'takeoff', name: 'Drawing takeoff', steps: ['symbol-count', 'calc-panel-load-balancing', 'calc-voltage', 'quote'] }
];
const flowOf = (id, wanted) => FLOWS.find(f => f.id === wanted && f.steps.includes(id)) || FLOWS.find(f => f.steps.includes(id)) || null;

/* from -> to, with the exact input each value goes in. `el` is a selector on the destination page.
 * `side` limits a line to one winding. `how` other than a plain number: 'pick' chooses a matching option, 'line' adds a line to a list. */
const V = (fact, el, more) => ({ fact, el, ...more });
const LINKS = [
  { from: 'calc-transformer', to: 'calc-voltage', via: 'winding', map: [V('primaryOcpdA', '#selectedOcpdA', { side: 'primary' }), V('secondaryOcpdA', '#selectedOcpdA', { side: 'secondary' })], needs: ['actual load', 'one-way run', 'conductor'], note: 'The device size does not exceed the worksheet limit. Confirm the transformer rule that applies.' },
  { from: 'calc-motors', to: 'calc-voltage', map: [V('motorFlaA', '#loadA'), V('sizingFactor', '#designMultiplier', { how: 'pick' })], needs: ['voltage and phases', 'one-way run', 'wire size'], note: 'The motor branch device stays on the motor worksheet. The breaker check on the circuit page is for general circuits, so do not use it for the motor device.' },
  { from: 'calc-motors', to: 'calc-drives', map: [V('motorFlaA', '#fla'), V('motorHp', '#hp')], needs: ['motor and supply voltage', 'load type and starts'] },
  { from: 'calc-motors', to: 'calc-multi-motor', map: [V('motorFlaA', '#mm1_flc')], clear: ['#mm2_flc', '#mm3_flc', '#mm4_flc', '#mm5_flc', '#mm6_flc'], needs: ['the other motors', 'each motor’s fuse or breaker type'], note: 'The page starts with example motors. They are cleared so only your motor counts.' },
  { from: 'calc-drives', to: 'calc-voltage', map: [V('motorFlaA', '#loadA'), V('supplyV', '#voltageV'), V('phases', '#phases', { how: 'pick' })], needs: ['one-way run', 'wire size'], note: 'Check whether the drive’s input current is higher than the motor current. The breaker check on the circuit page is for general circuits.' },
  { from: 'calc-drives', to: 'calc-multi-motor', map: [V('motorFlaA', '#mm1_flc')], clear: ['#mm2_flc', '#mm3_flc', '#mm4_flc', '#mm5_flc', '#mm6_flc'], needs: ['the other motors', 'each motor’s fuse or breaker type'], note: 'The page starts with example motors. They are cleared so only your motor counts.' },
  { from: 'calc-multi-motor', to: 'calc-voltage', map: [V('feederAmpacityA', '#loadA'), V('one', '#designMultiplier', { how: 'pick', fixed: 1, label: 'Load-sizing factor' })], needs: ['voltage and phases', 'one-way run', 'wire size'], note: 'The feeder ampacity already includes the motor allowance, so the factor is set to 100%. Voltage drop then comes out a little high. The breaker check on the circuit page is for general circuits.' },
  { from: 'calc-voltage', to: 'bonding-lookup-basis', map: [V('circuitOcpdA', '#bonding [name=ocpd]'), V('tableAmpacityA', '#bonding [name=ampacity]')], needs: ['bonding location', 'parallel runs'] },
  { from: 'calc-voltage', to: 'full-path-voltage-drop', map: [V('voltageV', '#voltage-path [name=voltage]'), V('phases', '#voltage-path [name=phases]', { how: 'pick' }), V('segment', '#voltage-path [name=segments]', { how: 'line' })], needs: ['the other feeders and branches between the service and the load'], note: 'All runs on the path must be at the same voltage. Start again from the transformer if there is one.' },
  { from: 'calc-voltage', to: 'calc-panel-load-balancing', via: 'circuit', map: [], needs: ['circuit name', 'whether it is continuous'] },
  { from: 'calc-service', to: 'calc-voltage', map: [V('demandA', '#loadA'), V('voltageV', '#voltageV'), V('phases', '#phases', { how: 'pick' })], needs: ['one-way run', 'main breaker', 'wire size', 'load-sizing factor'], note: 'This is a calculated demand. Confirm which conductor and factor rule applies to the service or feeder.' },
  { from: 'calc-panel-load-balancing', to: 'calc-voltage', map: [V('panelFeederA', '#loadA'), V('voltageV', '#voltageV'), V('phases', '#phases', { how: 'pick' }), V('panelMainA', '#selectedOcpdA')], needs: ['one-way run', 'wire size'], note: 'The load is the calculated demand if one is entered, or else the busier leg of the schedule.' },
  { from: 'symbol-count', to: 'calc-panel-load-balancing', via: 'takeoff', map: [], needs: ['the load on each circuit', 'each breaker size'], note: 'Each planned run becomes one circuit with a blank load, on the page’s usual 15 A starting breaker. Nothing about the load is guessed from the count.' }
];
const link = (from, to) => LINKS.find(l => l.from === from && l.to === to) || null;

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
function okFact(k, v) {
  if (!has(FACTS, k)) return false; const f = FACTS[k];
  if (f.list) return Array.isArray(v) && v.length > 0 && v.length <= 84 && v.every(n => Number.isInteger(n) && n > 0 && n <= 200);
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && (f.values ? f.values.includes(v) : v <= f.max && (!f.whole || Number.isInteger(v)));
}
/** Keeps what is a proper value and drops the rest, so a blank or odd result is never carried as zero. */
function facts(raw) { const out = {}; for (const [k, v] of Object.entries(raw || {})) { const n = Array.isArray(v) ? v : typeof v === 'string' ? (v.trim() === '' ? NaN : Number(v.replace(/,/g, ''))) : v; if (okFact(k, n)) out[k] = n; } return Object.keys(out).length ? out : null; }

/**
 * Values one calculator has right now. source: { data, input } as the calculator reported them, value(id) for an entered input,
 * and draft for pages that hand over their own current result. Null means there is nothing current to carry.
 */
const READ = {
  'transformer-from-loads': s => s.draft && { kva: s.draft.kva, primaryV: s.draft.primaryV, secondaryV: s.draft.secondaryV, phases: s.draft.phases },
  'calc-transformer': s => s.data?.calculator === 'GUIDED_TRANSFORMER' && s.input && { kva: s.input.kva, primaryV: s.input.primaryVoltage, secondaryV: s.input.secondaryVoltage, phases: s.input.phases, primaryFlaA: s.data.primaryCurrentA, secondaryFlaA: s.data.secondaryCurrentA, primaryAmpacityA: s.data.requiredPrimaryAmpacityA, secondaryAmpacityA: s.data.requiredSecondaryAmpacityA, ...under('primaryOcpdA', s.data.primaryOcpdNotAboveA, s.data.primaryOcpdCalculatedA), ...under('secondaryOcpdA', s.data.secondaryOcpdNotAboveA, s.data.secondaryOcpdCalculatedA) },
  'calc-motors': s => s.data?.calculator === 'MOTOR' && s.input && { motorFlaA: s.input.flc, motorHp: s.value('ac_hp'), motorAmpacityA: s.data.requiredConductorAmpacityA, overloadA: s.data.overloadSettingA, motorOcpdA: s.data.branchOcpdStandardA, disconnectA: s.data.disconnectMinimumA, ...factor(s.data.requiredConductorAmpacityA, s.input.flc) },
  'calc-multi-motor': s => s.data?.calculator === 'MULTI_MOTOR_DETAILED' && { feederAmpacityA: s.data.splitterSupplyAmpacityA, feederOcpdA: s.data.feederOcpdStandardMaximumA, motorCount: s.data.motorCount },
  'calc-drives': s => s.draft?.family === 'ac_induction_3' && { motorFlaA: s.draft.fla, motorHp: s.draft.hp, motorV: s.draft.motorVolts, supplyV: s.draft.volts, ...(s.draft.supply === 'ac3' ? { phases: 3 } : {}) },
  'calc-voltage': s => s.draft,
  'calc-service': s => s.data && s.input && { demandA: s.data.serviceCurrentA, voltageV: s.input.voltage, phases: s.input.phases },
  'calc-panel-load-balancing': s => s.draft
};
/** A standard size is carried only when it is within the limit the worksheet calculated. */
function under(key, size, limit) { const a = Number(String(size).replace(/,/g, '')), b = Number(String(limit).replace(/,/g, '')); return a > 0 && b > 0 && a <= b + .005 ? { [key]: a } : {}; }
const factor = (need, base) => { const hit = [1, 1.25].find(k => Math.abs(need - base * k) <= .011); return hit ? { sizingFactor: hit } : {}; };
function read(id, source) { if (!has(READ, id)) return null; try { return facts(READ[id](source) || null); } catch (e) { return null; } }
/** Ohms per kilometre of one wire from the K factor (Ω·cmil/ft) and area that the circuit worksheet used. Conversion only. */
const ohmPerKm = (k, cmil) => k > 0 && cmil > 0 ? Number((k / cmil * 1000 / .3048).toFixed(4)) : null;

// ---- the trail ------------------------------------------------------------------------------------------------------------------
const KEYS = ['v', 'flow', 'side', 'expires', 'steps', 'open'];
const blank = (flow, now = Date.now()) => ({ v: 1, flow, side: null, expires: now + HOURS * 3600000, steps: {}, open: null });
function validTrail(t, now = Date.now()) {
  if (!plain(t) || Object.keys(t).length !== KEYS.length || !KEYS.every(k => has(t, k)) || t.v !== 1 || !FLOWS.some(f => f.id === t.flow) || ![null, 'primary', 'secondary'].includes(t.side) || !Number.isSafeInteger(t.expires) || t.expires <= now || t.expires > now + HOURS * 3600000 || !plain(t.steps)) return false;
  for (const [id, s] of Object.entries(t.steps)) if (!has(STEPS, id) || !plain(s) || Object.keys(s).sort().join() !== 'at,facts,used' || !Number.isSafeInteger(s.at) || s.at > now || !plain(s.facts) || !Object.keys(s.facts).length || !Object.entries(s.facts).every(([k, v]) => okFact(k, v)) || !Array.isArray(s.used) || s.used.length > 12 || !s.used.every(u => has(STEPS, u))) return false;
  return t.open === null || (plain(t.open) && Object.keys(t.open).sort().join() === 'from,to,until' && !!t.steps[t.open.from] && !!link(t.open.from, t.open.to) && Number.isSafeInteger(t.open.until) && t.open.until <= now + OFFER_MS);
}
function parse(raw, now = Date.now()) { if (typeof raw !== 'string' || raw.length > 6000) return null; try { const t = JSON.parse(raw); return validTrail(t, now) ? t : null; } catch (e) { return null; } }
/** Adds a calculator's current values. Later steps that used older values are named, so they can be looked at again. */
function keep(trail, id, values, flow, now = Date.now()) {
  const clean = facts(values), route = flowOf(id, flow || trail?.flow); if (!clean || !route) return { trail, changed: [] };
  // A calculator outside the current job starts a new one, so values from two jobs are never mixed.
  const t = trail && validTrail(trail, now) && trail.flow === route.id ? JSON.parse(JSON.stringify(trail)) : blank(route.id, now); const old = t.steps[id], changed = old && !same(old.facts, clean) ? [...old.used] : [];
  t.steps[id] = { at: now, facts: clean, used: old && !changed.length ? old.used : [] }; t.expires = now + HOURS * 3600000; return { trail: t, changed };
}
const same = (a, b) => { const k = Object.keys(a), n = Object.keys(b); return k.length === n.length && k.every(x => JSON.stringify(a[x]) === JSON.stringify(b[x])); };
function open(trail, from, to, now = Date.now()) { const t = JSON.parse(JSON.stringify(trail)); if (!t.steps[from] || !link(from, to)) return null; t.open = { from, to, until: now + OFFER_MS }; return t; }
/** Marks that a later calculator took these values, or, after Undo, that it no longer has them. */
function used(trail, from, to, on = true) { const t = JSON.parse(JSON.stringify(trail)), s = t.steps[from]; if (s) s.used = [...s.used.filter(x => x !== to), ...(on ? [to] : [])]; return t; }

/** What a link would put where. [{ fact, label, value, shown, el, how }] in page order. */
function lines(l, f, side) {
  const out = []; for (const m of l.map) {
    if (m.side && side && m.side !== side) continue; let value = m.fixed ?? f[m.fact], label = m.label || FACTS[m.fact]?.label;
    if (m.fact === 'segment') { if (!f.lengthM || !f.loadA || !f.ohmPerKm) continue; value = `${f.lengthM}, ${f.loadA}, ${f.ohmPerKm}`; label = 'This run: length (m), current (A), resistance (Ω/km)'; }
    if (value === undefined || value === null) continue; out.push({ fact: m.fact, side: m.side || null, label, value: String(value), shown: show(m.fact, value), el: m.el, how: m.how || 'number' });
  } return out;
}
const tidy = n => Number(Number(n).toFixed(4)).toLocaleString('en-CA', { maximumFractionDigits: 4 });
function show(k, v) { if (k === 'segment') return String(v); if (k === 'phases') return v === 3 ? '3-phase' : 'Single-phase'; if (k === 'sizingFactor' || k === 'one') return Math.round(v * 100) + '%'; if (Array.isArray(v)) return v.length + (v.length === 1 ? ' run, ' : ' runs, ') + v.reduce((a, b) => a + b, 0) + ' devices'; if (k === 'dropPercent') return Number(v.toFixed(2)) + '%'; return tidy(v) + (FACTS[k]?.unit ? ' ' + FACTS[k].unit : ''); }
/** Can this calculator's values go to that one? Returns why not, or ''. */
function blocked(l, f) {
  if (l.via === 'circuit') return circuitRow(f) ? '' : 'The panel schedule holds 120 V one-pole and 240 V two-pole circuits only. Use the panel on the single-line drawing for other systems.';
  if (l.via === 'takeoff') return f.outRuns || f.lightRuns ? '' : 'Plan the runs on the drawing first.';
  if (l.from === 'calc-drives' && l.to === 'calc-voltage' && !f.phases) return 'With this supply the drive draws a different current from the motor. Use the drive’s rated input current on the circuit page.';
  if (l.from === 'calc-service' && !(f.demandA && f.voltageV)) return 'Calculate the demand first.';
  if (l.via !== 'winding' && !lines(l, f).length) return 'There is no current result to carry.';
  if (l.to === 'full-path-voltage-drop' && !lines(l, f).some(x => x.fact === 'segment')) return 'The run needs a length, a load and a wire size first.'; return '';
}
/** Next steps from here, the rest of this job first. */
function next(id, f, flow) {
  const route = flowOf(id, flow), at = route ? route.steps.indexOf(id) : -1, rank = l => { const n = route ? route.steps.indexOf(l.to) : -1; return n > at ? n - at : 50; };
  return LINKS.filter(l => l.from === id && !(l.via === 'circuit' && route?.id !== 'circuit')).sort((a, b) => rank(a) - rank(b)).map(l => ({ link: l, name: STEPS[l.to], why: f ? blocked(l, f) : 'Calculate first.', main: rank(l) === 1 }));
}
/** Where the job stands. A tick means a result was carried from that calculator. It never means approved. */
const progress = (trail, id) => { const f = trail ? FLOWS.find(x => x.id === trail.flow && x.steps.includes(id)) : flowOf(id); return f ? { id: f.id, name: f.name, at: f.steps.indexOf(id) + 1, steps: f.steps.map(s => ({ id: s, name: STEPS[s], state: s === id ? 'here' : trail?.steps[s] ? 'carried' : 'open' })) } : null; };

/** One panel schedule circuit from a reviewed circuit, or null where that panel cannot hold it. Motors and other special loads need their own breaker rule. */
function circuitRow(f) { if (!f || f.phases !== 1 || ![120, 240].includes(f.voltageV) || !f.loadA || !f.circuitOcpdA) return null; return { type: f.voltageV === 240 ? 'double' : 'single', a: { value: Number((f.loadA * f.voltageV).toFixed(1)), unit: 'VA', rating: f.circuitOcpdA } }; }
/** One circuit for each planned run. The names come from the kind of device, never from words typed on the plan. */
const takeoffRows = f => [['outRuns', 'Receptacles'], ['lightRuns', 'Lighting']].flatMap(([k, name]) => (f?.[k] || []).map((n, i) => ({ type: 'single', name: `${name} run ${i + 1} (${n} ${n === 1 ? 'device' : 'devices'})`, a: { value: '', unit: 'VA' } })));

// ---- single-line drawing ----------------------------------------------------------------------------------------------------------
const DRAW = { key: 'ewb.flow.drawing.v1', route: '/one-line.html' };
const LIMITS = { kva: 1e5, vp: 5e4, volts: 5e4, phase: 3, fla: 1e4, hp: 1e5, amps: 1e4, rating: 1e4, mainA: 1e4, spaces: 200 }, PARTS = { transformer: ['kva', 'vp', 'volts', 'phase'], motor: ['fla', 'hp'], load: ['amps', 'phase'], panel: ['rating', 'mainA', 'spaces'] }, MUST = { transformer: ['kva', 'vp', 'volts', 'phase'], motor: ['fla'], load: ['amps'], panel: ['rating'] };
const SHAPE = { 'calc-transformer': f => ['transformer', { kva: f.kva, vp: f.primaryV, volts: f.secondaryV, phase: f.phases }], 'calc-motors': f => ['motor', { fla: f.motorFlaA, hp: f.motorHp }], 'calc-drives': f => ['motor', { fla: f.motorFlaA, hp: f.motorHp }], 'calc-voltage': f => ['load', { amps: f.loadA, ...(f.phases === 1 ? { phase: 1 } : {}) }], 'calc-panel-load-balancing': f => ['panel', { rating: f.panelRatingA, mainA: f.panelMainA, spaces: f.panelSpaces }] };
function drawing(from, f, now = Date.now()) { if (!f || !has(SHAPE, from)) return null; const [type, raw] = SHAPE[from](f), props = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined)); const d = { v: 1, from, type, props, until: now + OFFER_MS }; return validDrawing(d, now) ? d : null; }
function validDrawing(d, now = Date.now()) { return plain(d) && Object.keys(d).sort().join() === 'from,props,type,until,v' && d.v === 1 && has(SHAPE, d.from) && has(PARTS, d.type) && Number.isSafeInteger(d.until) && d.until > now && d.until <= now + OFFER_MS && plain(d.props) && MUST[d.type].every(k => has(d.props, k)) && Object.entries(d.props).every(([k, v]) => PARTS[d.type].includes(k) && typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= LIMITS[k] && (k !== 'phase' || v === 1 || v === 3) && (k !== 'spaces' || Number.isInteger(v))); }
const PROP = { kva: ['Rating', 'kVA'], vp: ['Primary', 'V'], volts: ['Secondary', 'V'], phase: ['Phases', ''], fla: ['Full-load current', 'A'], hp: ['Horsepower', 'hp'], amps: ['Load current', 'A'], rating: ['Panel rating', 'A'], mainA: ['Main breaker', 'A'], spaces: ['Spaces', ''] };
const drawingRows = d => Object.entries(d.props).map(([k, v]) => [PROP[k][0], tidy(v) + (PROP[k][1] ? ' ' + PROP[k][1] : '')]);

// ---- does it add up? --------------------------------------------------------------------------------------------------------------
const NAMEPLATE = { 575: 600, 550: 600, 460: 480, 440: 480, 230: 240, 220: 240, 200: 208, 115: 120, 110: 120 };
/** Plain disagreements between this page and earlier steps, or with P = V × I. Never a Code finding. */
function check(id, f, trail) {
  const out = [], say = s => out.push(s), a = f || {}, step = k => trail?.steps[k]?.facts, tx = step('calc-transformer') || step('transformer-from-loads'), side = trail?.side, close = (x, y) => Math.abs(x - y) <= Math.max(.02 * y, .05), A = n => tidy(n) + ' A', off = (x, y) => x && y && !close(x, y);
  if (a.primaryV && a.secondaryV && a.primaryV < a.secondaryV) say(`The secondary (${tidy(a.secondaryV)} V) is higher than the primary (${tidy(a.primaryV)} V). Check that they are not swapped.`);
  if (a.motorHp && a.motorFlaA && a.motorV) { const kva = Math.sqrt(3) * a.motorV * a.motorFlaA / 1000, kw = a.motorHp * .746; if (kva < kw) say(`${A(a.motorFlaA)} at ${tidy(a.motorV)} V is ${tidy(kva.toFixed(1))} kVA, less than the ${tidy(kw.toFixed(1))} kW output of a ${tidy(a.motorHp)} hp motor. One of the three is wrong.`); else if (a.motorHp >= 1 && kva > 3 * kw) say(`${A(a.motorFlaA)} is high for ${tidy(a.motorHp)} hp at ${tidy(a.motorV)} V. Check the nameplate.`); }
  if (id === 'calc-voltage') {
    if (NAMEPLATE[a.voltageV]) say(`${a.voltageV} V is a motor or equipment nameplate voltage. The system is usually ${NAMEPLATE[a.voltageV]} V.`);
    if (tx && a.voltageV) { const want = side ? tx[side + 'V'] : null; if (want ? off(a.voltageV, want) : off(a.voltageV, tx.primaryV) && off(a.voltageV, tx.secondaryV)) say(`This circuit is ${tidy(a.voltageV)} V. The transformer worksheet has ${want ? tidy(want) + ' V on the ' + side + ' side' : tidy(tx.primaryV) + ' V and ' + tidy(tx.secondaryV) + ' V'}.`); if (a.phases === 3 && tx.phases === 1) say('This circuit is 3-phase but the transformer is single-phase.'); }
    if (trail?.flow === 'transformer' && tx && side) { const need = tx[side + 'AmpacityA'], fla = tx[side + 'FlaA']; if (need && a.wireAmpacityA && a.wireAmpacityA + .01 < need) say(`This wire carries ${A(a.wireAmpacityA)}. The transformer worksheet asks for ${A(need)} on the ${side} side.`); if (fla && a.loadA > fla * 1.001) say(`The load (${A(a.loadA)}) is more than the transformer’s ${side} full-load current (${A(fla)}).`); if (tx[side + 'OcpdA'] && a.circuitOcpdA > tx[side + 'OcpdA']) say(`The ${A(a.circuitOcpdA)} device is larger than the ${A(tx[side + 'OcpdA'])} on the transformer worksheet.`); }
    if (trail?.flow === 'motor') { const m = step('calc-motors'), g = step('calc-multi-motor'), feeder = !!g && trail.steps['calc-multi-motor'].used.includes(id), need = feeder ? g.feederAmpacityA : m?.motorAmpacityA; if (need && a.wireAmpacityA && a.wireAmpacityA + .01 < need) say(`This wire carries ${A(a.wireAmpacityA)}. The ${feeder ? 'motor feeder' : 'motor'} worksheet asks for ${A(need)}.`); if (!feeder && off(a.loadA, m?.motorFlaA)) say(`The load here is ${A(a.loadA)}. The motor worksheet used ${A(m.motorFlaA)}.`); }
    if (trail?.flow === 'panel') { const p = step('calc-panel-load-balancing'), s = step('calc-service'); if (p?.panelMainA && a.circuitOcpdA && trail.steps['calc-panel-load-balancing'].used.includes(id) && off(a.circuitOcpdA, p.panelMainA)) say(`The device here is ${A(a.circuitOcpdA)}. The panel main is ${A(p.panelMainA)}.`); if (s?.demandA && a.wireAmpacityA && a.wireAmpacityA < s.demandA && trail.steps['calc-service'].used.includes(id)) say(`This wire carries ${A(a.wireAmpacityA)}, less than the ${A(s.demandA)} calculated demand.`); }
  }
  if (id === 'calc-panel-load-balancing') { const s = step('calc-service'); if (s?.demandA && a.panelMainA && s.demandA > a.panelMainA) say(`The calculated demand (${A(s.demandA)}) is more than the ${A(a.panelMainA)} main breaker.`); }
  if (id === 'calc-drives') { const m = step('calc-motors'); if (off(a.motorFlaA, m?.motorFlaA)) say(`The motor current here is ${A(a.motorFlaA)}. The motor worksheet used ${A(m.motorFlaA)}.`); }
  return out;
}

// ---- in plain words ---------------------------------------------------------------------------------------------------------------
/** What the reported numbers mean. Every number is quoted from the calculator. */
function explain(id, f) {
  if (!f) return []; const A = k => show(k, f[k]), out = [], say = (ok, s) => { if (ok) out.push(s()); };
  if (id === 'transformer-from-loads') say(f.kva, () => `${A('kva')} is the next common size that covers the entered loads and spare room.`);
  if (id === 'calc-transformer') { for (const s of ['primary', 'secondary']) say(f[s + 'FlaA'], () => `${s[0].toUpperCase() + s.slice(1)}: ${A(s + 'FlaA')} at full load, wire good for ${A(s + 'AmpacityA')} or more${f[s + 'OcpdA'] ? `, and a ${A(s + 'OcpdA')} device keeps within the entered limit` : '. No standard device is within the entered limit'}.`); }
  if (id === 'calc-motors') { say(f.motorAmpacityA, () => `Wire: ${A('motorAmpacityA')} or more. This is above the ${A('motorFlaA')} motor current to allow for running load.`); say(f.overloadA, () => `Overload: ${A('overloadA')}. It protects the motor from running too hot.`); say(f.motorOcpdA, () => `Fuse or breaker: ${A('motorOcpdA')}. It clears short circuits and is larger so the motor can start. It does not protect against overload.`); }
  if (id === 'calc-multi-motor') { say(f.feederAmpacityA, () => `The feeder wire must carry ${A('feederAmpacityA')} for ${f.motorCount} ${f.motorCount === 1 ? 'motor' : 'motors'}.`); say(f.feederOcpdA, () => `The largest feeder device this worksheet allows is ${A('feederOcpdA')}.`); }
  if (id === 'calc-voltage') { say(f.designA && f.wireAmpacityA, () => `The wire carries ${A('wireAmpacityA')} after corrections. The load needs ${A('designA')}${f.wireAmpacityA + 1e-9 < f.designA ? ', so the wire is too small' : ''}.`); say(f.dropPercent, () => `${A('dropPercent')} of the voltage is lost over ${A('lengthM')}. A larger wire or shorter run lowers it.`); }
  if (id === 'calc-service') say(f.demandA, () => `The demand rule turns the entered loads into ${A('demandA')} at ${A('voltageV')}.`);
  if (id === 'calc-panel-load-balancing') say(f.panelFeederA, () => `The feeder load used here is ${A('panelFeederA')}, with a ${A('panelMainA')} main.`);
  return out;
}

// ---- Code references --------------------------------------------------------------------------------------------------------------
/* Rules whose printed text the verification register says was read against this app's worksheet. A test keeps this list and the register alike.
 * Reviewed is not compliance: the register lists what each worksheet still leaves out. */
const REVIEWED = ['4-004', '4-006', '4-008', '8-102', '8-104', '8-202', 'Table 13'];
const rulesIn = s => [...new Set([...String(s).matchAll(/\b(?:rules?|r\.|subrules?|sections?)?\s*(\d{1,2}-\d{3,4})\b/gi)].map(m => m[1]).concat([...String(s).matchAll(/\btable\s+(D?\d{1,3}[A-Z]?)\b/gi)].map(m => 'Table ' + m[1].toUpperCase())))];
/** 'reviewed': its text was compared for this worksheet. 'pointer': a place to look, not checked by the app. */
const refStatus = text => { const r = rulesIn(text); return r.length && r.every(x => REVIEWED.includes(x)) ? 'reviewed' : 'pointer'; };
/** Rules and tables an outside assistant named that this calculator's own list does not have. */
const unlisted = (answer, refs) => { const own = new Set(rulesIn(refs.join(' \n '))); return rulesIn(answer).filter(r => !own.has(r)); };

// ---- answers from an AI model ------------------------------------------------------------------------------------------------------
/* Told to a model that runs on this device. Such models are small, so it only puts reported results into words. It is never asked for an input or a size. */
const INSIDE = 'You explain electrical calculator results to a Canadian electrician in plain, short words. Use only the numbers you are given. Never calculate, change or add a number. Never name a Code rule or table that is not in the text. If something is missing, say what is missing. Do not say anything is safe, approved or compliant. Answer in at most 120 words.';
/** What an on-device model reads: the same visible inputs and results, cut to what a small model can hold. */
function brief(c, question) {
  const val = f => f.kind === 'choice' ? f.options.find(o => String(o.value) === String(f.value))?.text ?? 'not chosen' : f.kind === 'check' ? (f.value ? 'on' : 'off') : f.value === '' ? 'blank' : f.value;
  const take = (rows, max) => { const out = []; let n = 0; for (const r of rows) { n += r.length + 3; if (n > max) break; out.push('- ' + r); } return out; };
  return ['Calculator: ' + c.name, 'Results:', ...(c.results.length ? take(c.results, 2600) : ['- none yet']), 'Inputs:', ...take(c.fields.map(f => (f.group ? f.group + ', ' : '') + f.label + ': ' + val(f)), 2600), 'Question: ' + String(question).slice(0, 600)].join('\n');
}
const UNIT = 'amperes?|amps?|volts?|kilowatts?|watts?|horsepower|met(?:re|er)s?|feet|percent|kcmil|kVA|VA|kW|hp|mm|AWG|kA|kV|A|V|W|m|ft|%|Ω|ohms?|°C', NUMBER = '(\\d/0|\\d[\\d,]*(?:\\.\\d+)?)';
const unitOf = u => { u = (u || '').toLowerCase(); return /^amp/.test(u) ? 'a' : /^volt/.test(u) ? 'v' : /^watt/.test(u) ? 'w' : /^kilowatt/.test(u) ? 'kw' : u === 'horsepower' ? 'hp' : /^met/.test(u) ? 'm' : u === 'feet' ? 'ft' : u === 'percent' ? '%' : /^ohm/.test(u) ? 'ω' : u; };
/** Amounts in an answer that were not in the text it was given: the model worked them out or made them up. A rounded copy is fine; the same number with another unit is not. */
function strangers(answer, given) {
  const num = s => s.includes('/') ? s : Number(s.replace(/,/g, '')), near = (h, n, places) => typeof h !== typeof n ? false : typeof n === 'string' ? h === n : Math.abs(h - n) < 1e-9 || Math.abs(h - n) <= .5 * 10 ** -places + 1e-9 && Math.abs(h - n) <= Math.abs(h) * .05;
  const all = (s, need) => [...String(s).matchAll(new RegExp('(?<![\\w.,/])' + NUMBER + '(?:[\\s-]*(' + UNIT + ')(?![\\w²]))' + (need ? '' : '?'), 'gi'))].map(m => ({ n: num(m[1]), places: (m[1].split('.')[1] || '').length, unit: unitOf(m[2]), said: m[0].trim() }));
  const have = all(given), out = []; for (const x of all(answer, true)) if (!have.some(h => (!h.unit || h.unit === x.unit) && near(h.n, x.n, x.places)) && !out.includes(x.said)) out.push(x.said);
  return out.slice(0, 8);
}

const api = { INSIDE, brief, strangers, KEY, OFFER_MS, FACTS, STEPS, FLOWS, LINKS, DRAW, REVIEWED, flowOf, link, facts, read, ohmPerKm, validTrail, parse, keep, open, used, same, lines, show, blocked, next, progress, circuitRow, takeoffRows, drawing, validDrawing, drawingRows, check, explain, rulesIn, refStatus, unlisted };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBFlow = api;
})(typeof globalThis === 'object' ? globalThis : this);
