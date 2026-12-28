'use strict';
// Drafts skip the slow checks. This makes sure marking one ready starts every one of them, and that nothing else is held back.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../.github/workflows');
const held = ['build-google-play', 'build-ios-client', 'build-windows-tablet-preview', 'play-authenticated-qa', 'usability-qa', 'verify-selected-workbench', 'verify-utility-tools'];
const RULE = '    if: github.event.pull_request.draft != true';
const read = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');

test('marking a draft ready starts every held check', () => {
  for (const name of held) {
    const s = read(name + '.yml'); const trigger = /^  pull_request:\n(?:    .*\n|\n)+/m.exec(s)[0];
    assert.match(trigger, /^    types: \[opened, synchronize, reopened, ready_for_review\]$/m, name); assert.match(s, /^  workflow_dispatch:/m, name);
    const jobs = s.split('\njobs:\n')[1].split(/^(?=  [\w-]+:\s*$)/m).filter(j => /^  [\w-]+:/.test(j)); assert.ok(jobs.length, name);
    for (const j of jobs) assert.ok(/^    needs:/m.test(j) || j.includes('\n' + RULE + '\n'), `${name}: ${j.split('\n')[0].trim()}`);
  }
});
test('no other check is held back on a draft', () => {
  const found = fs.readdirSync(dir).filter(f => /pull_request\.draft/.test(read(f))).map(f => f.replace(/\.ya?ml$/, '')).sort(); assert.deepEqual(found, held);
});
