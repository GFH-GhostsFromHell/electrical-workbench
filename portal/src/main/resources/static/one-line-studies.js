/*
 * Studies for a one-line drawing: load flow, short circuit, capacitors and overcurrent coordination.
 * The drawing becomes buses joined by branches, so loops, parallel lines and several sources are solved together.
 *  - Load flow: Newton-Raphson, per unit, balanced. Loads can be constant power, constant impedance or a mix.
 *  - Short circuit: bolted three-phase, line-to-line, double line-to-ground and line-to-ground, by symmetrical components at 100 % voltage.
 *  - Coordination: U.S. (IEEE style) U1 to U5 and IEC C1 to C4 relay curves.
 * one-line-studies.test.cjs compares the results with printed ETAP 19.5 reports.
 */
(function (root) {
'use strict';
const E = typeof module === 'object' && module.exports ? require('./one-line-engine.js') : root.EWBOneLine;
const { TYPES, pos, num } = E, SQ3 = Math.sqrt(3), SB = 1e6; // 1 MVA base
const c = (r = 0, i = 0) => [r, i], add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, k = (a, n) => [a[0] * n, a[1] * n], abs = a => Math.hypot(a[0], a[1]), conj = a => [a[0], -a[1]], ang = a => Math.atan2(a[1], a[0]) * 180 / Math.PI, polar = (m, d) => [m * Math.cos(d), m * Math.sin(d)];
const A = polar(1, 2 * Math.PI / 3), A2 = polar(1, -2 * Math.PI / 3), split = (z, xr) => { const r = z / Math.hypot(1, xr); return [r, r * xr]; };

/** Buses and branches. A bus is everything joined without impedance. */
function network(d) {
  const quick = E.calculate(d), items = new Map(d.items.map(i => [i.id, i])), at = new Map(d.items.map(i => [i.id, []])), up = new Map();
  for (const w of d.wires) { at.get(w.from).push(w); at.get(w.to).push(w); }
  const find = x => { if (!up.has(x)) up.set(x, x); while (up.get(x) !== x) x = up.get(x); return x; }, join = (a, b) => up.set(find(a), find(b));
  // Equipment with two sides: transformers, lines and open devices. Wires in are the supply side, wires out the load side.
  const twoSided = i => i.type === 'transformer' || i.type === 'line' || i.open === true;
  const end = (i, w) => { if (E.blocked(d, i, w)) return i.id + ':off:' + w.id; if (!twoSided(i)) return i.id; const mine = at.get(i.id), ins = mine.filter(q => q.to === i.id); return i.id + (ins.length && ins.length < mine.length ? (w.to === i.id ? ':p' : ':s') : mine.length > 1 ? (mine[0] === w ? ':p' : ':s') : w.to === i.id ? ':p' : ':s'); };
  const branches = [], unsized = [];
  for (const w of d.wires) {
    const a = end(items.get(w.from), w), b = end(items.get(w.to), w), x = quick.wires[w.id] || {}, size = w.size || x.size, z = size && E.wireOhms(w, size, pos(w.sets) || x.sets || 1);
    // Both ends are noted first: a wire on the side of a transfer switch that is off touches nothing else there.
    find(a); find(b);
    if (z) branches.push({ kind: 'wire', id: w.id, a, b, ohms: [z.re, z.im] }); else { join(a, b); if (pos(w.lenM) && x.live) unsized.push({ level: 'warn', id: w.id, text: E.wireName(d, w) + ' has a length but no size, so its impedance is left out of the studies.' }); }
  }
  for (const i of d.items) { if (twoSided(i)) { find(i.id + ':p'); find(i.id + ':s'); if (i.type !== 'transformer' && i.type !== 'line') continue; branches.push({ kind: i.type, id: i.id, a: i.id + ':p', b: i.id + ':s', item: i }); } else find(i.id); }
  const buses = [], index = new Map(); for (const key of up.keys()) { const g = find(key); if (!index.has(g)) { index.set(g, buses.length); buses.push({ parts: [], items: [], v: null, p: 3, sources: [] }); } const b = buses[index.get(g)], i = items.get(key.split(':')[0]); b.parts.push(key); if (!key.includes(':')) b.items.push(i); }
  const busOf = key => index.get(find(key)); for (const b of branches) { b.f = busOf(b.a); b.t = busOf(b.b); }
  buses.forEach(b => { b.sources = b.items.filter(i => TYPES[i.type].source); });
  // Nominal voltage outward from the sources.
  const near = buses.map(() => []); branches.forEach(b => { near[b.f].push(b); near[b.t].push(b); });
  const notes = [...unsized], queue = []; buses.forEach((b, n) => { if (b.sources.length) { b.v = pos(b.sources[0].volts) || 600; b.p = Number(b.sources[0].phase) === 1 ? 1 : 3; queue.push(n); } });
  while (queue.length) { const n = queue.shift(), b = buses[n]; for (const q of near[n]) { const o = q.f === n ? q.t : q.f, z = buses[o]; if (z.v !== null) continue;
    if (q.kind === 'transformer') { const i = q.item; if (q.f === n) { z.v = pos(i.volts) || b.v; z.p = Number(i.phase) === 1 ? 1 : b.p; } else { z.v = pos(i.vp); z.p = b.p; if (!z.v) { z.v = b.v; notes.push({ level: 'bad', id: i.id, text: E.tag(i) + ' is fed from its load side. Enter its primary voltage.' }); } } } else { z.v = b.v; z.p = b.p; }
    queue.push(o); } }
  const used = new Set(); let auto = 1; const taken = new Set(d.items.filter(i => TYPES[i.type].bar).map(i => E.tag(i)));
  buses.forEach(b => { b.live = b.v !== null; const bars = b.items.filter(i => TYPES[i.type].bar), src = b.sources[0]; b.bar = bars[0] || null; let name = bars.length ? E.tag(bars[0]) : null; if (!name) { do name = 'Node ' + auto++; while (taken.has(name)); b.auto = true; const next = b.parts.map(q => items.get(q.split(':')[0])).find(i => i.type === 'transformer' || i.type === 'line' || TYPES[i.type].end); const load = b.parts.find(q => q.endsWith(':s') && items.get(q.split(':')[0]).type === 'transformer'); b.near = src ? E.tag(src) : load ? 'the load side of ' + E.tag(items.get(load.split(':')[0])) : next ? E.tag(next) : ''; } while (used.has(name)) name += '′'; used.add(name); b.name = name; });
  for (const b of branches) {
    const F = buses[b.f], G = buses[b.t]; if (!F.live || !G.live) continue; const less = b.kind === 'wire' && quick.items[(d.wires.find(w => w.id === b.id) || {}).to], loop = less?.fed ? 2 * (F.v / less.v) ** 2 /* fed with fewer poles: out and back at its own voltage */ : F.p === 1 || G.p === 1 ? 2 : 1; b.ratio = 1;
    if (b.kind === 'transformer') { const i = b.item, x = quick.items[i.id] || {}, kva = pos(i.kva) || x.rating, z = pos(i.z); b.kva = kva || null; b.z = kva && z ? k(split(z / 100, pos(i.xr) || 3), SB / (kva * 1000)) : c(0, 1e-6); const vp = pos(i.vp) || F.v, vs = pos(i.volts) || G.v; b.nominal = (vp / F.v) / (vs / G.v); b.ratio = vp * (1 + (num(i.tap) || 0) / 100) / F.v / (vs * (1 + (num(i.tapS) || 0) / 100) / G.v); b.z = k(b.z, (vs * (1 + (num(i.tapS) || 0) / 100) / G.v) ** 2); // ETAP keeps the percent impedance on the tapped secondary voltage
      const [p, s] = String(i.conn || 'D-YG').split('-'); b.zero = p === 'YG' && s === 'YG' ? 'through' : p === 'YG' && s === 'D' ? 'primary' : p === 'D' && s === 'YG' ? 'secondary' : 'none'; if (F.p === 1 || G.p === 1) b.zero = 'none'; b.z0 = b.z; }
    else { const o = b.kind === 'line' ? E.lineOhms(b.item) : { r: b.ohms[0], x: b.ohms[1], r0: b.ohms[0] * 3, x0: b.ohms[1] * 3, b: 0 }, zb = F.v * F.v / SB / loop; b.z = k(c(o.r, o.x), 1 / zb); if (!o.r && !o.x) b.z = c(0, 1e-6); b.z0 = k(c(o.r0, o.x0), 1 / zb); b.zero = loop >= 2 ? 'none' : 'through'; b.shunt = o.b * 1e-6 * zb; }
  }
  return { d, quick, items, buses, branches: branches.filter(b => buses[b.f].live && buses[b.t].live && b.f !== b.t), busOf, notes };
}

/** What each load takes at 100 % voltage, in per unit, with its share of constant power. A load entered in amps keeps those amps at any voltage. */
function demand(n, bus, i, scale) {
  const own = n.quick.items[i.id], b = own?.fed ? { v: own.v, p: own.p } /* fed with fewer poles than its supply */ : bus, a = i.type === 'motor' ? (n.quick.items[i.id] || {}).live && motor(i, b.v, b.p) : null, pf = Math.min(1, pos(i.pf) || .9), w = b.p === 3 ? SQ3 : 1; let s = 0, cp = 1;
  // Branch circuits: their whole demand, drawn at steady current like a load entered in amps.
  if (i.type === 'panel' && i.circuits?.length) { const q = E.panelLoad(i, b.v, b.p); if (!q.va) return null; return { p: q.va * q.pf * scale / SB, q: q.va * Math.sqrt(1 - q.pf * q.pf) * scale / SB, cp: 'amps' }; }
  if (i.type === 'motor') { const m = motor(i, b.v, b.p); if (!m) return null; s = w * b.v * m; } else if (i.type === 'load' || i.type === 'panel') { const p3 = i.type === 'load' && Number(i.phase) === 1 && b.p === 3; s = pos(i.amps) ? (p3 ? 1 : w) * b.v * pos(i.amps) : (pos(i.kva) || (pos(i.kw) ? pos(i.kw) / pf : 0)) * 1000; cp = i.type === 'load' ? Math.max(0, Math.min(100, num(i.cp) ?? 100)) / 100 : 1; if (pos(i.amps)) cp = 'amps'; } else if (i.type === 'capacitor') { s = (pos(i.kvar) || 0) * 1000; return s ? { p: 0, q: -s / SB, cp: 0, cap: true } : null; } else return null;
  return s ? { p: s * pf * scale / SB, q: s * Math.sqrt(1 - pf * pf) * scale / SB, cp } : null;
}
const motor = (i, v, p) => pos(i.fla) || (pos(i.hp) ? pos(i.hp) * 746 / ((p === 3 ? SQ3 : 1) * v * (pos(i.pf) || .85) * (pos(i.eff) || .9)) : null);

function solveReal(m, y) { const n = y.length; for (let i = 0; i < n; i++) { let q = i; for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[q][i])) q = r; if (Math.abs(m[q][i]) < 1e-14) return null; [m[i], m[q]] = [m[q], m[i]]; [y[i], y[q]] = [y[q], y[i]]; for (let r = i + 1; r < n; r++) { const g = m[r][i] / m[i][i]; if (!g) continue; for (let j = i; j < n; j++) m[r][j] -= g * m[i][j]; y[r] -= g * y[i]; } } for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let j = i + 1; j < n; j++) s -= m[i][j] * y[j]; y[i] = s / m[i][i]; } return y; }

