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

/** A line-to-neutral lighting design may use only a live compatible nominal
 * system with a neutral. Never infer supply from a disconnected panel. */
function lightingFits(panel, r, v, p) {
  if (!panel || panel.wires || panel.method === 'dwelling') return false;
  return r.voltage === 347 ? v === 600 && p === 3 :
    r.voltage === 277 ? v === 480 && p === 3 :
    r.voltage === 120 && (v === 120 && p === 1 || v === 240 && p === 1 || v === 208 && [1,3].includes(p));
}
const lighting = () => typeof module === 'object' && module.exports ? require('./lighting-control-math.js') : root.EWBLightingControl;
function putLighting(panel, draft, X, v, p, now = Date.now()) {
  const r = lighting().validateLightingPanelDraft(draft, now), { P } = X, B = P.branch;
  if (!r) throw Error('Lighting design expired, is unsupported, or did not pass the entered limits.');
  if (!lightingFits(panel,r,v,p)) throw Error('Use a compatible line-to-neutral panel with a neutral and non-dwelling demand method.');
  const spaces = Number(panel.spaces);
  if (!Number.isInteger(spaces) || spaces < 1 || spaces > P.MAX) throw Error('Set the actual panel space count before adding lighting circuits.');
  const had = panel.circuits?.length || 0, count = r.count + r.backbone.boxes.length;
  if (had + r.circuits.length > Math.min(P.MAX, Number(panel.maxCircuits)||P.MAX) || (panel.points?.length || 0) + count > B.MOST) throw Error('This panel does not have enough circuit or device capacity.');
  // Work on a copy. Never leave a half-imported set of circuits or change existing slots.
  const trial = JSON.parse(JSON.stringify(panel)), ids = new Set((trial.points || []).map(q => q.id)), made = [], byBox = new Map(r.backbone.boxes.map(b=>[b.n,b]));
  let n = 0;
  const point = (q,type,name,from,each,pf,cont) => {
    let id; do id='office'+ ++n; while(ids.has(id)); ids.add(id);
    return B.addPoint(trial,type,{id,name,from,on:[q.id],lenM:null,qty:1,each,unit:'A',pf,cont,third:null,size:''}).id;
  };
  for (const c of r.circuits) {
    const q = P.add(trial,'light',v,p,X.ohms,{name:'Office C'+c.n+' · '+c.fixtures.length+' lights'+(r.preset?' (example)':r.confirmed?'':' (est.)'),poles:1,qty:c.fixtures.length,each:r.amps,unit:'A',pf:r.inputPf,cont:true,breaker:r.breaker});
    if (!q.slot || q.slot>spaces) throw Error('Not enough free full breaker spaces. Nothing was added.');
    let prior=null;
    for (const k of c.boxes) {
      const box=byBox.get(k), jb=point(q,'jbox','JB'+k,prior,0,1,false); prior=jb;
      for (const side of box.sides) {
        let last=jb;
        for (const f of side) last=point(q,'light','L'+f,r.backbone.wiring==='chain'?last:jb,r.amps,r.inputPf,true);
      }
    }
    made.push(q);
  }
  panel.circuits=trial.circuits; panel.points=trial.points;
  return made;
}
function readLighting(now = Date.now()) {
  try {
    const raw=sessionStorage.getItem(lighting().LIGHT_PANEL_KEY);
    sessionStorage.removeItem(lighting().LIGHT_PANEL_KEY);
    if (!raw || raw.length>4096) return null;
    const q=JSON.parse(raw); return lighting().validateLightingPanelDraft(q,now) ? q : null;
  } catch(e) { return null; }
}
function takeLighting(X) {
  try { history.replaceState(null,'',location.pathname); } catch(e) { /* app navigation */ }
  const draft=readLighting(), r=draft&&lighting().validateLightingPanelDraft(draft), { E,esc }=X;
  if (!r) { X.toast('No current office lighting design is waiting. Send it again from Lighting Designer.'); return; }
  const S=root.EWBPanelDesigner.SYSTEMS.filter(([v,p])=>lightingFits({},r,v,p));
  const mine=X.d.items.filter(i=>{ const sup=X.supplyAt(i); return i.type==='panel' && sup && lightingFits(i,r,...sup) && Number(i.spaces)>0; });
  const before=JSON.stringify(X.d);
  X.ask('<h2>Add office lighting to Panel Designer</h2><p>'+r.count+' fixtures · '+r.backbone.boxes.length+' junction boxes · '+r.circuits.length+' proposed '+r.breaker+' A, '+r.voltage+' V line-to-neutral circuits. '+(r.preset?'Example fixture data: verify actual job label.':r.confirmed?'Entered label current.':'Estimated current: verify actual label.')+'</p><ul class="ol-list">'+r.circuits.slice(0,12).map(c=>'<li>C'+c.n+': '+c.fixtures.length+' fixtures · '+esc(c.amps.toFixed(2))+' A</li>').join('')+(r.circuits.length>12?'<li>And '+(r.circuits.length-12)+' more</li>':'')+'</ul><p>Only compatible live panels with a set space count appear. Confirm the panel has a neutral, spare spaces and sufficient actual capacity. No measured lengths, emergency circuits or lighting controls are transferred.</p><div class="ol-grid">'+mine.map((i,k)=>'<button type="button" data-light-into="'+k+'">'+esc(E.tag(i))+'<br><small>'+(i.circuits?.length||0)+' existing circuits</small></button>').join('')+'</div><div class="ol-fields"><label class="is-wide">Or create a separate planning drawing<select id="olLightingSys">'+S.map(([v,p,name],k)=>'<option value="'+k+'">'+esc(name)+'</option>').join('')+'</select></label></div><button type="button" class="ol-main" data-light-fresh>Create new panel drawing</button><p class="ol-why">The Panel Designer checks load and offers provisional sizing. Verify conductor installation, inrush, controls, voltage drop, existing loads and equipment ratings before use.</p>', b=>{
    try {
      if (before!==JSON.stringify(X.d)) throw Error('The drawing changed. Nothing was added; send the lighting design again.');
      if (b.dataset.lightInto!==undefined) {
        const i=mine[Number(b.dataset.lightInto)], sup=i&&X.supplyAt(i);
        if (!sup) throw Error('This panel has no live supply.');
        putLighting(i,draft,X,...sup); X.done(i);
      } else if (b.hasAttribute('data-light-fresh')) {
        const [v,p]=S[Number(document.getElementById('olLightingSys').value)], d=E.blank(X.freeName('Office lighting')), s=E.item(d,'utility',0,0,{volts:v,phase:p,tag:'Supply'}), i=E.item(d,'panel',0,0,{tag:'Panel A',spaces:[12,24,30,42,60,84].find(n=>n>=r.circuits.length)});
        E.wire(d,s.id,i.id,{tag:''}); E.arrange(d); putLighting(i,draft,X,v,p); X.use(d,true); X.done(X.d.items.find(z=>z.id===i.id));
      } else return;
      X.toast(r.circuits.length+' lighting circuits added. Check actual ratings, lengths and loads.');
    } catch(e) { X.toast(e.message); }
  });
}
const api = { put, read, take, KEY, putLighting, lightingFits, readLighting, takeLighting }; if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBPlanCircuits = api;
})(typeof window !== 'undefined' ? window : globalThis);
