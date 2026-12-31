/* Relay Ladder Trainer page. The logic is in relay-trainer-engine.js. A blue wire is live; a thin grey wire is not. */
(function () {
  'use strict';
  const R = window.EWBRelay, host = document.getElementById('relay-trainer'), KEY = 'ewb.relayTrainer.v1', W = 360, ROW = 70, SLOT = 72, LEFT = 30, LOAD = 292, RIGHT = 340;
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), $ = s => host.querySelector(s);
  const keep = { get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* Private mode: nothing is remembered. */ } } };
  let c, s, step = -1, hunt = null, clock = null, busy = 0, numbers = false, stay = false;

  /* ---- drawing ---- */
  const T = (x, y, v, k = '', a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${k}">${esc(v)}</text>`, P = (d, k) => `<path d="${d}" class="${k}"/>`;
  const wide = list => list.reduce((n, p) => n + (p.any ? Math.max(...p.any.map(wide)) : 1), 0), tall = list => Math.max(...list.map(p => p.any ? p.any.reduce((n, q) => n + tall(q), 0) : 1));
  function symbol(e, x, y) {
    // Drawn as the device looks from outside. With a hidden fault, the wires tell the truth and the symbol does not.
    const input = c.inputs.find(i => i.id === e.part.d), worked = input ? !!s.moved[e.part.d] : e.part.timed ? s.on[e.part.d] && !R.running(s).some(l => l.id === e.part.d) : s.on[e.part.d], shut = !!worked !== !!e.part.nc, dots = `<circle cx="${x - 12}" cy="${y}" r="3" class="load"/><circle cx="${x + 12}" cy="${y}" r="3" class="load"/>`;
    if (input && input.kind === 'press') { const bar = e.part.nc ? (shut ? 3 : 10) : (shut ? -3 : -10); return dots + P(`M${x - 15},${y + bar}H${x + 15}M${x},${y + bar}V${y - 16}M${x - 5},${y - 16}H${x + 5}`, 'part'); }
    if (input) return dots + P(shut ? `M${x - 9},${y}H${x + 9}` : `M${x - 9},${y - 1}L${x + 9},${y - 12}`, 'part');
    return P(`M${x - 6},${y - 10}V${y + 10}M${x + 6},${y - 10}V${y + 10}` + (e.part.nc ? `M${x - 11},${y + 11}L${x + 11},${y - 11}` : ''), 'part') + (e.part.timed ? P(`M${x},${y + 12}V${y + 20}M${x - 4},${y + 16}L${x},${y + 12}L${x + 4},${y + 16}`, 'part') : '') + (shut ? `<circle cx="${x}" cy="${y}" r="3" class="join"/>` : '');
  }
  const partName = e => { const i = c.inputs.find(x => x.id === e.part.d), l = R.loadsOf(c).find(x => x.id === e.part.d); return (i ? i.name : l.name + ' contact') + (e.part.nc ? ', normally closed' : ', normally open'); };
  function picture() {
    let out = '', y = 44, line = 0; const lines = {}, coils = [], tag = n => numbers && n ? String(n + 2) : '', live = n => s.hot.has(n) ? 'wire' : 'dead';
    const spot = (id, label, x, top, w, h, body) => hunt ? `<g role="button" tabindex="0" data-part="${id}" aria-label="${esc(label)}"><rect x="${x}" y="${top}" width="${w}" height="${h}" rx="6" class="hit"/>${body}</g>` : body;
    const path = (list, x, top, joined) => { // A branch leaves the number of its far end to the whole group.
      let at = x; list.forEach(p => {
        const w = wide([p]) * SLOT;
        if (p.any) { let row = top; p.any.forEach((q, i) => { if (i) { const prev = row - tall(p.any[i - 1]) * ROW; out += P(`M${at},${prev}V${row}`, live(p.a)) + P(`M${at + w},${prev}V${row}`, live(p.b)); } path(q, at, row, p.b); const used = at + wide(q) * SLOT; if (used < at + w) out += P(`M${used},${row}H${at + w}`, live(p.b)); row += tall(q) * ROW; }); }
        else { const m = at + SLOT / 2, gap = c.inputs.some(i => i.id === p.part.d) ? 15 : 6; lines[p.id] = Math.round((top - y) / ROW); out += P(`M${at},${top}H${m - gap}`, live(p.a)) + P(`M${m + gap},${top}H${at + SLOT}`, live(p.b)) + spot(p.id, partName(p), at + 6, top - 34, SLOT - 12, 54, symbol(p, m, top) + T(m, top - 21, p.part.d)); }
        at += w; if (tag(p.b) && p.b !== joined) out += T(at - 3, top + 13, tag(p.b), 'small', 'end');
      }); return at;
    };
    s.rungs.forEach(r => {
      const rows = Math.max(tall(r.tree), r.loads.length), first = line + 1, before = Object.keys(lines); const end = path(r.tree, LEFT, y);
      for (const id of Object.keys(lines)) if (!before.includes(id)) lines[id] += first;
      for (let i = 0; i < rows; i++) out += T(12, y + i * ROW + 4, first + i, 'small');
      const on = live(r.end), bus = LOAD - 24; out += P(`M${end},${y}H${LOAD - 15}`, on);
      r.loads.forEach((l, i) => { const Y = y + i * ROW; if (i) out += P(`M${bus},${Y - ROW}V${Y}H${LOAD - 15}`, on); out += P(`M${LOAD + 15},${Y}H${RIGHT}`, s.on[l.id] ? 'wire' : 'dead'); coils.push([l, Y]); });
      line += rows; y += rows * ROW;
    });
    const LETTER = { motor: 'M', valve: 'V', timer: 'T' };
    for (const [l, Y] of coils) {
      const on = s.on[l.id], used = R.uses(s.rungs, l.id).map(u => lines[u.id] + (u.nc ? ' NC' : '')).join(', '), left = l.type === 'timer' && on ? Math.min(l.preset, s.time[l.id] || 0).toFixed(1) + ' s' : '';
      out += spot(l.id, l.name, LOAD - 24, Y - 34, 60, 58, (l.type === 'light' ? P([45, 135, 225, 315].map(a => { const k = Math.PI * a / 180; return `M${LOAD + 13 * Math.cos(k)},${Y + 13 * Math.sin(k)}L${LOAD + 19 * Math.cos(k)},${Y + 19 * Math.sin(k)}`; }).join(''), 'part') : '') + `<circle cx="${LOAD}" cy="${Y}" r="14" class="load${on ? ' is-on' : ''}"/>` + T(LOAD, Y + 4, l.type === 'relay' ? l.id : l.type === 'light' ? l.colour : LETTER[l.type], 'small' + (on ? ' inOn' : '')) + (l.type === 'relay' ? '' : T(LOAD, Y - 22, l.id))) + (left || used ? T(LOAD, Y + 27, left || 'on line ' + used, 'small') : '');
    }
    const foot = y - 34; out = P(`M${LEFT},14V${foot}`, 'wire') + P(`M${RIGHT},14V${foot}`, 'part') + T(LEFT, 10, 'L1' + (numbers ? ' (1)' : ''), 'small') + T(RIGHT, 10, 'L2' + (numbers ? ' (2)' : ''), 'small', 'middle') + out;
    return `<svg viewBox="0 0 ${W} ${foot + 8}" role="${hunt ? 'group' : 'img'}" aria-label="Ladder diagram. On now: ${esc(onNow())}">${out}</svg>`;
  }
  const onNow = () => R.loadsOf(c).filter(l => s.on[l.id]).map(l => l.name).join(', ') || 'nothing';

  /* ---- page ---- */
  function show() {
    const active = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.part : null;
    $('.picture').innerHTML = picture(); if (active) { const again = $(`[data-part="${active}"]`); if (again) again.focus(); }
    $('.now').textContent = 'On now: ' + onNow();
    $('.loads').innerHTML = R.loadsOf(c).map(l => `<li>${esc(l.name)}: <b>${s.on[l.id] ? 'ON' : 'off'}</b></li>`).join('');
    for (const i of c.inputs) { const b = $(`[data-in="${i.id}"]`), m = !!s.moved[i.id]; b.setAttribute('aria-pressed', m); b.lastElementChild.textContent = i.kind === 'press' ? (m ? 'Held down' : 'Up') : m ? i.act : i.rest; }
    $('.steps').innerHTML = c.steps.map(([say], i) => `<li${i === step ? ' aria-current="step"' : ''}>${esc(say)}${i <= step ? ' ✓' : ''}</li>`).join('');
    $('[data-do=step]').textContent = step === c.steps.length - 1 ? 'Walk-through done. Start again' : (step < 0 ? 'Walk me through it: ' : 'Next: ') + c.steps[step + 1][0];
    $('[data-do=tell]').hidden = !hunt || hunt.done; $('[data-do=hunt]').textContent = hunt ? 'Hide another fault' : 'Hide a fault';
    const go = R.running(s).length > 0; if (go && !clock) { let last = Date.now(); clock = setInterval(() => { const t = Date.now(); R.wait(s, (t - last) / 1000); last = t; show(); }, 100); } else if (!go && clock) { clearInterval(clock); clock = null; }
  }
  const say = t => { $('.say').textContent = t; };
  function restart(fault) { busy++; s = R.begin(c, fault); step = -1; }
  function choose(id) {
    c = R.CIRCUITS.find(x => x.id === id) || R.CIRCUITS[0]; keep.set(c.id); hunt = null; stay = !!c.hold; restart();
    host.innerHTML = `<div class="task"><label for="circuit">Circuit</label><select id="circuit">${R.CIRCUITS.map(x => `<option value="${x.id}"${x === c ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><p class="goal">${esc(c.goal)}</p>
      <div class="work"><section class="card" aria-label="Ladder"><div class="picture"></div><div class="keys" role="group" aria-label="Work the circuit">${c.inputs.map(i => `<button type="button" data-in="${i.id}">${esc(i.name)}<small></small></button>`).join('')}<button type="button" data-do="step"></button></div><p class="now" role="status"></p><ul class="loads"></ul><label class="tick"><input type="checkbox" data-opt="numbers"${numbers ? ' checked' : ''}>Show wire numbers</label><label class="tick"><input type="checkbox" data-opt="stay"${stay ? ' checked' : ''}>Push buttons stay down when tapped</label></section>
      <div class="side"><section class="card"><h2>Walk-through</h2><ol class="steps"></ol></section>
      <section class="card"><h2>Find the fault</h2><p>One part fails without showing it. Work the circuit, see where the live wire stops, then tap that part on the ladder.</p><div class="row"><button type="button" data-do="hunt"></button><button type="button" data-do="tell">Show me</button></div><p class="say" role="status"></p></section>
      <section class="card"><details open><summary>Why it works</summary><ul>${c.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details><details><summary>Reading the ladder</summary><ul><li>A thick coloured wire is live. A thin grey one is not.</li><li>Numbers on the left are line numbers. Under a relay, “on line 2, 4 NC” says where its contacts are.</li><li>A slash through a contact means normally closed. A dot in it means it is closed now.</li><li>Every contact is worked out from the relay beside it, not from a script, so you can try anything.</li></ul></details><p>For learning. Fuses, bonding and terminal numbers are left out. For starters and forward/reverse, use the <a href="/field-suite.html#controls">Motor Control Simulator</a>. For lighting relays, <a href="/lighting-control.html?practice=1">practise wiring them</a>.</p></section></div></div>`;
    show();
  }
  function nextStep() {
    if (hunt) { hunt = null; say(''); restart(); }
    if (step < 0 || step === c.steps.length - 1) { restart(); }
    const mine = ++busy, doing = c.steps[++step][1]; let i = 0;
    // A press and a release are shown one after the other, so the seal can be seen.
    const go = () => { if (mine !== busy) return; if (i < doing.length) { R.act(s, [doing[i++]]); show(); if (i < doing.length) setTimeout(go, 600); } else show(); }; go();
  }
  function hide() { const other = c.faults.filter(f => !hunt || f !== hunt.fault), fault = other[Math.floor(Math.random() * other.length)]; hunt = { fault, tries: 0 }; restart(fault); say('A part has failed. Work the circuit and look for it.'); show(); }
  const verdict = () => { const [id, how] = hunt.fault, e = R.partsOf(c).find(x => x.id === id); return e ? `${partName(e)}: stuck ${how}.` : `${R.loadsOf(c).find(l => l.id === id).name}: it gets power but does not work.`; };
  function guess(id) { if (!hunt || hunt.done) return; hunt.tries++; if (id === hunt.fault[0]) { hunt.done = true; say(`Found it${hunt.tries > 1 ? ' in ' + hunt.tries + ' tries' : ''}. ${verdict()}`); } else say('Not that one. It is doing what it should. Follow the live wire to where it stops, or goes where it should not.'); show(); }

  const held = new Set(), down = b => { const i = b.dataset.in; step = -1; busy++; held.add(i); R.move(s, i, true); show(); }, up = () => { if (!held.size) return; for (const i of held) R.move(s, i, false); held.clear(); show(); };
  const momentary = b => b && !stay && c.inputs.find(i => i.id === b.dataset.in).kind === 'press';
  host.addEventListener('pointerdown', e => { const b = e.target.closest('[data-in]'); if (momentary(b) && e.button === 0) { if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (x) { /* Synthetic pointer. */ } b.dataset.pointer = e.pointerId; down(b); } });
  const lift = e => { const b = host.querySelector(`[data-pointer="${e.pointerId}"]`); if (!b) return; delete b.dataset.pointer; if (held.delete(b.dataset.in)) { R.move(s, b.dataset.in, false); show(); } };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift); addEventListener('blur', up);
  host.addEventListener('contextmenu', e => { if (e.target.closest('[data-in]')) e.preventDefault(); });
  host.addEventListener('keydown', e => {
    const b = e.target.closest('[data-in]'), part = e.target.closest('[data-part]'); if (e.key !== ' ' && e.key !== 'Enter') return;
    if (momentary(b)) { e.preventDefault(); if (!e.repeat) down(b); } else if (part) { e.preventDefault(); guess(part.dataset.part); }
  });
  host.addEventListener('keyup', e => { const b = e.target.closest('[data-in]'); if (momentary(b) && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); up(); } });
  host.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.in && !e.target.dataset.pointer) up(); });
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-in]'), part = e.target.closest('[data-part]'), d = e.target.closest('[data-do]');
    if (b && !momentary(b)) { step = -1; busy++; R.move(s, b.dataset.in); show(); } else if (part) guess(part.dataset.part); else if (d) ({ step: nextStep, hunt: hide, tell() { hunt.done = true; say(verdict()); show(); } })[d.dataset.do]();
  });
  host.addEventListener('change', e => {
    if (e.target.id === 'circuit') { choose(e.target.value); $('#circuit').focus(); }
    else if (e.target.dataset.opt === 'numbers') { numbers = e.target.checked; show(); }
    else if (e.target.dataset.opt === 'stay') { stay = e.target.checked; for (const i of c.inputs) if (i.kind === 'press') R.move(s, i.id, false); show(); }
  });
  choose(new URLSearchParams(location.search).get('circuit') || keep.get());
})();
