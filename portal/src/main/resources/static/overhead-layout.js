const math = window.OverheadLayoutMath;
function onCalculate(id, calculate) {
  const form = document.getElementById(id);
  const output = document.getElementById(id + '-result');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      output.textContent = calculate(name => Number(data.get(name)), data);
    } catch (error) {
      output.textContent = error.message;
    }
  });
}
onCalculate('mast', (n, data) => ({
  required: 'Guying is required under the entered Rule 6-118 conditions.',
  unknown: 'Enter weather-loaded tension to evaluate the remaining trigger.',
  'below-triggers': 'Entered conditions do not exceed the Rule 6-118 guying triggers.'
})[math.mastGuying(n('span'), n('clamp'), data.get('tension') === '' ? null : n('tension'))]);
const plan = document.getElementById('pole-plan');
document.getElementById('layout').addEventListener('input', () => {
  plan.setAttribute('hidden', '');
  document.getElementById('layout-result').textContent = '';
});
function drawPlan(poles) {
  const xs = poles.map(pole => pole[0]), ys = poles.map(pole => pole[1]);
  const left = Math.min(...xs), bottom = Math.min(...ys);
  const scale = Math.min(400 / (Math.max(...xs) - left), 140 / (Math.max(...ys) - bottom));
  const points = poles.map(([x, y]) => [35 + (x - left) * scale, 175 - (y - bottom) * scale]);
  document.getElementById('pole-route').setAttribute('points', points.map(point => point.join(',')).join(' '));
  points.forEach(([x, y], index) => {
    const label = document.getElementById('pole-' + 'abc'[index]);
    label.setAttribute('x', x);
    label.setAttribute('y', y - 9);
  });
  plan.removeAttribute('hidden');
}

onCalculate('layout', n => {
  const a = [n('ax'), n('ay')], b = [n('bx'), n('by')], c = [n('cx'), n('cy')];
  const guy = math.guyGeometry(n('rise'), n('lead'));
  const spacing = math.span([0, 0], [n('phaseX'), n('phaseY')]);
  const angle = math.lineAngle(a, b, c);
  drawPlan([a, b, c]);
  return [
    'Horizontal spans: ' + math.span(a, b).toFixed(2) + ' m / ' + math.span(b, c).toFixed(2) + ' m',
    'Line deflection: ' + angle.toFixed(1) + '°',
    'Straight-line guy length: ' + guy.lengthM.toFixed(2) + ' m',
    'Guy angle from horizontal: ' + guy.elevationDeg.toFixed(1) + '°',
    'Phase spacing: ' + spacing.toFixed(2) + ' m'
  ].join('\n');
});