/** Newton-Raphson load flow. `loading` is a percentage applied to every load but not to capacitors. */
function loadFlow(d, loading, ready) {
  const n = ready || network(d), scale = (loading ?? d.study?.loading ?? 100) / 100, { buses, branches } = n, N = buses.length, G = Array.from({ length: N }, () => new Float64Array(N)), B = Array.from({ length: N }, () => new Float64Array(N)), put = (i, j, y) => { G[i][j] += y[0]; B[i][j] += y[1]; };
  for (const b of branches) { const y = div(c(1), b.z), a = b.ratio; put(b.f, b.f, add(k(y, 1 / (a * a)), c(0, (b.shunt || 0) / 2))); put(b.t, b.t, add(y, c(0, (b.shunt || 0) / 2))); put(b.f, b.t, k(y, -1 / a)); put(b.t, b.f, k(y, -1 / a)); }
  const loads = buses.map(b => b.live ? b.items.map(i => ({ i, s: demand(n, b, i, scale) })).filter(q => q.s) : []);
  // One swing source for every separate part of the system.
  const kind = buses.map(b => { if (!b.live) return 'dead'; const s = b.sources; if (!s.length) return 'pq'; if (s.some(i => i.type === 'utility' || i.mode === 'swing' || !i.mode)) return 'swing'; return s.some(i => i.mode === 'voltage') ? 'pv' : 'pq'; });
  const near = buses.map(() => []); branches.forEach(b => { near[b.f].push(b.t); near[b.t].push(b.f); }); const seen = new Set(); const notes = [...n.notes];
  buses.forEach((b, s) => { if (!b.live || seen.has(s)) return; const part = [s]; seen.add(s); for (const x of part) for (const y of near[x]) if (!seen.has(y)) { seen.add(y); part.push(y); } if (!part.some(x => kind[x] === 'swing')) { const g = part.find(x => buses[x].sources.length); if (g !== undefined) { kind[g] = 'swing'; notes.push({ level: 'info', id: buses[g].sources[0].id, text: E.tag(buses[g].sources[0]) + ' balances this part of the system, because nothing else is set to swing.' }); } } });
  const vset = buses.map(b => (pos(b.sources[0]?.vset) || 100) / 100), V = buses.map((b, i) => kind[i] === 'swing' || kind[i] === 'pv' ? vset[i] : 1), T = new Float64Array(N), given = buses.map((b, i) => kind[i] === 'swing' ? [0, 0] : b.sources.reduce((s, g) => [s[0] + (num(g.mw) || 0) * 1e6 / SB, s[1] + (g.mode === 'mvar' ? num(g.mvar) || 0 : 0) * 1e6 / SB], [0, 0]));
  const share = (s, v) => s.cp === 'amps' ? v : s.cp + (1 - s.cp) * v * v, slope = (s, v) => s.cp === 'amps' ? 1 : 2 * (1 - s.cp) * v;
  const take = i => loads[i].reduce((s, q) => { const g = share(q.s, V[i]); return [s[0] + q.s.p * g, s[1] + q.s.q * g]; }, [0, 0]), ta = [], va = []; kind.forEach((q, i) => { if (q === 'pq' || q === 'pv') ta.push(i); if (q === 'pq') va.push(i); });
  const link = buses.map((_, i) => [i, ...new Set(near[i])]), inject = i => { let p = 0, q = 0; for (const j of link[i]) { const t = T[i] - T[j], co = Math.cos(t), si = Math.sin(t); p += V[j] * (G[i][j] * co + B[i][j] * si); q += V[j] * (G[i][j] * si - B[i][j] * co); } return [p * V[i], q * V[i]]; };
  const M = ta.length, L = va.length, pt = new Map(ta.map((x, i) => [x, i])), pv = new Map(va.map((x, i) => [x, M + i])); let ok = false, rounds = 0, worst = 0;
  for (; rounds < 40; rounds++) {
    const S = buses.map((b, i) => b.live ? inject(i) : [0, 0]), y = new Array(M + L), J = Array.from({ length: M + L }, () => new Float64Array(M + L)); worst = 0;
    ta.forEach((i, a) => { y[a] = given[i][0] - take(i)[0] - S[i][0]; worst = Math.max(worst, Math.abs(y[a])); }); va.forEach((i, a) => { y[M + a] = given[i][1] - take(i)[1] - S[i][1]; worst = Math.max(worst, Math.abs(y[M + a])); });
    if (!Number.isFinite(worst)) break; if (worst < 1e-9 * Math.max(1, ...loads.flat().map(q => Math.abs(q.s.p)))) { ok = true; break; }
    for (const i of ta) { const a = pt.get(i), e = pv.get(i), v2 = V[i] * V[i], dz = loads[i].reduce((s, q) => [s[0] + q.s.p * slope(q.s, V[i]), s[1] + q.s.q * slope(q.s, V[i])], [0, 0]);
      for (const j of link[i]) { const t = T[i] - T[j], co = Math.cos(t), si = Math.sin(t), g = G[i][j], h = B[i][j], tj = pt.get(j), vj = pv.get(j); if (i === j) { J[a][a] = -S[i][1] - h * v2; if (vj !== undefined) J[a][vj] = S[i][0] / V[i] + g * V[i] + dz[0]; if (e !== undefined) { J[e][a] = S[i][0] - g * v2; J[e][vj] = S[i][1] / V[i] - h * V[i] + dz[1]; } } else { if (tj !== undefined) { J[a][tj] = V[i] * V[j] * (g * si - h * co); if (e !== undefined) J[e][tj] = -V[i] * V[j] * (g * co + h * si); } if (vj !== undefined) { J[a][vj] = V[i] * (g * co + h * si); if (e !== undefined) J[e][vj] = V[i] * (g * si - h * co); } } } }
    const step = solveReal(J, y); if (!step) break; const cut = Math.min(1, .3 / Math.max(1e-9, ...va.map((_, a) => Math.abs(step[M + a])))); ta.forEach((i, a) => { T[i] += cut * step[a]; }); va.forEach((i, a) => { V[i] = Math.max(.05, V[i] + cut * step[M + a]); });
  }
  const out = { ok, rounds, network: n, notes, scale, buses: [], branches: [], items: {}, wires: {}, loss: [0, 0], load: [0, 0], generation: [0, 0] };
  if (!ok) { if (branches.length || loads.some(l => l.length)) notes.push({ level: 'bad', id: null, text: 'The load flow has no solution. The load is probably more than the system can carry, or an impedance is wrong.' }); return out; }
  const U = buses.map((b, i) => polar(V[i], T[i])), base = i => SB / ((buses[i].p === 3 ? SQ3 : 1) * buses[i].v);
  buses.forEach((b, i) => { const s = b.live ? inject(i) : [0, 0], l = take(i), caps = loads[i].filter(q => q.s.cap).reduce((t, q) => t + q.s.q * V[i] * V[i], 0), gen = [s[0] + l[0], s[1] + l[1]]; out.buses.push({ n: i, name: b.name, near: b.near, auto: !!b.auto, live: b.live, kv: b.v / 1000, p: b.p, kind: kind[i], mag: V[i] * 100, ang: T[i] * 180 / Math.PI, gen: b.sources.length ? gen : [0, 0], load: l, caps, bar: b.bar, items: b.items, flows: [] }); if (b.live) { out.load = add(out.load, l); if (b.sources.length) out.generation = add(out.generation, gen); }
    for (const q of loads[i]) { const g = share(q.s, V[i]), p = q.s.p * g, x = q.s.q * g; out.items[q.i.id] = { p, q: x, amps: Math.hypot(p, x) / V[i] * base(i) }; } });
  for (const b of branches) { const y = div(c(1), b.z), a = b.ratio, h = c(0, (b.shunt || 0) / 2), If = add(k(mul(y, sub(k(U[b.f], 1 / a), U[b.t])), 1 / a), mul(h, U[b.f])), It = add(mul(y, sub(U[b.t], k(U[b.f], 1 / a))), mul(h, U[b.t])), sf = mul(U[b.f], conj(If)), st = mul(U[b.t], conj(It)), q = { ...b, sf, st, ampsF: abs(If) * base(b.f), ampsT: abs(It) * base(b.t), loss: add(sf, st), drop: (V[b.f] / 1 - V[b.t]) * 100 }; if (b.kva) q.loading = Math.max(abs(sf), abs(st)) * SB / (b.kva * 1000) * 100; out.branches.push(q); out.loss = add(out.loss, q.loss); out.buses[b.f].flows.push({ to: b.t, b: q, s: sf, amps: q.ampsF }); out.buses[b.t].flows.push({ to: b.f, b: q, s: st, amps: q.ampsT }); }
  sideFlows(out, U, base); return out;
}
/** Flow in wires and devices that have no impedance: share it out along the drawing inside each bus. */
function sideFlows(out, U, base) {
  const { d, buses, busOf } = out.network, at = new Map(d.items.map(i => [i.id, []])); const plain = d.wires.filter(w => !out.branches.some(b => b.id === w.id)); for (const w of plain) { at.get(w.from).push(w); at.get(w.to).push(w); }
  const wireBus = new Map(), n = out.network; const items = n.items;
  for (const w of plain) { const f = items.get(w.from), t = items.get(w.to), keys = [f, t].map(i => [i.id, i.id + ':p', i.id + ':s'].filter(q => buses.some(b => b.parts.includes(q)))); let hit = null; for (const a of keys[0]) for (const b of keys[1]) if (busOf(a) === busOf(b) && !E.blocked(d, t, w)) hit = hit ?? busOf(a); wireBus.set(w.id, hit); }
  buses.forEach((b, i) => { if (!b.live) return; const here = plain.filter(w => wireBus.get(w.id) === i); if (!here.length) return; const push = new Map(), addTo = (id, s) => push.set(id, add(push.get(id) || c(), s));
    for (const f of out.buses[i].flows) { if (f.b.kind === 'wire') { const w = d.wires.find(q => q.id === f.b.id); addTo(f.b.f === i ? w.from : w.to, f.s); } else addTo(f.b.id, f.s); } for (const q of b.items) if (out.items[q.id]) addTo(q.id, c(out.items[q.id].p, out.items[q.id].q)); const g = out.buses[i].gen; if (b.sources.length) addTo(b.sources[0].id, k(g, -1));
    // Cut leaves off one at a time; whatever a leaf needs must arrive on its only wire.
    const left = new Set(here), count = id => [...left].filter(w => w.from === id || w.to === id); let go = true; while (go) { go = false; for (const w of [...left]) for (const [leaf, other, dir] of [[w.to, w.from, 1], [w.from, w.to, -1]]) if (left.has(w) && count(leaf).length === 1) { const s = push.get(leaf) || c(); out.wires[w.id] = { p: s[0] * dir, q: s[1] * dir, amps: abs(s) / abs(U[i]) * base(i), mag: abs(U[i]) * 100 }; addTo(other, s); push.set(leaf, c()); left.delete(w); go = true; } } });
  for (const b of out.branches) if (b.kind === 'wire') out.wires[b.id] = { p: b.sf[0], q: b.sf[1], end: [-b.st[0], -b.st[1]], amps: Math.max(b.ampsF, b.ampsT), drop: b.drop, loss: b.loss };
}

