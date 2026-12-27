'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../../main/resources/static/plan-takeoff-engine.js');
const type = { id: 'light', name: 'Ceiling light', kind: 'light' };
const alarm = { id: 'alarm', name: 'Smoke alarm', kind: 'fire' };
const mark = (id, t = type) => ({ id, type: t.id, x: 100, y: 120, w: 10, h: 10, score: 99, sure: true });
const state = (a, b = []) => ({ name: 'Synthetic condo', types: [type, alarm], pages: { 0: { marks: a }, 2: { marks: b } } });
const confirm = (id, t = type) => E.confirmMark(mark(id,t),t);
const now = 2000;

test('a strong automated match and a legacy hand-mark are not explicit snapshot reviews', () => {
  const a = mark('a'), old = { ...mark('b'), hand:true };
  assert.equal(E.markReviewed(a,type), false);
  assert.equal(E.markReviewed(old,type), false);
  assert.deepEqual(E.reviewSummary(state([a,old]),3), { total:2,pending:2,reviewed:0,pageCount:3,pagesWithMarks:[1],counts:[] });
  assert.throws(() => E.reviewedHandoff(state([a,old]),3,[],'quote',now), /Check all 2/);
});
test('review binds symbol ID, type label, kind, and coordinates; restore and correction work', () => {
  const a = confirm('a');
  assert.equal(E.markReviewed(a,type), true);
  assert.equal(E.markReviewed(JSON.parse(JSON.stringify(a)),type), true);
  for (const changed of [{ ...type,name:'Wall light' },{ ...type,kind:'equipment' }]) {
    assert.equal(E.markReviewed(a,changed), false);
  }
  assert.equal(E.markReviewed({ ...a,x:101 },type), false);
  assert.equal(E.markReviewed({ ...a,type:alarm.id },alarm), false);
  const corrected = E.confirmMark({ ...a,type:alarm.id },alarm);
  assert.equal(E.markReviewed(corrected,alarm), true);
  assert.throws(() => E.confirmMark({ ...a,w:0 },type), /Invalid/);
});
test('reviewed quantities group exactly across selected pages with source identities and separate alarm rows', () => {
  const s = state([confirm('l1'),confirm('a1',alarm)],[confirm('l2')]);
  const data = E.reviewedHandoff(s,3,[{ desc:'BX (AC90) cable',qty:19.5,unit:'m' }],'blueprint',now);
  assert.deepEqual(data.scope,{ pageCount:3,pagesWithMarks:[1,3],reviewed:3 });
  assert.deepEqual(data.counts,[{ desc:'Ceiling light',qty:2,unit:'each',check:0,sourceDevices:[{ id:'l1',page:1 },{ id:'l2',page:3 }] },{ desc:'Smoke alarm',qty:1,unit:'each',check:0,sourceDevices:[{ id:'a1',page:1 }] }]);
  assert.equal(E.validReviewedHandoff(data,now),true);
  assert.equal(data.parts[0].qty,19.5);
});
test('pending on another page blocks the entire handoff; no marks or invalid pages also block', () => {
  assert.throws(() => E.reviewedHandoff(state([confirm('a')],[mark('b')]),3,[],'quote',now), /Check all 1/);
  assert.throws(() => E.reviewedHandoff(state([]),3,[],'quote',now), /No reviewed/);
  assert.throws(() => E.reviewedHandoff(state([confirm('a')],[confirm('a')]),3,[],'quote',now), /duplicate/);
  assert.throws(() => E.reviewedHandoff(state([confirm('a')]),1,[],'quote',now), /Invalid drawing page/);
  assert.throws(() => E.reviewedHandoff(state([confirm('a')]),3,[{ desc:'Connectors',qty:1.5,unit:'each' }],'quote',now), /invalid quantities/);
});
test('receiver rejects expired, future, legacy, unmatched scope or altered quantities and unknown destination', () => {
  const data = E.reviewedHandoff(state([confirm('a')]),3,[],'quote',now);
  assert.equal(E.validReviewedHandoff(data,now+599999),true);
  assert.equal(E.validReviewedHandoff(data,now+600000),false);
  assert.equal(E.validReviewedHandoff(data,now-1),false);
  for (const change of [
    { reviewVersion:undefined }, { to:'other' }, { scope:{ ...data.scope,reviewed:2 } },
    { scope:{ ...data.scope,pagesWithMarks:[2] } }, { counts:[{ ...data.counts[0],qty:2 }] },
    { counts:[{ ...data.counts[0],check:1 }] }, { counts:[...data.counts,...data.counts] },
    { parts:[{ desc:'Pipe',qty:-1,unit:'m' }] }, { parts:[{ desc:'Pipe',qty:NaN,unit:'m' }] }
  ]) assert.equal(E.validReviewedHandoff({ ...data,...change },now),false,JSON.stringify(change));
});
