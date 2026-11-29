'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {model,textSections}=require('../portal/src/main/resources/static/calculation-results.js');
const example={edition:'CEC_2024',calculator:'DRY_TYPE_TRANSFORMER_WORKSHEET',primaryCurrentA:50.04,primary125A:62.55,primaryMaximumCommonOcpdA:70,primaryAlternateCommonOcpdA:60,primaryConductorAmpacityMaxMethodA:70,primaryConductorAmpacityAlternateMethodA:62.55,secondaryCurrentA:62.55,secondaryConductorAmpacityMaxMethodA:87.5,secondaryConductorAmpacityAlternateMethodA:78.18,secondary125A:78.18,secondaryCommonOcpdA:70,ratio:1.25,reference:'CEC 2024 Rules 26-254 and 26-256; Table 13 common sizes.',note:'Reports required ampacities rather than inventing conductor/raceway sizes where the validated table dataset is not yet loaded.'};
const original=JSON.stringify(example);
function check(input){
 const output=model(input);
 const flat=[...output.metrics,...output.groups.flatMap(g=>g.rows),...output.notices];
 assert.equal(flat.length,Object.keys(input).length,'Every returned field appears exactly once');
 assert.equal(new Set(flat.map(r=>r.key)).size,flat.length);
 for(const row of flat)assert.deepEqual(row.value,input[row.key],'Presentation must not alter '+row.key);
 return output;
}
const dry=check(example);assert.equal(JSON.stringify(example),original);
assert.deepEqual(dry.metrics.map(m=>m.key),['primaryCurrentA','secondaryCurrentA']);
assert.equal(dry.groups.find(g=>g.name==='Overcurrent protection').rows.length,3);
assert.equal(dry.groups.find(g=>g.name==='Required conductor ampacity').rows.length,4);
assert.ok(dry.notices.some(n=>n.key==='note'));
const generic=check({loadA:0,requiredA:45,conductorSelectionVerified:false,reference:'verify table',alternatives:[{size:'example',verified:false}],unknown:null,warning:'Not approved'});
assert.ok(generic.notices.some(n=>n.key==='conductorSelectionVerified'&&n.value===false));
assert.ok(generic.notices.some(n=>n.key==='warning'));
assert.equal(model(null),null);assert.equal(model([1]),null);
const text='[ FORMULA ]\nI = 5 × 2\n\n[ RESULT ]\n10 A\nVerify equipment.';
assert.deepEqual(textSections(text),[{name:'FORMULA',lines:['I = 5 × 2','']},{name:'RESULT',lines:['10 A','Verify equipment.']}]);
for(const name of ['calculators.html','guided-calculators.html','advanced-calculations.html']){
 const source=fs.readFileSync('portal/src/main/resources/static/'+name,'utf8');
 assert.ok(source.includes('/calculation-results.js')&&source.includes('/calculation-results.css'));
 assert.ok(source.includes('EWBResults?.show'));
}
console.log('Result presentation contracts passed: source values, units, all fields, warnings, nested data and text sections.');