function invert(m) { const n = m.length, a = m.map((r, i) => [...r.map(x => [...x]), ...Array.from({ length: n }, (_, j) => c(i === j ? 1 : 0))]); for (let i = 0; i < n; i++) { let q = i; for (let r = i + 1; r < n; r++) if (abs(a[r][i]) > abs(a[q][i])) q = r; if (abs(a[q][i]) < 1e-12) return null; [a[i], a[q]] = [a[q], a[i]]; const v = div(c(1), a[i][i]); for (let j = i; j < 2 * n; j++) a[i][j] = mul(a[i][j], v); for (let r = 0; r < n; r++) { if (r === i || (!a[r][i][0] && !a[r][i][1])) continue; const g = a[r][i]; for (let j = i; j < 2 * n; j++) if (a[i][j][0] || a[i][j][1]) a[r][j] = sub(a[r][j], mul(g, a[i][j])); } } return a.map(r => r.slice(n)); }

/** Fault level at every three-phase bus, and what each branch adds. */
function shortCircuit(d, ready) {
  const n = ready || network(d), live = n.buses.map((b, i) => b.live && b.p === 3 ? i : -1).filter(i => i >= 0), at = new Map(live.map((x, i) => [x, i])), out = { buses: [], notes: [], network: n, unlimited: false }; if (!live.length) return out;
  const make = seq => { const Y = live.map(() => live.map(() => c())), put = (i, j, y) => { Y[i][j] = add(Y[i][j], y); };
    for (const b of n.branches) { if (!at.has(b.f) || !at.has(b.t)) continue; const f = at.get(b.f), t = at.get(b.t), a = b.ratio || 1; if (seq === 0 && b.zero !== 'through') { const y = div(c(1), b.z0); if (b.zero === 'primary') put(f, f, k(y, 1 / (a * a))); if (b.zero === 'secondary') put(t, t, y); continue; } const y = div(c(1), seq === 0 ? b.z0 : b.z); put(f, f, k(y, 1 / (a * a))); put(t, t, y); put(f, t, k(y, -1 / a)); put(t, f, k(y, -1 / a)); }
    for (const i of live) for (const s of n.buses[i].items) { let z = null; const v = n.buses[i].v;
      if (s.type === 'utility') { const f = pos(s.faultKA), xr = pos(s.xr) || 10, z1 = f ? split(SB / (SQ3 * v * f * 1000), xr) : c(0, 1e-7); if (!f) out.unlimited = true; if (seq) z = z1; else { const g = pos(s.faultLG); z = g ? sub(k(split(SB / (SQ3 * v * g * 1000), xr), 3), k(z1, 2)) : z1; if (z[1] <= 0) z = z1; } }
      else if (s.type === 'generator') { const kva = pos(s.kva), x = seq === 1 ? pos(s.xd) : seq === 2 ? pos(s.x2) || pos(s.xd) : pos(s.x0) || (pos(s.xd) || 0) / 2; if (kva && x && (seq || s.ground === 'YG')) z = c(0, x / 100 * SB / (kva * 1000)); }
      else if (s.type === 'motor' && seq && d.motorFault) { const a = motor(s, v, 3); if (a) z = split(SB / (SQ3 * v * a * (pos(s.lrc) || 4)), 10); }
      if (z) put(at.get(i), at.get(i), div(c(1), z)); }
    if (!seq) live.forEach((_, i) => { if (abs(Y[i][i]) < 1e-9) Y[i][i] = add(Y[i][i], c(0, -1e-9)); else Y[i][i] = add(Y[i][i], c(0, -1e-9)); }); return invert(Y); };
  const Z1 = make(1), Z2 = make(2), Z0 = make(0); if (!Z1 || !Z2) { out.notes.push({ level: 'warn', id: null, text: 'Fault levels need a source with a fault level or reactance in every connected part.' }); return out; }
  live.forEach((bus, i) => { const b = n.buses[bus], base = SB / (SQ3 * b.v) / 1000, z1 = Z1[i][i], z2 = Z2[i][i], z0 = Z0 ? Z0[i][i] : c(0, 1e9), ground = abs(z0) < 1e6, all = add(add(z1, z2), z0), big = 1e4;
    const row = { n: bus, name: b.name, near: b.near, auto: !!b.auto, bar: b.bar, items: b.items, kv: b.v / 1000, z1, z2, z0: ground ? z0 : null, xr: z1[0] > 1e-9 ? z1[1] / z1[0] : null, three: base / abs(z1), ll: SQ3 * base / abs(add(z1, z2)), lg: ground ? 3 * base / abs(all) : 0, llg: ground ? (() => { const p = div(mul(z2, z0), add(z2, z0)), i1 = div(c(1), add(z1, p)), i2 = k(mul(i1, div(z0, add(z2, z0))), -1), i0 = k(mul(i1, div(z2, add(z2, z0))), -1); return base * abs(add(add(mul(A2, i1), mul(A, i2)), i0)); })() : SQ3 * base / abs(add(z1, z2)), from: [] };
    if (row.three > 1e4) row.three = row.ll = row.lg = row.llg = null;
    if (row.three) { const i1 = div(c(1), z1), g1 = div(c(1), all), V1 = live.map((_, j) => sub(c(1), mul(Z1[j][i], i1)));
      for (const q of n.branches) { if (q.f !== bus && q.t !== bus) continue; const o = q.f === bus ? q.t : q.f; if (!at.has(o)) continue; const j = at.get(o), a = q.ratio || 1, here = q.f === bus, y = div(c(1), q.z), y0 = div(c(1), q.z0), into = (vo, vh, yy) => here ? k(mul(yy, sub(vo, k(vh, 1 / a))), 1 / a) : mul(yy, sub(k(vo, 1 / a), vh));
        const I3 = into(V1[j], c(), y); let Ia = null; if (ground) { const v1o = sub(c(1), mul(Z1[j][i], g1)), v1h = sub(c(1), mul(z1, g1)), v2o = k(mul(Z2[j][i], g1), -1), v2h = k(mul(z2, g1), -1), v0o = k(mul(Z0[j][i], g1), -1), v0h = k(mul(z0, g1), -1), i0 = q.zero === 'through' ? into(v0o, v0h, y0) : (q.zero === 'primary' && here) || (q.zero === 'secondary' && !here) ? k(mul(y0, v0h), here ? -1 / (a * a) : -1) : c(); Ia = add(add(into(v1o, v1h, y), into(v2o, v2h, y)), i0); }
        row.from.push({ name: n.buses[o].name, near: n.buses[o].near, id: q.id, three: abs(I3) * base, lg: Ia ? abs(Ia) * base : 0, v: abs(V1[j]) * 100 }); }
      for (const s of b.items) if (TYPES[s.type].source || (s.type === 'motor' && d.motorFault)) { const v = b.v, z = s.type === 'motor' ? motor(s, v, 3) && split(SB / (SQ3 * v * motor(s, v, 3) * (pos(s.lrc) || 4)), 10) : s.type === 'utility' ? pos(s.faultKA) && split(SB / (SQ3 * v * pos(s.faultKA) * 1000), pos(s.xr) || 10) : pos(s.kva) && pos(s.xd) && c(0, pos(s.xd) / 100 * SB / (pos(s.kva) * 1000)); if (z) row.from.push({ name: E.tag(s), id: s.id, three: base / abs(z), lg: null, v: 100 }); } }
    out.buses.push(row); });
  return out;
}

