(function () {
  function positive(value) { return Number.isFinite(value) && value > 0; }

  function busbar(width, thickness, material) {
    if (![width, thickness].every(positive) || !['copper', 'aluminum'].includes(material)) {
      throw new Error('Enter valid bar dimensions and material.');
    }
    const area = width * thickness;
    if (!positive(area)) throw new Error('Bar area is outside the supported range.');
    const ampacity = thickness <= 6.35 ? Math.min(1200, area / 645 * (material === 'copper' ? 1000 : 700)) : null;
    return {area, ampacity};
  }

  function standby(runKw, runKva, startKva, voltage, generatorKw, generatorKva, atsA, normalA) {
    if (![runKw, runKva, startKva, voltage, generatorKw, generatorKva, atsA, normalA].every(positive)
        || runKva < runKw || startKva < runKva) throw new Error('Check ratings. Starting scenario kVA must include concurrent loads and be at least running kVA.');
    const loadA = runKva * 1000 / voltage;
    return {loadA, startKva, runningFits: runKw <= generatorKw && runKva <= generatorKva, atsFits: atsA >= Math.max(loadA, normalA)};
  }

  function voltagePath(segments) {
    if (!segments.length || segments.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Enter every segment drop as a non-negative percentage.');
    const total = segments.reduce((sum, value) => sum + value, 0);
    return {total, segmentFits: segments.every(value => value <= 3), pathFits: total <= 5 + 1e-9};
  }

  if (typeof module !== 'undefined') {
    module.exports = {busbar, standby, voltagePath};
    return;
  }

  function bind(id, calculate) {
    const form = document.getElementById(id);
    const output = document.getElementById(id + '-out');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(form);
      try { output.textContent = calculate(data, key => Number(data.get(key))); }
      catch (error) { output.textContent = error.message; }
    });
    form.addEventListener('input', () => { output.textContent = ''; });
  }

  bind('busbar', (data, n) => {
    const width = n('width'), thickness = n('thickness');
    const result = busbar(width, thickness, data.get('material'));
    const scale = 140 / Math.max(width, thickness);
    const w = width * scale, h = thickness * scale;
    const face = document.querySelector('#bar-face');
    face.setAttribute('width', w);
    face.setAttribute('height', h);
    for (const side of document.querySelectorAll('.bar-depth')) side.toggleAttribute('hidden', data.get('view') !== '3d');
    document.querySelector('#bar-top').setAttribute('points', `30,65 ${30+w},65 ${60+w},45 60,45`);
    document.querySelector('#bar-side').setAttribute('points', `${30+w},65 ${60+w},45 ${60+w},${45+h} ${30+w},${65+h}`);
    return 'Area: ' + result.area.toFixed(2) + ' mm². ' + (result.ampacity === null
      ? 'Thickness is outside the flat-bar density provision. Verify the applicable rating.'
      : 'Rule 4-036 screening ceiling: ' + result.ampacity.toFixed(1) + ' A.');
  });

  bind('standby', (_, n) => {
    const result = standby(n('kw'), n('kva'), n('starting'), n('voltage'), n('ratedKw'), n('ratedKva'), n('ats'), n('normal'));
    return `Running current: ${result.loadA.toFixed(1)} A. Generator running screen: ${result.runningFits ? 'within entered ratings' : 'exceeds entered ratings'}. ATS current screen: ${result.atsFits ? 'within entered rating' : 'exceeds entered rating'}. Verify motor-start capability for the ${result.startKva} kVA startup scenario against the model data.`;
  });

  bind('voltage-path', (data) => {
    const parts = data.get('segments').split(',');
    const result = voltagePath(parts.map(part => part.trim() ? Number(part) : NaN));
    return `Total drop: ${result.total.toFixed(2)}%. Individual segments: ${result.segmentFits ? 'within 3%' : 'exceeds 3%'}. Full path: ${result.pathFits ? 'within 5%' : 'exceeds 5%'}.`;
  });
})();
