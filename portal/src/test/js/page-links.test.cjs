'use strict';
// Every page the website links to has to exist. Home once linked to a page that only the Windows app had.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..'), pages = path.join(root, 'portal/src/main/resources/static'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(pages), have = new Set(files.map(f => '/' + path.relative(pages, f).split(path.sep).join('/'))), java = walk(path.join(root, 'portal/src/main/java')).filter(f => f.endsWith('.java')).flatMap(f => [...fs.readFileSync(f, 'utf8').matchAll(/Mapping\([^)]*\)/g)].map(m => m[0])).join('\n');
const dead = text => [...text.matchAll(/["'`(=](\/[a-z0-9][a-z0-9/_-]*\.html)/gi)].map(m => m[1]).filter(p => !have.has(p) && !java.includes(`"${p}"`));
test('no page or script on the website links to a page that is not there', () => {
  assert.deepEqual(dead('<a href="/no-such-page.html">'), ['/no-such-page.html'], 'the check itself works'); assert.ok(have.size > 200);
  assert.deepEqual(files.filter(f => /\.(html|js|json)$/.test(f)).flatMap(f => dead(fs.readFileSync(f, 'utf8')).map(p => path.basename(f) + ' links to ' + p)), []);
});
test('the website and the Windows app use one copy of the study pages', () => { const project = fs.readFileSync(path.join(root, 'windows-client-preview/Workbench.WindowsPreview.csproj'), 'utf8'); for (const f of ['study-centre.html', 'desktop-pages.css', 'desktop-pages.js', 'question-bank.js']) { assert.ok(have.has('/' + f), f); assert.ok(project.includes('$(PortalAssets)/' + f), f); } assert.match(fs.readFileSync(path.join(pages, 'portal.html'), 'utf8'), /href="\/study-centre\.html"/); });
test('the quiz bank fills every day and every exam', () => {
  const w = {}; new Function('window', fs.readFileSync(path.join(pages, 'question-bank.js'), 'utf8'))(w); const bank = w.EWBQuestionBank; assert.equal(bank.length, 165);
  for (const q of bank) assert.ok('ABCDE'.includes(q[0]) && q[1] && q[2].length >= 2 && Number.isInteger(q[3]) && q[2][q[3]] && q[4] && q[5], q[1]); for (const c of 'ABCDE') assert.ok(bank.filter(q => q[0] === c).length >= 5, c);
});
