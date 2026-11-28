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

  function voltageDropCurrent(amps, basis) {
    if (!positive(amps) || !['connected', 'demand', 'ocpd'].includes(basis)) {
      throw new Error('Enter a positive current or OCPD rating and a valid basis.');
    }
    return basis === 'ocpd' ? amps * 0.8 : amps;
  }

  function dwellingLengthCheck(lengthM, tableLimitM) {
    if (![lengthM, tableLimitM].every(positive)) throw new Error('Enter positive lengths.');
    return {fits: lengthM <= tableLimitM, marginM: tableLimitM - lengthM};
  }

  function segmentDrop(voltage, phases, lengthM, amps, resistanceOhmsPerKm, reactance = 0, powerFactor = 1) {
    if (![voltage, lengthM, amps, resistanceOhmsPerKm].every(positive) || ![1, 3].includes(phases)) {
      throw new Error('Enter positive voltage, length, current and conductor resistance.');
    }
    if (!Number.isFinite(reactance) || reactance < 0 || !positive(powerFactor) || powerFactor > 1) {
      throw new Error('Enter non-negative reactance and a power factor greater than zero and at most one.');
    }
    const impedanceTerm = resistanceOhmsPerKm * powerFactor + reactance * Math.sqrt(1 - powerFactor ** 2);
    const factor = phases === 1 ? 2 : Math.sqrt(3);
    const percent = factor * lengthM / 1000 * amps * impedanceTerm / voltage * 100;
    if (!Number.isFinite(percent)) throw new Error('Voltage drop is outside the supported range.');
    return percent;
  }

  function voltagePath(segments) {
    if (!segments.length || segments.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Enter every segment drop as a non-negative percentage.');
    const total = segments.reduce((sum, value) => sum + value, 0);
    return {total, segmentFits: segments.every(value => value <= 3), pathFits: total <= 5 + 1e-9};
  }

  function serviceCapacity(existing, additional, rating, mode, managedLimit) {
    if (![existing, additional].every(value => Number.isFinite(value) && value >= 0) || !positive(rating)) {
      throw new Error('Enter valid demand and limiting service rating values.');
    }
    if (!['unmanaged', 'managed', 'eligible-exclusion'].includes(mode)) throw new Error('Select a demand treatment.');
    if (mode === 'managed' && (!Number.isFinite(managedLimit) || managedLimit < 0 || managedLimit > additional)) {
      throw new Error('Enter an approved management limit between zero and the unmanaged added demand.');
    }
    const addedDemand = mode === 'eligible-exclusion' ? 0 : mode === 'managed' ? managedLimit : additional;
    const total = existing + addedDemand;
    if (!Number.isFinite(total)) throw new Error('Total demand is outside the supported range.');
    return {addedDemand, total, margin: rating - total};
  }

  function bondingBasis(location, ocpd, conductorAmpacity, groups) {
    if (!['jumper', 'service', 'downstream', 'upsized'].includes(location)
        || !Number.isSafeInteger(groups) || groups < 1
        || (groups > 1 && ['jumper', 'service'].includes(location))) {
      throw new Error('Select a valid bonding location and number of separate parallel groups.');
    }
    const usesAmpacity = location === 'service' || location === 'upsized';
    const basis = usesAmpacity ? conductorAmpacity : ocpd;
    if (!positive(basis)) throw new Error('Enter the rating or ampacity for the selected sizing basis.');
    return {amps: usesAmpacity ? basis : basis / groups, usesAmpacity};
  }

  function continuousLimit(device, ampacity, marking, singleConductors) {
    if (![device, ampacity].every(positive) || ![80, 100].includes(marking)) {
      throw new Error('Enter the device rating, conductor ampacity and applicable continuous-use marking.');
    }
    const deviceLimit = device * marking / 100;
    const conductorLimit = ampacity * (singleConductors ? (marking === 100 ? 0.85 : 0.70) : marking / 100);
    return {deviceLimit, conductorLimit, limit: Math.min(deviceLimit, conductorLimit)};
  }

  function terminationColumn(marking, equipmentA, conductorMarking, highVoltage) {
    if ([60, 75, 90].includes(marking)) return marking;
    if (marking !== 0 || !['none', 'small', 'large'].includes(conductorMarking)) {
      throw new Error('Select valid equipment markings.');
    }
    if (highVoltage) return null;
    if (!positive(equipmentA)) throw new Error('Enter the unmarked equipment rating.');
    const small = equipmentA <= 100 || conductorMarking === 'small';
    const large = equipmentA > 100 || conductorMarking === 'large';
    return small === large ? null : small ? 60 : 75;
  }

  function suiteDiversity(suiteDemands) {
    if (suiteDemands.length < 2 || suiteDemands.some(value => !Number.isFinite(value) || value < 0)) {
      throw new Error('Enter at least two valid suite demands.');
    }
    const sorted = [...suiteDemands].sort((a, b) => b - a);
    const tiers = [[1, 1], [2, 0.65], [2, 0.40], [15, 0.25], [Infinity, 0.10]];
    let start = 0;
    const demand = tiers.reduce((sum, [count, factor]) => {
      const tier = sorted.slice(start, start + count);
      start += count;
      return sum + tier.reduce((subtotal, value) => subtotal + value, 0) * factor;
    }, 0);
    if (!Number.isFinite(demand)) throw new Error('Demand is outside the supported range.');
    return demand;
  }

  function modelRatings(startLoad, startRating, availableFault, withstandRating, protectionMatched) {
    function compare(required, limit) {
      return [required, limit].every(positive) ? (required <= limit ? 'within' : 'exceeds') : 'unverified';
    }
    return {
      startup: compare(startLoad, startRating),
      atsFault: protectionMatched ? compare(availableFault, withstandRating) : 'unverified'
    };
  }

  if (typeof module !== 'undefined') {
    module.exports = {busbar, standby, voltagePath, segmentDrop, voltageDropCurrent, dwellingLengthCheck, serviceCapacity, bondingBasis, continuousLimit, terminationColumn, suiteDiversity, modelRatings};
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

  bind('standby', (data, n) => {
    const result = standby(n('kw'), n('kva'), n('starting'), n('voltage'), n('ratedKw'), n('ratedKva'), n('ats'), n('normal'));
    const model = modelRatings(result.startKva, n('startRating'), n('fault'), n('wcr'), data.has('protectionMatched'));
    return `Running current: ${result.loadA.toFixed(1)} A. Generator running screen: ${result.runningFits ? 'within entered ratings' : 'exceeds entered ratings'}. ATS current screen: ${result.atsFits ? 'within entered rating' : 'exceeds entered rating'}. Verify motor-start capability for the ${result.startKva} kVA startup scenario against the model data.`;
  });

  bind('voltage-path', (data) => {
    const rows = data.get('segments').trim().split(/\r?\n/);
    const segments = rows.map((row, index) => {
      const parts = row.split(',').map(part => part.trim());
      if (![3, 4, 6].includes(parts.length) || parts.some(part => !part)) {
        throw new Error(`Segment ${index + 1}: enter 3, 4 or 6 fields with no blanks.`);
      }
      const [length, current, resistance, basis = 'connected', reactance = '0', pf = '1'] = parts;
      try {
        return segmentDrop(Number(data.get('voltage')), Number(data.get('phases')),
          Number(length), voltageDropCurrent(Number(current), basis.toLowerCase()), Number(resistance),
          Number(reactance), Number(pf));
      } catch (error) {
        throw new Error(`Segment ${index + 1}: ${error.message}`);
      }
    });
    const result = voltagePath(segments);
    const path = document.getElementById('drop-path');
    let cumulative = 0;
    path.replaceChildren(...segments.map((value, index) => {
      cumulative += value;
      const item = document.createElement('li');
      item.textContent = `Segment ${index + 1} · ${value.toFixed(2)}% drop · ${cumulative.toFixed(2)}% cumulative`;
      return item;
    }));
    return `Total drop: ${result.total.toFixed(2)}%. Individual segments: ${result.segmentFits ? 'within 3%' : 'exceeds 3%'}. Full path: ${result.pathFits ? 'within 5%' : 'exceeds 5%'}.`;
  });
  document.getElementById('voltage-path').addEventListener('input', () => {
    document.getElementById('drop-path').replaceChildren();
  });

  bind('dwelling-drop', (data, n) => {
    if (!data.has('eligible')) throw new Error('Confirm the Table 68 conditions first.');
    const result = dwellingLengthCheck(n('length'), n('limit'));
    return result.fits ? 'The measured length is within the entered Table 68 limit.'
      : 'The measured length exceeds the entered Table 68 limit.';
  });

  bind('bonding', (data, n) => {
    const result = bondingBasis(data.get('location'), n('ocpd'), n('ampacity'), n('groups'));
    return `Table 16 lookup basis: ${Number(result.amps.toPrecision(8))} A (${result.usesAmpacity ? 'Table 16 column 2 · applicable conductor or parallel-set ampacity' : 'Table 16 column 1 · protective device rating or setting basis'}).`;
  });
  bind('continuous', (data, n) => {
    const result = continuousLimit(n('device'), n('ampacity'), n('marking'), data.has('single'));
    return `Device limit: ${result.deviceLimit.toFixed(2)} A · Conductor limit: ${result.conductorLimit.toFixed(2)} A · Limiting continuous load: ${result.limit.toFixed(2)} A.`;
  });
  bind('termination', (data, n) => {
    const column = terminationColumn(n('marking'), n('equipment'), data.get('conductor'), data.has('high'));
    return column === null ? 'Confirm the applicable termination temperature with the equipment documentation and Rule 4-006.'
      : `Equipment termination basis: ${column} °C. Confirm insulation compatibility and apply the relevant Rule 4-004 corrections.`;
  });
  bind('mixed-suites', (data, n) => {
    const demands = data.get('suites').split(',').map(value => value.trim() ? Number(value) : NaN);
    const extras = ['hvac', 'evse', 'common'].map(n);
    if (extras.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Enter valid additional demands.');
    const diversified = suiteDiversity(demands);
    const total = diversified + extras[0] + extras[1] + extras[2] * 0.75;
    if (!Number.isFinite(total)) throw new Error('Demand is outside the supported range.');
    return `Diversified suite demand: ${diversified.toFixed(2)} kW. Total demand: ${total.toFixed(2)} kW.`;
  });
  const serviceForm = document.getElementById('service-capacity');
  const managedField = serviceForm.elements.managed;
  serviceForm.elements.mode.addEventListener('change', () => {
    managedField.disabled = serviceForm.elements.mode.value !== 'managed';
    managedField.required = !managedField.disabled;
  });
  bind('service-capacity', (data, n) => {
    if (!data.has('basisConfirmed')) throw new Error('Confirm the demand basis.');
    const result = serviceCapacity(n('existing'), n('additional'), n('rating'), data.get('mode'), n('managed'));
    const format = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});
    return `Added demand: ${format.format(result.addedDemand)} A. Combined demand: ${format.format(result.total)} A. ${result.margin < 0 ? 'Over entered limit' : 'Remaining capacity'}: ${format.format(Math.abs(result.margin))} A.`;
  });
})();
