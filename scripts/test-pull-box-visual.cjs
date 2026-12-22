'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function load(html){
 const nodes=new Map(),defaults={mode:'Straight pull',unit:'mm',wall:'Left',trade:'53',entryRow:'1',entryCol:'1',od:'20',face:'Front overview',fabAlign:'center'};
 function node(id){if(!nodes.has(id))nodes.set(id,{value:defaults[id]??'',textContent:'',innerHTML:'',dataset:{},hidden:false,open:false,handlers:{},setAttribute(){},addEventListener(n,fn){this.handlers[n]=fn},querySelectorAll(){return []},replaceChildren(){},scrollIntoView(){}});return nodes.get(id)}
 const ctx=vm.createContext({document:{getElementById:node,querySelectorAll:()=>[]},window:{},console});
 const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
 new vm.Script(script).runInContext(ctx);
 return {ctx,node,run:code=>vm.runInContext(code,ctx)}
}
const path=require('node:path');
const next=load(fs.readFileSync(path.resolve(__dirname,'../portal/src/main/resources/static/pull-box-calcs.html'),'utf8'));
// Snapshot the prior implementation's results, not an independent CEC verification.
const cases=[
 ['Straight pull','mm','424 mm (16.69 in)','Not set','Not set'],
 ['Straight pull','in','16.69 in (424 mm)','Not set','Not set'],
 ['Angle pull','mm','318 mm (12.52 in)','318 mm (12.52 in)','Not set'],
 ['Angle pull','in','12.52 in (318 mm)','12.52 in (318 mm)','Not set'],
 ['U pull','mm','424 mm (16.69 in)','371 mm (14.61 in)','Not set'],
 ['U pull','in','16.69 in (424 mm)','14.61 in (371 mm)','Not set'],
 ['Mixed straight + angle/U','mm','424 mm (16.69 in)','210 mm (8.27 in)','Not set'],
 ['Mixed straight + angle/U','in','16.69 in (424 mm)','8.27 in (210 mm)','Not set'],
 ['Back-wall entry to cover','mm','Not set','Not set','173 mm (6.81 in)'],
 ['Back-wall entry to cover','in','Not set','Not set','6.81 in (173 mm)'],
 ['Junction / splice review','mm','210 mm (8.27 in)','210 mm (8.27 in)','Not set'],
 ['Junction / splice review','in','8.27 in (210 mm)','8.27 in (210 mm)','Not set']
];
for(const [mode,unit,...expected] of cases){
 next.node('mode').value=mode;next.node('unit').value=unit;next.run('fabChangeUnits();preset()');
 assert.deepEqual(['x','y','z'].map(id=>next.node(id).textContent),expected,mode+' '+unit);
}
next.node('mode').value='Straight pull';next.node('unit').value='mm';next.run('fabChangeUnits();preset()');
assert.equal(next.node('quickX').textContent,'424 mm');assert.equal(next.node('quickY').textContent,'Not set');
assert.match(next.node('diagram').innerHTML,/data-wall="Left"/);assert.match(next.node('diagram').innerHTML,/data-entry="0"/);
assert.equal(next.node('backWallOd').hidden,true);next.run("selectWall('Bottom')");assert.equal(next.node('entryEditor').open,true);assert.equal(next.node('wall').value,'Bottom');next.node('trade').value='35';next.run('addEntry()');assert.equal(next.run('items.length'),3);
next.run('selectEntry(2);items[2].fabDia=123;items[2].fabEnv=456');assert.equal(next.node('entryCommit').textContent,'Update entry');const id=next.run('items[2].fabId');
next.node('trade').value='41';next.run('addEntry()');assert.equal(next.run('items.length'),3);assert.equal(next.run('items[2].trade'),41);assert.equal(next.run('items[2].fabId'),id);assert.equal(next.run('items[2].fabDia'),null);assert.equal(next.run('items[2].fabEnv'),null);
next.run('selectEntry(0);items[0].fabDia=100');next.node('entryRow').value='2';next.run('addEntry()');assert.equal(next.run('items[0].row'),2);assert.equal(next.run('items[0].fabDia'),100);
next.run('selectEntry(1);cancelEntryEdit()');assert.equal(next.node('entryCommit').textContent,'+ Add entry');assert.equal(next.run('items.length'),3);
next.run('selectEntry(2);removeEntry(0)');assert.equal(next.run('editingEntry'),null);assert.equal(next.run('items.length'),2);
next.node('mode').value='U pull';next.run('preset();selectEntry(0)');next.node('entryRow').value='1';next.node('entryCol').value='2';next.run('addEntry()');assert.match(next.node('layoutStatus').textContent,/occupied/);assert.equal(next.run('items[0].col'),1);assert.equal(next.run('items.length'),2);
next.run('preset()');assert.equal(next.run('editingEntry'),null);
next.node('entryEditor').open=false;next.run('selectEntry(0)');assert.equal(next.node('entryEditor').open,true);
next.node('mode').value='Back-wall entry to cover';next.run('preset()');assert.equal(next.node('backWallOd').hidden,false);
next.node('mode').value='Straight pull';next.run('preset()');assert.equal(next.node('backWallOd').hidden,true);
const handler=next.node('diagram').handlers.keydown;let prevented=false;
handler({key:'Enter',preventDefault(){prevented=true},target:{closest(){return {dataset:{wall:'Top'},hasAttribute(){return false}}}}});assert.equal(prevented,true);assert.equal(next.node('wall').value,'Top');
console.log('PASS: 12 existing calculation snapshots (all six modes, both units); direct wall/entry edit, duplicate guard, fitting override reset/preservation, cancel, removal, keyboard activation.');

next.ctx.window.EWBAssistantDrafts=require('../portal/src/main/resources/static/electrical-assistant-design-drafts.js');
assert.ok(next.run("window.EWBApplyPullBoxAssistantDraft({mode:'straight',entries:[{wall:'Left',row:1,col:1,tradeMm:53},{wall:'Right',row:2,col:1,tradeMm:41}]})"));
assert.equal(next.node('quickX').textContent,'Not set');assert.equal(next.node('fieldFab').hidden,true);
next.node('pullBoxAssistantConfirmed').checked=true;next.run('calculate()');
assert.equal(next.node('quickX').textContent,'424 mm');assert.equal(next.node('fieldFab').hidden,false);
next.run('selectEntry(1)');next.node('trade').value='63';next.run('addEntry()');
assert.equal(next.node('pullBoxAssistantConfirmed').checked,false);
assert.equal(next.node('quickX').textContent,'Not set');assert.equal(next.node('fieldFab').hidden,true);
console.log('PASS: pull-box visual edit clears review, quick dimensions and fabrication availability.');