/** Voltage and loading alerts, in the words of a load flow alert list. */
function alerts(d, flow) {
  const s = { ...d.study }, list = [], push = (level, id, device, type, what, limit, now, text) => list.push({ level, id, device, type, what, limit, now, text });
  if (!flow.ok) return list; const f = E.fmt;
  for (const b of flow.buses) { if (!b.live || (b.auto && !b.items.some(i => TYPES[i.type].end)) || b.kind === 'swing') continue; const id = (b.bar || b.items[0] || {}).id ?? null; if (b.mag < s.vmin - .0005) push('bad', id, b.name, 'Bus', 'Under voltage', f(s.vmin) + '%', f(b.mag) + '%', (b.bar ? b.name : 'The connection at ' + b.near) + ' is at ' + f(b.mag) + '% voltage. The low limit is ' + f(s.vmin) + '%.'); else if (b.mag > s.vmax + .0005) push('bad', id, b.name, 'Bus', 'Over voltage', f(s.vmax) + '%', f(b.mag) + '%', (b.bar ? b.name : 'The connection at ' + b.near) + ' is at ' + f(b.mag) + '% voltage. The high limit is ' + f(s.vmax) + '%.'); }
  for (const b of flow.branches) if (b.loading > 100.05 && pos(b.item.kva)) push('bad', b.id, E.tag(b.item), 'Transformer', 'Overload', f(b.kva) + ' kVA', f(b.loading * b.kva / 100) + ' kVA', E.tag(b.item) + ' is overloaded: ' + f(b.loading * b.kva / 100) + ' kVA on ' + f(b.kva) + ' kVA.');
  return list;
}

