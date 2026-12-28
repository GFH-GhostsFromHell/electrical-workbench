'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { decide } = require('./retry-ios-no-mac.cjs');
const lost = { name: 'Compile iPhone and iPad app', conclusion: 'cancelled', steps: 0, messages: ['The job was not acquired by Runner of type hosted even after multiple attempts'] };
const passed = { name: 'Open packed worksheets from files', conclusion: 'success', steps: 9, messages: [] };
const input = (run = {}, more = {}) => ({ repo: 'a/b', branchHead: 'c1', jobs: [lost, passed], ...more, run: { status: 'completed', conclusion: 'failure', run_attempt: 1, head_sha: 'c1', head_repository: { full_name: 'a/b' }, ...run } });
const retries = (...a) => decide(input(...a)).retry;

test('retries a build that never got a Mac, twice at most', () => {
  assert.equal(retries(), true); assert.equal(retries({ run_attempt: 2 }), true); assert.equal(retries({ run_attempt: 3 }), false);
});
test('never retries a real failure, even beside a job that got no Mac', () => {
  const broken = { ...lost, conclusion: 'failure', steps: 16, messages: ['Process completed with exit code 65.'] };
  assert.equal(retries({}, { jobs: [broken] }), false); assert.equal(retries({}, { jobs: [lost, { ...broken, name: 'Worksheets' }] }), false);
});
test('leaves alone builds that passed, were cancelled, replaced, from a fork or on a deleted branch', () => {
  assert.equal(retries({ conclusion: 'success' }), false); assert.equal(retries({ conclusion: 'cancelled' }), false);
  assert.equal(retries({}, { jobs: [{ ...lost, messages: ['Canceling since a higher priority waiting request exists'] }] }), false);
  assert.equal(retries({}, { branchHead: 'c2' }), false); assert.equal(retries({}, { branchHead: null }), false);
  assert.equal(retries({ head_repository: { full_name: 'x/b' } }), false); assert.equal(retries({ head_repository: null }), false); assert.equal(retries({}, { jobs: [passed] }), false);
});
test('the workflow watches the iPhone build by its exact name and never the TestFlight release', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '../.github/workflows', f), 'utf8'), flow = read('retry-ios-no-mac.yml');
  const name = /^name:\s*(.+?)\s*$/m.exec(read('build-ios-client.yml'))[1];
  assert.ok(flow.includes(`workflows: ['${name}']`));
});
