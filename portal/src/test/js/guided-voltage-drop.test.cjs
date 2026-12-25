'use strict';
// Runs the real code in both guided voltage-drop pages (the shared page and the Windows one) against hand-worked answers.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test'), vm = require('node:vm');
const root = path.join(__dirname, '../../../..'), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const { circuitReview } = require('../../main/resources/static/circuit-review-math.js');
const guided = read('portal/src/main/resources/static/guided-calculators.html'), windows = read('windows-client-preview/Pages/guided-worksheets.html');
function grab(source, name) {
  const at = source.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0;
  for (let i = source.indexOf('{', at); ; i++) { if (source[i] === '{') depth++; if (source[i] === '}' && !--depth) return source.slice(at, i + 1); }
}
const attribute = id => new RegExp('id="' + id + '"[^>]*? v="([^"]*)"').exec(guided)[1];
function shared(name, values) {
  const ids = ['c_i', 'c_v', 'c_l', 'c_pct', 'c_amb', 'c_grp', 'c_k', 'd_v', 'd_i', 'd_l', 'd_cm', 'd_pct', 'd_k', 'd_amp', 'fa_v', 'fa_eol', 'fa_stby', 'fa_h', 'fa_alarm', 'fa_min', 'fa_margin', 'fa_nac', 'fa_dev', 'fa_r', 'fa_l'];
  const page = Object.assign(Object.fromEntries(ids.map(id => [id, attribute(id)])), { c_mat: 'Copper', c_ph: '1-phase / DC', c_temp: '75 °C', d_ph: '1-phase / DC', d_mode: 'Voltage drop', fa_class: 'Class B' }, values);
  const code = guided.match(/const CU=\{[^]*?const STD=[^;]*;/)[0] + guided.match(/const FEET=[^;]*;/)[0] + ['block', 'find', 'vdrop', name].map(n => grab(guided, n)).join('\n');
  return vm.runInNewContext(code + `;let answer;const n=id=>Number(page[id]),s=id=>String(page[id]),fmt=(v,d=2)=>Number(v).toFixed(d),out=(id,fn)=>{answer=fn()},document={getElementById:()=>({checked:false})};${name}();answer`, { page });
}
function desktop(name, values) {
  const page = Object.assign({ vI: 40, vV: 120, vL: 30, vD: 3, vK: 12.9, vA: 1, vG: 1, vM: 'Copper', vP: 0, vT: '75 °C', dS: 3, dP: 0, dV: 120, dI: 40, dL: 30, dC: 66360, dD: 3, dK: 12.9 }, values);
  const tables = /CU=(\[\[.*?\]\]),AL=(\[\[.*?\]\]),CM=(new Map\(\[\[.*?\]\]\))/.exec(windows);
  const code = `const CU=${tables[1]},AL=${tables[2]},CM=${tables[3]};` + windows.match(/const FEET=[^;]*;/)[0] + grab(windows, name);
  return vm.runInNewContext(code + `;const v=i=>String(page[i]),n2=x=>Number(x).toFixed(2),D={pos:i=>Number(page[i])},factor=i=>Number(page[i]),$=i=>({selectedIndex:page[i],checked:false}),table=()=>page.vM==='Copper'?CU:AL,find=(m,a)=>m.findIndex(r=>r[1]>=a),lines=(...a)=>a.join('\\n');${name}()`, { page });
}
// 40 A, 120 V, 30 m each way, copper: 2 × 12.9 × 40 × 98.425 ft ÷ circular mils.
const HAND = [[16510, 6.15], [26240, 3.87], [41740, 2.43]];

test('both D3 pages give the hand-worked voltage drop and agree with the circuit sizing engine', () => {
  for (const [cm, volts] of HAND) {
    assert.equal(Number(/VD = ([\d.]+) V/.exec(shared('d3', { d_cm: cm }))[1]).toFixed(2), volts.toFixed(2));
    assert.equal(Number(/\n([\d.]+) V \(|= ([\d.]+) V \(/.exec(desktop('d3', { dC: cm }))[2]).toFixed(2), volts.toFixed(2));
    const engine = circuitReview({ loadA: 40, designMultiplier: 1, voltageV: 120, phases: 1, oneWayLengthM: 30, circularMils: cm, kOhmCircularMilPerFoot: 12.9, terminalColumnAmpacityA: 50, terminalC: 75, insulationC: 90, ambientFactor: 1, groupingFactor: 1, selectedOcpdA: 40, maxVoltageDropPercent: 3 });
    assert.equal(engine.voltageDropV.toFixed(2), volts.toFixed(2));
  }
  // Without the K factor at all: #8 copper is about 2.06 Ω/km at 20 °C, so 60 m of wire at 40 A loses near 5 V cold. 1.88 V was never possible.
  assert.ok(HAND[0][1] > 40 * .06 * 2.06);
});
test('both pages pick #4 copper for 40 A, 120 V, 30 m and 3%', () => {
  assert.match(shared('conductor'), /Use 4 AWG or larger/); assert.match(shared('conductor'), /Voltage drop = 2\.43 V \(2\.03%\)/);
  assert.match(desktop('drop'), /4 AWG or larger/); assert.match(desktop('drop'), /2\.43 V \(2\.03%\)/);
});
test('three-phase uses root three', () => {
  assert.match(shared('d3', { d_ph: '3-phase', d_cm: 16510 }), /VD = 5\.328 V/); assert.match(desktop('d3', { dP: 1, dC: 16510 }), /5\.328 V/);
});
test('solving for length, circular mils and K undoes the voltage drop', () => {
  const length = Number(/length = ([\d.]+) m/.exec(shared('d3', { d_mode: 'Maximum length', d_cm: 16510 }))[1]); assert.ok(Math.abs(length - 17.55) < .01);
  assert.match(shared('d3', { d_mode: 'Voltage drop', d_l: 17.5543535, d_cm: 16510 }), /VD = 3\.600 V/);
  assert.match(shared('d3', { d_mode: 'Required CM' }), /CM = 28215\b/);
  assert.match(shared('d3', { d_mode: 'K factor', d_cm: 28215.223 }), /K = 12\.900/);
  assert.match(desktop('d3', { dS: 0, dC: 16510 }), /= 17\.55 m/); assert.match(desktop('d3', { dS: 1 }), /= 28,216 circular mils/); assert.match(desktop('d3', { dS: 2, dC: 28215.223 }), /= 12\.900/);
});
test('a run no listed size can serve is refused, not answered with the largest size', () => {
  assert.match(shared('conductor', { c_l: 5000 }), /^No size in the starter dataset/); assert.throws(() => desktop('drop', { vL: 5000 }), /No size in the study table/);
});
test('fire alarm wire resistance starts at a real #14 value', () => {
  assert.equal(attribute('fa_r'), '8.3');
  // 24 V, 1 A at the end of 100 m of #14: 2 × 0.1 km × 8.3 × 1 = 1.66 V.
  assert.match(shared('firealarm', { fa_nac: 1, fa_l: 100 }), /loop drop = 1\.660 V/);
});
test('a course answer key agrees: 347 V, 20 A, #10 copper, 3% allows about 64.6 m', () => {
  // Review From Level 2, question 21, uses 4.03 Ω per km. K 12.9 on 10 380 circular mils is 4.08 Ω per km, so the answers sit about 1% apart.
  const values = { d_mode: 'Maximum length', d_v: 347, d_i: 20, d_cm: 10380 }, near = m => assert.ok(Math.abs(m - 64.6) / 64.6 < .015, m + ' m');
  near(Number(/length = ([\d.]+) m/.exec(shared('d3', values))[1])); near(Number(/= ([\d.]+) m/.exec(desktop('d3', { dS: 0, dV: 347, dI: 20, dC: 10380 }))[1]));
});
