'use strict';
// The same cases Android (SharedCalculationCasesTest.kt) and iPhone (SharedCalculationCasesSelfTest.swift) run. This covers the web page code, which Windows and the packaged apps also use, and the Windows-only worksheet page.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test'), vm = require('node:vm');
const root = path.join(__dirname, '../../../..'), S = path.join(root, 'portal/src/main/resources/static'), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const { circuitReview } = require(path.join(S, 'circuit-review-math.js')), offline = require(path.join(S, 'offline-calculators.js')), power = require(path.join(S, 'power-design.js'));
const grab = (source, name) => { const at = source.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0; for (let i = source.indexOf('{', at); ; i++) { if (source[i] === '{') depth++; if (source[i] === '}' && !--depth) return source.slice(at, i + 1); } };
const guided = read('portal/src/main/resources/static/guided-calculators.html'), windows = read('windows-client-preview/Pages/guided-worksheets.html'), pull = read('portal/src/main/resources/static/pull-box-calcs.html');
const cases = read('portal/src/test/resources/shared-calculation-cases.txt').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => { const [kind, name, given, want] = l.split(' | ').map(x => x.trim()), parse = t => Object.fromEntries(t.split(/\s+/).map(x => { const [k, v] = x.split('='); return [k, k === 'type' || k === 'entries' ? v : v === 'none' ? null : Number(v)]; })); return { kind, name, q: parse(given), want: want === 'refused' ? null : parse(want) }; });
// These worksheets report rounded amps, so they are held to the decimals they show.
const SHOWN = { correctedAmpacity: .0051, transformerCurrent: .0051, transformerFault: .51 };
const same = (answer, want, label, least = 5e-4) => { for (const [k, v] of Object.entries(want)) { if (v === null) assert.ok(answer[k] === null || Number.isNaN(answer[k]), `${label}: ${k} should not be set, got ${answer[k]}`); else assert.ok(Math.abs(answer[k] - v) <= Math.max(least, 1e-4 * Math.abs(v)), `${label}: ${k} is ${answer[k]}, expected ${v}`); } };
const attempt = run => { try { return run(); } catch { return null; } };
const engine = q => circuitReview({ loadA: q.load, designMultiplier: q.factor, voltageV: q.volts, phases: q.phases, oneWayLengthM: q.metres, circularMils: q.cmil, kOhmCircularMilPerFoot: q.k, terminalColumnAmpacityA: q.base, terminalC: q.terminal, insulationC: q.insulation, ambientFactor: q.ambient, groupingFactor: q.grouping, selectedOcpdA: q.device, maxVoltageDropPercent: q.limit, freeAir: q.free });
const loose = { load: 1, factor: 1, base: 500, terminal: 75, insulation: 90, ambient: 1, grouping: 1, device: 1, limit: 3, free: 0 };

