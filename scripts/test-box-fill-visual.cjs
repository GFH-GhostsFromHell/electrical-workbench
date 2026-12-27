'use strict';
// Offline test of the actual Box Fill UI script and existing arithmetic. The page is mocked; the drawing is checked as SVG text.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../portal/src/main/resources/static');
const nodes=new Map();
const defaults={model:'3',vol:'',ext:'0',family:'any',studs:'0',hickeys:'0',devices:'1',deep:'',t23:'',rotation:'35',catalogSearch:'',quickKind:'wire',quickGauge:'14'};
const ids=['catalogSearch','model','vol','ext','family','studs','hickeys','devices','deep','t23','rotation','showContents','quickKind','quickGauge','boxAssistantConfirmed'];
function node(id=''){
 if(id&&nodes.has(id))return nodes.get(id);
 const n={id,value:defaults[id]??'',checked:id==='showContents',hidden:id==='boxAssistantReview',disabled:false,dataset:{},handlers:{},attrs:{},children:[],width:640,height:360,
  addEventListener(k,f){(this.handlers[k]??=[]).push(f)},dispatchEvent(e){for(const f of this.handlers[e.type]??[])f(e);if(this['on'+e.type])this['on'+e.type](e)},
  setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},
  add(){},focus(){this.focused=true},scrollIntoView(){},getBoundingClientRect(){return {left:0,top:0,width:640,height:360}},
  get textContent(){return (this._text??'')+this.children.map(c=>c.textContent??String(c)).join('')},set textContent(v){this._text=String(v);this.children=[]},
  set innerHTML(v){this._html=v;for(const m of v.matchAll(/id="([npa]\d+)"[^>]*value="([^"]+)"/g)){node(m[1]).value=m[2];if(!ids.includes(m[1]))ids.push(m[1])}},get innerHTML(){return this._html||''}
 };
 if(id)nodes.set(id,n);return n;
}
const document={getElementById:node,createElement:()=>node(),createTextNode:text=>({textContent:String(text)}),querySelectorAll:()=>ids.map(node)};
const context=vm.createContext({window:{},document,Option:function(){},Event:class{constructor(type){this.type=type}},console});
for(const f of ['box-fill-engine.js','electrical-assistant-wire-groups.js','box-fill-field.js'])new vm.Script(fs.readFileSync(path.join(root,f),'utf8'),{filename:f}).runInContext(context);
assert.equal(node('boxLayout').dataset.page,'preview');assert.equal(node('boxPreviewTab').attrs['aria-pressed'],'true');
assert.equal(node('quickCount').textContent,'4');assert.match(node('summary').textContent,/147.6 \/ 344.1 mL/);
node('quickPlus').onclick();assert.equal(node('n14').value,'5');assert.equal(node('quickCount').textContent,'5');assert.match(node('summary').textContent,/172.2 \/ 344.1 mL/);
node('quickMinus').onclick();assert.equal(node('n14').value,'4');assert.match(node('summary').textContent,/147.6 \/ 344.1 mL/);
node('quickGauge').value='12';node('quickGauge').onchange();node('quickPlus').onclick();assert.equal(node('n12').value,'1');assert.equal(node('n14').value,'4');
node('quickKind').value='pairs';node('quickKind').onchange();node('quickPlus').onclick();assert.equal(node('p12').value,'1');
const tap=(kind,gauge)=>{assert.match(node('view').innerHTML,new RegExp('data-kind="'+kind+'"'+(gauge?' data-gauge="'+gauge+'"':'')),kind+' is drawn');node('view').handlers.click[0]({target:{closest:()=>({dataset:{kind,gauge}})}})};
tap('wire','12');assert.equal(node('quickKind').value,'wire');assert.equal(node('quickGauge').value,'12');
node('view').handlers.click[0]({target:{closest:()=>null}});assert.equal(node('quickKind').value,'wire');tap('devices');assert.equal(node('quickKind').value,'devices');assert.equal(node('quickGauge').disabled,true);
node('quickPlus').onclick();assert.equal(node('devices').value,'2');
node('changeBox').onclick();assert.equal(node('boxLayout').dataset.page,'inputs');assert.ok(node('model').focused);
node('boxPreviewTab').onclick();assert.equal(node('boxLayout').dataset.page,'preview');
node('quickKind').value='wire';node('quickGauge').value='14';node('quickKind').onchange();node('n14').value='999';node('n14').dispatchEvent({type:'input'});assert.equal(node('quickPlus').disabled,true);node('quickPlus').onclick();assert.equal(node('n14').value,'999');
node('n14').value='0';node('n14').dispatchEvent({type:'input'});assert.equal(node('quickMinus').disabled,true);node('quickMinus').onclick();assert.equal(node('n14').value,'0');
console.log('PASS Box Fill visual preview, +/- arithmetic synchronization, mixed gauge/caps, canvas hit targets, device editing, full inputs, count limits.');

