/* Pictures to tap instead of a list to open. Add data-tiles to a <select>: it stays the field that is read, saved,
   restored and synced, and the pictures always follow it. No calculation happens here.
   Panels under [data-turns] take turns on a phone: see turns() below.
   A <details data-open-wide> starts open where there is room for it and closed on a phone. */
(function () {
  'use strict';
  const line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"', ground = '<path d="M4 9H52" ' + line + '/>';
  const motor = '<circle cx="28" cy="18" r="11" ' + line + '/><path d="M23 23V13l5 6l5-6V23" ' + line + '/>';
  const ICONS = {
    'method.raceway': ground + '<circle cx="28" cy="24" r="9" ' + line + '/><circle cx="25" cy="22" r="2.2" fill="currentColor"/><circle cx="31" cy="22" r="2.2" fill="currentColor"/><circle cx="28" cy="27.5" r="2.2" fill="currentColor"/>',
    'method.armoured': ground + '<circle cx="28" cy="24" r="9" ' + line + ' stroke-dasharray="3 3"/><circle cx="28" cy="24" r="5" fill="currentColor"/>',
    'method.unarmoured': ground + '<circle cx="28" cy="24" r="7" fill="currentColor"/>',
    'area.ordinary': '<path d="M4 28H52M12 28l-3-8M12 28V17M12 28l4-7M28 28l-3-8M28 28V17M28 28l4-7M44 28l-3-8M44 28V17M44 28l4-7" ' + line + '/>',
    'area.vehicular': '<path d="M4 30H52M10 24V17l6-1l5-7H36l6 7l6 2v6z" ' + line + '/><circle cx="18" cy="25" r="4" fill="currentColor"/><circle cx="40" cy="25" r="4" fill="currentColor"/>',
    'goal.simple': '<path d="M6 30V7M6 30H50M10 30V12H48" ' + line + '/>',
    'goal.inrush': '<path d="M6 30V7M6 30H50M10 30C22 30 20 12 34 12H48" ' + line + '/>',
    'goal.variable': '<path d="M6 30V7M6 30H50M10 24H20V13H31V20H40V10H48" ' + line + '/>',
    'goal.torque': motor + '<path d="M12 27A19 19 0 1 1 45 26M45 26l3-6M45 26l-6-2" ' + line + '/>',
    'goal.reverse': '<path d="M10 13H46M39 7l7 6l-7 6M46 25H10M17 19l-7 6l7 6" ' + line + '/>',
    'mount.floor': '<path d="M4 31H52M16 31V6M40 31V6M16 11H40M16 22H40M9 31h14M33 31h14" ' + line + '/>',
    'mount.wall': '<path d="M8 4V33M8 9l-4 4M8 17l-4 4M8 25l-4 4M8 11H20M8 26H20M20 6V31M20 11H46M20 26H46M46 6V31" ' + line + '/>',
    'footing.outrigger': '<path d="M28 4V26M10 26H46M10 26v5M46 26v5M4 32H52" ' + line + '/>',
    'footing.plate': '<path d="M28 4V26M14 26H42V30H14zM19 26v-4M37 26v-4M4 32H52" ' + line + '/>',
    'footing.frame': '<path d="M40 4V28M40 9L14 28M10 28H46M4 32H52" ' + line + '/>',
    'footing.pad': '<path d="M40 4V26M40 9L16 26M12 26H44M34 26h12v5H34zM10 26h12v5H10zM4 32H52" ' + line + '/>'
  };
  const value = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  function build(select) {
    if (select.ewbTiles) return;
    const label = select.labels[0], group = document.createElement('div'); group.className = 'ewb-tiles'; group.setAttribute('role', 'group');
    if (label) { label.id = label.id || select.id + '-label'; group.setAttribute('aria-labelledby', label.id); }
    for (const option of select.options) {
      const tile = document.createElement('button'), icon = ICONS[select.id + '.' + option.value]; tile.type = 'button'; tile.dataset.value = option.value;
      tile.innerHTML = icon ? '<svg viewBox="0 0 56 36" aria-hidden="true">' + icon + '</svg>' : ''; tile.append(option.dataset.short || option.textContent);
      if (option.dataset.short) tile.title = option.textContent;
      tile.addEventListener('click', () => { if (select.value === option.value) return; select.value = option.value; for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true })); });
      group.append(tile);
    }
    const sync = () => { for (const tile of group.children) { tile.setAttribute('aria-pressed', String(tile.dataset.value === select.value)); tile.disabled = select.disabled; } };
    // A page that fills its form from a saved record or a reset only sets the value, so follow that as well.
    Object.defineProperty(select, 'value', { configurable: true, get() { return value.get.call(this); }, set(next) { value.set.call(this, next); sync(); } });
    select.addEventListener('change', sync); select.form?.addEventListener('reset', () => setTimeout(sync));
    select.ewbTiles = sync; select.classList.add('ewb-tiled'); select.tabIndex = -1; select.setAttribute('aria-hidden', 'true'); select.after(group); sync();
  }
  /* The picture, the fuse or breaker and the splitter tap take turns on a phone instead of stacking up. data-turns names the
     containers inside it, or is empty for the element itself. A button says when its panel holds something to check or fix. */
  const KINDS = [['picture', '.ewb-visual', 'Picture'], ['device', '.device-panel:has(h3)', 'Fuse'], ['tap', '.tap-panel', 'Splitter tap']];
  function turns(pane) {
    const bar = document.createElement('div'); bar.className = 'take-turns no-print'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Show');
    const buttons = KINDS.map(([id]) => { const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => { pane.dataset.turn = id; picked = true; draw(); }); bar.append(b); return b; });
    let last = '', waiting = false, picked = false;
    const deviceName = e => { const t = e.querySelector('h3')?.textContent || ''; return /or breaker/.test(t) ? 'Fuse or breaker' : /^Breaker/.test(t) ? 'Breaker' : 'Fuse'; };
    function draw() {
      waiting = false; const found = KINDS.map(([, sel]) => [...pane.querySelectorAll(sel)].find(e => !e.hidden && e.innerHTML.trim())), here = found.filter(Boolean);
      if (here.length < 2) { delete pane.dataset.turn; bar.remove(); last = ''; return; }
      if (!picked || !found[KINDS.findIndex(k => k[0] === pane.dataset.turn)]) pane.dataset.turn = KINDS[found.findIndex(Boolean)][0];
      const first = here.reduce((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? b : a); if (bar.nextElementSibling !== first) first.before(bar);
      const state = KINDS.map(([id, , name], i) => { const e = found[i]; return e && [id === 'device' ? deviceName(e) : name, e.querySelector('.bad') ? 'Fix' : id !== 'picture' && e.querySelector('.warn') ? 'Check' : '', pane.dataset.turn === id]; }), key = JSON.stringify(state);
      if (key === last) return; last = key;
      state.forEach((x, i) => { const b = buttons[i]; b.hidden = !x; if (!x) return; b.textContent = x[0]; if (x[1]) { const note = document.createElement('i'); note.textContent = x[1]; b.append(note); } b.setAttribute('aria-pressed', String(x[2])); });
    }
    const soon = () => { if (!waiting) { waiting = true; requestAnimationFrame(draw); } };
    new MutationObserver(list => { if (list.some(m => !bar.contains(m.target))) soon(); }).observe(pane, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] }); soon();
  }
  document.querySelectorAll('[data-turns]').forEach(e => { (e.dataset.turns ? e.querySelectorAll(e.dataset.turns) : [e]).forEach(turns); });
  document.querySelectorAll('select[data-tiles]').forEach(build);
  if (matchMedia('(min-width:900px)').matches) document.querySelectorAll('details[data-open-wide]').forEach(d => { d.open = true; });
})();
