/* One-line drawing: standby generators and transfer switches. No page code here, so the tests and every app use the same file.
 * The drawing is worked out twice by one-line-engine.js: on utility power, and in an outage with every utility gone and every transfer switch on its second supply.
 * The ratings are then judged by checks() in generator-install-engine.js, the same code as Install a Standby Generator. No limit is copied here.
 * Sources, and what still needs a licensed Code book, are in docs/GENERATOR_INSTALLATION.md. */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports;
const E = node ? require('./one-line-engine.js') : root.EWBOneLine, G = node ? require('./generator-install-engine.js') : root.EWBGeneratorInstall;
const T = E.TYPES, pos = E.pos, num = E.num, f = E.fmt, tag = E.tag, R3 = Math.sqrt(3), LOCK = 6;
const incoming = (d, a) => d.wires.filter(w => w.to === a.id);
const same = (d, change) => ({ ...d, items: d.items.map(i => ({ ...i, ...change(i) })) });
const onUtility = d => same(d, i => i.type === 'ats' ? { position: 'normal' } : {});
/** Utilities gone, and every switch with two supplies on its second one. */
function inOutage(d, keepHeld) {
  const o = same(d, i => i.type === 'ats' && incoming(d, i).length > 1 ? { position: 'emergency' } : keepHeld && i.shed ? { shed: false } : {}), gone = new Set(o.items.filter(i => i.type === 'utility').map(i => i.id));
  // A switch wired straight to the utility keeps a dead stub there. Without it the generator's wire would count as the first supply.
  const ats = new Set(o.items.filter(i => i.type === 'ats').map(i => i.id)), stubs = [], wires = [];
  for (const w of o.wires) { if (!gone.has(w.from) && !gone.has(w.to)) wires.push(w); else if (gone.has(w.from) && ats.has(w.to)) { const id = 'dead:' + w.id; stubs.push({ ...o.items.find(i => i.id === w.from), id, type: 'bus', rating: null }); wires.push({ ...w, from: id }); } }
  return { ...o, items: [...o.items.filter(i => !gone.has(i.id)), ...stubs], wires };
}
const sum = s => s ? Object.values(s).reduce((a, z) => [a[0] + z.re, a[1] + z.im], [0, 0]) : [0, 0];
const top = n => { while (n?.parent) n = n.parent; return n?.item || null; };
/** The first breaker or fuse on the way up. Stops at a transformer, because its amps are at another voltage. */
function guard(n) { for (let q = n?.parent; q; q = q.parent) { if (['breaker', 'fuse'].includes(q.item.type)) return q.item; if (q.item.type === 'transformer' || T[q.item.type].bar) return null; } return null; }
const above = (n, test) => { for (let q = n; q; q = q.parent) if (test(q.item)) return q.item; return null; };
const k3 = p => p === 3 ? R3 : 1;

