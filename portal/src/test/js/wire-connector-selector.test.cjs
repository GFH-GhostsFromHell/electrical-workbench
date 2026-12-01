'use strict';
const assert=require('node:assert/strict');
const api=require('../../main/resources/static/wire-connector-selector.js');
const w=(...a)=>a.map(gauge=>({gauge,type:'solid'}));
const opt={voltage:600,material:'cu',environment:'dry'};
const has=(id,ws,o=opt)=>api.select(ws,o).some(p=>p.id===id);
assert(has('74B',w(10,12))); assert(!has('74B',w(10,12,12))); assert(has('74B',w(10,12,12),{...opt,voltage:300})); assert(has('76B',w(10,12,12))); assert(!has('343',w(10,12))); assert(has('343',w(12,12,12,12))); assert(!has('343',w(12,12,12,12).map(x=>({...x,type:'stranded'})))); assert(has('344',w(10,12))); assert(has('30-10L32',w(10,12))); assert(!has('30-10L32',w(10,12,14))); assert(!has('30-1039',[{gauge:14,type:'stranded'},...w(12)])); assert(!has('30-1039',w(10,12),{...opt,current:31})); for(const o of [{...opt,material:'al'},{...opt,material:'cca'},{...opt,environment:'wet'},{...opt,voltage:601}])assert.equal(api.select(w(10,12),o).length,0); assert.equal(api.select(w(12),opt).length,0); assert.deepEqual(api.select(w(10,12),opt),api.select(w(12,10),opt)); console.log('Wire connector selector regression checks passed');
