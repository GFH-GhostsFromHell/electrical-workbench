const assert=require('node:assert/strict');const {catalog,searchBoxes}=require('../portal/src/main/resources/static/box-fill-engine.js');
for(const [query,expected] of [["1900",2],["4x4",2],["52171kcrt",1],["octagon",2],["4 11/16",2],["deep octagon",1],["shallow octagon",1],["not-a-real-model",0],["",8]])assert.equal(searchBoxes(catalog,query).length,expected,query);
assert.equal(searchBoxes(catalog,'52171K-CRT')[0].box[1],'52171K-CRT');console.log('Box catalogue search tests passed');