/** Load on one generator in an outage, and its hardest start: one motor starting with everything else already running. */
function generatorLoad(g, t, r) {
  const x = r.items[g.id], S = sum(x.s), missing = [], motors = [];
  for (const n of t.order) {
    if (n.rootId !== g.id) continue; const i = n.item, q = r.items[i.id];
    if (['motor', 'load'].includes(i.type) && !q.amps) missing.push(tag(i) + ' has no load entered.');
    if (i.type === 'motor' && q.motors?.length && !above(n, z => z.type === 'vfd')) { const m = sum(q.s); motors.push({ name: tag(i), run: m, lock: k3(q.p) * q.v * q.motors[0].a * (pos(i.start) || LOCK) / 1000, guess: !pos(i.start) || Number(i.start) === LOCK }); }
    if (q.panel) for (const z of q.panel.rows) if (['motor', 'ac'].includes(z.c.kind) && z.va > 0) { const one = z.va / Math.max(1, num(z.c.qty) || 1), pf = z.pf || 1; motors.push({ name: tag(i) + ', ' + z.c.name, run: [one * pf, one * Math.sqrt(Math.max(0, 1 - pf * pf))], lock: one * LOCK / 1000, guess: true }); }
  }
  let start = null; for (const m of motors) { const kva = Math.hypot(S[0] - m.run[0], S[1] - m.run[1]) / 1000 + m.lock; if (!start || kva > start.kva) start = { kva, name: m.name, guess: m.guess }; }
  // A generator is limited by its busiest line, so an uneven load needs more kVA than its plain sum.
  const kva = Math.max(x.kva || 0, k3(x.p) * x.v * (x.amps || 0) / 1000), spare = Math.max(0, num(g.spare) ?? 20), L = { missing, kw: x.kw || 0, kva, amps: x.amps || 0, startKva: start ? start.kva : null, biggest: start?.name || null, guess: !!start?.guess, spare };
  if (!(kva > 0)) missing.push('Nothing with a load is fed from it in an outage.'); L.ok = !missing.length; L.needKw = L.kw * (1 + spare / 100); L.needKva = L.kva * (1 + spare / 100); return L;
}
/** The utility this generator is joined to, or could be by closing breakers when `shut` counts open ones as closed. A transfer switch cannot join its two supplies, so a generator on one of them stops there. One wired to its load side does reach the utility. */
function canJoin(d, g, shut) {
  const by = new Map(d.items.map(i => [i.id, i])), seen = new Set([g.id]), todo = [g.id];
  while (todo.length) { const id = todo.pop(); for (const w of d.wires) { const o = w.from === id ? w.to : w.to === id ? w.from : null, i = o && by.get(o); if (!i || seen.has(o) || (!shut && i.open === true)) continue; if (i.type === 'utility') return i; if (i.type === 'ats' && w.to === o) { if (incoming(d, i).length > 1) { seen.add(o); for (const q of d.wires) if (q.from === o && !seen.has(q.to)) { seen.add(q.to); todo.push(q.to); } } continue; } seen.add(o); todo.push(o); } }
  return null;
}

