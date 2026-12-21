'use strict';
// Offline test of the actual Box Fill UI script and existing arithmetic. Canvas is mocked.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../portal/src/main/resources/static');
const nodes=new Map();
const defaults={model:'3',vol:'',ext:'0',family:'any',studs:'0',hickeys:'0',devices:'1',deep:'',t23:'',rotation:'35',catalogSearch:'',quickKind:'wire',quickGauge:'14'};
const ids=['catalogSearch','model','vol','ext','family','studs','hickeys','devices','deep','t23','rotation','showContents','quickKind','quickGauge','boxAssistantConfirmed'];
const ctx2d=new Proxy({}, {get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
function node(id=''){
 if(id&&nodes.has(id))return nodes.get(id);
 const n={id,value:defaults[id]??'',checked:id==='showContents',hidden:id==='boxAssistantReview',disabled:false,dataset:{},handlers:{},attrs:{},children:[],width:640,height:360,
  addEventListener(k,f){(this.handlers[k]??=[]).push(f)},dispatchEvent(e){for(const f of this.handlers[e.type]??[])f(e);if(this['on'+e.type])this['on'+e.type](e)},
  setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},
  add(){},focus(){this.focused=true},scrollIntoView(){},getContext(){return ctx2d},getBoundingClientRect(){return {left:0,top:0,width:640,height:360}},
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
node('view').handlers.click[0]({clientX:215.5,clientY:98.55});assert.equal(node('quickKind').value,'wire');assert.equal(node('quickGauge').value,'12');
node('view').handlers.click[0]({clientX:320,clientY:180});assert.equal(node('quickKind').value,'devices');assert.equal(node('quickGauge').disabled,true);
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
