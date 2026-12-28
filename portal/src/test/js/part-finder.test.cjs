'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../../..'), S = 'portal/src/main/resources/static/', read = f => fs.readFileSync(path.join(root, f), 'utf8'), P = require(path.join(root, S, 'part-finder-engine.js'));
const of = text => P.identify({ text }), fact = (r, k) => r.facts.find(f => f[0] === k)?.[1];

test('barcode numbers are checked by their last digit', () => {
  // Worked by hand: 036000291452 -> 3*(0+6+0+2+1+5) + (3+0+0+9+4) = 58, so the last digit is 2.
  assert.ok(P.isGtin('036000291452')); assert.ok(!P.isGtin('036000291453')); assert.ok(!P.isGtin('000000000000')); assert.ok(!P.isGtin('12345'));
  assert.equal(P.readCode({ text: '0036000291452', format: 'EAN13' }).gtin, '036000291452'); assert.equal(P.readCode({ text: '036000291453', format: 'UPCA' }).bad, true); assert.equal(P.readCode({ text: 'HBL5266', format: 'Code128' }).part, 'HBL5266');
});
test('carton and reel codes give the maker number and length, and mark private fields', () => {
  const c = P.readCode({ text: '(01)00036000291452(240)AC90-122(3110)000150(10)LOT77(21)SER9', format: 'GS1-128' }); assert.equal(c.gtin, '00036000291452'); assert.equal(c.part, 'AC90-122'); assert.deepEqual(c.facts.find(f => f[0] === 'Length'), ['Length', '150 m']); assert.equal(c.facts.find(f => f[0] === 'Serial number')[2], true);
  const raw = P.readCode({ text: ']C101000360002914523103001500' }); assert.equal(raw.gtin, '00036000291452'); assert.equal(raw.facts[0][1], '1.5 kg'); assert.equal(P.gs1('0112'), null);
  assert.equal(P.readCode({ text: 'https://user:pw@example.com/' }).url, null); assert.equal(P.readCode({ text: 'javascript:alert(1)' }).url, null);
});
test('a cable legend gives the type, size, conductors, metal and marks that are printed', () => {
  const a = of('NORTHERN CABLES 12/2 AWG CU AC90 600V FT4 -40C CSA'); assert.equal(a.kind, 'cable'); assert.equal(a.title, '12/2 AC90 copper'); assert.equal(fact(a, 'Voltage'), '600 V'); assert.equal(fact(a, 'Cold rating'), '-40 \u00b0C'); assert.equal(a.maker, 'Northern Cables');
  assert.equal(of('TECK90 3C #6 AWG CU 1000V HL').title, '6/3 TECK90 copper'); assert.equal(of('ACWU90 3C 250 KCMIL ACM 1000V').title, '250 kcmil/3 ACWU90 aluminum'); const f = of('RW90 XLPE 3/0 AWG AL'); assert.equal(fact(f, 'Wire size'), '3/0 AWG'); assert.equal(fact(f, 'Conductors'), undefined); assert.deepEqual(f.missing, ['voltage']);
  const none = of('NMD90'); assert.equal(fact(none, 'Wire size'), undefined); assert.equal(fact(none, 'Voltage'), undefined); assert.deepEqual(none.missing, ['wire size', 'voltage']);
});
test('a label gives the part number, and leaves serial, order and customer lines out', () => {
  const b = of('EATON CIRCUIT BREAKER\nCAT. NO. BR230\n120/240V 30A 2 POLE 10KA\nSERIAL NO: X99123\nSHIP TO: Bob 44B7 Main'); assert.equal(b.kind, 'breaker'); assert.equal(b.parts[0].value, 'BR230'); assert.ok(!JSON.stringify(b.parts).match(/X99123|44B7/)); assert.equal(fact(b, 'Interrupting rating'), '10 kA');
  const q = P.question({ maker: b.maker, part: 'BR230', title: b.title, facts: [...b.facts, ['Serial number', 'X99123', true]] }); assert.match(q, /BR230/); assert.doesNotMatch(q, /X99123|Bob/); assert.equal(P.question({}), '');
  assert.equal(of('IBERVILLE OCTAGON BOX 54151-K').maker, 'Iberville (ABB)'); assert.equal(of('EMT SET SCREW CONNECTOR TC111').kind, 'fitting'); assert.equal(of('').known, false); assert.equal(of('hello there').title, '');
});
test('threads come from the standard sizes, and tap drill is diameter less one thread', () => {
  const s = P.measured({ type: 'machine', units: 'in', d: '.137', pitch: '32', length: '1' }); assert.equal(s.title, '#6-32 x 1 Machine screw');
  // 1/4-20: 0.250 - 1/20 = 0.200 in. M8 x 1.25: 8 - 1.25 = 6.75 mm.
  assert.match(fact(P.measured({ type: 'bolt', units: 'in', d: '1/4', pitch: '20' }), 'Drill for tapping'), /0\.2 in/); assert.match(fact(P.measured({ type: 'bolt', units: 'mm', d: '7.85', pitch: '1.25' }), 'Drill for tapping'), /6\.8 mm/);
  assert.match(P.measured({ type: 'bolt', units: 'in', d: '3/8', pitch: '20' }).notes[0], /not a standard pair/); assert.equal(fact(P.measured({ type: 'bolt', units: 'in', d: '1/2' }), 'Threads to look for'), '13 per inch coarse, 20 fine');
  for (const x of P.INCH) assert.equal(P.measured({ type: 'machine', units: 'in', d: String(x.d), pitch: String(x.unc) }).title.split(' ')[0], x.name + '-' + x.unc); for (const x of P.METRIC) assert.equal(P.measured({ type: 'bolt', units: 'mm', d: String(x.d), pitch: String(x.p) }).title.split(' ')[0], x.name + 'x' + x.p);
});
test('washers, nuts, gauges and head marks', () => {
  assert.equal(fact(P.measured({ type: 'washer', units: 'in', d: '7/16' }), 'Fits bolts up to'), '3/8 in'); assert.equal(fact(P.measured({ type: 'washer', units: 'mm', d: '8.4' }), 'Fits bolts up to'), 'M8'); assert.throws(() => P.measured({ type: 'washer', units: 'in', d: '1/2', od: '3/8' }), /outside/);
  assert.equal(fact(P.measured({ type: 'nut', units: 'in', d: '9/16' }), 'Likely bolt size'), '3/8 in'); assert.equal(fact(P.measured({ type: 'nut', units: 'mm', d: '13' }), 'Likely bolt size'), 'M8'); assert.equal(P.measured({ type: 'wood', units: 'in', d: '.164', length: '2' }).title, '#8 x 2 Wood screw');
  assert.equal(fact(P.measured({ type: 'bolt', units: 'in', d: '3/8', pitch: '16', mark: '3' }), 'Head marks'), 'SAE Grade 5'); assert.equal(fact(P.measured({ type: 'bolt', units: 'in', d: '3/8', pitch: '16', mark: '6' }), 'Head marks'), 'SAE Grade 8');
  for (const d of ['', '0', 'abc', '9']) assert.throws(() => P.measured({ type: 'bolt', units: 'in', d })); assert.equal(P.inches('1-1/4"'), 1.25); assert.equal(P.inches('3/0'), null);
});
test('hardware boxes are read', () => {
  const b = of('1/4-20 x 1 HEX CAP SCREW GR 5 ZINC QTY 100'); assert.equal(b.kind, 'fastener'); assert.match(b.title, /^1\/4-20 x 1/); assert.equal(fact(b, 'Grade on label'), 'SAE Grade 5'); assert.equal(fact(b, 'Count'), '100'); assert.match(of('#8 x 1-1/4 ROBERTSON WOOD SCREW').title, /^#8 x 1-1\/4 Wood screw/); assert.match(of('3/8 FLAT WASHER ZINC').title, /Flat washer/); assert.match(of('M10 x 50 BOLT 10.9').title, /^M10 x 50/);
});
test('searches carry only the part, and go to the search site', () => {
  const l = P.links({ maker: 'Iberville (ABB)', part: '54151-K', title: 'Box', gtin: '036000291452' }); assert.deepEqual(l.map(x => x.id), ['maker', 'manual', 'web', 'code']); for (const x of l) assert.equal(new URL(x.href).host, 'www.google.com'); assert.match(decodeURIComponent(l[0].href), /"54151-K" site:abb\.com/); assert.deepEqual(P.links({}), []);
});
test('the page ships in every app and its decoder is inside the package', () => {
  for (const f of ['part-finder.html', 'part-finder.js', 'part-finder-engine.js', 'barcode-reader-core.js']) { assert.ok(read('android-client/app/build.gradle.kts').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/PreviewPolicy.cs').includes(`"${f}"`), f); assert.ok(read('windows-client-preview/Workbench.WindowsPreview.csproj').includes('/' + f + ';'), f); assert.ok(read(S + 'field-tools-sw.js').includes(`'/${f}'`), f); }
  assert.match(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt'), /"\/part-finder\.html"/); assert.match(read('ios-client/ElectricalWorkbench/WorkbenchTools.swift'), /path: "\/part-finder\.html"/); assert.match(read(S + 'barcode-reader-core.js'), /EWBCodeData="AGFzbQ/); assert.match(read(S + 'barcode-reader-core.js').slice(0, 2000), /MIT License/);
});