/** Everything about standby power on the drawing. state is ok, fix, look (a person decides) or todo (not entered). */
function study(d) {
  const gens = d.items.filter(i => i.type === 'generator'), switches = d.items.filter(i => i.type === 'ats'), out = { any: gens.length + switches.length > 0, gens: [], switches: [], rows: [], rules: [], held: [] }; if (!out.any) return out;
  const u = onUtility(d), o = inOutage(d), ut = E.trace(u), ot = E.trace(o), ur = E.calculate(u), or = E.calculate(o), loads = new Map();
  const add = (i, id, name, state, text, ref) => out.rows.push({ owner: i.id, tag: tag(i), id, name, state, text, ref: ref || '' });
  const feeds = new Map(switches.map(a => [a.id, incoming(d, a).length > 1 ? top(ot.node.get(a.id)) : null]));
  for (const g of gens) {
    const mine = switches.filter(a => feeds.get(a.id) === g || feeds.get(a.id)?.id === g.id), own = pos(g.volts) <= 750 && g.mode !== 'voltage' && g.mode !== 'mvar', now = own ? canJoin(d, g) : null, side = now || (own ? canJoin(d, g, true) : null);
    if (side) add(g, 'backfeed', 'Feeding back', now ? 'fix' : 'look', now ? `It is joined to ${tag(side)}. Power on a dead line can kill a line worker. Use a transfer switch.` : `Closing a breaker would join it to ${tag(side)}, which can kill a line worker. Use a transfer switch, or an approved interlock.`, 'Rule 14-612');
    if (!mine.length) { if (!side && d.items.some(i => i.type === 'utility')) add(g, 'noats', 'Transfer switch', 'look', 'No transfer switch takes its second supply from this generator.', 'Rule 14-612'); continue; }
    const L = generatorLoad(g, ot, or); loads.set(g.id, L); out.gens.push({ id: g.id, name: tag(g), load: L, faultKA: or.items[g.id].faultKA, switches: mine.map(a => a.id) });
    for (const m of L.missing) add(g, 'missing', 'Load', 'todo', m);
    const e = { kw: pos(g.kw), kva: pos(g.kva), start: pos(g.startKva), startAs: 'kva' }, list = G.checks({ system: { phases: or.items[g.id].p, line: or.items[g.id].v }, scope: { id: 'after' }, neutral: 'solid', fuel: 'diesel', equip: e }, L);
    for (const c of list) if (['kw', 'kva', 'start'].includes(c.id)) add(g, c.id, c.name, c.state, c.text + (c.id === 'start' && L.biggest ? ` Set by ${L.biggest}${L.guess ? ', taken as ' + LOCK + ' × its running amps' : ''}.` : ''), c.ref);
    const kinds = new Set(mine.map(a => a.neut).filter(Boolean)); if (kinds.has('solid') && kinds.size > 1) add(g, 'mixed', 'Neutral', 'fix', 'One of its transfer switches opens the neutral and another does not. The generator neutral cannot suit both. Make them the same.', 'ESA Bulletin 10-10-10');
  }
  for (const a of switches) {
    const ins = incoming(d, a), un = ut.node.get(a.id), on = ot.node.get(a.id), ux = ur.items[a.id] || {}, ox = or.items[a.id] || {}, g = feeds.get(a.id), normal = top(un), x = { id: a.id, name: tag(a), poles: null, utility: ux.live ? { amps: ux.amps, kw: ux.kw, faultKA: ux.faultKA } : null, outage: ox.live && ins.length > 1 ? { amps: ox.amps, kw: ox.kw, faultKA: ox.faultKA } : null }; out.switches.push(x);
    if (ins.length < 2) { add(a, 'sides', 'Two supplies', 'look', 'Connect the normal supply first, then the generator.', 'Rule 14-612'); continue; }
    if (ins.length > 2) add(a, 'sides', 'Two supplies', 'fix', 'It has more than two supplies. Only the first two are used.');
    if (normal?.type === 'generator' && g?.type !== 'generator') { add(a, 'swapped', 'Supply order', 'fix', 'The generator is on the normal side. Swap the two supplies.'); continue; }
    if (normal && g && normal.id === g.id) { add(a, 'sides', 'Two supplies', 'fix', `Both sides come from ${tag(normal)}.`); continue; } if (g?.type !== 'generator') { add(a, 'sides', 'Two supplies', 'look', 'No generator reaches its second supply. Look for an open breaker.'); continue; }
    if (un && on && (Math.abs(ux.v - ox.v) > .02 * ux.v || ux.p !== ox.p)) add(a, 'volts', 'Voltage', 'fix', `Normal is ${f(ux.v)} V, ${ux.p === 3 ? 'three' : 'single'}-phase. The generator gives ${f(ox.v)} V, ${ox.p === 3 ? 'three' : 'single'}-phase.`);
    const p = ox.p || ux.p || 3, s = { phases: p, line: ox.v || ux.v }, cb = guard(on), main = guard(un), service = pos(a.serviceA), fault = Math.max(ux.faultKA || 0, ox.faultKA || 0), neutral = ['solid', 'switched', 'none'].includes(a.neut) ? a.neut : '';
    if (neutral) x.poles = G.poles(s, neutral); x.breaker = pos(cb?.rating); x.normal = Math.max(service || 0, pos(main?.rating) || 0) || null; x.faultKA = fault || null;
    const L = loads.get(g.id), list = G.checks({ system: s, scope: { id: service ? 'service' : 'after' }, neutral: neutral || 'solid', fuel: 'diesel', equip: { breaker: x.breaker, normal: x.normal, ats: pos(a.rating), fault: fault || null, wcr: pos(a.wcr), mark: g.mark } }, { ...L, amps: ox.amps || 0 });
    for (const c of list) {
      if (['kw', 'kva', 'start'].includes(c.id)) continue;
      if (c.id === 'neutral' && !neutral) { add(a, 'neutral', 'Neutral', 'todo', 'Say whether this switch opens the neutral. It decides where the generator neutral is bonded.', c.ref); continue; }
      const text = c.state !== 'todo' ? c.text : c.id === 'breaker' ? (cb ? `Enter the rating of ${tag(cb)}.` : 'Draw the generator breaker ahead of this switch and enter its rating.') : c.id === 'ats' && !x.normal ? (main ? `Enter the rating of ${tag(main)}, which feeds the normal side.` : 'Draw the breaker or fuse that feeds the normal side, or enter the service size if this switch is the main.') : c.id === 'fault' ? (fault ? `The fault here is about ${f(fault)} kA. Enter the withstand and closing rating from the switch label.` : 'Enter the utility fault level, and the withstand and closing rating from the switch label.') : c.text;
      add(a, c.id, c.name, c.state, text, c.ref);
    }
    if (neutral === 'none') { if (p !== 3) add(a, 'noneutral', 'No neutral loads', 'fix', 'A single-phase building has neutral loads. Choose another neutral setting.'); else { const q = ot.order.find(n => n.item.type === 'panel' && above(n, z => z === on.item || z.id === a.id) && !between(n, a.id)); if (q) add(a, 'noneutral', 'No neutral loads', 'look', `${tag(q.item)} is fed from this switch. Confirm that nothing on it uses a neutral.`, 'Rule 10-214'); } }
    if (a.life) add(a, 'life', 'Life safety', 'look', 'Keep this switch for life safety loads only. They need a designer, CSA C282 and ESA plan review, and their own transfer switch.', 'Section 46');
    if (a.auto !== 'manual' && !d.items.some(i => i.shed) && L && pos(g.kw) && L.ok && L.needKw > pos(g.kw)) add(a, 'shed', 'Load management', 'look', 'An automatic switch moves everything at once. Mark the loads that can wait as locked out on generator power. Give a panel circuit its own breaker on the drawing first.', 'Rule 14-612');
  }
  out.held = d.items.filter(i => i.shed).map(i => ({ id: i.id, name: tag(i) })); out.rules = rules(d, out); out.count = s => out.rows.filter(q => q.state === s).length; return out;
}
/** A transformer between a panel and the switch gives the panel its own neutral. */
function between(n, id) { for (let q = n.parent; q && q.item.id !== id; q = q.parent) if (q.item.type === 'transformer') return true; return false; }

