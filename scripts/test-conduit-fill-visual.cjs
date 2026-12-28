'use strict';
// Exercises actual Conduit Fill script with DOM/canvas stubs; browser QA separately checks layout.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.resolve(__dirname,'../portal/src/main/resources/static/conduit-fill.html'),'utf8');
const nodes=new Map(),ctx=new Proxy({}, {get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
function element(id=''){
 const n={id,children:[],value:'',attrs:{},handlers:{},style:{},dataset:{},classList:{add(){},toggle(){}},disabled:false,hidden:false,
  appendChild(c){c.parent=this;this.children.push(c);if(this.children.length===1&&c.value)this.value=c.value;return c;},
  append(...c){c.forEach(x=>this.appendChild(x));},replaceChildren(...c){this.children=[];this.append(...c);},
  remove(){this.parent.children=this.parent.children.filter(c=>c!==this);},
  get lastElementChild(){return this.children.at(-1)},
  set textContent(v){this._text=String(v);this.children=[];this.value='';},get textContent(){return (this._text??'')+this.children.map(c=>c.textContent??'').join('');},
  set innerHTML(v){this.fields=Object.fromEntries(['.wire','.qty','.wireArea','button'].map(k=>[k,element()]));},
  querySelector(k){return this.fields[k];},addEventListener(k,f){(this.handlers[k]??=[]).push(f);},
  dispatchEvent(e){for(const f of this.handlers[e.type]??[])f(e);this['on'+e.type]?.(e);},
  setAttribute(k,v){this.attrs[k]=v;},removeAttribute(){},getContext(){return ctx;},getBoundingClientRect(){return {left:0,top:0,width:600,height:360};},focus(){this.focused=true;}
 };return n;
}
function get(id){if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id);}
const document={getElementById:get,createElement:()=>element(),createTextNode:text=>({textContent:String(text)}),documentElement:element(),body:element(),querySelectorAll:()=>[],addEventListener(){}};
const context=vm.createContext({document,window:{},Event:class{constructor(type){this.type=type}},console});
new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]).runInContext(context);
const rows=()=>get('groups').children,qty=i=>Number(rows()[i].querySelector('.qty').value);
assert.equal(get('fillPercent').textContent,'9.37% / 40%');
assert.equal(qty(0),3);assert.equal(qty(1),1);
get('quickGroup').value='1';get('quickGroup').onchange();assert.equal(get('selectedCount').textContent,'1');assert.equal(get('subtractWire').disabled,true);
get('plusWire').onclick();assert.equal(qty(1),2);assert.equal(get('fillPercent').textContent,'12.28% / 40%');
get('subtractWire').onclick();assert.equal(qty(1),1);assert.equal(get('fillPercent').textContent,'9.37% / 40%');
get('quickWire').value='8 AWG';get('quickWire').onchange();assert.equal(Number(rows()[1].querySelector('.wireArea').value),28.2);
get('quickWire').value='10 AWG';get('quickWire').onchange();
get('quickGroup').value='0';get('quickGroup').onchange();get('scene').dispatchEvent({type:'click',clientX:300,clientY:172});assert.equal(get('quickGroup').value,'1');
get('quickWire').value='Custom area';get('quickWire').onchange();assert.equal(get('groupDetails').open,true);assert.equal(rows()[1].querySelector('.wireArea').focused,true);
get('add').onclick();assert.equal(rows().length,3);assert.equal(get('quickGroup').value,'2');rows()[2].querySelector('button').onclick();assert.equal(get('quickGroup').value,'0');
get('reset').onclick();assert.equal(rows().length,2);assert.equal(get('fillPercent').textContent,'9.37% / 40%');
get('area').value=100;vm.runInContext('update()',context);assert.match(get('fillStatus').textContent,/Over/);
get('reset').onclick();get('mode').value='manual';get('limit').value=15;get('mode').onchange();assert.equal(get('fillPercent').textContent,'9.37% / 15%');
get('quickGroup').value='0';get('quickGroup').onchange();rows()[0].querySelector('.qty').value=199;vm.runInContext('update()',context);assert.equal(get('plusWire').disabled,true);get('plusWire').onclick();assert.equal(qty(0),199);
get('reset').onclick();
context.window.EWBAssistantWireGroups=require('../portal/src/main/resources/static/electrical-assistant-wire-groups.js');
assert.ok(context.window.EWBApplyFillAssistantDraft({groups:[{count:4,awg:12},{count:2,awg:14}],tradeMm:21}));
assert.equal(get('area').value,'');assert.equal(get('limit').value,'');assert.equal(rows()[0].querySelector('.wireArea').value,'');
assert.ok(get('groupDetails').open&&get('racewayDetails').open);
get('area').value=500;get('limit').value=40;rows()[0].querySelector('.wireArea').value=12;rows()[1].querySelector('.wireArea').value=20;
get('fillAssistantConfirmed').checked=true;vm.runInContext('update()',context);
assert.equal(get('fillPercent').textContent,'17.6% / 40%');
get('plusWire').onclick();assert.equal(get('fillAssistantConfirmed').checked,false);assert.equal(get('fillPercent').textContent,'—');
get('fillAssistantConfirmed').checked=true;vm.runInContext('update()',context);
get('quickWire').value='10 AWG';get('quickWire').onchange();assert.equal(get('fillAssistantConfirmed').checked,false);assert.equal(get('fillPercent').textContent,'—');
console.log('PASS: conduit quick edits revoke assistant confirmation and stale result.');
get('reset').onclick();context.window.EWBFillPreview.render(100,[{label:'test',count:2,area:20}],40);assert.equal(get('fillPercent').textContent,'40% / 40%');get('plusWire').onclick();assert.equal(get('fillPercent').textContent,'40% / 40%');
console.log('PASS conduit visual controls, direct hit selection, custom areas, group lifecycle, fill math, limit and embedded preview.');