/**
 * Each motor started across the line while everything else keeps running. The motor becomes a fixed impedance that
 * draws its locked-rotor current at rated voltage, at 25 % power factor, and the load flow is solved again.
 */
const START_PF = .25;
function motorStart(d, r) {
  const base = r?.flow || loadFlow(d), out = { ok: base.ok, rows: [], left: 0 }; if (!base.ok) return out; const quick = r || E.calculate(d), list = d.items.filter(i => i.type === 'motor' && quick.items[i.id]?.live), trace = E.trace(d);
  for (const i of list.slice(0, 40)) {
    let n = trace.node.get(i.id)?.parent; while (n && TYPES[n.item.type].device && n.item.type !== 'vfd') n = n.parent; const at = base.buses.find(b => b.items.some(q => q.id === i.id)), fla = at && motor(i, at.kv * 1000, at.p); if (!fla) continue;
    if (n?.item.type === 'vfd') { out.rows.push({ id: i.id, name: E.tag(i), drive: E.tag(n.item) }); continue; }
    const times = pos(i.start) || 6, kva = (at.p === 3 ? SQ3 : 1) * at.kv * fla * times, f = loadFlow({ ...d, items: d.items.map(q => q.id === i.id ? { id: q.id, type: 'load', tag: q.tag, x: q.x, y: q.y, kva, pf: START_PF, cp: 0, phase: '' } : q) }), row = { id: i.id, name: E.tag(i), times, lock: fla * times }; out.rows.push(row);
    if (!f.ok) { row.fail = true; continue; } const now = f.buses.find(b => b.items.some(q => q.id === i.id)); row.volts = now.mag; row.dip = at.mag - now.mag; row.amps = fla * times * now.mag / 100;
    const bars = f.buses.filter(b => b.live && b.bar && b.kind !== 'swing').map(b => ({ name: b.name, mag: b.mag, dip: base.buses[b.n].mag - b.mag })).sort((a, b) => b.dip - a.dip || a.mag - b.mag); row.other = bars[0] || null; row.torque = (now.mag / 100) ** 2 * 100;
    row.low = now.mag < d.study.startMin - .0005; row.lowBus = !!row.other && row.other.mag < d.study.startBus - .0005; }
  out.left = Math.max(0, list.length - 40); return out;
}

