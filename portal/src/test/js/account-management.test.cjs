const test=require('node:test');
const assert=require('node:assert/strict');
const {summarize,filter,mode}=require('../../main/resources/static/account-management.js');
const rows=[{username:'one',displayName:'Worker A',email:'one@example.test',enabled:true,subscriptionTier:'TIER_1',roleLabel:'Apprentice'},{username:'two',displayName:'Worker B',enabled:false,subscriptionTier:'TIER_3',roleLabel:'Electrician'},{username:'owner',enabled:true,subscriptionTier:'TIER_4'}];
test('separate dashboard scope defaults to enterprise',()=>{assert.equal(mode('?scope=admin'),'admin');assert.equal(mode('?scope=enterprise'),'enterprise');assert.equal(mode(''),'enterprise');});
test('counts real account statuses and tiers without estimating revenue',()=>assert.deepEqual(summarize(rows),{total:3,enabled:2,disabled:1,TIER_1:1,TIER_2:0,TIER_3:1,TIER_4:1}));
test('filters worker labels and account status',()=>{assert.deepEqual(filter(rows,'APPRENTICE','','enabled'),[rows[0]]);assert.deepEqual(filter(rows,'','TIER_3','disabled'),[rows[1]]);assert.deepEqual(filter(rows,'','TIER_4','disabled'),[]);});
test('empty roster is legitimate',()=>{assert.equal(summarize([]).total,0);assert.deepEqual(filter([],'','',''),[]);});