/** What each rule asks of this drawing, in our own words. Numbers come from published sources, not the licensed Code. */
function rules(d, s) {
  const out = [], add = (rule, what) => out.push({ rule, what }), at = s.switches.map(x => d.items.find(i => i.id === x.id)), has = k => at.some(a => a.neut === k); if (!s.gens.length) return out;
  add('Rule 14-612', 'Transfer equipment keeps the generator and the utility from ever being joined.'); add('Rule 28-902', 'The generator sits where it has working space and is not in the way.'); add('Rule 28-904', 'Generator wire carries the nameplate current. Use 115% up to the first breaker when the generator has none of its own.'); add('Rule 28-906', 'The generator has its own disconnect.');
  add('Rule 8-104', 'An outage lasts hours, so the running load stays within 80% of a breaker that is not marked for 100%.'); add('Rule 10-210', at.some(a => pos(a.serviceA)) ? 'The transfer switch is the new main, so the service neutral is bonded there and nowhere after it.' : 'The service neutral stays bonded at the service. It is not bonded at the transfer switch or after it.');
  if (has('solid')) add('ESA Bulletin 10-10-10', 'The switch does not open the neutral, so the generator neutral is not bonded at the generator. Label: NEUTRAL FLOATING.'); if (has('switched') || has('none')) add('Rules 10-212 and 10-214', 'The generator is its own source, so its neutral is bonded once, at the generator, with a grounding electrode. Label: NEUTRAL BONDED TO FRAME.');
  add('Rule 2-010', 'Plans go to ESA first at 600 A single-phase or 400 A three-phase, for life safety loads, and for more than 10 kW in parallel with the utility.'); if (at.some(a => a.life)) add('Section 46', 'Life safety supplies have their own rules, with CSA C282.'); return out;
}
/** Sizes for the side of a transfer switch that is off now. Each is worked out with that side on, so the sizes do not depend on where the switch sits.
 * A wire or device that is live now, but carries more with the switch the other way, takes the larger size. */