// ---- capacitors ------------------------------------------------------------------------------------------------
// Editable starting table: highest volts, kvar per bank, most banks, $ per kvar, $ to install, $ per bank per year.
const BANKS = [[240, 100, 10, 10, 600, 100], [480, 100, 10, 10, 600, 100], [600, 100, 10, 10, 600, 100], [2400, 200, 10, 20, 800, 200], [4800, 200, 10, 20, 800, 200], [13800, 300, 10, 25, 1600, 300]];
const withBanks = (d, plan) => { const q = { ...d, items: [...d.items], wires: [...d.wires] }; for (const p of plan) if (p.count) { const id = 'cap-' + p.id; q.items.push({ id, type: 'capacitor', tag: 'CAP', x: 0, y: 0, kvar: p.count * p.bank[1] }); q.wires.push({ id: 'w-' + id, from: p.id, to: id, tag: '', lenM: null, size: '', sets: null, material: 'copper', ampacity: null }); } return q; };
/** Adds one bank at a time where it lifts low voltages most for its price, and stops when every bus is inside the limits. */
function placeCapacitors(d, ids, table) {
  const s = d.study, rows = table || s.banks || BANKS, start = loadFlow(d, s.high), plan = []; if (!start.ok) return { ok: false, why: 'The load flow needs a solution first.' };
  for (const id of ids) { const b = start.buses.find(q => q.items.some(i => i.id === id)); if (!b || !b.live) continue; const bank = rows.filter(q => q[0] + .5 >= b.kv * 1000 && q[1] > 0).sort((a, z) => a[0] - z[0])[0]; if (bank) plan.push({ id, name: b.name, kv: b.kv, bank, count: 0 }); }
  if (!plan.length) return { ok: false, why: 'Choose at least one bus with a matching capacitor size.' };
  const spill = f => f.branches.reduce((t, b) => t + Math.max(0, (b.loading || 0) - 100) / 20, 0), lossCost = f => f.loss[0] * SB / 1000 * s.hours * s.energy * s.years, base = spill(start);
  const short = f => f.ok ? Math.max(0, spill(f) - base) + f.buses.reduce((t, b) => t + (b.live && b.kind !== 'swing' && !b.auto ? Math.max(0, s.vmin - b.mag) + 4 * Math.max(0, b.mag - s.vmax) : 0), 0) : Infinity; let now = short(start), flow = start;
  for (let round = 0; round < 60 && now > 1e-6; round++) { let best = null; for (const p of plan) { if (p.count >= p.bank[2]) continue; p.count++; const f = loadFlow(withBanks(d, plan), s.high), left = short(f), price = Math.max(1, p.bank[1] * p.bank[3] + (p.count === 1 ? p.bank[4] : 0) + p.bank[5] * s.years + (f.ok ? lossCost(f) - lossCost(flow) : 0)), gain = (now - left) / price; p.count--; if (left < now - 1e-6 && (!best || gain > best.gain)) best = { p, left, gain, f }; } if (!best) break; best.p.count++; now = best.left; flow = best.f; }
  return { ok: true, met: now <= 1e-6, plan: plan.filter(p => p.count), before: start, after: flow, ...worth(d, plan.filter(p => p.count)) };
}
/** Loss savings and payback over the planning years. */
function worth(d, plan) {
  const s = d.study, mid = Math.max(0, 100 - s.shareLow - s.shareHigh), parts = [[s.low, s.shareLow], [100, mid], [s.high, s.shareHigh]], q = withBanks(d, plan); let kw = 0; for (const [load, share] of parts) { const a = loadFlow(d, load), b = loadFlow(q, load); if (a.ok && b.ok) kw += (a.loss[0] - b.loss[0]) * SB / 1000 * share / 100; }
  const buy = plan.reduce((t, p) => t + p.count * p.bank[1] * p.bank[3], 0), install = plan.reduce((t, p) => t + p.bank[4], 0), yearly = plan.reduce((t, p) => t + p.count * p.bank[5], 0), saving = kw * s.hours * s.energy; let sum = 0; const years = Array.from({ length: Math.min(40, Math.round(s.years)) }, (_, i) => { const cost = i ? 0 : buy + install, net = saving - yearly - cost; sum += net; return { year: i + 1, cost, yearly, saving, net, sum }; }); return { buy, install, yearly, saving, lossKW: kw, years, payback: saving > yearly ? (buy + install) / (saving - yearly) : null };
}

