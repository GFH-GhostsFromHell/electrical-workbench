'use strict';
// Outdated pull request builds once filled the queue until GitHub gave up finding a Mac for the iPhone build.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../../../../.github/workflows'), files = fs.readdirSync(dir).filter(f => /\.ya?ml$/.test(f)).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n')]);
test('a newer commit on a pull request cancels its older checks', () => {
  for (const [f, s] of files) if (/^  pull_request:/m.test(s)) assert.match(s, /^concurrency:\n  group: .+\n  cancel-in-progress: .+/m, f);
});
test('the shared rule never cancels a run from main, and no two workflows share a name', () => {
  for (const [f, s] of files) { const group = /^  group: \$\{\{ github\.workflow \}\}-(.+)$/m.exec(s); if (group) assert.equal(group[1], '${{ github.event.pull_request.number || github.run_id }}', f); }
  const names = files.map(([f, s]) => (/^name:\s*(.+)$/m.exec(s) || [0, f])[1].trim()); assert.equal(new Set(names).size, names.length, names.filter((n, i) => names.indexOf(n) !== i).join());
});