function bothSides(d, r) {
  if (!d.items.some(i => i.type === 'ats')) return r; const states = [['utility', onUtility(d)], ['generator', inOutage(d)]].map(([on, q]) => [on, E.calculate(q)]), idle = new Set(), seen = new Set(r.issues.map(q => q.text));
  for (const w of d.wires) { const x = r.wires[w.id]; if (!x || (x.live && x.need)) continue; const hit = states.find(([, q]) => q.wires[w.id]?.live && q.wires[w.id].need); if (hit) { const y = hit[1].wires[w.id]; Object.assign(x, y, { live: x.live, amps: x.live ? x.amps : y.amps, drop: x.live ? x.drop : y.drop, dropV: x.live ? x.dropV : y.dropV, idle: hit[0], idleAmps: y.amps }); idle.add(w.id); } }
  for (const w of d.wires) { const x = r.wires[w.id]; if (!x?.live || !x.need || idle.has(w.id)) continue; for (const [, q] of states) { const y = q.wires[w.id]; if (y?.live && y.need > x.need + .05) { Object.assign(x, y, { amps: x.amps }); idle.add(w.id); } } }
  for (const i of d.items) { const x = r.items[i.id]; if (!x?.live || !T[i.type].device || !x.sized) continue; for (const [, q] of states) { const y = q.items[i.id]; if (y?.live && y.suggested > (x.suggested || 0)) { Object.assign(x, { suggested: y.suggested, useRating: y.useRating }); idle.add(i.id); } } }
  for (const i of d.items) { const x = r.items[i.id]; if (!x || x.live || !T[i.type].device) continue; const hit = states.find(([, q]) => q.items[i.id]?.live); if (hit) { const y = hit[1].items[i.id]; Object.assign(x, { suggested: y.suggested, useRating: y.useRating, sized: y.sized, v: y.v, p: y.p, idle: hit[0] }); idle.add(i.id); } }
  for (const [, q] of states) for (const s of q.issues) if (idle.has(s.id) && !seen.has(s.text)) { seen.add(s.text); r.issues.push(s); }
  return r;
}
const LEVEL = { fix: 'bad', look: 'warn', todo: 'info' };
/** Puts the findings with the drawing's other checks. */
function apply(d, r) {
  const s = r.standby = study(d); if (!s.any) return r; bothSides(d, r); const seen = new Set(r.issues.map(q => q.text)), rank = ['bad', 'warn', 'info'];
  for (const q of s.rows) if (LEVEL[q.state]) { const text = `${q.tag}, ${q.name.toLowerCase()}: ${q.text}${q.ref ? ' ' + q.ref + '.' : ''}`; if (!seen.has(text)) { seen.add(text); r.issues.push({ level: LEVEL[q.state], id: q.owner, text }); } }
  r.issues.sort((a, b) => rank.indexOf(a.level) - rank.indexOf(b.level)); return r;
}

/** Why standby power cannot be put ahead of this item, or null. */
function cannot(d, id) {
  const t = E.trace(d), n = t.node.get(id); if (!n || !n.wire) return 'Connect it to a supply first.'; if (T[n.item.type].source || T[n.item.type].end || n.item.type === 'ats') return 'Pick the panel, bus or breaker that the generator will carry.';
  if (above(n, i => i.type === 'ats')) return 'It is already fed through a transfer switch.'; if (top(n).type === 'generator') return 'It is already fed from a generator.'; if (E.supplyAt(t, id).v > 750) return 'This is for 750 V or less.'; if (d.items.length + 3 > E.LIMIT) return 'A drawing holds ' + E.LIMIT + ' items at most.'; return null;
}
/** Adds a transfer switch ahead of an item, with a generator and its breaker on the second side. Ratings stay blank: they come from the nameplates. */
function insert(d, id, o = {}) {
  const why = cannot(d, id); if (why) throw Error(why); const t = E.trace(d), n = t.node.get(id), up = n.parent.item, b = n.item, { v, p } = E.supplyAt(t, up.id), w = n.wire, move = new Set(), walk = q => { move.add(q.item.id); q.kids?.forEach(walk); }; walk(n);
  const y = Math.max(up.y + 104, b.y), shift = y + 104 - b.y; for (const i of d.items) if (move.has(i.id)) i.y += shift;
  const band = d.items.filter(i => i.y > y - 260 && i.y < y + 60), side = Math.max(b.x, ...band.map(i => i.x + (T[i.type].bar ? 60 : 0))) + 170, a = E.item(d, 'ats', b.x, y, { auto: o.auto === 'manual' ? 'manual' : 'auto', neut: ['solid', 'switched', 'none'].includes(o.neut) ? o.neut : '' });
  const g = E.item(d, 'generator', side, y - 208, { volts: v, phase: p, kva: pos(o.kva), kw: pos(o.kw) }), cb = E.item(d, 'breaker', side, y - 104, { rating: pos(o.breaker) }), keep = { ...w };
  // The first wire in is normal and the second is emergency, so the order here matters.
  d.wires.splice(d.wires.indexOf(w), 1); E.wire(d, up.id, a.id, { tag: '' }); E.wire(d, g.id, cb.id, { tag: '' }); E.wire(d, cb.id, a.id, { tag: '' }); E.wire(d, a.id, b.id, { ...keep }); E.syncPanelFeeders(d); return { ats: a, generator: g, breaker: cb };
}
/** Swaps normal and emergency. */
function swap(d, id) { const [x, y] = d.wires.filter(w => w.to === id); if (!x || !y) return false; const i = d.wires.indexOf(x), j = d.wires.indexOf(y); [d.wires[i], d.wires[j]] = [y, x]; return true; }