// ---- overcurrent coordination -------------------------------------------------------------------------------------
const CURVES = { U1: ['U1 moderately inverse', m => .0226 + .0104 / (m ** .02 - 1)], U2: ['U2 inverse', m => .18 + 5.95 / (m * m - 1)], U3: ['U3 very inverse', m => .0963 + 3.88 / (m * m - 1)], U4: ['U4 extremely inverse', m => .0352 + 5.67 / (m * m - 1)], U5: ['U5 short-time inverse', m => .00262 + .00342 / (m ** .02 - 1)], C1: ['C1 IEC standard inverse', m => .14 / (m ** .02 - 1)], C2: ['C2 IEC very inverse', m => 13.5 / (m - 1)], C3: ['C3 IEC extremely inverse', m => 80 / (m * m - 1)], C4: ['C4 IEC long-time inverse', m => 120 / (m - 1)] };
/** Seconds for the timed (51) element, or null when it does not pick up. */
function relayTime(i, amps) { const q = CURVES[i.curve], p = pos(i.pickup), t = pos(i.dial); if (!q || !p || !t) return null; const m = amps / p; return m > 1.0001 ? t * q[1](m) : null; }
const set = i => !!(CURVES[i.curve] && pos(i.pickup) && pos(i.dial)) || !!pos(i.inst) || !!pos(i.instB);
/** Everything for the time-current graph and tables. Currents are moved to the voltage of the first relay. */
function coordination(d) {
  const n = network(d), sc = shortCircuit(d, n), t = E.trace(d), relays = d.items.filter(i => 'curve' in i && set(i) && t.node.has(i.id)).sort((a, b) => t.node.get(a.id).depth - t.node.get(b.id).depth), voltsAt = i => n.buses[n.busOf(i.open ? i.id + ':p' : i.id)]?.v, base = relays.length ? voltsAt(relays[0]) : null, out = { relays: [], transformers: [], points: [], margins: [], base, network: n, short: sc };
  if (!relays.length) return out; const move = (a, v) => a * v / base, passes = (i, other) => { let q = t.node.get(other); while (q) { if (q.item.id === i.id) return true; q = q.parent; } return false; };
  for (const i of relays) out.relays.push({ item: i, name: E.tag(i), v: voltsAt(i), scale: voltsAt(i) / base });
  for (const i of d.items) if (i.type === 'transformer' && n.quick.items[i.id]?.live) { const x = n.branches.find(b => b.id === i.id); if (!x || !x.kva || n.buses[x.f].p !== 3 || n.buses[x.t].p !== 3) continue; const fla = x.kva * 1000 / (SQ3 * base), z = pos(i.z) || 5, big = x.kva >= 5000; out.transformers.push({ item: i, name: E.tag(i), fla, inrush: 12 * fla, damage: [[25 * fla, big ? 2 : 1], [10 * fla, 9.5]], through: fla * 100 / z }); }
  // Three-phase fault along every line, at each whole unit of length and at its ends.
  for (const b of n.branches) if (b.kind === 'line') { const len = b.item.per === 'total' ? 1 : pos(b.item.len) || 0, near = sc.buses.find(q => q.n === b.f), v = n.buses[b.f].v; if (!len || !near || !near.three) continue; const ib = SB / (SQ3 * v), steps = [...new Set([...Array.from({ length: Math.min(30, Math.floor(len + 1e-9)) + 1 }, (_, j) => j), len])].sort((p, q) => p - q), offset = (() => { let q = t.node.get(b.item.id), s = 0; q = q && q.parent; while (q && q.item.type !== 'transformer') { if (q.item.type === 'line' && q.item.per === b.item.per) s += pos(q.item.len) || 0; q = q.parent; } return s; })();
    for (const s of steps) { if (s === 0 && offset) continue; out.points.push({ line: E.tag(b.item), id: b.item.id, at: offset + s, unit: b.item.per === 'total' ? '' : b.item.per, amps: ib / abs(add(near.z1, k(b.z, s / len))), v }); } }
  out.points.sort((a, b) => a.at - b.at || b.amps - a.amps);
  for (const p of out.points) { p.base = move(p.amps, p.v); p.times = out.relays.map(q => { if (!passes(q.item, p.id)) return null; const a = p.amps * p.v / q.v, timed = relayTime(q.item, a); return { m: pos(q.item.pickup) ? a / pos(q.item.pickup) : null, t: timed, inst: pos(q.item.inst) && a >= pos(q.item.inst) ? '50A' : null, instB: pos(q.item.instB) && a >= pos(q.item.instB) ? '50B' : null }; }); }
  // Neighbouring relays in series: the closest their timed curves come for faults past the lower one.
  out.relays.forEach((lo, j) => { let q = t.node.get(lo.item.id).parent; while (q && !out.relays.some(r => r.item.id === q.item.id)) q = q.parent; if (!q) return; const hi = out.relays.find(r => r.item.id === q.item.id), bus = sc.buses.find(b => b.n === n.busOf(lo.item.id)), top = bus && bus.three ? bus.three * 1000 : null; if (!top) return; let low = null; const p0 = Math.max(pos(lo.item.pickup) || 0, (pos(hi.item.pickup) || 0) * hi.v / lo.v) * 1.05; for (let s = 0; s <= 60; s++) { const a = top * (p0 / top) ** (s / 60), x = relayTime(lo.item, a), y = relayTime(hi.item, a * lo.v / hi.v); if (x !== null && y !== null && (!low || y - x < low.gap)) low = { gap: y - x, amps: a }; } const x = relayTime(lo.item, top), y = relayTime(hi.item, top * lo.v / hi.v); out.margins.push({ lower: lo.name, upper: hi.name, top, atTop: x !== null && y !== null ? y - x : null, low, ok: low ? low.gap >= (d.study?.margin ?? .3) : null }); });
  return out;
}
/** Starting settings from common utility rules of thumb: 51 at 0.55 x transformer inrush; end device 50 at 4 x and 2 x inrush; source device at 80 % of the fault one unit out and twice the fault at the next device. */
function suggestRelay(d, i) {
  const n = network(d), t = E.trace(d), me = t.node.get(i.id); if (!me) return null; const v = n.buses[n.busOf(i.id)]?.v, under = []; (function walk(q) { for (const c of q.kids) { under.push(c); walk(c); } })(me);
  const tx = under.filter(q => q.item.type === 'transformer').map(q => (n.quick.items[q.item.id].rating || 0) * 12000 / (SQ3 * n.quick.items[q.item.id].vp)); const inrush = Math.max(0, ...tx), line = under.find(q => q.item.type === 'line'), next = line && under.find(q => q.item !== i && 'curve' in q.item && (function up(x) { return x && (x === line || up(x.parent)); })(q)); if (!inrush) return null;
  const out = { pickup: Math.max(50, Math.round(.55 * inrush / 50) * 50), curve: next ? 'U3' : 'U4', dial: next ? 6 : 4, inst: Math.ceil(4 * inrush / 50) * 50, instB: Math.ceil(2 * inrush / 50) * 50, inrush };
  if (next) { const sc = shortCircuit(d, n), at = q => sc.buses.find(b => b.n === n.busOf(q)), here = at(i.id), there = at(next.item.id), z = E.lineOhms(line.item), len = line.item.per === 'total' ? 1 : pos(line.item.len) || 1; if (here?.three && there?.three) { const one = add(here.z1, k(c(z.r / len, z.x / len), SB / (v * v))); out.inst = Math.round(.8 * SB / (SQ3 * v) / abs(one)); out.instB = Math.round(2 * there.three * 1000); } }
  return out;
}
/** Voltages and losses at light, normal and peak load. */
const cases = d => [['Light', d.study.low], ['Normal', d.study.loading], ['Peak', d.study.high]].map(([name, load]) => ({ name, load, flow: loadFlow(d, load) }));

