/*
 * One-line drawing: raceway size for a wire run, breaker fault ratings and the material list. No page code here.
 * Wire and raceway areas (mm²) are the same values as conduit-fill.html; a test keeps the two alike.
 * Correction factors and bond sizes are entered by the user, from their own Code tables.
 */
(function (root) {
'use strict';
const WIRE = {"14 AWG": 8.87, "12 AWG": 11.6, "10 AWG": 15.7, "8 AWG": 28.2, "6 AWG": 38, "4 AWG": 52.5, "3 AWG": 62, "2 AWG": 73.9, "1 AWG": 99.1, "1/0 AWG": 119, "2/0 AWG": 142, "3/0 AWG": 171, "4/0 AWG": 207, "250 kcmil": 252, "300 kcmil": 293, "350 kcmil": 332, "400 kcmil": 373, "450 kcmil": 413};
const RACEWAY = {"Rigid metal conduit": {"16 (1/2 in)": 202, "21 (3/4 in)": 354, "27 (1 in)": 573, "35 (1-1/4 in)": 985, "41 (1-1/2 in)": 1336, "53 (2 in)": 2199, "63 (2-1/2 in)": 3139, "78 (3 in)": 4839, "91 (3-1/2 in)": 6458, "103 (4 in)": 8311, "129 (5 in)": 13039, "155 (6 in)": 18811}, "Flexible metal conduit": {"16 (1/2 in)": 198, "21 (3/4 in)": 334, "27 (1 in)": 507, "35 (1-1/4 in)": 792, "41 (1-1/2 in)": 1140, "53 (2 in)": 2027, "63 (2-1/2 in)": 3167, "78 (3 in)": 4560, "91 (3-1/2 in)": 6207, "103 (4 in)": 8107}, "Rigid PVC conduit": {"16 (1/2 in)": 167, "21 (3/4 in)": 307, "27 (1 in)": 507, "35 (1-1/4 in)": 792, "41 (1-1/2 in)": 1140, "53 (2 in)": 2027, "63 (2-1/2 in)": 2951, "78 (3 in)": 4560, "91 (3-1/2 in)": 6138, "103 (4 in)": 7870, "129 (5 in)": 12439, "155 (6 in)": 17613, "200 (8 in)": 31225}, "Metallic liquid-tight flexible conduit": {"16 (1/2 in)": 196, "21 (3/4 in)": 341, "27 (1 in)": 549, "35 (1-1/4 in)": 965, "41 (1-1/2 in)": 1257, "53 (2 in)": 2068, "63 (2-1/2 in)": 3116, "78 (3 in)": 4776, "91 (3-1/2 in)": 6207, "103 (4 in)": 8107}, "Non-metallic liquid-tight flexible conduit": {"16 (1/2 in)": 188, "21 (3/4 in)": 328, "27 (1 in)": 527, "35 (1-1/4 in)": 937, "41 (1-1/2 in)": 1257, "53 (2 in)": 2098}, "EMT": {"16 (1/2 in)": 186, "21 (3/4 in)": 330, "27 (1 in)": 539, "35 (1-1/4 in)": 940, "41 (1-1/2 in)": 1288, "53 (2 in)": 2132, "63 (2-1/2 in)": 3783, "78 (3 in)": 5701, "91 (3-1/2 in)": 7451, "103 (4 in)": 9503}, "ENT": {"16 (1/2 in)": 167, "21 (3/4 in)": 304, "27 (1 in)": 506, "35 (1-1/4 in)": 894, "41 (1-1/2 in)": 1230, "53 (2 in)": 2057, "63 (2-1/2 in)": 2990}, "HDPE Schedule 40": {"16 (1/2 in)": 169, "21 (3/4 in)": 307, "27 (1 in)": 507, "35 (1-1/4 in)": 898, "41 (1-1/2 in)": 1233, "53 (2 in)": 2057, "63 (2-1/2 in)": 2935, "78 (3 in)": 4553, "103 (4 in)": 7895, "129 (5 in)": 12451, "155 (6 in)": 18027, "200 (8 in)": 31303}, "HDPE Schedule 80": {"16 (1/2 in)": 128, "21 (3/4 in)": 246, "27 (1 in)": 418, "35 (1-1/4 in)": 760, "41 (1-1/2 in)": 1054, "53 (2 in)": 1796, "63 (2-1/2 in)": 2549, "78 (3 in)": 4002, "103 (4 in)": 7023, "129 (5 in)": 11169, "155 (6 in)": 16029}};
const KA = [10, 14, 18, 22, 25, 35, 42, 50, 65, 100, 150, 200], pos = v => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };
/** Standard low-voltage interrupting rating at or above a fault level. */
const rating = (ka, volts) => pos(ka) && volts <= 750 ? KA.find(k => k + 1e-9 >= ka) ?? null : null;

/** Conductors of one set and the smallest raceway they fit: 53 % for one, 31 % for two, 40 % for three or more. */
function fill(w, x) {
  if (!x?.live || !x.size || x.high) return null; const hot = x.p === 1 ? 2 : 3, count = hot + (w.neutral ? 1 : 0) + (w.bond ? 1 : 0), out = { hot, count, limit: count === 1 ? 53 : count === 2 ? 31 : 40, type: w.raceway || '', trade: null, percent: null, sets: x.sets || 1 };
  if (!RACEWAY[w.raceway]) return out; const area = WIRE[x.size], bond = w.bond ? WIRE[w.bond] : 0; if (!area || bond === undefined) return { ...out, why: 'No area is listed for ' + (area ? w.bond : x.size) + '. Use the conduit fill tool with your wire data.' };
  out.area = area * (hot + (w.neutral ? 1 : 0)) + bond; const hit = Object.entries(RACEWAY[w.raceway]).find(([, a]) => out.area <= a * out.limit / 100 + 1e-9); if (!hit) return { ...out, why: 'It does not fit the largest ' + w.raceway + ' listed. Use more parallel sets.' };
  return { ...out, trade: hit[0], percent: out.area / hit[1] * 100 };
}

/** Everything on the drawing that would be bought, added up. */
function materials(E, d, r) {
  const T = E.TYPES, f = E.fmt, rows = new Map(), gaps = [], extra = 1 + (Number(d.study?.waste) || 0) / 100;
  const add = (group, item, qty, unit) => { const k = group + '|' + item + '|' + unit; const o = rows.get(k) || { group, item, qty: 0, unit }; o.qty += qty; rows.set(k, o); }, long = (group, item, m) => add(group, item, m * extra, 'm'), hash = s => /AWG/.test(s) ? '#' + s.replace(' AWG', '') : s, metal = s => s === 'aluminum' ? 'aluminum' : 'copper';
  for (const i of d.items) { const x = r.items[i.id] || {}, name = E.tag(i), ka = pos(i.kaic) ? ', ' + f(pos(i.kaic)) + ' kA' : '', v = x.v ? ', ' + f(x.v) + ' V' : '', p = x.p === 1 ? 2 : 3, amps = pos(i.rating) || x.useRating;
    if (i.type === 'transformer') { const k = pos(i.kva) || x.rating; k && x.outV ? add('Transformers', `${f(k)} kVA, ${f(x.vp)} to ${f(x.outV)} V, ${x.outP === 1 ? 'single-phase' : 'three-phase'}`, 1, 'each') : gaps.push(name + ' has no size yet'); }
    else if (T[i.type].device && i.type !== 'vfd') { amps ? add('Breakers and switches', `${T[i.type].name}, ${f(amps)} A, ${p}-pole${v}${ka}`, 1, 'each') : gaps.push(name + ' has no rating yet'); }
    else if (T[i.type].bar) { if (i.type !== 'bus' || pos(i.rating)) add('Panels and gear', `${T[i.type].name}${pos(i.rating) ? ', ' + f(pos(i.rating)) + ' A' : ''}${v}${x.p ? ', ' + (x.p === 1 ? 'single-phase' : 'three-phase') : ''}${i.type === 'panel' && x.panel ? ', ' + x.panel.spaces + ' spaces' : ''}${ka}`, 1, 'each'); }
    else if (E.lcp(i)) add('Panels and gear', `Lighting control panel, ${E.lighting.SYSTEMS[i.lcp.system].short}, ${i.lcp.size} ${E.lighting.SYSTEMS[i.lcp.system].part}s, ${E.lighting.SUPPLIES[i.lcp.supply].name}`, 1, 'each');
    else if (i.type === 'vfd' || i.type === 'generator' || i.type === 'capacitor') add('Other equipment', T[i.type].name + (pos(i.kva) ? ', ' + f(i.kva) + ' kVA' : pos(i.kvar) ? ', ' + f(i.kvar) + ' kvar' : x.amps ? ', ' + f(x.amps) + ' A load' : ''), 1, 'each');
    let bare = 0; if (x.panel) { const P = E.panels, kind = c => P.BREAKERS[c.type]?.short && !c.half ? ' ' + P.BREAKERS[c.type].name : ''; for (const q of x.panel.rows) if (q.breaker) add('Panel breakers', `${f(q.breaker)} A, ${q.poles}-pole${kind(q.c)}${q.c.half ? ', ' + (q.c.half === 'a' || q.c.half === 'b' ? 'half of a tandem' : 'pair in a quad') : ''}`, 1, 'each');
      for (const q of P.runs(i, x.panel)) { if (!q.size) continue; if (!q.m) { bare++; continue; } long('Branch circuit runs', `${q.wires} × ${hash(q.size)} ${metal(q.metal)} plus bond`, q.m); } const field = (i.points || []).filter(p => P.branch.typeOf(p).field).length; if (field) gaps.push(name + ': fire alarm cable is not counted'); for (const p of i.points || []) if (P.branch.count(p)) add('Devices drawn on circuits', P.branch.typeOf(p).name, P.branch.count(p), 'each'); }
    if (bare) gaps.push(name + ': ' + bare + (bare > 1 ? ' circuits have' : ' circuit has') + ' no length'); }
  for (const w of d.wires) { const x = r.wires[w.id] || {}, m = pos(w.lenM); if (!x.live || !x.size || x.high) { if (m) gaps.push(E.wireName(d, w) + ' has no wire size'); continue; } if (!m) { if (w.size) gaps.push(E.wireName(d, w) + ' has no length'); continue; }
    const q = fill(w, x), sets = x.sets || 1; long('Feeder conductors', `${hash(x.size)} ${metal(w.material)}`, m * sets * (q.hot + (w.neutral ? 1 : 0))); if (w.bond) long('Feeder conductors', `${hash(w.bond)} copper bond`, m * sets); else gaps.push(E.wireName(d, w) + ' has no bond size'); if (q.trade) long('Raceway', `${q.trade} ${w.raceway}`, m * sets); }
  const order = ['Transformers', 'Panels and gear', 'Breakers and switches', 'Panel breakers', 'Other equipment', 'Feeder conductors', 'Raceway', 'Branch circuit runs', 'Devices drawn on circuits'], size = s => Number(/[\d.]+/.exec(s)?.[0]) || 0;
  return { rows: [...rows.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || size(a.item) - size(b.item) || a.item.localeCompare(b.item)), gaps: [...new Set(gaps)] };
}
/** The list as CSV. Text that a spreadsheet could run as a formula is quoted with a leading apostrophe. */
function csv(list, unit) { const cell = v => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; return '\ufeff' + [['Group', 'Item', 'Quantity', 'Unit'], ...list.rows.map(q => [q.group, q.item, amount(q, unit), q.unit === 'm' ? unit : q.unit])].map(q => q.map(cell).join(',')).join('\r\n') + '\r\n'; }
/** One raceway for mixed wires, given as sizes. The bond is taken as the largest hot, which is on the safe side for fill. */
function run(sizes, type) {
  const n = sizes.length, limit = n === 1 ? 53 : n === 2 ? 31 : 40, area = sizes.reduce((s, z) => s + (WIRE[z] || NaN), 0); if (!n || !RACEWAY[type] || !Number.isFinite(area)) return null;
  const hit = Object.entries(RACEWAY[type]).find(([, a]) => area <= a * limit / 100 + 1e-9); return { count: n, area, limit, type, trade: hit ? hit[0] : null, percent: hit ? area / hit[1] * 100 : null };
}
const amount = (q, unit) => q.unit === 'm' ? Math.ceil((unit === 'm' ? q.qty : q.qty / .3048) - 1e-6) : q.qty;
const api = { WIRE, RACEWAY, KA, rating, fill, run, materials, csv, amount };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBTakeoff = api;
})(typeof globalThis === 'object' ? globalThis : this);
