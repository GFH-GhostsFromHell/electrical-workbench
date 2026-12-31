'use strict';
// A job is right when it works, so the checker is tested against what the wiring does, not against one drawing.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = path.join(__dirname, '../../main/resources/static'), root = path.resolve(__dirname, '../../../..'), W = require(path.join(S, 'lighting-wiring.js'));
const job = id => W.TASKS.find(t => t.id === id), texts = (k, w) => W.check(k, w).map(x => x.text).join('\n'), swap = (w, a, b) => w.map(x => x.map(t => t === a ? b : t === b ? a : t));
/** Plays every switch from every state and compares the lights with what the job asks. */
function works(k, w) {
  for (let m = 0; m < 2 ** k.relays; m++) for (let s = 1; s <= k.switches; s++) for (const on of [true, false]) {
    const p = W.pulse(k, w, { s, on }); if (!p.live || p.short) return false; const end = W.press(k, w, { on: Array.from({ length: k.relays }, (_, i) => !!(m >> i & 1)) }, s, on);
    if (end.on.some(x => x !== on)) return false; }
  for (let m = 0; m < 2 ** k.relays; m++) { const on = Array.from({ length: k.relays }, (_, i) => !!(m >> i & 1)), l = W.lamps(k, w, { on }); if (l.short || l.lit.some((x, i) => x !== on[k.lights[i] - 1])) return false; }
  return true;
}
test('the shown answer to every job works, and it has no wire to spare', () => { for (const k of W.TASKS) { const a = W.answer(k); assert.deepEqual(W.check(k, a), [], k.id); assert.ok(works(k, a), k.id); a.forEach((x, i) => { const less = a.filter((_, j) => j !== i); assert.ok(W.check(k, less).length, `${k.id} without ${x}`); assert.ok(!works(k, less), `${k.id} plays without ${x}`); }); } });
test('hints alone finish every job, from nothing', () => { for (const k of W.TASKS) { const w = []; let h; while ((h = W.hint(k, w))) w.push(h); assert.deepEqual(W.check(k, w), [], k.id); assert.equal(w.length, W.answer(k).length); } });
test('whatever is changed, a pass from the checker always means the job works', () => {
  let seed = 11, passed = 0; const pick = n => (seed = seed * 48271 % 2147483647) % n;
  for (const k of W.TASKS) { const T = W.terminals(k); for (let i = 0; i < 1500; i++) { let w = W.answer(k).map(x => [...x]); for (let j = pick(3); j >= 0; j--) { const how = pick(4); if (how === 0) w.splice(pick(w.length), 1); else if (how === 1) { const a = T[pick(T.length)], b = T[pick(T.length)]; if (a !== b) w.push([a, b]); } else if (how === 2) w = swap(w, T[pick(T.length)], T[pick(T.length)]); else { const x = w[pick(w.length)]; if (x) x[pick(2)] = T[pick(T.length)]; } } w = w.filter(x => x[0] !== x[1]);
    const said = W.check(k, w); if (!said.length) { passed++; assert.ok(works(k, w), k.id + ' ' + JSON.stringify(w)); } else if (works(k, w)) assert.ok(said.every(x => x.danger || /all the time/.test(x.text)), k.id + ' works but: ' + said[0].text + ' ' + JSON.stringify(w)); } }
  assert.ok(passed > 200, passed + ' changed jobs still right');
});
test('two 2-wire switches with no red between the relays each work only their own relay', () => {
  const k = job('d4'), w = W.answer(k).filter(x => !(x.includes('K1.R') && x.includes('K2.R'))).map(x => x.includes('S2.R') ? ['S2.R', 'K2.R'] : x), s = W.press(k, w, W.start(k), 1, true);
  assert.deepEqual(s.on, [true, false]); assert.match(texts(k, w), /Switch 1 does not work relay 2/); assert.match(texts(k, w), /Switch 2 does not work relay 1/); assert.deepEqual(W.check(k, [...w, ['K1.R', 'K2.R']]), []);
});
test('either side of the transformer may feed the switch, and either line may feed H1', () => { for (const k of W.TASKS) for (const [a, b] of [['X1', 'X2'], ['H1', 'H2'], ['K1.A', 'K1.B']]) assert.deepEqual(W.check(k, swap(W.answer(k), a, b)), [], k.id + ' ' + a); });
test('swapped control wires run backwards; swapping both ends of a 2-wire pair puts it right', () => {
  const d = job('d1'), a = W.answer(d); assert.match(texts(d, swap(a, 'S1.R', 'S1.W')), /backwards/); assert.match(texts(d, swap(a, 'K1.R', 'K1.BU')), /backwards/); assert.deepEqual(W.check(d, swap(swap(a, 'S1.R', 'S1.W'), 'K1.R', 'K1.BU')), []);
  const g = job('g1'), b = W.answer(g); assert.match(texts(g, swap(b, 'S1.R', 'S1.BK')), /backwards/); assert.deepEqual(W.press(g, swap(b, 'S1.R', 'S1.BK'), { on: [true] }, 1, true).on, [false]);
});
test('dangerous wiring is called dangerous, and first', () => {
  const k = job('g2'), a = W.answer(k), danger = (extra, re) => { const f = W.check(k, [...a, extra]); assert.ok(f[0].danger, extra.join()); assert.match(f[0].text, re); };
  danger(['L1', 'N'], /short circuit/); danger(['X1', 'X2'], /shorts the transformer/); danger(['L1', 'S1.W'], /120 V on the control wires/); danger(['E1.A', 'E1.B'], /no light between/); danger(['S1.R', 'X2'], /no relay between/);
  const n = W.answer(job('d1')).map(x => x.join() === 'L1,K1.A' ? ['N', 'K1.A'] : x.join() === 'N,E1.B' ? ['L1', 'E1.B'] : x), f = W.check(job('d1'), n); assert.ok(works(job('d1'), n)); assert.ok(f[0].danger); assert.match(f[0].text, /break the hot wire/);
});
test('plain faults name the wire that is missing', () => {
  const k = job('g3'), a = W.answer(k), no = (x, y) => texts(k, a.filter(w => w.join() !== x + ',' + y)); assert.match(no('L1', 'H1'), /transformer has no 120 V/); assert.match(no('X1', 'S1.W'), /no 24 V feed/); assert.match(no('K1.BU', 'K2.BU'), /Relay 2 has no way back/); assert.match(no('K1.BK', 'K2.BK'), /turn relay 2 OFF/); assert.match(no('E1.B', 'E2.B'), /Light 2 has no neutral/); assert.match(no('K1.A', 'K2.A'), /Relay 2 has no 120 V feed/);
  assert.match(texts(k, a.map(w => w.join() === 'L1,K1.A' ? ['L1', 'E1.A'] : w)), /Light 1 is on all the time/);
});
test('the last switch used wins, and an empty job never throws', () => { const k = job('g4'), a = W.answer(k); let s = W.press(k, a, W.start(k), 1, true); s = W.press(k, a, s, 2, false); assert.deepEqual(s.on, [false, false]); for (const t of W.TASKS) { assert.ok(W.check(t, []).length); W.press(t, [], W.start(t), 1, true); W.lamps(t, [], W.start(t)); } });
test('two wires that are not joined never run along the same line', () => {
  let seed = 5; const pick = n => (seed = seed * 48271 % 2147483647) % n;
  const runs = d => { const out = []; let x, y; for (const [, c, a, b] of d.matchAll(/([MHV])([\d.]+)(?:,([\d.]+))?/g)) { if (c === 'M') { x = +a; y = +b; } else if (c === 'H') { out.push(['h', y, Math.min(x, +a), Math.max(x, +a)]); x = +a; } else { out.push(['v', x, Math.min(y, +a), Math.max(y, +a)]); y = +a; } } return out; };
  for (const k of W.TASKS) for (let i = 0; i < 40; i++) {
    const w = W.answer(k).map(x => [...x]), T = W.terminals(k); for (let j = 0; i && j < 3; j++) { const a = T[pick(T.length)], b = T[pick(T.length)]; if (a !== b) w.push([a, b]); }
    const drawn = [...W.draw(k, w, W.start(k), null).matchAll(/<path d="(M[^"]+V[^"]+)" class="(?:w-|line"\/>)/g)].map(m => m[1]).filter(d => /^M[\d.]+,[\d.]+H[\d.]+V[\d.]+H[\d.]+(V[\d.]+H[\d.]+)?$/.test(d)).slice(-w.length); assert.equal(drawn.length, w.length, k.id);
    const net = {}; const find = x => { while (net[x] && net[x] !== x) x = net[x]; return x; }; for (const [a, b] of w) net[find(a)] = find(b);
    const list = drawn.map((d, n) => ({ of: find(w[n][0]), runs: runs(d), w: w[n] }));
    list.forEach((p, n) => list.slice(n + 1).forEach(q => { if (p.of === q.of) return; for (const a of p.runs) for (const b of q.runs) if (a[0] === b[0] && Math.abs(a[1] - b[1]) < 3) assert.ok(Math.min(a[3], b[3]) - Math.max(a[2], b[2]) < 1, `${k.id}: ${p.w} runs along ${q.w}`); })); }
});
test('every terminal has a place on the drawing, and every app packs the page', () => {
  for (const k of W.TASKS) assert.deepEqual(Object.keys(W.layout(k).P).sort(), W.terminals(k).sort(), k.id);
  for (const f of ['android-client/app/build.gradle.kts', 'windows-client-preview/Workbench.WindowsPreview.csproj', 'windows-client-preview/PreviewPolicy.cs', 'portal/src/main/resources/static/field-tools-sw.js', 'portal/src/main/resources/static/lighting-control.html']) assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /lighting-wiring\.js/, f);
});