const round = v => String(Math.round(v * 100) / 100), HAND = 'ewb.generatorInstall.add.v1';
/** The job for Install a Standby Generator. Amps are worked back to the generator's own voltage, so loads past a transformer still add up. Null when that tool has no such system. */
function handoff(d, genId) {
  const s = study(d), g = d.items.find(i => i.id === genId), got = s.gens.find(q => q.id === genId); if (!g || !got) return null; const sys = G.SYSTEMS.find(q => q.phases === (Number(g.phase) === 1 ? 1 : 3) && Math.abs(q.line - Number(g.volts)) < .02 * q.line); if (!sys) return null;
  const o = inOutage(d, true), t = E.trace(o), r = E.calculate(o), rows = [], a = d.items.find(i => i.id === got.switches[0]), x = s.switches.find(q => q.id === a.id), heldBy = n => !!above(n, z => d.items.find(i => i.id === z.id)?.shed);
  for (const n of t.order) {
    if (n.rootId !== g.id || !['motor', 'load', 'panel'].includes(n.item.type)) continue; const i = n.item, q = r.items[i.id]; let S = sum(q.s); for (const c of n.kids) { const z = r.items[c.item.id], m = sum(z.up || z.s); S = [S[0] - m[0], S[1] - m[1]]; } const at = q.p === 3 ? '3p' : sys.neutral && Math.abs(q.v - sys.neutral) < .05 * sys.neutral ? 'ln' : 'll', unit = G.hookups(sys).find(z => z.id === at), amp = kva => round(kva / (unit.volts * unit.k));
    // A motor on a panel circuit goes over as its own row, so its starting current is not lost.
    for (const z of q.panel?.rows || []) if (['motor', 'ac'].includes(z.c.kind) && z.va > 0 && Math.hypot(...S) > z.va) { const count = Math.max(1, num(z.c.qty) || 1), pf = z.pf || 1; S = [S[0] - z.va * pf, S[1] - z.va * Math.sqrt(Math.max(0, 1 - pf * pf))]; rows.push({ name: `${tag(i)}, ${z.c.name}`.slice(0, 60), hookup: at, qty: String(count), amps: amp(z.va / count), pf: round(pf), motor: true, lra: amp(z.va / count * LOCK), held: heldBy(n) }); }
    const va = Math.hypot(...S); if (va < 1) continue;
    const motor = i.type === 'motor' && !above(n, z => z.type === 'vfd');
    rows.push({ name: tag(i).slice(0, 60), hookup: at, qty: '1', amps: amp(va), pf: String(Math.min(1, Math.max(.01, Math.round(S[0] / va * 1000) / 1000))), motor, lra: motor ? amp(k3(q.p) * q.v * q.motors[0].a * (pos(i.start) || LOCK)) : '', held: heldBy(n) });
  }
  const str = v => pos(v) ? round(v) : ''; return { at: Date.now(), from: String(d.name || 'One-line').slice(0, 80), more: got.switches.length - 1, job: { system: sys.id, scope: pos(a.serviceA) ? 'service' : 'after', neutral: a.neut || 'solid', auto: a.auto === 'manual' ? 'manual' : 'auto', lifeSafety: a.life === true, spare: String(num(g.spare) ?? 20), loads: rows.slice(0, 60), kw: str(g.kw), kva: str(g.kva), startAs: 'kva', start: str(g.startKva), breaker: str(x.breaker), mark: g.mark || '', normal: str(x.normal), ats: str(a.rating), fault: str(x.faultKA), wcr: str(a.wcr) } };
}
const api = { study, apply, bothSides, insert, cannot, swap, handoff, HAND, inOutage, onUtility };
if (node) module.exports = api; else root.EWBStandby = api;
})(typeof globalThis === 'object' ? globalThis : this);
