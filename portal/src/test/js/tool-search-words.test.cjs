'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const tools = JSON.parse(fs.readFileSync(path.join(root, 'portal/src/main/resources/static/tool-directory.json'), 'utf8'));
// Same rule as the web, iPhone, Android and JavaFX finders: every typed word must appear somewhere in the entry.
const find = typed => tools.filter(t => typed.toLowerCase().split(/\s+/).every(w => `${t.name} ${t.description} ${t.keywords}`.toLowerCase().includes(w))).map(t => t.id);

test('words an electrician would type find the right tool', () => {
  const expected = {
    'wire size': 'calc-voltage', 'cable size': 'calc-voltage', 'wire gauge': 'calc-voltage', 'conductor derating': 'calc-voltage', 'temperature correction': 'calc-voltage', 'voltage drop': 'calc-voltage',
    'pipe bending': 'conduit-marks', 'bend emt': 'conduit-marks', 'rolling offset': 'conduit-marks', 'conduit size': 'calc-conduit-fill', 'pipe fill': 'calc-conduit-fill',
    'octagon box': 'calc-box-fill', '1900 box': 'calc-box-fill', 'pull box size': 'pull-box', 'strap spacing': 'calc-supports', 'receptacle spacing': 'receptacle-installation', 'receptical': 'receptacle-selector', 'hospital grade': 'receptacle-selector', 'isolated ground': 'receptacle-selector', 'twist lock': 'receptacle-selector', '14-50r': 'receptacle-selector',
    'motor breaker size': 'calc-motors', 'full load amps': 'calc-motors', 'softstarter': 'calc-drives', 'soft starter': 'calc-drives', 'vfd': 'calc-drives', 'transformer size': 'calc-transformer',
    'ground rod': 'calc-grounding', 'electrode': 'calc-grounding', 'house load': 'calc-service', 'schools': 'calc-service', 'residential': 'calc-service',
    'trench depth': 'burial-depth', 'marrette': 'wire-connector-selector', 'ev charger': 'calc-existing-service-capacity', 'megger': 'commission', 'ct ratio': 'relay', 'backup': 'projects',
    'ladder diagram': 'motor-control', 'fault current': 'calc-transformer', 'hoist': 'conductor-weight', 'line sag': 'sag-tension', 'guy wire': 'pole-guy-loading',
    'harmonics': 'power-quality', 'thd': 'power-quality', 'hot neutral': 'power-quality', 'high amps': 'power-quality', 'low voltage': 'power-quality', 'loose connection': 'power-quality', 'k factor': 'power-quality',
    'stress cone': 'cable-terminations', 'cable gland': 'cable-terminations', 'non-ferrous plate': 'cable-terminations', 'copper shield': 'cable-terminations', 'teck connector': 'cable-terminations', 'cold shrink': 'cable-terminations',
    'convert units': 'unit-conversions', 'kcmil to mm2': 'unit-conversions', 'feet to metres': 'unit-conversions', 'hp to kw': 'unit-conversions', 'kva to amps': 'unit-conversions'
  };
  for (const [typed, id] of Object.entries(expected)) assert.ok(find(typed).includes(id), `"${typed}" should find ${id}, found: ${find(typed).join(', ') || 'nothing'}`);
});
test('extra words do not make unrelated tools appear', () => {
  assert.ok(find('one line').includes('one-line') && !find('one line').includes('projects'));
  assert.deepEqual(find('not-a-tool'), []);
  for (const t of tools) assert.ok(!/legacy|shortcut|previous/i.test(t.keywords), t.id);
});
test('every app reads the shared search words', () => {
  const read = p => fs.readFileSync(path.join(root, p), 'utf8');
  assert.match(read('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileToolFinder.kt'), /it\.search\+" "\+item\.getString\("keywords"\)/);
  for (const p of ['Workbench.WindowsPreview.csproj', 'SmokeTests/PreviewPolicy.Tests.csproj']) assert.match(read('windows-client-preview/' + p), /EmbeddedResource Include="[^"]*tool-directory\.json" LogicalName="tool-directory\.json"/);
});
