'use strict';
// A half-finished merge must not reach main. It did once, in the roadmap (2026-12-31).
const test = require('node:test'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process'), path = require('node:path');
test('no file holds merge conflict markers', () => {
  const found = spawnSync('git', ['grep', '-nIE', '^(<{7}|>{7}) '], { cwd: path.resolve(__dirname, '../../../..'), encoding: 'utf8' });
  assert.equal(found.status, 1, found.stdout || found.stderr); // 1 means git looked and found none
});
