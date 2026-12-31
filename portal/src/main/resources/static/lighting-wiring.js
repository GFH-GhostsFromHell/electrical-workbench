/* Wiring practice for low-voltage lighting relays, on the Lighting Control Panels page.
   The person joins terminals. Everything after that is worked out from those wires, not compared with one drawing.
   Terminals: L1 N (120 V), H1 H2 X1 X2 (transformer), S1.R S1.W S1.BK (switch), K1.R K1.BU K1.BK K1.A K1.B (relay), E1.A E1.B (light). */
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else { root.EWBLightingWiring = api; if (root.document) api.page(root); } })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // lights: which relay feeds each light. Every switch works every relay.
  const TASKS = [
    { id: 'd1', sys: 2, name: '1 switch, 1 relay, 1 light', switches: 1, relays: 1, lights: [1] },
    { id: 'd2', sys: 2, name: '1 switch, 2 relays, 2 lights', switches: 1, relays: 2, lights: [1, 2] },
    { id: 'd3', sys: 2, name: '2 switches, 1 relay, 2 lights', switches: 2, relays: 1, lights: [1, 1] },
    { id: 'd4', sys: 2, name: '2 switches, 2 relays, 2 lights', switches: 2, relays: 2, lights: [1, 2] },
    { id: 'g1', sys: 3, name: '1 switch, 1 relay, 1 light', switches: 1, relays: 1, lights: [1] },
    { id: 'g2', sys: 3, name: '2 switches, 1 relay, 1 light', switches: 2, relays: 1, lights: [1] },
    { id: 'g3', sys: 3, name: '1 switch, 2 relays, 2 lights', switches: 1, relays: 2, lights: [1, 2] },
    { id: 'g4', sys: 3, name: '2 switches, 2 relays, 2 lights', switches: 2, relays: 2, lights: [1, 2] }
  ];
  const upTo = n => Array.from({ length: n }, (_, i) => i + 1), key = (a, b) => [a, b].sort().join('|');
  const NAMES = { L1: 'Supply L1', N: 'Supply N', H1: 'Transformer H1', H2: 'Transformer H2', X1: 'Transformer X1', X2: 'Transformer X2' };
  const nameOf = t => { if (NAMES[t]) return NAMES[t]; const [d, p] = t.split('.'), n = d.slice(1); return d[0] === 'S' ? `Switch ${n} ${p}` : d[0] === 'K' ? `Relay ${n} ${p === 'A' ? 'upper contact' : p === 'B' ? 'lower contact' : p}` : `Light ${n} ${p === 'A' ? 'upper' : 'lower'} wire`; };
  function terminals(k) { const three = k.sys === 3; return ['L1', 'N', 'H1', 'H2', 'X1', 'X2', ...upTo(k.switches).flatMap(s => (three ? ['R', 'W', 'BK'] : ['R', 'W']).map(p => `S${s}.${p}`)), ...upTo(k.relays).flatMap(r => (three ? ['R', 'BU', 'BK', 'A', 'B'] : ['R', 'BU', 'A', 'B']).map(p => `K${r}.${p}`)), ...k.lights.flatMap((_, i) => [`E${i + 1}.A`, `E${i + 1}.B`])]; }
  /** One correct way. There are others: jumpers can start from any terminal on the same wire. */
  function answer(k) {
    const w = [['L1', 'H1'], ['N', 'H2']], chain = (from, list) => { let a = from; for (const b of list) { w.push([a, b]); a = b; } }, S = upTo(k.switches), K = upTo(k.relays);
    chain('X1', S.map(s => `S${s}.W`)); chain('X2', K.map(r => `K${r}.BU`));
    for (const p of k.sys === 3 ? ['R', 'BK'] : ['R']) { for (const s of S) w.push([`S${s}.${p}`, `K1.${p}`]); chain(`K1.${p}`, K.slice(1).map(r => `K${r}.${p}`)); }
    chain('L1', K.map(r => `K${r}.A`)); chain('N', k.lights.map((_, i) => `E${i + 1}.B`)); for (const r of K) chain(`K${r}.B`, k.lights.map((x, i) => x === r ? `E${i + 1}.A` : null).filter(Boolean));
    return w;
  }
  /** Terminals joined by wire are one point. */
  function joined(k, wires) { const up = Object.fromEntries(terminals(k).map(t => [t, t])), find = t => { while (up[t] !== t) t = up[t]; return t; }; for (const [a, b] of wires) up[find(a)] = find(b); return find; }
  // Where a point leads, one way only, along the switch paths that are made.
  const reach = (from, links) => { const seen = new Set([from]), todo = [from]; while (todo.length) { const a = todo.pop(); for (const [x, y] of links) if (x === a && !seen.has(y)) { seen.add(y); todo.push(y); } } return seen; };

  const start = k => ({ on: upTo(k.relays).map(() => false) });
  /** What the wiring does with one switch held: which relays get an on or an off pulse, and any short. */
  function pulse(k, wires, press) {
    const at = joined(k, wires), links = [], live = !(at('H1') === at('H2')) && ((at('H1') === at('L1') && at('H2') === at('N')) || (at('H1') === at('N') && at('H2') === at('L1'))) && at('L1') !== at('N');
    if (press) { const R = at(`S${press.s}.R`), W = at(`S${press.s}.W`); if (k.sys === 3) { const p = press.on ? R : at(`S${press.s}.BK`); links.push([W, p], [p, W]); } else links.push(press.on ? [R, W] : [W, R]); } // 2-wire: a diode passes one half of the wave
    const X = [at('X1'), at('X2')], from = X.map(x => reach(x, links)), back = X.map(x => reach(x, links.map(([a, b]) => [b, a])));
    const flows = (p, q) => X[0] !== X[1] && (from[0].has(p) && back[1].has(q) || from[1].has(p) && back[0].has(q)), out = upTo(k.relays).map(r => {
      const T = p => at(`K${r}.${p}`); if (T('R') === T('BU') && k.sys === 2) return {};
      if (k.sys === 2) return { on: flows(T('BU'), T('R')), off: flows(T('R'), T('BU')) };
      const both = (p, q) => p !== q && flows(p, q) && flows(q, p); return { on: both(T('R'), T('BU')), off: both(T('BK'), T('BU')) };
    });
    return { live, short: X[0] === X[1] || from[0].has(X[1]) || from[1].has(X[0]), relays: live ? out : out.map(() => ({})) };
  }
  function press(k, wires, state, s, on) { const p = pulse(k, wires, { s, on }); if (p.short) return state; return { on: state.on.map((was, i) => { const g = p.relays[i]; return g.on && g.off ? was : g.on ? true : g.off ? false : was; }) }; }
  function lamps(k, wires, state) {
    const at = joined(k, wires), links = []; state.on.forEach((c, i) => { if (c) { const a = at(`K${i + 1}.A`), b = at(`K${i + 1}.B`); links.push([a, b], [b, a]); } });
    const hot = reach(at('L1'), links), neutral = reach(at('N'), links), short = hot.has(at('N'));
    return { short, lit: k.lights.map((_, i) => { const a = at(`E${i + 1}.A`), b = at(`E${i + 1}.B`); return !short && a !== b && (hot.has(a) && neutral.has(b) || hot.has(b) && neutral.has(a)); }), hot: k.lights.map((_, i) => hot.has(at(`E${i + 1}.A`)) || hot.has(at(`E${i + 1}.B`))) };
  }
  /** Every fault in the wiring, most dangerous first, in plain words. An empty list means it does the whole job. */
  function check(k, wires) {
    const at = joined(k, wires), same = (a, b) => at(a) === at(b), S = upTo(k.switches), K = upTo(k.relays), out = [], say = (text, danger) => { if (!out.some(x => x.text === text)) out.push({ text, danger: !!danger }); };
    const low = terminals(k).filter(t => /^X|^S|^K\d\.(R|BU|BK)$/.test(t)), line = terminals(k).filter(t => /^(L1|N|H\d)$|^E|\.(A|B)$/.test(t));
    const mixed = low.find(a => line.some(b => same(a, b))); if (mixed) say(`${nameOf(mixed)} is joined to the 120 V side at ${nameOf(line.find(b => same(mixed, b)))}. That puts 120 V on the control wires.`, true);
    if (same('L1', 'N')) say('L1 is joined straight to N. That is a short circuit.', true);
    for (let m = 0; m < 2 ** k.relays; m++) if (!same('L1', 'N') && lamps(k, wires, { on: K.map((_, i) => !!(m >> i & 1)) }).short) say('Turning a relay on joins L1 to N with no light between. That is a short circuit.', true);
    if (same('X1', 'X2')) say('X1 is joined straight to X2. That shorts the transformer.', true);
    if (out.length) return out;
    const idle = pulse(k, wires, null); if (!idle.live) { say('The transformer has no 120 V. Join H1 and H2 to L1 and N.'); }
    const shorted = S.find(s => [true, false].some(on => pulse(k, wires, { s, on }).short)); if (shorted) { say(`Pressing switch ${shorted} joins both sides of the transformer with no relay between. That shorts it.`, true); return out; }
    if (idle.relays.some(g => g.on || g.off)) say('A relay coil has 24 V on it all the time. It should get a pulse only while a switch is pressed.');
    const X = t => same(t, 'X1') ? 1 : same(t, 'X2') ? 2 : 0, coils = k.sys === 3 ? [['R', 'ON'], ['BK', 'OFF']] : [['R', '']];
    if (idle.live) for (const s of S) {
      const results = K.map((_, i) => ({ on: pulse(k, wires, { s, on: true }).relays[i], off: pulse(k, wires, { s, on: false }).relays[i] }));
      K.forEach((r, i) => {
        const g = results[i], good = g.on.on && !g.on.off && g.off.off && !g.off.on; if (good) return;
        if (g.on.off && g.off.on) return say(k.sys === 3 ? `Switch ${s} works relay ${r} backwards. Red and black are swapped.` : `Switch ${s} works relay ${r} backwards. Red and the other wire are swapped at the switch or at the relay.`);
        if (!X(`S${s}.W`) && !(k.sys === 2 && X(`S${s}.R`))) return say(`Switch ${s} has no 24 V feed. Join its W to the transformer.`);
        if (!X(`K${r}.BU`) && !(k.sys === 2 && X(`K${r}.R`))) return say(`Relay ${r} has no way back to the transformer. Join its BU to the other side.`);
        if (X(`S${s}.W`) && X(`S${s}.W`) === X(`K${r}.BU`)) return say(`Switch ${s} W and relay ${r} BU are on the same side of the transformer. They need opposite sides.`);
        for (const [p, word] of coils) if (!same(`S${s}.${p}`, `K${r}.${p}`)) say(`Switch ${s} does not ${word ? 'turn relay ' + r + ' ' + word : 'work relay ' + r}. Its ${p} must reach relay ${r} ${p}.`);
        if (!out.length) say(`Switch ${s} does not work relay ${r} properly. Check that pair.`);
      });
    }
    k.lights.forEach((r, i) => {
      const n = i + 1, states = upTo(2 ** k.relays).map(m => K.map((_, j) => !!((m - 1) >> j & 1))), seen = states.map(on => ({ on, ...lamps(k, wires, { on }) }));
      if (seen.every(x => x.lit[i] === x.on[r - 1])) { if (seen.some(x => !x.lit[i] && x.hot[i])) say(`Light ${n} goes off, but it still has 120 V on it. The relay must break the hot wire, not the neutral.`, true); return; }
      if (seen.every(x => x.lit[i])) return say(`Light ${n} is on all the time. Feed it through relay ${r}.`);
      if (seen.every(x => !x.lit[i])) { const nt = same(`E${n}.A`, 'N') || same(`E${n}.B`, 'N'), fed = same(`K${r}.A`, 'L1') || same(`K${r}.B`, 'L1'); return say(!nt ? `Light ${n} has no neutral.` : !fed ? `Relay ${r} has no 120 V feed on its contact.` : `Light ${n} is not fed from relay ${r}.`); }
      say(`Light ${n} does not follow relay ${r} by itself. Give each light its own relay contact.`);
    });
    return out;
  }
  /** One wire to add next, on the way to a correct job. */
  function hint(k, wires) { const at = joined(k, wires); return answer(k).find(([a, b]) => at(a) !== at(b)) || null; }

  /* ---- the page ---- */
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const colour = (at, a) => at(a) === at('L1') ? 'w-k' : at(a) === at('N') ? 'w-w' : at(a) === at('X1') || at(a) === at('X2') ? null : undefined;
  function layout(k) {
    // Left: supply, transformer, switches. Middle: relays. Right: lights. Every terminal is 38 apart, so a finger fits.
    const P = {}, boxes = [], G = 38, put = (list, x, side, y) => { list.forEach((t, i) => { P[t] = { x, y: y + i * G, side }; }); return y + (list.length - 1) * G; }; let y = 62;
    const add = (title, list, x, w, side, tx) => { const end = put(list, tx, side, y); boxes.push({ title, x, w, y: y - 20, h: end - y + 40, list }); y = end + 58; };
    add('Supply 120 V', ['L1', 'N'], 4, 76, 'a', 80); add('Transformer', ['H1', 'H2', 'X1', 'X2'], 4, 76, 'a', 80); for (const s of upTo(k.switches)) add('Switch ' + s, k.sys === 3 ? [`S${s}.R`, `S${s}.W`, `S${s}.BK`] : [`S${s}.R`, `S${s}.W`], 4, 76, 'a', 80);
    // Relays and lights sit at heights no facing terminal shares. Then two wires never run along the same line and look joined.
    const low = y, step = k.sys === 3 ? 152 : 114; for (const r of upTo(k.relays)) { y = 149 + (r - 1) * step; const top = y, lv = k.sys === 3 ? ['R', 'BU', 'BK'] : ['R', 'BU']; add('Relay ' + r, lv.map(p => `K${r}.${p}`), 184, 78, 'a', 184); const mid = top + (lv.length - 2) * G / 2; put([`K${r}.A`, `K${r}.B`], 262, 'b', mid); boxes[boxes.length - 1].relay = r; }
    const mid = y; k.lights.forEach((_, i) => { y = 159 + i * 114; add('Light ' + (i + 1), [`E${i + 1}.A`, `E${i + 1}.B`], 322, 36, 'b', 322); boxes[boxes.length - 1].light = i + 1; });
    return { P, boxes, H: Math.max(low, mid, y) - 34 };
  }
  function draw(k, wires, state, picked) {
    const { P, boxes, H } = layout(k), at = joined(k, wires), lit = lamps(k, wires, state).lit, out = [], T = (x, y, s, c = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${esc(s)}</text>`;
    for (const b of boxes) {
      out.push(T(b.x + b.w / 2, b.y - 5, b.title, 'num'), `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" class="body"/>`);
      if (b.light) out.push(`<circle cx="${b.x + 20}" cy="${b.y + b.h / 2}" r="11" class="${lit[b.light - 1] ? 'lit' : 'lamp'}"/>`);
      if (b.relay) { const y = P[`K${b.relay}.A`].y, on = state.on[b.relay - 1]; out.push(`<path d="M262,${y}H244M262,${y + 38}H244M244,${y + 38}${on ? `V${y}` : `L232,${y + 8}`}" class="line"/>`, T(k.sys === 3 ? 238 : 218, k.sys === 3 ? P[`K${b.relay}.BK`].y + 4 : y + 24, on ? 'ON' : 'OFF', 'tag')); }
    }
    for (const [t, p] of Object.entries(P)) if (!/^E|\.(A|B)$/.test(t)) out.push(T(p.x === 184 ? 196 : 68, p.y + 4, t.split('.').pop(), 'tag', p.x === 184 ? 'start' : 'end'));
    // Each wire runs out to its own upright lane. Two lanes share a place only when they do not overlap.
    const lanes = { a: [], b: [] }, lane = (side, y1, y2) => { const [lo, hi] = y1 < y2 ? [y1, y2] : [y2, y1], L = lanes[side]; let i = L.findIndex(q => q.every(([a, b]) => hi < a - 3 || lo > b + 3)); if (i < 0) i = L.push([]) - 1; L[i].push([lo, hi]); return side === 'a' ? 94 + i * 6 : 274 + i * 6; }; let over = 0;
    const kind = t => /\.R$/.test(t) ? 'w-r' : /\.BU$/.test(t) ? 'w-b' : /\.BK$/.test(t) ? 'w-k' : /\.W$/.test(t) ? 'w-w' : '';
    for (const [a, b] of wires) {
      const p = P[a], q = P[b], c = colour(at, a) || kind(a) || kind(b) || 'line'; let d;
      if (p.side === q.side) { const x = lane(p.side, p.y, q.y); d = `M${p.x},${p.y}H${x}V${q.y}H${q.x}`; } else { const l = p.side === 'a' ? p : q, r = l === p ? q : p, y = 8 + 6 * over++, x1 = lane('a', y, l.y), x2 = lane('b', y, r.y); d = `M${l.x},${l.y}H${x1}V${y}H${x2}V${r.y}H${r.x}`; }
      out.push(`<path d="${d}" class="${c}"/>`);
    }
    for (const [t, p] of Object.entries(P)) { const used = wires.some(w => w.includes(t)); out.push(`<g role="button" tabindex="0" data-t="${t}" aria-pressed="${t === picked}" aria-label="${esc(nameOf(t) + (used ? ', wired to ' + wires.filter(w => w.includes(t)).map(w => nameOf(w[0] === t ? w[1] : w[0])).join(' and ') : ', no wire'))}"><rect x="${p.side === 'b' && p.x < 300 ? p.x - 20 : p.x === 322 ? p.x - 12 : p.x === 184 ? p.x - 12 : p.x - 40}" y="${p.y - 19}" width="${p.x === 80 ? 54 : p.x === 322 ? 48 : p.x === 184 ? 46 : 34}" height="38" rx="6" class="hit"/><circle cx="${p.x}" cy="${p.y}" r="${t === picked ? 8 : 5.5}" class="${t === picked ? 'pick' : used ? 'solid' : 'open'}"/></g>`); }
    return `<svg viewBox="-10 0 380 ${H}" role="group" aria-label="Terminals to join. ${lit.map((x, i) => `Light ${i + 1} ${x ? 'on' : 'off'}`).join(', ')}">${out.join('')}</svg>`;
  }

  function page(w) {
    const doc = w.document, host = doc.getElementById('wiring-practice'); if (!host) return;
    const design = doc.getElementById('panel-design'), KEY = 'ewb.lightingWiring.v1', $ = s => host.querySelector(s), box = { get() { try { return JSON.parse(w.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }, set(v) { try { w.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* Private mode: practice still works. */ } } };
    let kept = box.get(), k, wires, state, picked = null, said = '', found = null;
    const store = () => { kept = { task: k.id, wires: { ...kept.wires, [k.id]: wires } }; box.set(kept); };
    const clean = (t, list) => { const ok = new Set(terminals(t)), seen = new Set(); return (Array.isArray(list) ? list : []).filter(x => Array.isArray(x) && x.length === 2 && x[0] !== x[1] && x.every(p => ok.has(p)) && !seen.has(key(...x)) && seen.add(key(...x))); };
    function choose(id) { k = TASKS.find(t => t.id === id) || TASKS[0]; wires = clean(k, kept.wires && kept.wires[k.id]); state = start(k); picked = null; found = null; said = ''; store(); frame(); }
    function frame() {
      host.innerHTML = `<section class="lc-card"><div class="lc-fields"><label class="wide">Job<select id="job">${[[2, 'Douglas 2-wire'], [3, 'GE 3-wire']].map(([n, name]) => `<optgroup label="${name}">${TASKS.filter(t => t.sys === n).map(t => `<option value="${t.id}"${t === k ? ' selected' : ''}>${t.sys}-wire: ${t.name}</option>`).join('')}</optgroup>`).join('')}</select></label></div><p class="lc-note">${k.switches > 1 ? 'Either switch' : 'The switch'} must turn ${k.relays > 1 ? 'both relays' : 'the relay'} on and off.${k.lights.length > 1 ? k.relays > 1 ? ' Each light has its own relay.' : ' Both lights are on the one relay.' : ''} Tap two terminals to join them. Tap the same two again to take the wire off.</p><div class="lc-picture"></div>
<div class="lw-bar"><div class="lc-row">${upTo(k.switches).map(s => `<button type="button" data-s="${s}" data-on="1">Switch ${s} ON</button><button type="button" data-s="${s}" data-on="">Switch ${s} OFF</button>`).join('')}</div><p class="lw-say" role="status"></p></div></section>
<section class="lc-card"><div class="lc-row"><button type="button" class="lc-main" data-do="check">Check my wiring</button><button type="button" data-do="hint">Add one wire for me</button><button type="button" data-do="undo">Undo</button><button type="button" data-do="clear">Clear</button><button type="button" data-do="show">Show one answer</button></div><ul class="lc-list" id="faults"></ul>
<details><summary>Wires on the drawing</summary><ul class="lw-wires"></ul></details>
<details><summary>How it works</summary><ul>${(k.sys === 2 ? ['One wire from the switch does both jobs. Diodes in the switch and the relay let one half of the AC wave turn it on and the other half turn it off.', 'White feeds the switch from one side of the 24 V transformer. Blue goes from the relay to the other side. Red joins the switch to the relay.', 'For two relays from one switch, red must reach both relays.'] : ['White feeds the switch. Red pulses the relay on and black pulses it off. Blue is the shared return to the other side of the 24 V transformer.', 'For two relays, tie red to red and black to black.']).concat('A pulse is enough. The relay stays where it was put, so the last switch used wins.', 'Wires join only at terminals. Lines that cross are not joined.', 'More than one drawing can be right. Yours is tested by what it does, not by matching ours.').map(x => `<li>${x}</li>`).join('')}</ul></details><p class="lc-note">For learning. Breakers, bonding, boxes and wire sizes are left out. Keep 24 V control wires apart from 120 V wires as the Code and the maker require, and use the maker’s own diagram on the job.</p></section>`;
      show();
    }
    function show() {
      const back = doc.activeElement && host.contains(doc.activeElement) ? doc.activeElement.dataset.t : null; $('.lc-picture').innerHTML = draw(k, wires, state, picked); if (back) $(`[data-t="${back}"]`)?.focus({ preventScroll: true });
      $('.lw-say').textContent = said || (picked ? `${nameOf(picked)} chosen. Tap where the wire goes.` : wires.length ? `${wires.length} wire${wires.length === 1 ? '' : 's'} so far. Press a switch to try it.` : 'Start with the transformer: L1 to H1.');
      $('.lw-wires').innerHTML = wires.length ? wires.map(([a, b], i) => `<li><span>${esc(nameOf(a))} to ${esc(nameOf(b))}</span><button type="button" data-cut="${i}" aria-label="Remove the wire from ${esc(nameOf(a))} to ${esc(nameOf(b))}">Remove</button></li>`).join('') : '<li>None yet.</li>';
      $('#faults').innerHTML = !found ? '' : found.length ? found.slice(0, 4).map(f => `<li class="is-${f.danger ? 'bad' : 'warn'}"><span><b>${f.danger ? 'Danger' : 'Fix'}:</b> ${esc(f.text)}</span></li>`).join('') + (found.length > 4 ? `<li><span>And ${found.length - 4} more. Fix these first.</span></li>` : '') : '<li><span><b>It works.</b> Every switch does its job and every light follows its relay.</span></li>';
      $('[data-do=undo]').disabled = !wires.length; $('[data-do=clear]').disabled = !wires.length;
    }
    const changed = () => { found = null; state = start(k); store(); };
    function tap(t) { said = ''; if (!picked) picked = t; else if (picked === t) picked = null; else { const i = wires.findIndex(x => key(...x) === key(picked, t)); if (i < 0) wires.push([picked, t]); else wires.splice(i, 1); picked = null; changed(); } show(); }
    function hit(s, on) {
      const danger = check(k, wires).find(f => f.danger && /short|120 V on the control/.test(f.text)); picked = null; if (danger) { said = `Do not turn it on. ${danger.text}`; return show(); }
      const was = state, p = pulse(k, wires, { s, on }); state = press(k, wires, state, s, on); const lit = lamps(k, wires, state).lit, got = p.relays.map((g, i) => (g.on || g.off) ? i + 1 : 0).filter(Boolean);
      said = `Switch ${s} ${on ? 'ON' : 'OFF'}: ${!p.live ? 'nothing, the transformer has no 120 V' : !got.length ? 'no relay moves' : got.map(r => `relay ${r} ${state.on[r - 1] === was.on[r - 1] ? 'stays' : 'goes'} ${state.on[r - 1] ? 'ON' : 'OFF'}`).join(', ')}. ${lit.map((x, i) => `Light ${i + 1} ${x ? 'on' : 'off'}`).join(', ')}.`; show();
    }
    const DO = { check() { found = check(k, wires); said = found.length ? `${found.length} thing${found.length === 1 ? '' : 's'} to fix. See the list.` : 'It works. Try the switches.'; }, hint() { const h = hint(k, wires); if (h) { wires.push([...h]); changed(); said = `Added ${nameOf(h[0])} to ${nameOf(h[1])}.`; } else said = 'Every wire you need is there. If it does not work, check for one that should not be.'; }, undo() { wires.pop(); changed(); said = ''; }, clear() { wires = []; changed(); said = ''; }, show() { wires = answer(k).map(x => [...x]); changed(); said = 'This is one correct way. Try the switches.'; } };
    host.addEventListener('click', e => { const t = e.target.closest('[data-t]'), b = e.target.closest('button'); if (t) tap(t.dataset.t); else if (!b) return; else if (b.dataset.s) hit(Number(b.dataset.s), !!b.dataset.on); else if (b.dataset.cut) { wires.splice(Number(b.dataset.cut), 1); changed(); said = 'Wire removed.'; show(); } else if (DO[b.dataset.do]) { picked = null; DO[b.dataset.do](); show(); } });
    host.addEventListener('keydown', e => { const t = e.target.closest('[data-t]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(t.dataset.t); } else if (e.key === 'Escape' && picked) { picked = null; show(); } });
    host.addEventListener('change', e => { if (e.target.id === 'job') { choose(e.target.value); $('#job').focus(); } });
    const views = doc.getElementById('views'), branch = doc.getElementById('branch-design'), view = name => { host.hidden = name !== 'practice'; design.hidden = name !== 'design'; if (branch) branch.hidden = name !== 'branch'; for (const b of views.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.view === name)); if (name === 'practice' && !k) choose(new URLSearchParams(w.location.hash.slice(1)).get('job') || kept.task); };
    views.addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) view(b.dataset.view); }); view(/^#(practice|job=)/.test(w.location.hash) ? 'practice' : w.location.hash === '#branch' ? 'branch' : 'design');
  }
  return { TASKS, terminals, answer, start, pulse, press, lamps, check, hint, nameOf, layout, draw, page };
});
