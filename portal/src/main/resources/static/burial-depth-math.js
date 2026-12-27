/* CEC 2024 / OESC: baseline table-selection and geometric excavation takeoff.
 * Independently reviewed against the 2024 Nexans Table 53 code-change presentation.
 * This is NOT a substitute for Table 53, ESA inspection or utility standards.
 */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.EWBBurialDepth=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const table53={
    unarmoured:{ordinary:{low:600,high:750},vehicular:{low:900,high:1000}},
    armoured:{ordinary:{low:450,high:750},vehicular:{low:600,high:1000}},
    raceway:{ordinary:{low:450,high:750},vehicular:{low:600,high:1000}}
  };
  /* Outside diameter in mm by metric trade size: IPEX Scepter rigid PVC conduit data sheet. Other makes and duct types differ. */
  const conduitOdMm={16:21.3,21:26.7,27:33.4,35:42.2,41:48.3,53:60.3,63:73,78:88.9,91:101.6,103:114.3,129:141.3,155:168.3};
  /* Rule 12-012, as explained in ESA's buried wiring sheet: 150 mm less cover under protection, wider than the wiring by 50 mm a side;
     75 mm of screened sand or earth above and below direct-buried cable; marker tape about halfway to grade (ESA Bulletin 12-2-23). */
  const protections={none:null,plank:{name:'treated planks',thickMm:38},poured:{name:'poured concrete',thickMm:50},slab:{name:'concrete slabs',thickMm:50}};
  const protectionReliefMm=150,protectionOverhangMm=50,sandMm=75,gasGapMm=300;
  function n(value,label,min,max){
    if(value===null||value===undefined||value==='')throw Error(label+' is required.');
    const v=Number(value);
    if(!Number.isFinite(v)||v<min||v>max)throw Error(label+' must be between '+min+' and '+max+'.');
    return v;
  }
  function optional(value,label,min,max){
    if(value===undefined||value===null||value==='')return null;
    return n(value,label,min,max);
  }
  function calculate(input){
    if(!input||typeof input!=='object')throw Error('Select the installation details.');
    const voltage=n(input.voltage,'Circuit voltage',0,500000);
    const kind=input.kind==='dc'?'dc':'ac';
    const className=kind==='ac'?(voltage>1000?'high':'low'):(voltage>1500?'high':'low');
    const area=input.area==='vehicular'?'vehicular':'ordinary';
    const method=input.method;
    if(!Object.hasOwn(table53,method))throw Error('Select a listed wiring method.');
    const diameter=n(input.diameter,'Outside diameter',1,1000);
    const bedding=n(input.bedding,'Below-cable bedding',0,1000);
    const additional=optional(input.approvedMinimum,'Approved site/utility minimum cover',0,5000);
    const planned=optional(input.plannedCover,'Planned cover depth',0,6000);
    const owner=input.owner==='utility'?'utility':'private';
    const condition=['normal','rock','concrete','pool','shared','other'].includes(input.condition)?input.condition:'other';
    const base=table53[method][area][className];
    const hasApproved=additional!==null;
    const protection=Object.hasOwn(protections,input.protection||'none')?input.protection||'none':'none';
    const reliefFits=className==='low'&&owner==='private'&&!['rock','concrete','other'].includes(condition);
    const relief=protection!=='none'&&reliefFits?protectionReliefMm:0;
    const requirement=Math.max(base-relief,hasApproved?additional:0);
    const floorDepth=requirement+diameter+bedding;
    const plannedFloor=planned===null?null:planned+diameter+bedding;
    const alerts=[],direct=method!=='raceway',sandShort=direct&&bedding<sandMm,tape=(planned===null?requirement:planned)/2;
    if(sandShort)alerts.push('SAND: direct-buried cable needs at least '+sandMm+' mm of screened sand or screened earth below it, and the same above. You entered '+bedding+' mm below.');
    if(protection!=='none')alerts.push(relief?'PROTECTION: the cover is '+protectionReliefMm+' mm less only because '+protections[protection].name+' at least '+protections[protection].thickMm+' mm thick go in the trench above it, reaching at least '+protectionOverhangMm+' mm past the wiring on each side.':'PROTECTION: no reduction was taken for '+protections[protection].name+'. High-voltage, utility, rock, slab and special installations need their own approved detail.');
    const needsEngineering=(className==='high'||owner==='utility'||condition!=='normal');
    if(className==='high'){
      alerts.push('HIGH VOLTAGE: Section 36 modifies general wiring rules. Confirm the shielded-cable system, ducts, separations, terminations, ampacity and site engineering documents.');
    }
    if(owner==='utility'){
      alerts.push('UTILITY FACILITY: The distributor/owner construction standard, Regulation 22/04, and approved civil drawings control the final installation; the CEC figure is only a reference until confirmed.');
    }
    if(condition==='rock') alerts.push('ROCK: Rule 12-012 has its own method: a trench at least 150 mm deep into the rock, grouted with concrete to the rock surface. This tool takes nothing off the depth for it. Get the detail accepted first.');
    if(condition==='concrete')alerts.push('CONCRETE / BUILDING: raceways and suitable armoured cable can run right under a grade-level slab at least 100 mm thick when the route is permanently marked. This tool takes nothing off the depth for it. Encasement, footings and structure need the approved drawing.');
    if(condition==='pool')alerts.push('POOL / SPA: also check CEC Section 68 and Table 61 for horizontal separation; burial depth alone does not establish compliance.');
    if(condition==='shared')alerts.push('SHARED TRENCH / CROSSING: ESA guidance for gas is at least '+gasGapMm+' mm apart sideways and never one above the other in the same trench; at a crossing, '+gasGapMm+' mm vertically, near a right angle. Ask the gas, telecom and water owners for their own spacing.');
    if(condition==='other')alerts.push('SPECIAL CONDITIONS: obtain an installation-specific design or inspector/utility ruling before relying on the baseline.');
    if(hasApproved&&additional<base)alerts.push('The entered site standard is shallower than the Table 53 reference. The tool does not treat it as an approved relaxation or variance.');
    if(owner==='utility'&&!hasApproved)alerts.push('No utility-approved cover depth was entered. The final excavation depth remains pending verification of the utility construction standard.');
    const warningCount=alerts.length;
    alerts.push('Measure cover vertically from FINAL finished grade to the TOP of the installed cable or raceway, not to its centreline or bottom.');
    alerts.push('Before you dig, get utility locates, and private locates for lines the utilities do not own.');
    if(direct)alerts.push('Lay cables side by side, never crossing, with '+sandMm+' mm of screened sand or earth (4.75 mm) above and below.','Where cable comes up, protect it from 300 mm above the trench bottom to 2 m above grade, and leave slack at the bottom.');
    else alerts.push('Allow for settling and frost: expansion fittings where conduit comes up or enters a building.');
    alerts.push('Lay marker tape about '+Math.round(tape)+' mm below grade, halfway down to the '+(direct?'cable':'conduit')+', over its full width.','Backfill with no large rock, paving, cinders or sharp material. Have it inspected before you cover it.','Ampacity tables assume a set depth, spacing and soil. Check Appendix D, IEEE 835 or the cable study, more so if you go deeper.');
    const status=planned===null?'unmeasured':planned<requirement?'below-reference':'at-or-above-reference';
    return Object.freeze({
      voltage,kind,classification:className,area,method,owner,condition,
      table53CoverMm:base,approvedMinimumMm:additional,
      referenceCoverMm:requirement,diameterMm:diameter,beddingMm:bedding,
      estimatedTrenchBottomMm:floorDepth,plannedCoverMm:planned,
      plannedTrenchBottomMm:plannedFloor,deltaMm:planned===null?null:planned-requirement,
      protection,protectionReliefMm:relief,markerTapeMm:tape,sandMm:direct?sandMm:0,sandShort,warningCount,
      status,needsEngineering,alerts
    });
  }
  return {table53,calculate,conduitOdMm,protections,protectionOverhangMm,gasGapMm};
});
