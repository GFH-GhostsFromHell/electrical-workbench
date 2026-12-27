/*
 * Branch circuits from a floor plan. "Count symbols on a plan" leaves the checked symbols of its runs once; this puts them on a panel.
 * Only symbols a person checked can arrive, and the list is checked again here. Loads start from the designer's planning values.
 */
(function (root) {
'use strict';
const KEY = 'ewb.planTakeoff.circuits';
/** Adds the circuits to one panel, each device wired from the one before it. A length that was not measured stays empty, never zero. */
function put(panel, data, X, v, p) {
  const { P } = X, B = P.branch, taken = new Set((panel.points || []).map(q => q.id)); let n = 0; const made = [], had = panel.circuits?.length || 0; if (had + data.circuits.length > 84) throw Error('A panel holds 84 circuits.'); if ((panel.points?.length || 0) + data.circuits.reduce((t, c) => t + c.devices.length, 0) > B.MOST) throw Error('A panel holds ' + B.MOST + ' devices.');
  for (const c of data.circuits) {
    const q = P.add(panel, c.kind, v, p, X.ohms, { name: c.name, poles: 1 }); let from = null; panel.points ||= [];
    for (const d of c.devices) { let id; do id = 'plan' + ++n; while (taken.has(id)); taken.add(id); const t = B.POINTS[d.type]; panel.points.push({ id, type: d.type, name: d.name.slice(0, 60), from, on: [q.id], lenM: d.lenM > 0 ? d.lenM : null, qty: 1, each: t.each, unit: t.unit, pf: t.pf, cont: t.cont, third: null, size: '' }); from = id; } made.push(q);
  }
  return made;
}
function read(now = Date.now()) { let q = null; try { q = JSON.parse(localStorage.getItem(KEY) || 'null'); localStorage.removeItem(KEY); } catch (e) { q = null; } return q && root.EWBPlanCircuitList.validCircuits(q, now) ? q : null; }
function take(X) {
  const { E, esc } = X; try { history.replaceState(null, '', location.pathname); } catch (e) { /* an app page may not allow it */ } const q = read(); if (!q) { X.toast('No checked circuits were waiting. Send them again from the plan.'); return; }
  const S = root.EWBPanelDesigner.SYSTEMS, mine = X.d.items.filter(i => i.type === 'panel'), n = q.circuits.reduce((t, c) => t + c.devices.length, 0);
  X.ask(`<h2>Put these circuits on which panel?</h2><p>${q.circuits.length} ${q.circuits.length === 1 ? 'circuit' : 'circuits'} with ${n} checked devices, from ${esc(q.plan)}, page ${q.page}. ${q.lengths === 'scaled' ? 'Wire lengths are estimates from the scaled drawing.' : 'The plan has no scale, so enter the wire lengths.'}</p><ul class="ol-list">${q.circuits.slice(0, 12).map(c => `<li style="padding:4px 8px">${esc(c.name)}: ${c.devices.length} devices</li>`).join('')}${q.circuits.length > 12 ? '<li style="padding:4px 8px">and ' + (q.circuits.length - 12) + ' more</li>' : ''}</ul>${mine.length ? '<div class="ol-grid">' + mine.map((i, k) => `<button type="button" data-into="${k}">${esc(E.tag(i))}<br><small>${i.circuits?.length || 0} circuits now</small></button>`).join('') + '</div>' : ''}<div class="ol-fields"><label class="is-wide">Or a new panel on<select id="olPlanSys">${S.map((s, k) => `<option value="${k}">${esc(s[2])}</option>`).join('')}</select></label></div><div class="ol-row"><button type="button" class="ol-main" data-fresh>Make a new panel</button></div><p class="ol-why">Loads start from planning values. Check each load, breaker and wire in the designer.</p>`, b => {
    try {
      if (b.dataset.into !== undefined) { const i = mine[Number(b.dataset.into)], [v, p] = X.panelAt(i); put(i, q, X, v, p); X.done(i); }
      else if (b.hasAttribute('data-fresh')) { const [v, p] = S[Number(document.getElementById('olPlanSys').value)], d = E.blank(X.freeName(q.plan)), s = E.item(d, 'utility', 0, 0, { volts: v, phase: p, tag: 'Supply' }), i = E.item(d, 'panel', 0, 0, { tag: 'Panel A' }); E.wire(d, s.id, i.id, { tag: '' }); E.arrange(d); put(i, q, X, v, p); X.use(d, true); X.done(X.d.items.find(z => z.id === i.id)); }
      else return; X.toast(q.circuits.length + ' circuits added. Check their loads and breakers.');
    } catch (e) { X.toast(e.message); }
  });
}
const api = { put, read, take, KEY }; if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBPlanCircuits = api;
})(typeof window !== 'undefined' ? window : globalThis);
