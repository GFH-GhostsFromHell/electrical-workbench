'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {calibrateReference}=require('../../main/resources/static/installation-route.js');
const input={widthPx:1000,heightPx:500,a:{x:100,y:100},b:{x:600,y:100},knownM:5,stepM:.25};
test('measured horizontal reference calibrates both image dimensions',()=>{
 const r=calibrateReference(input);
 assert.equal(r.scale,.01);assert.equal(r.rawWidthM,10);assert.equal(r.rawHeightM,5);
 assert.equal(r.columns,40);assert.equal(r.rows,20);assert.equal(r.deltaWidthM,0);
});
test('diagonal reference uses Euclidean pixel length and not axis length',()=>{
 const r=calibrateReference({...input,a:{x:0,y:0},b:{x:300,y:400}});
 assert.equal(r.pixels,500);assert.equal(r.widthM,10);
});
test('grid snapping reports nonzero signed rounding errors',()=>{
 const r=calibrateReference({...input,knownM:5.02,stepM:.1});
 assert.ok(Math.abs(r.deltaWidthM+.04)<1e-9);assert.ok(Math.abs(r.deltaHeightM+.02)<1e-9);
 assert.equal(r.widthM,10);assert.equal(r.heightM,5);
});
test('reject close reference, outside-image points, unsafe or invalid image dimensions',()=>{
 for(const change of [{a:null},{b:{x:1001,y:0}},{b:{x:101,y:101}},{widthPx:10001},{widthPx:5000,heightPx:5000},{knownM:NaN},{knownM:0},{stepM:.2}])
  assert.throws(()=>calibrateReference({...input,...change}),Error);
});
test('reject too-coarse grid rather than silently distorting reference',()=>{
 assert.throws(()=>calibrateReference({...input,knownM:1.1,stepM:.5}),/more than 2%/);
});
test('reject dimensions beyond 160 cells without silently clipping image',()=>{
 assert.throws(()=>calibrateReference({...input,knownM:20,stepM:.1}),/2–160/);
});