const PULL = { Straight: 'Straight pull', Angle: 'Angle pull', U: 'U pull', Mixed: 'Mixed straight + angle/U', Back: 'Back-wall entry to cover' };
function pullBox(q) {
  const el = () => ({ value: String(q.od), textContent: '', hidden: false }), page = {}, by = id => (page[id] ||= el()), items = q.entries.split(',').map(e => { const [wall, trade] = e.split(':'); return { wall, trade: Number(trade) }; });
  return vm.runInNewContext(`var dimensions;${grab(pull, 'calculate')};calculate();dimensions`, { by, items, mode: () => PULL[q.type], pullReviewReady: () => true, calcText: String, compactDim: String, draw3d() {}, fabRender() {}, document: { getElementById: () => null } });
}
const RUN = {
  voltageDrop: q => { const r = engine({ ...loose, ...q, load: q.amps, device: q.amps }); return { drop: r.voltageDropV, percent: r.voltageDropPercent }; },
  correctedAmpacity: q => ({ amps: offline.calculate('conductor-review', { requiredLoadA: 1, tableAmpacityA: q.base, terminationTemperatureC: q.terminal, insulationTemperatureC: q.insulation, ambientCorrection: q.ambient, groupingCorrection: q.grouping, tableReference: 'TABLE_2' }).adjustedAmpacityA }),
  transformerCurrent: q => ({ amps: offline.calculate('transformer', { kva: q.kva, primaryVoltage: q.volts, secondaryVoltage: q.volts, phases: q.phases }).primaryCurrentA }),
  circuit: q => { const r = engine(q); return { design: r.designCurrentA, ampacity: r.adjustedAmpacityA, drop: r.voltageDropV, percent: r.voltageDropPercent, longest: r.maximumOneWayLengthM, smallest: r.minimumCircularMilsForDrop, wire: +r.ampacityArithmeticFits, vd: +r.voltageDropArithmeticFits, breaker: +r.protectionScreenFits }; },
  pullBox,
  flatBar: q => ({ amps: power.busbar(q.width, q.thickness, q.density === 1000 ? 'copper' : 'aluminum').ampacity })
};
RUN.transformerFault = q => q.upstream ? undefined : (() => { const text = vm.runInNewContext(guided.match(/const STD=\[[^;]*;/)[0] + ['block', 'nextUp', 'notAbove', 'xfmr'].map(n => grab(guided, n)).join('\n') + `;let answer;const n=id=>Number(page[id]),s=id=>String(page[id]),fmt=(v,d=2)=>Number(v).toFixed(d),out=(id,fn)=>{answer=fn()},document={getElementById:()=>({hidden:true})};xfmr();answer.data.secondaryFaultCurrentA`, { page: { x_kva: q.kva, x_pv: 600, x_sv: q.volts, x_ph: q.phases + '-phase', x_bank: 'Single', x_pf: 1.25, x_sf: 1.25, x_cf: 1.25, x_z: q.z } }); return { amps: Number(String(text).replace(/,/g, '')) }; })();

test('every shared case gives the shared answer on the web engines', () => {
  let ran = 0; for (const c of cases) {
    const label = c.kind + ', ' + c.name; if (c.kind === 'transformerFault' && c.q.upstream) continue; // the web worksheet has no upstream entry
    if (!c.want) { const r = attempt(() => RUN[c.kind](c.q)); assert.ok(r === null || Object.values(r).every(v => v === null), label + ' should be refused'); } else same(RUN[c.kind](c.q), c.want, label, SHOWN[c.kind]); ran++;
  }
  assert.equal(ran, cases.length - 1); assert.ok(cases.length >= 30);
});
test('both D3 pages, web and Windows, give the shared voltage drops', () => {
  const tables = /CU=(\[\[.*?\]\]),AL=(\[\[.*?\]\]),CM=(new Map\(\[\[.*?\]\]\))/.exec(windows);
  for (const c of cases.filter(c => c.kind === 'voltageDrop' && c.want)) {
    const q = c.q, web = vm.runInNewContext(guided.match(/const FEET=[^;]*;/)[0] + ['block', 'vdrop', 'd3'].map(n => grab(guided, n)).join('\n') + ';let answer;const n=id=>Number(page[id]),s=id=>String(page[id]),fmt=(v,d=2)=>Number(v).toFixed(d),out=(id,fn)=>{answer=fn()},document={getElementById:()=>({checked:false})};d3();answer', { page: { d_ph: q.phases + '-phase', d_mode: 'Voltage drop', d_v: q.volts, d_i: q.amps, d_l: q.metres, d_cm: q.cmil, d_k: q.k, d_pct: 3 } });
    const desk = vm.runInNewContext(`const CU=${tables[1]},AL=${tables[2]},CM=${tables[3]};` + windows.match(/const FEET=[^;]*;/)[0] + grab(windows, 'd3') + ";const v=i=>String(page[i]),n2=x=>x.toFixed(2),D={pos:i=>Number(page[i])},$=i=>({selectedIndex:page[i],checked:false}),lines=(...a)=>a.join('\\n');d3()", { page: { dS: 3, dP: q.phases === 3 ? 1 : 0, dV: q.volts, dI: q.amps, dL: q.metres, dC: q.cmil, dK: q.k, dD: 3 } });
    for (const [where, text] of [['web', web], ['Windows', desk]]) assert.equal(/= ([\d.]+) V \(/.exec(text)[1], c.want.drop.toFixed(3), where + ', ' + c.name);
  }
});
test('the metre and foot mix-up cannot come back', () => {
  // K is per foot. Used with metres it gives 1.875 V; the right answer is 6.152 V. No. 8 copper then fails 3% and No. 4 is needed.
  const wrong = 2 * 12.9 * 40 * 30 / 16510; assert.equal(wrong.toFixed(3), '1.875');
  for (const f of ['guided-calculators.html', 'circuit-review-math.js', 'one-line-engine.js', 'home-circuits.js']) assert.match(read('portal/src/main/resources/static/' + f), /3\.280839895|\.3048|\bFT\b/, f);
  const r = engine({ ...loose, load: 40, device: 40, base: 50, volts: 120, phases: 1, metres: 30, cmil: 16510, k: 12.9 }); assert.equal(r.voltageDropV.toFixed(3), '6.152'); assert.equal(r.voltageDropArithmeticFits, false);
});