/** Puts the study results over the quick estimates, so the drawing shows one set of numbers. */
function apply(d) {
  const n = network(d), r = n.quick, flow = loadFlow(d, undefined, n), sc = shortCircuit(d, n); r.flow = flow; r.short = sc; r.issues.push(...flow.notes, ...sc.notes); if (!flow.ok) return r;
  const { busOf } = n, live = (o, i) => o[i] || (o[i] = { live: false }), mw = s => ({ kw: s[0] * SB / 1000, kvar: s[1] * SB / 1000, kva: abs(s) * SB / 1000 });
  const skew = x => x && x.phases && x.kva && x.v ? Math.max(1, x.amps / (x.kva * 1000 / ((x.p === 3 ? SQ3 : 1) * x.v))) : 1; // single-phase loads load some phases more
  const uneven = new Map(d.items.map(i => [i.id, skew(r.items[i.id])])), outer = new Map(d.items.map(i => { const q = r.items[i.id] || {}; return [i.id, q.outAmps && q.kva ? Math.max(1, q.outAmps / (q.kva * 1000 / ((q.outP === 3 ? SQ3 : 1) * q.outV))) : 1]; }));
  for (const b of flow.branches) if (b.kva && r.items[b.id]?.outAmps) { const q = r.items[b.id]; b.loading *= Math.max(1, q.outAmps / (q.kva * 1000 / ((q.outP === 3 ? SQ3 : 1) * q.outV))) || 1; }
  for (const i of d.items) { const x = live(r.items, i.id), two = ['transformer', 'line'].includes(i.type) || i.open === true, key = two ? i.id + ':p' : i.id, bi = busOf(key), b = flow.buses[bi]; if (!b || !b.live) { if (two && flow.buses[busOf(i.id + ':s')]?.live) Object.assign(x, { live: true, v: flow.buses[busOf(i.id + ':s')].kv * 1000, p: 3, amps: 0, kva: 0 }); continue; }
    const was = uneven.get(i.id); x.live = true; if (!x.fed) { x.v = b.kv * 1000; x.p = b.p; } x.mag = b.mag; x.ang = b.ang; x.voltsNow = x.v * b.mag / 100; x.drop = 100 - b.mag; x.bus = bi; const f = !x.fed && sc.buses.find(q => q.n === bi); /* a panel on fewer poles keeps the fault of its own loop */ if (f) { x.faultKA = f.three; x.lgKA = f.lg; x.llKA = f.ll; }
    const br = flow.branches.find(q => q.id === i.id), o = flow.items[i.id]; if (br) { Object.assign(x, mw(br.sf)); x.amps = br.ampsF * was; const t = flow.buses[br.t]; x.outV = t.kv * 1000; x.outP = t.p; x.outMag = t.mag; x.outDrop = 100 - t.mag; x.outAmps = br.ampsT * outer.get(i.id); x.lossKW = br.loss[0] * SB / 1000; if (i.type === 'transformer') { x.vp = x.v; x.rating = br.kva || x.rating; x.loading = br.loading; x.needKva = br.loading ? br.loading * br.kva / 100 : null; } const g = sc.buses.find(q => q.n === br.t); if (g) { x.outFaultKA = g.three; x.outLgKA = g.lg; } }
    else if (o && !TYPES[i.type].bar) { Object.assign(x, mw([o.p, o.q])); x.amps = o.amps; } else if (TYPES[i.type].source) { const g = b.gen; Object.assign(x, mw(g)); x.amps = abs(g) * SB / ((x.p === 3 ? SQ3 : 1) * x.voltsNow) * was; }
    else { const ws = d.wires.filter(w => w.to === i.id || w.from === i.id).map(w => flow.wires[w.id] && [w, flow.wires[w.id]]).filter(Boolean), into = ws.reduce((s, [w, q]) => { const g = w.to === i.id ? 1 : -1, [wp, wq] = q.end && g > 0 ? q.end : [q.p, q.q]; return g * wp > 0 || (!wp && g * wq > 0) ? [s[0] + Math.abs(wp), s[1] + g * wq] : s; /* what arrives, after the wire's own loss */ }, [0, 0]); if (ws.length) { Object.assign(x, mw(into)); x.amps = abs(into) * SB / ((x.p === 3 ? SQ3 : 1) * x.voltsNow) * was; } }
    x.pf = x.kva ? x.kw / x.kva : null; }
  for (const w of d.wires) { const x = live(r.wires, w.id), q = flow.wires[w.id], to = d.items.find(i => i.id === w.to), was = uneven.get(w.to); if (!q) { const two = busOf(['transformer', 'line'].includes(to.type) || to.open ? to.id + ':p' : to.id), b = flow.buses[two]; if (b && b.live && !E.blocked(d, to, w)) { x.live = true; x.v = x.v || b.kv * 1000; if (!r.items[w.to]?.fed) x.p = b.p; } else if (E.blocked(d, to, w)) x.live = false; continue; } const src = busOf([w.from, w.from + ':s', w.from + ':p'].find(z => n.buses.some(b => b.parts.includes(z)))); x.live = true; x.v = x.v || (flow.buses[src] || {}).kv * 1000; x.p = x.p || 3; x.amps = q.amps * was; x.kw = q.p * SB / 1000; x.kvar = q.q * SB / 1000; if (q.drop !== undefined) { x.drop = Math.max(0, q.drop); x.dropV = x.drop / 100 * x.v; } }
  r.issues = r.issues.filter(q => !/overloaded: |total voltage drop|is rated .* but carries/.test(q.text)); const list = alerts(d, flow); r.issues.push(...list); r.alerts = list;
  for (const i of d.items) { const x = r.items[i.id], rate = pos(i.rating), kaic = pos(i.kaic); if (!x || !x.live) continue; if (rate && x.amps > rate + .05) r.issues.push({ level: 'bad', id: i.id, text: E.tag(i) + ' is rated ' + E.fmt(rate) + ' A but carries ' + E.fmt(x.amps) + ' A.' }); if (i.type === 'generator' && pos(i.kva) && x.kva > pos(i.kva) * 1.0005) r.issues.push({ level: 'bad', id: i.id, text: E.tag(i) + ' is overloaded: ' + E.fmt(x.kva) + ' kVA on ' + E.fmt(pos(i.kva)) + ' kVA.' }); if (kaic && x.p === 3) { r.issues = r.issues.filter(q => !(q.id === i.id && /can interrupt/.test(q.text))); if (x.faultKA > kaic + .005) r.issues.push({ level: 'bad', id: i.id, text: E.tag(i) + ' is rated for ' + E.fmt(kaic) + ' kA, but the estimated fault there is ' + E.fmt(x.faultKA) + ' kA.' }); } }
  const seen = new Set(), rank = ['bad', 'warn', 'info']; r.issues = r.issues.filter(q => !seen.has(q.text) && seen.add(q.text)).sort((a, b) => rank.indexOf(a.level) - rank.indexOf(b.level)); return r;
}
const api = { motorStart, START_PF, network, loadFlow, shortCircuit, alerts, placeCapacitors, worth, withBanks, BANKS, CURVES, relayTime, coordination, suggestRelay, cases, apply, SB };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBStudies = api;
})(typeof globalThis === 'object' ? globalThis : this);