assert.ok(context.window.EWBApplyBoxAssistantDraft({groups:[{count:6,awg:12},{count:4,awg:14}]}));
assert.match(node('summary').textContent,/confirm before calculating/);
node('vol').value='400';node('vol').dispatchEvent({type:'input'});
node('boxAssistantConfirmed').checked=true;node('boxAssistantConfirmed').dispatchEvent({type:'input'});
assert.match(node('summary').textContent,/Preliminary volume estimate fits/);
node('boxPreviewTab').onclick();node('quickPlus').onclick();
assert.equal(node('boxAssistantConfirmed').checked,false);
assert.match(node('summary').textContent,/confirm before calculating/);
console.log('PASS: box visual count change invalidates accepted assistant draft.');

// The pictures: every entered item is drawn in all three views, and nothing that was not entered.
const {render}=context.window.EWBBoxPicture,{catalog,calculate}=context.window.EWBBoxFill,count=(svg,text)=>svg.split(text).length-1;
const entered=(wires,pairs={},more={})=>({rows:['6','8','10','12','14'].map(g=>({g,n:wires[g]||0,pairs:pairs[g]||0,ml:20})),studs:0,hickeys:0,devices:0,deep:[],...more});
for(const box of catalog)for(const view of ['front','side','three'])for(const turn of [-75,0,35,75]){
 const none=render({box,view,turn});assert.equal(count(none.svg,'data-kind'),0,'an empty box is drawn empty');
 const {svg,note}=render({box,view,turn,input:entered({14:3,10:2},{14:2},{devices:1,studs:1,hickeys:1}),pick:{kind:'wire',gauge:'10'}});
 assert.doesNotMatch(svg,/NaN|undefined|Infinity/);assert.equal(note,'');assert.match(svg,/3 number 14 wires.*4 connector caps/s);
 for(const [kind,n] of [['pairs',4],['devices',1],['studs',1],['hickeys',1]])assert.equal(count(svg,'data-kind="'+kind+'"'),n,box[1]+' '+view+' '+kind);
 for(const [,x,y] of svg.matchAll(/(-?[\d.]+),(-?[\d.]+)/g))assert.ok(x>-1&&x<401&&y>-1&&y<321,box[1]+' '+view+' '+turn+': drawn outside the picture at '+x+','+y);
}
// A device is a plain block, never a particular product. Without one, only the front view marks the empty place.
for(const box of catalog)for(const view of ['front','side','three']){const some=render({box,view,input:entered({14:4},{},{devices:1})}).svg,none=render({box,view,input:entered({14:4})}).svg;assert.equal(count(some,'>Device<'),view==='side'?0:1);assert.doesNotMatch(some,/No device/);assert.equal(count(none,'>No device<'),view==='front'?1:0);assert.equal(count(none,'>Device<'),0);assert.match(none,/no device\. Not a wiring/);assert.doesNotMatch(render({box,view}).svg,/No device/);}
const crowded=render({box:catalog[7],input:entered({14:60,6:1},{12:9},{devices:3})});
assert.match(crowded.note,/^Showing \d+ of 61 wires · 8 of 18 caps · 2 of 3 devices$/);assert.match(crowded.svg,/data-gauge="6"/);assert.match(crowded.svg,/#14 × 60/);
// The list under the picture adds up to the calculated total.
for(const [id,v] of Object.entries({n14:4,n12:2,p12:1,studs:1,hickeys:1,devices:1,deep:'4',vol:100}))node(id).value=String(v);node('boxAssistantReview').hidden=true;node('vol').dispatchEvent({type:'input'});
const listed=node('contentsList').children.map(b=>Number(b.children[2].textContent.replace(' mL',''))),need=Number(/Total required: ([\d.]+)/.exec(node('math').textContent)[1]);
assert.ok(listed.length>=6&&Math.abs(listed.reduce((a,b)=>a+b,0)-need)<.5,listed+' should add to '+need);
node('n14').value='x';node('n14').dispatchEvent({type:'input'});assert.equal(count(node('view').innerHTML,'data-kind'),0,'a refused entry leaves an empty box');
console.log('PASS: box pictures hold every entered item in 8 boxes, 3 views and 4 angles, and the list adds up to the calculated volume.');
