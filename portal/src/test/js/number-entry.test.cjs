'use strict';
// parseFloat('1,500') is 1. A transformer entered that way was given a fault current 1500 times too low and passed its breaker rating.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../main/resources/static/'), { parseEntry, readNumber, finite } = require(root + 'calculation-results.js');
const field = (value, label = 'Load current A', extra = {}) => ({ value, id: 'x', labels: [{ textContent: label }], marked: false, setAttribute() { this.marked = true; }, removeAttribute() { this.marked = false; }, ...extra });

test('ordinary and grouped numbers are read in full', () => {
  for (const [typed, value] of [['1500', 1500], ['1,500', 1500], ['1 500', 1500], ['1\u00a0500', 1500], ['12,345,678.5', 12345678.5], [' 0.82 ', 0.82], ['.5', 0.5], ['5.', 5], ['0,82', 0.82], [',5', 0.5], ['1e3', 1000], ['-40', -40], ['\u221240', -40]]) assert.equal(parseEntry(typed), value, typed);
});
test('anything unclear is refused instead of guessed', () => {
  for (const typed of ['', 'abc', '12abc', '40 A', '100k', '5/8', '1,25', '1,5000', '10,00', '1,00,000', '1,234 567', '0,820,000', '1.2.3', '1..2', '--5', 'Infinity', 'NaN', '0x10', '1e999']) assert.equal(parseEntry(typed), null, typed);
});
test('on a French device a comma is the decimal sign', () => {
  assert.equal(parseEntry('1,250', true), 1.25); assert.equal(parseEntry('12,5', true), 12.5); assert.equal(parseEntry('1 250', true), 1250);
});
test('a refused field is named as it is written on the page, and marked', () => {
  const bad = field('40 A'); assert.throws(() => readNumber(bad), /^Error: Load current A: enter one number only/); assert.ok(bad.marked);
  bad.value = '40'; assert.equal(readNumber(bad), 40); assert.ok(!bad.marked);
  assert.throws(() => readNumber(field('')), /Load current A: enter a number/); assert.throws(() => readNumber(field('-5')), /not negative/);
  assert.equal(readNumber(field('-20', 'Ambient °C')), -20);
  assert.throws(() => readNumber(field('x', 'RLA A'), { optional: true, row: 'Compressor 2' }), /Compressor 2 RLA A: /);
});
test('an optional field may be blank but not unreadable', () => {
  assert.equal(readNumber(field(' '), { optional: true }), null); assert.throws(() => readNumber(field('abc'), { optional: true }));
  assert.throws(() => readNumber(field('', 'MCA', { validity: { badInput: true } }), { optional: true })); // a number field hides what was typed
});
test('the field shows the number that was used', () => {
  const f = field('1,500'); assert.equal(readNumber(f), 1500); assert.equal(f.value, '1500');
  const same = field('1.00'); readNumber(same); assert.equal(same.value, '1.00');
});
test('a division by zero is not an answer', () => {
  assert.throws(() => finite('Fault current = Infinity A')); assert.throws(() => finite('NaN V')); assert.equal(finite('72.17 A'), '72.17 A');
});
test('no worksheet page reads a typed value with parseFloat', () => {
  for (const p of ['calculators', 'guided-calculators', 'advanced-calculations']) for (const m of fs.readFileSync(root + p + '.html', 'utf8').matchAll(/parse(?:Float|Int)\(([^)]*)\)/g)) assert.ok(/^(m\[1\]|params\.get|.*tab)/.test(m[1]), p + ': ' + m[0]);
});
test('the shared list of entries reads the same here as in the Android, iPhone and Windows apps', () => {
  const rows = fs.readFileSync(path.join(__dirname, '../resources/number-entry-cases.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#'));
  assert.ok(rows.length > 30);
  const source = fs.readFileSync(path.join(__dirname, '../../../../portal/src/main/resources/static/desktop-pages.js'), 'utf8'), match = /function number\(t\)\{.*\}/.exec(source);
  const windows = new Function('return ' + match[0])(); // Windows pages use a point in every region
  for (const row of rows) {
    const [, typed, point, comma] = /^\[(.*)\]\|(.*)\|(.*)$/.exec(row), text = JSON.parse('"' + typed + '"'), want = v => v === 'refused' ? null : Number(v);
    assert.equal(parseEntry(text), want(point), typed); assert.equal(parseEntry(text, true), want(comma), typed + ' (comma)');
    assert.equal(windows(text), want(point), typed + ' (Windows)');
  }
});
