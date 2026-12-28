'use strict';
// Builds docs/FEATURE_PARITY_MATRIX.md from what each app really packs, plus docs/feature-parity.json.
//   node scripts/parity-matrix.cjs           write the file
//   node scripts/parity-matrix.cjs --check   fail when the file is out of date or a proof is gone
// A name in a menu is not proof: a page counts only when the app's own package list holds it and every file it loads.
const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), has = f => fs.existsSync(path.join(root, f));
const STATIC = 'portal/src/main/resources/static/', OUT = 'docs/FEATURE_PARITY_MATRIX.md', IOS_LIST = 'docs/ios-packed-files.json', IOS_SCRIPT = 'scripts/prepare-ios-worksheets.py';
const between = (text, from, to) => { const at = text.indexOf(from); if (at < 0) throw Error('not found: ' + from); return text.slice(at, text.indexOf(to, at)); };
const names = text => new Set([...text.matchAll(/["']\/?([\w-]+\.(?:html|js|css|json))["']/g)].map(m => m[1]));
// The App Store edition lives on its own branch. That branch checks this list against its packaging script; here it is read as a copy.
const iosList = () => { const s = read(IOS_SCRIPT); return [...new Set([...names(between(s, 'ASSETS=[', ']')), ...names(between(s, 'PAGES=[', ']')), 'installation-route.html', 'pdf-packed.js', 'text-reader.js'])].sort(); };
const packs = () => ({
  web: new Set(fs.readdirSync(path.join(root, STATIC))),
  webOffline: names(between(read(STATIC + 'field-tools-sw.js'), 'ASSETS=[', '];')),
  android: names(between(read('android-client/app/build.gradle.kts'), 'val offlineBenderAssets', 'into(layout')),
  play: names(between(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), 'PLAY_LOCAL_WEB_PATHS = setOf(', ')')),
  windows: names(between(read('windows-client-preview/PreviewPolicy.cs'), 'Assets = new HashSet', 'StringComparer.Ordinal')),
  ios: new Set(JSON.parse(read(IOS_LIST)).files)
});
const loads = page => [...read(STATIC + page).matchAll(/<script[^>]+src=["']\/?([\w-]+\.js)/g)].map(m => m[1]).filter(f => has(STATIC + f));
function build() {
  const { features } = JSON.parse(read('docs/feature-parity.json')), pack = packs(), problems = [], rows = [], onIos = has(IOS_SCRIPT);
  const proof = (f, [file, text]) => { if (!has(file)) problems.push(`${f.name}: ${file} is gone`); else if (!read(file).includes(text)) problems.push(`${f.name}: ${file} no longer has ${text}`); };
  if (onIos) { const now = iosList(), kept = [...pack.ios].sort(); if (JSON.stringify(now) !== JSON.stringify(kept)) problems.push(IOS_LIST + ' is not what the iPhone app packs. Run with --ios'); }
  for (const f of features) {
    (f.proof || []).forEach(p => proof(f, p)); for (const [app, list] of Object.entries(f.native || {})) if (app !== 'ios' || onIos) list.forEach(p => proof(f, p));
    (f.tests || []).forEach(t => { if (!has(t)) problems.push(`${f.name}: test ${t} is gone`); });
    const wanted = [...(f.pages || []), ...(f.scripts || [])], cell = {};
    for (const w of wanted) if (!has(STATIC + w)) problems.push(`${f.name}: ${w} is gone`);
    if (f.cells) Object.assign(cell, f.cells);
    else for (const app of ['web', 'android', 'ios', 'windows']) {
      const lacks = (set, list) => list.filter(w => !set.has(w)), own = f.native?.[app] ? 'app screen' : '';
      const missing = lacks(pack[app], wanted), broken = (f.pages || []).filter(p => pack[app].has(p)).flatMap(p => lacks(pack[app], loads(p)).filter(x => x !== 'google-link.js').map(x => `${p} needs ${x}`));
      if (app !== 'web' && broken.length && !(app === 'ios' && !onIos)) problems.push(`${f.name} on ${app}: ${broken.join(', ')}`);
      if (app === 'web') { cell.web = lacks(pack.webOffline, wanted).length ? 'Yes, online: ' + lacks(pack.webOffline, wanted).join(', ') : 'Yes, offline too'; continue; }
      let said = missing.length === wanted.length ? '' : missing.length ? 'packed, except ' + missing.join(', ') : 'packed, offline';
      if (app === 'android' && f.pages) { const closed = lacks(pack.play, f.pages.filter(p => pack.android.has(p))); if (closed.length) said += closed.length === f.pages.length ? '; direct download only' : '; Google Play leaves out ' + closed.join(', '); }
      said = [own, said].filter(Boolean).join(' and '); if (!said) problems.push(`${f.name}: nothing on ${app}`); cell[app] = said[0].toUpperCase() + said.slice(1);
    }
    if (f.off) for (const app of Object.keys(cell)) cell[app] = 'Switched off';
    const found = f.tests || []; if (!found.length) problems.push(`${f.name}: no automated test`);
    rows.push({ f, cell, save: f.saves, out: f.output, found });
  }
  const cat = JSON.parse(read(STATIC + 'tool-directory.json')), page = t => t.path.split(/[?#]/)[0].slice(1), count = set => cat.filter(t => set.has(page(t))).length;
  const line = cells => '| ' + cells.join(' | ') + ' |', table = (head, body) => [line(head), line(head.map(() => '---')), ...body.map(line)].join('\n');
  const text = `# Feature parity matrix

Made by \`node scripts/parity-matrix.cjs\`. Do not edit by hand: change \`docs/feature-parity.json\` or the source, then run it again. \`feature-parity.test.cjs\` fails when this file is out of date, a packed page lacks a file it loads, or a proof is gone.

It shows what each app's source packs or codes. It does not show that a build was released or tried on a real phone or PC. The JavaFX app is retired and left out. iPhone means the App Store edition on its release branch.

## The ${cat.length} listed tools

${table(['App', 'Tools whose page is packed'], [['Web, no connection', count(pack.webOffline) + ' of ' + cat.length], ['Android, direct download', count(pack.android) + ' of ' + cat.length], ['Android, Google Play', count(pack.play) + ' of ' + cat.length], ['iPhone', count(pack.ios) + ' of ' + cat.length], ['Windows', count(pack.windows) + ' of ' + cat.length]])}

A tool that is not packed opens from an app screen or the website instead.

## Priority features

${table(['Feature', 'Web', 'Android', 'iPhone', 'Windows', 'Plan'], rows.map(r => [r.f.name, r.cell.web, r.cell.android, r.cell.ios, r.cell.windows, r.f.plan]))}

## Saving, printing and tests

Every app runs the same packed page, so a row holds for each app that packs it. Written by hand and checked by the tests named beside it. The tests run the pages in a desktop browser at phone and desktop sizes, not on the devices.

${table(['Feature', 'Saves', 'Output', 'Automated tests'], rows.map(r => [r.f.name, r.save, r.out, r.found.map(t => '`' + path.basename(t) + '`').join(', ')]))}

## What is missing

${rows.filter(r => r.f.gaps).map(r => `- **${r.f.name}:** ${r.f.gaps.join(' ')}`).join('\n')}
`;
  return { text, problems, rows };
}
module.exports = { build, packs, OUT };
if (require.main === module) {
  if (process.argv.includes('--ios')) fs.writeFileSync(path.join(root, IOS_LIST), JSON.stringify({ about: 'Files the App Store edition packs, from ' + IOS_SCRIPT + ' on the iPhone release branch.', files: iosList() }, null, 1) + '\n');
  const { text, problems } = build();
  if (process.argv.includes('--check')) { if (!has(OUT) || read(OUT) !== text) problems.push(OUT + ' is out of date. Run node scripts/parity-matrix.cjs'); } else fs.writeFileSync(path.join(root, OUT), text);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('Feature parity matrix is up to date.');
}
