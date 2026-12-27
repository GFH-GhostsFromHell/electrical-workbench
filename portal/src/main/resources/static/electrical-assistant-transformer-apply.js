'use strict';(()=>{const el=id=>document.getElementById(id);if(new URLSearchParams(location.search).get('tool')!=='xfmr')return;const fields=['x_kva','x_pv','x_sv','x_ph','x_bank','x_pf','x_sf','x_cf','x_z'];function invalidate(){if(el('transformerAssistantReview').hidden)return;el('transformerAssistantConfirmed').checked=false;el('o_xfmr').textContent='Inputs changed. Confirm review and recalculate.';window.EWBResults?.show(el('o_xfmr'),undefined,undefined)}
window.EWBApplyTransformerAssistantDraft=d=>{if(!window.EWBAssistantDrafts?.valid('transformer',d))return false;el('x_kva').value=d.kva;el('x_pv').value=d.primaryV;el('x_sv').value=d.secondaryV;el('x_ph').value=d.phases+'-phase';const bank=el('x_bank');if(![...bank.options].some(o=>o.value===''))bank.add(new Option('Select verified bank arrangement',''),0);bank.value='';for(const id of ['x_pf','x_sf','x_cf','x_z'])el(id).value='';el('advanced').checked=true;document.body.classList.add('advanced');el('transformerAssistantReview').hidden=false;invalidate();return true};// The cross-calculator handoff uses the existing guarded import. Snapshot hidden
// settings as well as visible ones. Undo restores original inputs, never a
// stale result, an old confirmation or an approved equipment rating.
const capture=()=>({values:Object.fromEntries(fields.map(id=>[id,el(id).value])),advanced:el('advanced').checked,
  confirmed:el('transformerAssistantConfirmed').checked,reviewHidden:el('transformerAssistantReview').hidden,
  output:el('o_xfmr').textContent});
window.EWBTransformerHandoff={
  capture,
  apply(d){return window.EWBApplyTransformerAssistantDraft(d);},
  restore(previous,expected){
    if(JSON.stringify(capture())!==JSON.stringify(expected)||!previous?.values||
       Object.keys(previous.values).length!==fields.length||
       !fields.every(id=>typeof previous.values[id]==='string' &&
         (el(id).tagName!=='SELECT'||[...el(id).options].some(o=>o.value===previous.values[id]))))return false;
    for(const id of fields)el(id).value=previous.values[id];
    // Keep advanced settings accessible and the gate active; never resurrect an earlier answer.
    el('advanced').checked=true;document.body.classList.add('advanced');
    el('transformerAssistantReview').hidden=false;invalidate();return true;
  }
};
for(const evt of ['input','change'])document.addEventListener(evt,e=>{if(fields.includes(e.target.id))invalidate()});window.EWBAssistantDrafts.offer('transformer');})();