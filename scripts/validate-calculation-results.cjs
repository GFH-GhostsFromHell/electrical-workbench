'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {model,textSections,unit,textMetrics,transformerSummary}=require('../portal/src/main/resources/static/calculation-results.js');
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

for(const data of [
 {requiredConductorAmpacityA:42.5,overloadSettingA:39.1,branchOcpdStandardA:70,reference:'verify'},
 {requiredKvar:25,capacitorCurrentA:24.06,requiredConductorAmpacityA:32.49},
 {serviceCurrentA:120,demandLoadVA:100000,designLoadVA:110000},
 {adjustedAmpacityA:45,requiredLoadA:40,marginA:5},
 {actualFillPercent:25,usedArea:10,allowedArea:40,passes:true},
 {minimumTapAmpacityA:40,tapLengthM:2},
 {rlaA:40,normalCommonOcpdA:100,lraWasDerived:true},
 {dutyAdjustedConductorLoadA:40,inputCurrentA:50},
 {motorCount:2,splitterSupplyAmpacityA:70,feederOcpdStandardMaximumA:100}
]){assert.ok(check(data).metrics.length>0,'Known electrical families have key metrics')}
assert.equal(unit('requiredKvar'),'kvar');assert.equal(unit('actualFillPercent'),'%');assert.equal(unit('demandLoadVA'),'VA');assert.equal(unit('tapLengthM'),'m');assert.equal(unit('primaryCurrentA'),'A');

assert.deepEqual(textMetrics('[ 1 ]\nPrimary FLA = 72.17 A\n[ 2 ]\nSecondary FLA = 208.18 A').map(x=>[x.key,x.value,x.unit]),[['primaryCurrentA','72.17','A'],['secondaryCurrentA','208.18','A']]);
assert.deepEqual(textMetrics('Connected load = 20000 VA\nDemand load = 15000 VA\nService current = 72.12 A').map(x=>[x.key,x.value,x.unit]),[['connectedLoadVA','20000','VA'],['demandLoadVA','15000','VA'],['serviceCurrentA','72.12','A']]);
assert.deepEqual(textMetrics('Check inputs: voltage missing'),[]);
assert.deepEqual(textMetrics('Primary FLA = Infinity A'),[]);

const guidedTransformer={calculator:'GUIDED_TRANSFORMER',primaryCurrentA:'72.17',secondaryCurrentA:'208.18',requiredPrimaryAmpacityA:'90.21',requiredSecondaryAmpacityA:'260.22',primaryOcpdCalculatedA:'90.21',secondaryOcpdCalculatedA:'260.22',primaryOcpdNotAboveA:90,secondaryOcpdNotAboveA:250,primaryOcpdNextUpA:100,secondaryOcpdNextUpA:300,secondaryFaultCurrentA:'6939',bankComparisonKva:'75.00'};
const summary=transformerSummary(guidedTransformer);
assert.deepEqual(summary.metrics.map(m=>m.value),['72.17','208.18']);
assert.deepEqual(summary.groups[0].rows[0],{title:'Worksheet minimum',primary:'90.21 A',secondary:'260.22 A'});
assert.deepEqual(summary.groups[1].rows[1],{title:'Standard not above',primary:'90 A',secondary:'250 A'});
assert.deepEqual(summary.groups[1].rows[2],{title:'Next standard candidate',primary:'100 A',secondary:'300 A'});
assert.deepEqual(summary.extras.map(m=>m.value),['6939','75.00']);
const noRating=transformerSummary({primaryCurrentA:1,secondaryCurrentA:2,primaryOcpdStandardA:null,secondaryOcpdStandardA:null});
assert.equal(noRating.groups[0].rows[0].primary,'No listed rating');
assert.equal(transformerSummary({primaryCurrentA:'Infinity',secondaryCurrentA:2}),null);
