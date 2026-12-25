'use strict';
// Every page people open follows the chosen theme and the shared finish, and the finish stays out of print and the Windows layout.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../../main/resources/static'), read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('worksheets that used to keep their own colours load the shared theme', () => {
  for (const page of ['box-fill', 'conduit-fill', 'existing-service-capacity', 'receptacle-planner', 'panel-load-balancing', 'overhead-layout', 'service-mast-planner', 'termination-torque', 'support']) {
    const html = read(page + '.html');
    assert.ok(html.includes('/workbench-theme.js') && html.includes('/workbench-themes.css'), page);
  }
});
test('the finish applies on screen only and leaves the Windows page layout alone', () => {
  const css = read('workbench-themes.css'), layer = css.slice(css.indexOf('@media screen{@layer ewb-finish{'), css.lastIndexOf('@media print{.ewb-bar'));
  assert.ok(layer.length > 1000);
  for (const line of layer.split('\n').filter(l => /^\s*html\[/.test(l))) assert.ok(line.includes(':not([data-app])'), line.slice(0, 90));
});
test('conduit fill does not overwrite a "follow device" choice', () => {
  assert.ok(read('conduit-fill.html').includes('if(!window.EWBTheme)try{localStorage.setItem'));
});
test('Ask ChatGPT looks up its message box instead of the browser prompt() function', () => {
  const html = read('chatgpt.html');
  assert.ok(html.indexOf("const prompt=document.getElementById('prompt')") > 0 && html.indexOf("const prompt=") < html.indexOf('prompt.addEventListener'));
});
test('paper colours outrank every theme on calculation pictures', () => {
  // One class more than "[data-ewb-theme=contrast] .ewb-visual", whether or not the picture is marked dark at that moment.
  assert.ok(read('worksheet-visuals.js').includes('@media print{.ewb-visual.ewb-visual.ewb-visual{--v-ink:#14283e'));
});
