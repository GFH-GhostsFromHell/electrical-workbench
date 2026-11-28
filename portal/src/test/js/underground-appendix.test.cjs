const test = require('node:test');
const assert = require('node:assert/strict');
const {screen} = require('../../main/resources/static/underground-appendix.js');
const input = {family:'D9', material:'A', voltage:600, kind:'ac', shielded:false,
  matchesMethod:true, confirmed:true, amps:120, load:120, cover:800, maxCover:900, requiredCover:750};

test('selects table suffix and compares independently entered current at the boundary', () => {
  assert.deepEqual(screen(input), {table:'D9A', status:'within', marginA:0});
  assert.deepEqual(screen({...input, family:'D11', material:'B', load:121}),
    {table:'D11B', status:'exceeds', marginA:-1});
});

test('withholds ampacity comparison for unsupported or unconfirmed arrangements', () => {
  assert.equal(screen({...input, shielded:true}).status, 'other-method');
  assert.equal(screen({...input, voltage:5001}).status, 'other-method');
  assert.equal(screen({...input, confirmed:false}).status, 'unconfirmed');
  assert.equal(screen({...input, matchesMethod:false}).status, 'unconfirmed');
  assert.equal(screen({...input, amps:NaN}).status, 'enter-values');
});

test('checks burial minimum and diagram maximum independently', () => {
  assert.equal(screen({...input, cover:900}).status, 'within');
  assert.equal(screen({...input, cover:900.1}).status, 'outside-cover');
  assert.equal(screen({...input, cover:749}).status, 'outside-cover');
  assert.equal(screen({...input, maxCover:NaN}).status, 'cover-unverified');
});
