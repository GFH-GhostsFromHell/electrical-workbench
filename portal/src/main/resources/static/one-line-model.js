/*
 * One-line drawing as a normalized electrical model: equipment, conductors and what is joined to what, apart from where things are drawn.
 * JSON keeps every value and id, so it opens again without loss. CSV tables are for reading in other programs.
 * This is Electrical Workbench's own open layout, not an ETAP format. ETAP takes the XML from one-line-etap.js.
 */
(function (root) {
'use strict';
const E = typeof module === 'object' && module.exports ? require('./one-line-engine.js') : root.EWBOneLine, P = E.panels, B = P.branch;
const SCHEMA = 'ewb.electrical-exchange.v1', T = E.TYPES, pos = E.pos, copy = o => JSON.parse(JSON.stringify(o));
const LISTS = { utility: 'utilities', generator: 'generators', transformer: 'transformers', panel: 'panels', motor: 'motors', load: 'loads', capacitor: 'capacitors', line: 'overheadLines' };
const listOf = type => LISTS[type] || (T[type].bar ? 'buses' : 'protectionDevices'), ALL = ['buses', 'utilities', 'generators', 'transformers', 'panels', 'protectionDevices', 'motors', 'loads', 'capacitors', 'overheadLines'];
const round = v => v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 1e4) / 1e4;

/** d is the drawing, r its results. */
function build(d, r) {
  const out = { schema: SCHEMA, application: 'Electrical Workbench', created: new Date().toISOString(), status: 'Planning estimate. Not a Code approval or a certified study.', units: { length: 'm', voltage: 'V', current: 'A', power: 'kVA', fault: 'kA' },
    project: { id: d.id, name: d.name, displayLength: d.unit, motorFaultContribution: d.motorFault === true, study: copy(d.study || {}) }, voltageLevels: [], ...Object.fromEntries(ALL.map(k => [k, []])), branchCircuits: [], branchBreakers: [], sharedNeutrals: [], branchDevices: [], conductors: [], connections: [], branchConnections: [], results: [], issues: [], layout: [] };
  const levels = new Map();
  for (const i of d.items) {
    const x = r.items[i.id] || {}, values = {}; for (const k of Object.keys(T[i.type].props)) values[k] = i[k] ?? null; if (i.lcp) values.lcp = copy(i.lcp); const v = x.live ? x.v : pos(i.volts);
    out[listOf(i.type)].push({ id: i.id, tag: i.tag, type: i.type, voltage: round(v), phases: x.p || null, energized: x.live === true, notes: i.notes || '', values }); if (x.live) { const k = round(x.v) + '/' + x.p; levels.set(k, { voltage: round(x.v), phases: x.p, equipment: [...(levels.get(k)?.equipment || []), i.id] }); }
    out.layout.push({ id: i.id, x: i.x, y: i.y });
    if (x.live) out.results.push({ id: i.id, loadA: round(x.amps), phaseA: (x.phases || []).map(round), loadKVA: round(x.kva), loadKW: round(x.kw), faultKA: round(x.faultKA), voltageDropPercent: round(x.drop), ratingUsed: round(x.useRating ?? x.rating ?? pos(i.rating)), ratingIsEstimate: x.sized === true });
    if (!i.circuits?.length && !i.points?.length) continue; const w = x.panel || P.work(i, v || 208, x.p || 3, E.wireOhms), at = id => i.id + '/' + id;
    for (const q of w.rows) {
      const { id, name, kind, breaker, type, half, tie, locked, maker, model, kaic, volts, trip, trim, lug, slot, poles, group, ...rest } = q.c;
      out.branchBreakers.push({ id: at(id) + '/breaker', panel: i.id, circuit: at(id), ...(q.c.feeder ? { linkedProtectionDevice: q.c.feeder } : {}), spaces: q.slots, phases: q.on.map(k => w.names[k]), poles, ratingA: q.breaker || null, ratingIsEstimate: !pos(breaker), values: { breaker: breaker ?? null, slot: slot ?? null, ...Object.fromEntries(Object.entries({ type, half, tie, locked, maker, model, kaic, volts, trip, trim, lug }).filter(z => z[1] !== undefined)) } });
      out.branchCircuits.push({ id: at(id), panel: i.id, name, kind, sharedNeutral: group ? i.id + '/' + group : null, loadA: round(q.amps), loadVA: round(q.va), demandVA: round(q.demandVa), powerFactor: round(q.pf), conductor: q.size || null, conductorIsEstimate: q.sized === true, voltageDropPercent: round(q.drop), values: copy(rest) });
    }
    for (const g of w.groups) out.sharedNeutrals.push({ id: i.id + '/' + g.id, panel: i.id, circuits: g.rows.map(q => at(q.c.id)), phases: g.legs.map(k => w.names[k]), currentA: round(g.amps), fundamentalA: round(g.fundamental), thirdHarmonicA: round(g.third) });
    for (const p of i.points || []) { const { id, type, name, from, on, lenM, ...rest } = p, o = w.flow?.get(id); out.branchDevices.push({ id: at(id), panel: i.id, type, name, circuits: on.map(at), voltage: round(o?.volts), voltageDropPercent: round(o?.drop), values: { ...rest, ...(p.draft && from ? { draftFrom: at(from) } : {}) } }); if (!p.draft) out.branchConnections.push({ id: at(id) + '/wire', from: from ? at(from) : i.id, to: at(id), lengthM: lenM ?? null }); }
  }
  for (const w of d.wires) { const { id, from, to, ...values } = w, x = r.wires[id] || {}; out.conductors.push({ id, tag: w.tag, sizeUsed: x.size || w.size || null, setsUsed: x.sets || w.sets || null, sizeIsEstimate: x.sized === true, ampacityA: round(x.ampacity), loadA: round(x.amps), voltageDropPercent: round(x.drop), values: copy(values) }); out.connections.push({ id: id + '/join', from, to, conductor: id }); }
  out.voltageLevels = [...levels.values()]; out.issues = r.issues.map(q => ({ level: q.level, equipment: q.id || null, text: q.text })); return out;
}
/** Back to a drawing. Calculated values are ignored and worked out again. */
function read(m) {
  if (!m || m.schema !== SCHEMA) throw Error('This is not an Electrical Workbench exchange file.'); const list = k => Array.isArray(m[k]) ? m[k].filter(q => q && typeof q === 'object') : [], at = new Map(list('layout').map(q => [q.id, q])), items = [], by = new Map();
  for (const k of ALL) for (const q of list(k)) { const i = { ...(q.values || {}), id: q.id, type: q.type, tag: q.tag, notes: q.notes, x: at.get(q.id)?.x, y: at.get(q.id)?.y }; items.push(i); by.set(q.id, i); }
  const order = new Map(list('layout').map((q, n) => [q.id, n])); items.sort((a, b) => (order.get(a.id) ?? 1e6) - (order.get(b.id) ?? 1e6));
  const local = (panel, id) => typeof id === 'string' && id.startsWith(panel + '/') ? id.slice(panel.length + 1) : null, breakers = new Map(list('branchBreakers').map(q => [q.circuit, q])), wires = new Map(list('branchConnections').map(q => [q.to, q]));
  for (const q of list('branchCircuits')) { const i = by.get(q.panel), b = breakers.get(q.id); if (!i || !b) continue; (i.circuits = i.circuits || []).push({ ...(q.values || {}), id: local(q.panel, q.id), name: q.name, kind: q.kind, poles: b.poles, ...(b.values || {}), ...(q.sharedNeutral ? { group: local(q.panel, q.sharedNeutral) } : {}) }); }
  for (const q of list('branchDevices')) { const i = by.get(q.panel), w = wires.get(q.id); if (!i) continue; (i.points = i.points || []).push({ ...(q.values || {}), id: local(q.panel, q.id), type: q.type, name: q.name, on: (Array.isArray(q.circuits) ? q.circuits : []).map(z => local(q.panel, z)), from: w && w.from !== q.panel ? local(q.panel, w.from) : q.values?.draft ? local(q.panel, q.values.draftFrom) : null, lenM: w?.lengthM ?? null }); }
  const joins = new Map(list('connections').map(q => [q.conductor, q])), out = list('conductors').flatMap(q => { const j = joins.get(q.id); return j ? [{ ...(q.values || {}), id: q.id, from: j.from, to: j.to }] : []; }), p = m.project || {};
  return E.clean({ schema: 'ewb.one-line.v1', name: p.name, unit: p.displayLength, motorFault: p.motorFaultContribution, study: p.study, items, wires: out });
}

const cell = v => { let s = v === null || v === undefined ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, csv = rows => '\ufeff' + rows.map(q => q.map(cell).join(',')).join('\r\n') + '\r\n';
const TABLES = {
  equipment: ['Equipment', m => [['ID', 'Tag', 'Type', 'Voltage V', 'Phases', 'Energized', 'Load A', 'Load kVA', 'Fault kA', 'Drop %'], ...ALL.flatMap(k => m[k]).map(q => { const x = m.results.find(z => z.id === q.id) || {}; return [q.id, q.tag, q.type, q.voltage, q.phases, q.energized ? 'Yes' : 'No', x.loadA, x.loadKVA, x.faultKA, x.voltageDropPercent]; })]],
  connections: ['Connections', m => [['ID', 'From ID', 'To ID', 'Length m', 'Size', 'Sets', 'Metal', 'Size source'], ...m.connections.map(j => { const w = m.conductors.find(q => q.id === j.conductor); return [w.id, j.from, j.to, w.values.lenM, w.sizeUsed, w.setsUsed, w.values.material, w.sizeIsEstimate ? 'Estimated' : w.sizeUsed ? 'Entered' : '']; }), ...m.branchConnections.map(j => [j.id, j.from, j.to, j.lengthM, '', '', '', 'Branch'])]],
  circuits: ['Branch circuits', m => [['ID', 'Panel ID', 'Name', 'Kind', 'Spaces', 'Phases', 'Poles', 'Breaker A', 'Breaker source', 'Load A', 'Load VA', 'Demand VA', 'Power factor', 'Wire', 'Shared neutral', 'Neutral A', 'Drop %'], ...m.branchCircuits.map(q => { const b = m.branchBreakers.find(z => z.circuit === q.id), g = m.sharedNeutrals.find(z => z.id === q.sharedNeutral); return [q.id, q.panel, q.name, q.kind, b.spaces.join(' '), b.phases.join(' '), b.poles, b.ratingA, b.ratingIsEstimate ? 'Estimated' : 'Entered', q.loadA, q.loadVA, q.demandVA, q.powerFactor, q.conductor, q.sharedNeutral, g?.currentA, q.voltageDropPercent]; })]],
  devices: ['Branch devices', m => [['ID', 'Panel ID', 'Type', 'Name', 'Circuit IDs', 'Wired from', 'Length m', 'How many', 'Load each', 'Unit', 'Power factor', 'Volts', 'Drop %'], ...m.branchDevices.map(q => { const w = m.branchConnections.find(z => z.to === q.id); return [q.id, q.panel, q.type, q.name, q.circuits.join(' '), w?.from, w?.lengthM, q.values.qty, q.values.each, q.values.unit, q.values.pf, q.voltage, q.voltageDropPercent]; })]]
};
const table = (m, k) => csv(TABLES[k][1](m));
const api = { SCHEMA, TABLES, build, read, table, csv };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBElectricalModel = api;
})(typeof globalThis === 'object' ? globalThis : this);
