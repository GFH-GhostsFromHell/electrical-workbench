/*
 * The calculation modules and jobs the engine can run. Each module hands its inputs to a calculator that already exists and names the answers.
 * Do not put a formula, Code factor or table here: change the calculator it calls, so every page keeps one answer.
 * Adding one: docs/CALCULATION_ENGINE.md.
 */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, need = (file, name) => node ? require('./' + file) : root[name];
const X = need('calc-engine.js', 'EWBCalcEngine'), calc = need('offline-calculators.js', 'EWBOfflineCalculators'), S = need('splitter-planner.js', 'EWBSplitter'), T = need('transformer-loads.js', 'EWBTransformerLoads'), E = need('one-line-engine.js', 'EWBOneLine'), K = need('one-line-takeoff.js', 'EWBTakeoff'), circuit = (node ? require('./circuit-review-math.js') : root.CircuitReviewMath).circuitReview;
const f = S.fmt, OPEN = 'Arithmetic is tested. Code factors and tables are not checked against the licensed 2024 Code.';
const num = (label, unit, more) => ({ type: 'number', label, unit, above: true, ...more }), pick = (label, values, more) => ({ type: 'choice', label, unit: '', values, ...more }), out = (label, unit, more) => ({ label, unit, ...more });
const metal = { ...pick('Wire metal', ['copper', 'aluminum']) }, phases = pick('Phases', [1, 3]);
const wireOut = { size: out('Wire size', 'size'), sets: out('Wires per phase', 'count'), ampacityA: out('Wire ampacity', 'A') };
const part = w => w.size.replace(/^\d+ × /, '');

X.define({
  id: 'motor-branch', name: 'Motor branch circuit', version: '1', source: 'offline-calculators.js, motor', reference: 'CEC 2024 Rules 28-200 and 28-210, Table 29 and Table 13, as the motor worksheet applies them', verified: false, status: OPEN + ' Fuse and breaker factors are for full-voltage starting.',
  inputs: {
    flcA: num('Motor full-load current', 'A', { max: 1500 }), device: pick('Fuse or breaker type', Object.keys(S.MOTOR)),
    wireFactor: num('Motor wire factor', 'x', { max: 5, assume: 1.25, why: 'Continuous-duty motor.' }), overloadFactor: num('Overload factor', 'x', { max: 5, assume: 1.15, why: 'Service factor not entered, so the lower setting is used.' }),
    disconnectFactor: num('Disconnect factor', 'x', { max: 5, assume: 1.15, why: 'Usual motor-circuit disconnect.' }), failsToStart: { type: 'flag', label: 'Motor will not start on the usual size', unit: '' }
  },
  outputs: { wireNeedA: out('Wire ampacity needed', 'A'), overloadA: out('Overload setting, at most', 'A'), factor: out('Fuse or breaker factor', 'x'), limitA: out('Fuse or breaker limit', 'A'), deviceA: out('Fuse or breaker, at most', 'A'), disconnectA: out('Disconnect current, at least', 'A'), relief: out('Starting relief used', '') },
  run(i) {
    const [, factor, code] = S.MOTOR[i.device], r = calc.calculate('motor', { flc: i.flcA, conductorFactor: i.wireFactor, overloadFactor: i.overloadFactor, disconnectFactor: i.disconnectFactor, ocpdFactor: factor, ocpdDeviceType: code, motorFailsToStart: i.failsToStart }), notes = [];
    if (r.startingReliefApplied) notes.push(['warn', 'The motor device is one size over the usual limit because the motor will not start. Confirm that the smaller size really trips.']);
    else if (i.failsToStart) notes.push(['bad', 'No larger device is allowed for starting. Look at a soft starter, a drive or another device type.']);
    return { wireNeedA: r.requiredConductorAmpacityA, overloadA: r.overloadSettingA, factor, limitA: r.branchOcpdCalculatedA, deviceA: r.branchOcpdStandardA, disconnectA: r.disconnectMinimumA, relief: r.startingReliefApplied, notes };
  }
});

X.define({
  id: 'wire-size', name: 'Wire for the load', version: '1', source: 'splitter-planner.js, wire', reference: '75 °C planning values. CEC 2024 Tables 2 and 4 still have to be checked', verified: false, status: 'The 75 °C planning values are not verified against the licensed Tables 2 and 4.',
  inputs: { ampsA: num('Ampacity needed', 'A', { max: 10000 }), alsoA: num('Second ampacity to meet', 'A', { max: 10000, optional: true }), metal, correction: num('Wire correction', '%', { min: 10, above: false, max: 100, assume: 100, why: 'No heat or grouping correction was entered.' }) },
  outputs: wireOut,
  run(i) { const w = S.wire(Math.max(i.ampsA, i.alsoA || 0), i.metal, i.correction / 100, 'here'); return { size: w.size, sets: w.sets, ampacityA: w.ampacity }; }
});

X.define({
  id: 'wire-voltage-drop', name: 'Voltage drop, and a larger wire if needed', version: '1', source: 'circuit-review-math.js, circuitReview', reference: 'CEC 2024 Rule 8-102, with K = 12.9 copper and 21.2 aluminum', verified: false, status: 'Rule 8-102 limits are screens. Conductor resistance is a planning value.',
  inputs: { loadA: num('Load current', 'A', { max: 10000 }), volts: num('Voltage', 'V', { max: 750 }), phases, lengthM: num('One-way run', 'm', { max: 10000 }), size: { type: 'text', label: 'Wire size', unit: 'size' }, sets: num('Wires per phase', 'count', { max: 8 }), ampacityA: num('Wire ampacity', 'A'), metal, correction: num('Wire correction', '%', { min: 10, above: false, max: 100, assume: 100, why: 'No heat or grouping correction was entered.' }), limitPct: num('Voltage drop limit', '%', { max: 10 }) },
  outputs: { ...wireOut, dropPct: out('Voltage drop', '%'), dropV: out('Voltage lost', 'V'), larger: out('Larger wire for voltage drop', ''), longestM: out('Longest run on this wire', 'm') },
  run(i) {
    // Only the voltage-drop part of the circuit review is used here. A motor device does not follow its general breaker check.
    const check = w => circuit({ loadA: i.loadA, designMultiplier: 1, voltageV: i.volts, phases: i.phases, oneWayLengthM: i.lengthM, circularMils: E.area(part(w)) * w.sets, kOhmCircularMilPerFoot: E.KOHM[i.metal], terminalColumnAmpacityA: w.ampacity, terminalC: 75, insulationC: 90, ambientFactor: 1, groupingFactor: 1, selectedOcpdA: i.loadA, maxVoltageDropPercent: i.limitPct });
    // Parallel sets are never added just for voltage drop.
    let w = { size: i.size, sets: i.sets, ampacity: i.ampacityA }, r = check(w), n = 0;
    while (!r.voltageDropArithmeticFits) { try { w = S.wire(w.ampacity * (1 + 1e-6), i.metal, i.correction / 100, 'here'); } catch (e) { w = null; } n++; if (!w || w.sets > i.sets) throw Error('No listed wire keeps the drop within ' + f(i.limitPct) + '% over ' + f(i.lengthM) + ' m. Move the supply closer or use a higher voltage.'); r = check(w); }
    return { size: w.size, sets: w.sets, ampacityA: w.ampacity, dropPct: r.voltageDropPercent, dropV: r.voltageDropV, larger: n > 0, longestM: r.maximumOneWayLengthM, notes: n ? [['info', `${i.size} carries the load, but ${w.size} is needed to keep the drop within ${f(i.limitPct)}%. Size the bonding conductor for the larger wire.`]] : [] };
  }
});

X.define({
  id: 'motor-feeder', name: 'Feeder for a group of motors', version: '1', source: 'offline-calculators.js, multi-motor-detailed', reference: 'CEC 2024 Rules 28-108 and 28-204, as the motor feeder worksheet applies them', verified: false, status: OPEN,
  inputs: { flcA: num('Motor full-load current', 'A', { max: 1500 }), othersA: { type: 'list', label: 'Other motors on the feeder', unit: 'A', above: true, max: 1500, most: 23, optional: true }, factor: num('Fuse or breaker factor', 'x', { max: 17 }) },
  outputs: { needA: out('Feeder ampacity needed', 'A'), deviceMaxA: out('Feeder fuse or breaker, motor limit', 'A'), runningA: out('Running current of all motors', 'A') },
  run(i) { const all = [i.flcA, ...i.othersA], r = calc.calculate('multi-motor-detailed', { motors: all.map(flc => ({ flc, continuous: true, branchOcpdFactor: i.factor })) }); return { needA: r.splitterSupplyAmpacityA, deviceMaxA: r.feederOcpdStandardMaximumA, runningA: all.reduce((a, b) => a + b, 0), notes: i.othersA.length ? [['info', 'The other motors are taken as continuous, with the same type of fuse or breaker.']] : [] }; }
});

X.define({
  id: 'transformer-size', name: 'Transformer size', version: '1', source: 'transformer-loads.js, calculate', reference: 'Common kVA sizes. No Code rule is applied', verified: false, status: 'Arithmetic is tested against the transformer load worksheet.',
  inputs: { loadA: num('Load on the transformer', 'A', { max: 10000 }), primaryV: num('Primary voltage', 'V', { max: 50000 }), volts: num('Voltage', 'V', { max: 750 }), phases, sparePct: num('Spare capacity', '%', { above: false, max: 200, assume: 0, why: 'No spare capacity was entered.' }) },
  outputs: { kva: out('Transformer', 'kVA'), needKva: out('kVA needed', 'kVA') },
  run(i) { const r = T.calculate({ three: i.phases === 3, pv: i.primaryV, sv: i.volts, spare: i.sparePct, loads: [{ name: 'Motors', type: 'Motor / HVAC', qty: 1, load: i.loadA, unit: 'A', pf: 1, demand: 100, cont: false }] }); if (!r.pick) throw Error(`This needs ${f(r.need)} kVA, more than the largest common size listed.`); return { kva: r.pick, needKva: r.need }; }
});

X.define({
  id: 'transformer-protection', name: 'Transformer currents and protection', version: '1', source: 'offline-calculators.js, transformer', reference: 'CEC 2024 Rules 26-254 and 26-256, as the transformer worksheet applies them', verified: false, status: OPEN,
  inputs: { kva: num('Transformer', 'kVA', { max: 10000 }), primaryV: num('Primary voltage', 'V', { max: 50000 }), volts: num('Voltage', 'V', { max: 750 }), phases },
  outputs: { primaryA: out('Primary full-load current', 'A'), secondaryA: out('Secondary full-load current', 'A'), primaryWireA: out('Primary wire ampacity needed', 'A'), secondaryWireA: out('Secondary wire ampacity needed', 'A'), primaryDeviceA: out('Primary fuse or breaker, at most', 'A', { optional: true }), secondaryDeviceA: out('Secondary fuse or breaker, at most', 'A', { optional: true }) },
  run(i) { const r = calc.calculate('transformer', { kva: i.kva, primaryVoltage: i.primaryV, secondaryVoltage: i.volts, phases: i.phases }), notes = []; if (!r.primaryOcpdStandardA) notes.push(['warn', 'The primary current is too small for the 125% method. Size its protection from Rule 26-254.']); if (i.primaryV > 750) notes.push(['warn', 'The primary is over 750 V. Its protection follows other rules and is not sized here.']); return { primaryA: r.primaryCurrentA, secondaryA: r.secondaryCurrentA, primaryWireA: r.requiredPrimaryAmpacityA, secondaryWireA: r.requiredSecondaryAmpacityA, primaryDeviceA: i.primaryV > 750 ? null : r.primaryOcpdStandardA, secondaryDeviceA: r.secondaryOcpdStandardA, notes }; }
});

X.define({
  id: 'feeder-device', name: 'Feeder fuse or breaker', version: '1', source: 'calc-modules.js, comparison only', reference: 'The lower of the motor feeder and transformer secondary limits', verified: false, status: 'A comparison of two unverified limits. It is not a coordination study.',
  inputs: { motorMaxA: num('Feeder fuse or breaker, motor limit', 'A'), secondaryMaxA: num('Secondary fuse or breaker, at most', 'A', { optional: true }), runningA: num('Running current of all motors', 'A'), branchA: num('Fuse or breaker, at most', 'A') },
  outputs: { deviceA: out('Feeder fuse or breaker, at most', 'A') },
  run(i) {
    const deviceA = Math.min(i.motorMaxA, i.secondaryMaxA ?? Infinity), notes = [];
    if (deviceA < i.runningA) notes.push(['bad', `The feeder device can be ${f(deviceA)} A at most, less than the ${f(i.runningA)} A the motors draw.`]);
    else if (deviceA < i.branchA) notes.push(['warn', `The feeder device can be ${f(deviceA)} A at most, smaller than the ${f(i.branchA)} A motor device. It may trip first when the motor starts. A larger transformer allows a larger one.`]);
    return { deviceA, notes };
  }
});

X.define({
  id: 'motor-fault', name: 'Fault current, total voltage drop and starting dip', version: '1', source: 'one-line-engine.js, calculate', reference: 'The one-line drawing’s planning estimate: bolted fault, motors included', verified: false, status: 'A planning estimate. Not a fault, load flow or coordination study.',
  inputs: {
    volts: num('Voltage', 'V', { max: 750 }), phases, supply: pick('Fed from', ['panel', 'transformer']), panelKA: num('Fault current at the panel', 'kA', { max: 300, optional: true, neededWhen: { input: 'supply', is: 'panel' } }), primaryV: num('Primary voltage', 'V', { max: 50000, optional: true, neededWhen: { input: 'supply', is: 'transformer' } }), sourceKA: num('Fault current at the transformer primary', 'kA', { max: 300, optional: true }), kva: num('Transformer', 'kVA', { optional: true, neededWhen: { input: 'supply', is: 'transformer' } }), zPct: num('Transformer impedance', '%Z', { max: 20, optional: true, neededWhen: { input: 'supply', is: 'transformer' } }),
    feederM: num('One-way run', 'm', { optional: true, neededWhen: { input: 'supply', is: 'transformer' } }), feederSize: { type: 'text', label: 'Wire size', unit: 'size', optional: true, neededWhen: { input: 'supply', is: 'transformer' } }, feederSets: num('Wires per phase', 'count', { optional: true, neededWhen: { input: 'supply', is: 'transformer' } }), branchM: num('One-way run', 'm'), branchSize: { type: 'text', label: 'Wire size', unit: 'size' }, branchSets: num('Wires per phase', 'count'), metal, correction: num('Wire correction', '%', { min: 10, above: false, max: 100, assume: 100, why: 'No heat or grouping correction was entered.' }),
    flcA: num('Motor full-load current', 'A'), othersA: { type: 'list', label: 'Other motors on the feeder', unit: 'A', above: true, max: 1500, most: 23, optional: true }, deviceA: num('Fuse or breaker, at most', 'A'), ratedKA: num('Interrupting rating', 'kA', { max: 300, optional: true }),
    motorPf: num('Motor power factor', 'pf', { max: 1, assume: .85, why: 'The one-line drawing’s usual value.' }), startTimes: num('Starting current', 'x', { max: 15, assume: 6, why: 'The one-line drawing’s usual value, times full load.' }), xr: num('Transformer X/R', 'ratio', { max: 50, assume: 3, why: 'The one-line drawing’s usual value.' })
  },
  outputs: { panelKA: out('Fault current at the motor fuse or breaker', 'kA'), motorKA: out('Fault current at the motor', 'kA'), totalDropPct: out('Total voltage drop to the motor', '%', { optional: true }), startDipPct: out('Voltage dip while starting', '%') },
  run(i) {
    const d = E.blank('Motor circuit'), tx = i.supply === 'transformer', say = i.metal, factor = i.correction / 100, notes = [];
    const from = E.item(d, 'utility', 0, 0, { volts: tx ? i.primaryV : i.volts, phase: i.phases, faultKA: tx ? i.sourceKA : i.panelKA }), bus = E.item(d, 'bus', 0, 0, {}), device = E.item(d, 'breaker', 0, 0, { rating: i.deviceA, kaic: null }), motor = E.item(d, 'motor', 0, 0, { fla: i.flcA, pf: i.motorPf, start: i.startTimes });
    const run = (m, size, sets) => ({ lenM: m, size: part({ size }), sets, material: say, factor });
    if (tx) { const t = E.item(d, 'transformer', 0, 0, { volts: i.volts, phase: i.phases, kva: i.kva, z: i.zPct, xr: i.xr }); E.wire(d, from.id, t.id, { material: say }); E.wire(d, t.id, bus.id, run(i.feederM, i.feederSize, i.feederSets)); } else E.wire(d, from.id, bus.id, { material: say });
    E.wire(d, bus.id, device.id, { material: say }); E.wire(d, device.id, motor.id, run(i.branchM, i.branchSize, i.branchSets));
    for (const a of i.othersA) E.wire(d, bus.id, E.item(d, 'motor', 0, 0, { fla: a, pf: i.motorPf, start: i.startTimes }).id, { material: say });
    const r = E.calculate(d), at = r.items[device.id], end = r.items[motor.id];
    if (tx && i.sourceKA === null) notes.push(['info', 'The supply ahead of the transformer is taken as unlimited, which gives the highest fault current. Enter the utility’s value to refine it.']);
    if (i.ratedKA !== null && i.ratedKA < at.faultKA) notes.push(['bad', `The motor fuse or breaker is rated ${f(i.ratedKA)} kA, less than the estimated ${f(at.faultKA)} kA there.`]);
    else if (i.ratedKA === null) notes.push(['info', `Choose a motor fuse or breaker, starter and disconnect rated for at least ${f(at.faultKA)} kA.`]);
    if (tx && end.drop > 5) notes.push(['bad', `The motor sees ${f(end.drop)}% total voltage drop, including the transformer. The usual limit is 5%.`]);
    if (end.startDip > 15) notes.push(['warn', `Voltage at the motor dips about ${f(end.startDip)}% while it starts. Check that the contactor holds in, or look at a soft starter.`]);
    if (!tx) notes.push(['info', 'Add the voltage drop ahead of the panel yourself. The usual limit from the service to the motor is 5%.']);
    return { panelKA: at.faultKA, motorKA: end.faultKA, totalDropPct: tx ? end.drop : null, startDipPct: end.startDip, notes };
  }
});

X.define({
  id: 'load-branch', name: 'Fuse or breaker and wire for a load', version: '1', source: 'splitter-planner.js, equipment', reference: 'CEC 2024 Rules 8-104 and 14-104, as the splitter and one-line tools apply them', verified: false, status: OPEN,
  inputs: { loadA: num('Load current', 'A', { max: 2000 }), continuous: { type: 'flag', label: 'Continuous load', unit: '' }, volts: num('Voltage', 'V', { max: 750 }), phases, metal, correction: num('Wire correction', '%', { min: 10, above: false, max: 100, assume: 100, why: 'No heat or grouping correction was entered.' }) },
  outputs: { needA: out('Ampacity needed', 'A'), deviceA: out('Fuse or breaker', 'A'), ...wireOut },
  run(i) { const e = S.equipment({ type: 'load', name: 'this load', amps: i.loadA, continuous: i.continuous, disc: 'breaker' }, 0, { volts: i.volts, phases: i.phases, metal: i.metal, factor: i.correction / 100 }); return { needA: e.need, deviceA: e.device, size: e.wire.size, sets: e.wire.sets, ampacityA: e.wire.ampacity }; }
});

X.define({
  id: 'raceway-fill', name: 'Conduit size', version: '1', source: 'one-line-takeoff.js, run', reference: 'Conduit fill of 53, 31 or 40%, with the conduit fill tool’s areas', verified: false, status: 'Wire and conduit areas are not checked against the licensed tables or the maker’s sizes.',
  inputs: { size: { type: 'text', label: 'Wire size', unit: 'size' }, sets: num('Wires per phase', 'count', { max: 8 }), phases, neutral: { type: 'flag', label: 'Extra neutral wire', unit: '' }, raceway: pick('Conduit', Object.keys(K.RACEWAY)) },
  outputs: { trade: out('Conduit size', '', { optional: true }), fillPct: out('Conduit fill', '%', { optional: true }), wires: out('Wires in each conduit', 'count'), runs: out('Conduits', 'count') },
  run(i) {
    const wires = (i.phases === 1 ? 2 : 3) + (i.neutral ? 1 : 0) + 1, r = K.run(Array(wires).fill(part(i)), i.raceway), notes = [];
    if (!r) notes.push(['warn', `No wire area is listed for ${part(i)}. Size the conduit in the conduit fill tool with your wire data.`]);
    else if (!r.trade) notes.push(['warn', `These wires do not fit the largest ${i.raceway.toLowerCase()} listed.`]);
    else notes.push(['info', 'Conduit fill counts the bonding wire as large as the others, which is on the safe side. Its real size still has to be chosen.']);
    return { trade: r && r.trade, fillPct: r && r.percent, wires, runs: i.sets, notes };
  }
});

X.define({
  id: 'load-fault', name: 'Fault current', version: '1', source: 'one-line-engine.js, calculate', reference: 'The one-line drawing’s planning estimate: bolted fault', verified: false, status: 'A planning estimate. Not a fault or coordination study.',
  inputs: { volts: num('Voltage', 'V', { max: 750 }), phases, panelKA: num('Fault current at the panel', 'kA', { max: 300 }), loadA: num('Load current', 'A', { max: 10000 }), branchM: num('One-way run', 'm'), branchSize: { type: 'text', label: 'Wire size', unit: 'size' }, branchSets: num('Wires per phase', 'count'), metal, deviceA: num('Fuse or breaker', 'A'), ratedKA: num('Interrupting rating', 'kA', { max: 300, optional: true }) },
  outputs: { panelKA: out('Fault current at the fuse or breaker', 'kA'), loadKA: out('Fault current at the load', 'kA') },
  run(i) {
    const d = E.blank('Load circuit'), from = E.item(d, 'utility', 0, 0, { volts: i.volts, phase: i.phases, faultKA: i.panelKA }), device = E.item(d, 'breaker', 0, 0, { rating: i.deviceA, kaic: null }), end = E.item(d, 'load', 0, 0, { amps: i.loadA, phase: i.phases });
    E.wire(d, from.id, device.id, { material: i.metal }); E.wire(d, device.id, end.id, { lenM: i.branchM, size: part({ size: i.branchSize }), sets: i.branchSets, material: i.metal }); const r = E.calculate(d), at = r.items[device.id].faultKA;
    return { panelKA: at, loadKA: r.items[end.id].faultKA, notes: i.ratedKA === null ? [['info', `Choose a fuse or breaker rated for at least ${f(at)} kA.`]] : i.ratedKA < at ? [['bad', `The fuse or breaker is rated ${f(i.ratedKA)} kA, less than the ${f(at)} kA at the panel.`]] : [] };
  }
});

const CONDUIT = { raceway: pick('Conduit', ['none', ...Object.keys(K.RACEWAY)], { start: 'none' }), neutral: { type: 'flag', label: 'Extra neutral wire', unit: '', start: false } }, IN_PIPE = { input: 'raceway', not: 'none' };
// The Lighting Designer and automatic design job share the exact same model.
// No new electrical factors or formulas in the module.
const lightingInputs = {
  rows: num('Fixture rows', 'count', { max: 20 }), columns: num('Fixtures per row', 'count', { max: 40 }),
  length: num('Room length', 'm', { min: .5, above: false, max: 1000 }), width: num('Room width', 'm', { min: .5, above: false, max: 1000 }),
  voltage: pick('Actual fixture voltage', [120,208,240,277,347], { unit: 'V' }), breaker: pick('Selected branch breaker', [15,20], { unit: 'A' }),
  fixture: pick('Fixture data', ['manual','rab']), watts: num('Fixture input watts', 'W', { max: 10000, optional: true }),
  amps: num('Maximum nameplate input current', 'A', { max: 100, optional: true }), pf: num('Power factor (if estimating)', 'pf', { max: 1, optional: true }),
  mode: pick('Circuit grouping', ['single','rows','auto','backbone']),
  driverLimit: num('Manufacturer fixtures per circuit limit', 'count', { max: 800, optional: true }),
  sideLimit: num('Maximum fixtures per side of each junction box', 'count', { max: 10, optional: true, neededWhen: { input: 'mode', is: 'backbone' } }),
  boxLimit: num('Maximum junction boxes per circuit', 'count', { max: 800, optional: true }),
  wiring: { ...pick('Fixture cable routing', ['chain','home']), optional: true, neededWhen: { input: 'mode', is: 'backbone' } }
};
X.define({
  id: 'lighting-branch-layout', name: 'Lighting layout and branch circuits', version: '1',
  source: 'lighting-control-math.js, branchPlan', reference: 'CEC 2024 planning screens in Lighting Control Panels; geometric routing estimates only.',
  verified: false, status: 'Load arithmetic and geometry only. Code, fixture suitability, controls, voltage drop, fill and derating remain unverified.',
  inputs: lightingInputs,
  outputs: { fixtureCount: out('Fixtures', 'count'), watts: out('Total input power', 'W'), fixtureA: out('Fixture current', 'A'),
    circuitCount: out('Planned circuits', 'count'), maxFixtures: out('Maximum fixtures per circuit by entered limits', 'count'),
    minCircuits: out('Minimum circuits by load only', 'count', { optional: true }),
    boxCount: out('Distribution junction boxes', 'count', { optional: true }), emtM: out('Backbone EMT estimate', 'm', { optional: true }),
    cableM: out('Fixture cable estimate', 'm', { optional: true }), design: out('Fixture, circuit and routing plan', 'lighting-layout-v1') },
  run(i) {
    const L = need('lighting-control-math.js', 'EWBLightingControl');
    if (!L) throw Error('The Lighting Designer calculation is not loaded.');
    const r = L.branchPlan(i);
    if (r.errors.length) throw Error(r.errors.join(' '));
    const takeoff = r.backbone?.takeoff, notes = [['warn', 'Planning only: check existing circuit loads, lighting control and emergency zones, driver inrush, conductor sizing, conduit and box fill, derating and voltage drop before installation.']];
    if (r.exceeds) notes.push(['bad', 'Selected grouping exceeds the entered breaker or manufacturer count limit.']);
    if (!r.confirmed) notes.push(['warn', 'Fixture current is an estimate from input watts and power factor. Verify label data.']);
    if (r.driverLimit === null) notes.push(['warn', 'Manufacturer breaker/driver count limit is unknown.']);
    return { fixtureCount: r.count, watts: r.totalWatts, fixtureA: r.amps, circuitCount: r.circuits.length, maxFixtures: r.max, minCircuits: r.minCircuits,
      boxCount: takeoff?.junctionBoxes ?? null, emtM: takeoff?.emtM ?? null, cableM: takeoff?.cableM ?? null, design: r, notes };
  }
});
X.defineJob({
  id: 'lighting-layout', name: 'Lighting layout', version: '1', inputs: lightingInputs,
  steps: [{ id: 'layout', name: 'Fixture layout, circuit schedule and route estimate', module: 'lighting-branch-layout',
    in: Object.fromEntries(Object.keys(lightingInputs).map(k => [k, '@' + k])) }]
});

/** An ordinary load from a panel. */
X.defineJob({
  id: 'load-circuit', name: 'Load circuit', version: '1',
  inputs: {
    loadA: num('Load current', 'A', { max: 2000 }), continuous: { type: 'flag', label: 'Continuous load', unit: '' }, volts: num('Voltage', 'V', { min: 100, above: false, max: 750 }), phases: { ...phases, start: 3 }, metal: { ...metal, start: 'copper' }, correction: num('Wire correction', '%', { min: 10, above: false, max: 100 }),
    branchM: num('Run to the load', 'm', { max: 10000 }), branchLimit: num('Voltage drop limit to the load', '%', { max: 5, start: 3 }), panelKA: num('Fault current at the panel', 'kA', { max: 300 }), ratedKA: num('Fuse or breaker interrupting rating', 'kA', { max: 300 }), ...CONDUIT
  },
  steps: [
    { id: 'load', name: 'Fuse or breaker and wire', module: 'load-branch', in: { loadA: '@loadA', continuous: '@continuous', volts: '@volts', phases: '@phases', metal: '@metal', correction: '@correction' } },
    { id: 'branch', name: 'Voltage drop to the load', module: 'wire-voltage-drop', in: { loadA: '@loadA', volts: '@volts', phases: '@phases', lengthM: '@branchM', size: 'load.size', sets: 'load.sets', ampacityA: 'load.ampacityA', metal: '@metal', correction: '@correction', limitPct: '@branchLimit' } },
    { id: 'conduit', name: 'Conduit to the load', module: 'raceway-fill', when: IN_PIPE, in: { size: 'branch.size', sets: 'branch.sets', phases: '@phases', neutral: '@neutral', raceway: '@raceway' } },
    { id: 'fault', name: 'Fault current', module: 'load-fault', when: { input: 'panelKA', given: true }, otherwise: 'Fault current was not entered, so the interrupting rating is not checked.', in: { volts: '@volts', phases: '@phases', panelKA: '@panelKA', loadA: '@loadA', branchM: '@branchM', branchSize: 'branch.size', branchSets: 'branch.sets', metal: '@metal', deviceA: 'load.deviceA', ratedKA: '@ratedKA' } }
  ]
});

/** A motor and everything ahead of it. The same modules answer on their own pages. */
const TX = { input: 'supply', is: 'transformer' };
X.defineJob({
  id: 'motor-circuit', name: 'Motor circuit', version: '1',
  inputs: {
    flcA: num('Motor full-load current', 'A', { max: 1500 }), volts: num('Voltage', 'V', { min: 100, above: false, max: 750 }), phases: { ...phases, start: 3 }, device: pick('Fuse or breaker type', Object.keys(S.MOTOR), { start: 'fuse' }), failsToStart: { type: 'flag', label: 'Motor will not start on the usual size', unit: '', start: false },
    overloadFactor: num('Overload factor', 'x', { max: 1.25 }), metal: { ...metal, start: 'copper' }, correction: num('Wire correction', '%', { min: 10, above: false, max: 100 }), branchM: num('Run to the motor', 'm', { max: 10000 }), branchLimit: num('Voltage drop limit to the motor', '%', { max: 5, start: 3 }),
    supply: pick('Fed from', ['panel', 'transformer'], { start: 'panel' }), panelKA: num('Fault current at the panel', 'kA', { max: 300 }), ratedKA: num('Fuse or breaker interrupting rating', 'kA', { max: 300 }), ...CONDUIT,
    othersA: { type: 'list', label: 'Other motors on the feeder', unit: 'A', above: true, max: 1500, most: 23 }, feederM: num('Feeder run', 'm', { max: 10000 }), feederLimit: num('Voltage drop limit on the feeder', '%', { max: 5, start: 2 }), primaryV: num('Primary voltage', 'V', { min: 100, above: false, max: 50000 }), zPct: num('Transformer impedance', '%Z', { max: 20 }), sparePct: num('Spare capacity', '%', { above: false, max: 200 }), sourceKA: num('Fault current at the transformer primary', 'kA', { max: 300 })
  },
  steps: [
    { id: 'motor', name: 'Motor protection', module: 'motor-branch', in: { flcA: '@flcA', device: '@device', overloadFactor: '@overloadFactor', failsToStart: '@failsToStart' } },
    { id: 'wire', name: 'Wire to the motor, for the load', module: 'wire-size', in: { ampsA: 'motor.wireNeedA', metal: '@metal', correction: '@correction' } },
    { id: 'branch', name: 'Voltage drop to the motor', module: 'wire-voltage-drop', in: { loadA: '@flcA', volts: '@volts', phases: '@phases', lengthM: '@branchM', size: 'wire.size', sets: 'wire.sets', ampacityA: 'wire.ampacityA', metal: '@metal', correction: '@correction', limitPct: '@branchLimit' } },
    { id: 'conduit', name: 'Conduit to the motor', module: 'raceway-fill', when: IN_PIPE, in: { size: 'branch.size', sets: 'branch.sets', phases: '@phases', neutral: '@neutral', raceway: '@raceway' } },
    { id: 'group', name: 'Feeder load', module: 'motor-feeder', when: TX, in: { flcA: '@flcA', othersA: '@othersA', factor: 'motor.factor' } },
    { id: 'transformer', name: 'Transformer size', module: 'transformer-size', when: TX, in: { loadA: 'group.needA', primaryV: '@primaryV', volts: '@volts', phases: '@phases', sparePct: '@sparePct' } },
    { id: 'protection', name: 'Transformer protection', module: 'transformer-protection', when: TX, in: { kva: 'transformer.kva', primaryV: '@primaryV', volts: '@volts', phases: '@phases' } },
    { id: 'feederDevice', name: 'Feeder fuse or breaker', module: 'feeder-device', when: TX, in: { motorMaxA: 'group.deviceMaxA', secondaryMaxA: 'protection.secondaryDeviceA', runningA: 'group.runningA', branchA: 'motor.deviceA' } },
    { id: 'feederWire', name: 'Feeder wire, for the load', module: 'wire-size', when: TX, in: { ampsA: 'group.needA', alsoA: 'protection.secondaryWireA', metal: '@metal', correction: '@correction' } },
    { id: 'feeder', name: 'Voltage drop on the feeder', module: 'wire-voltage-drop', when: TX, in: { loadA: 'group.runningA', volts: '@volts', phases: '@phases', lengthM: '@feederM', size: 'feederWire.size', sets: 'feederWire.sets', ampacityA: 'feederWire.ampacityA', metal: '@metal', correction: '@correction', limitPct: '@feederLimit' } },
    { id: 'fault', name: 'Fault current and total drop', module: 'motor-fault', in: { volts: '@volts', phases: '@phases', supply: '@supply', panelKA: '@panelKA', primaryV: '@primaryV', sourceKA: '@sourceKA', kva: 'transformer.kva', zPct: '@zPct', feederM: '@feederM', feederSize: 'feeder.size', feederSets: 'feeder.sets', branchM: '@branchM', branchSize: 'branch.size', branchSets: 'branch.sets', metal: '@metal', correction: '@correction', flcA: '@flcA', othersA: '@othersA', deviceA: 'motor.deviceA', ratedKA: '@ratedKA' } }
  ]
});
/* ---- a finished job on the one-line drawing ---- */
const FROM = 'From Complete Circuit. Planning values, not verified.';
/**
 * Draws a finished job with the sizes it worked out. Without a bar it starts a new drawing with its own supply; with one it hangs the circuit from it.
 * at(bar) gives the place under a bar. Only entered values and the job's answers are set. Returns { d, device, end, items }, or null for a job that is not finished.
 */
function draw(r, d = null, bar = null, at = null) {
  if (!r || !r.complete || !['load-circuit', 'motor-circuit'].includes(r.job)) return null;
  const v = r.entered, o = id => r.steps[id].status === 'done' ? r.steps[id].outputs : null, motor = r.job === 'motor-circuit', tx = v.supply === 'transformer', b = o('branch'), factor = v.correction ? v.correction / 100 : 1, items = []; if (!d) { d = E.blank(motor ? 'Motor circuit' : 'Load circuit'); d.unit = 'm'; }
  let y = 0, x = 0, last = null; if (bar) { const p = at ? at(bar) : { x: bar.x, y: bar.y + 104 }; x = p.x; y = p.y; last = bar; }
  const add = (type, props, wire) => { const i = E.item(d, type, x, y, { notes: FROM, ...props }); items.push(i); if (last) E.wire(d, last.id, i.id, { tag: '', material: v.metal, ...wire }); y += 104; last = i; return i; };
  const run = (w, m) => ({ lenM: m, size: part(w), sets: w.sets, ...(factor < 1 ? { factor } : {}) });
  if (!bar) add('utility', { tag: 'Supply', volts: tx ? v.primaryV : v.volts, phase: v.phases, faultKA: tx ? v.sourceKA : v.panelKA });
  if (tx) {
    const p = o('protection'), feeder = o('feeder'); if (p.primaryDeviceA) add(v.device === 'breaker' ? 'breaker' : 'fuse', { rating: p.primaryDeviceA });
    add('transformer', { volts: v.volts, phase: v.phases, kva: o('transformer').kva, z: v.zPct }); add(v.device === 'breaker' ? 'breaker' : 'fuse', { rating: o('feederDevice').deviceA }, run(feeder, v.feederM));
  }
  const panel = bar && !tx ? bar : add('bus', { tag: 'Panel' }), others = tx ? v.othersA || [] : [];
  const device = add(motor && v.device !== 'breaker' ? 'fuse' : 'breaker', { rating: o(motor ? 'motor' : 'load').deviceA, kaic: v.ratedKA }), wire = { ...run(b, v.branchM), ...(v.raceway && v.raceway !== 'none' ? { raceway: v.raceway } : {}), ...(v.neutral ? { neutral: true } : {}) };
  const end = motor ? add('motor', { fla: v.flcA, ocf: o('motor').factor }, wire) : add('load', { amps: v.loadA, continuous: v.continuous, phase: v.phases === 1 ? 1 : '' }, wire);
  others.forEach((fla, n) => { const i = E.item(d, 'motor', x + 150 * (n + 1), device.y, { fla, ocf: o('motor').factor, notes: 'From Complete Circuit. Its own wire and protection were not worked out there.' }); items.push(i); E.wire(d, panel.id, i.id, { tag: '', material: v.metal }); });
  return { d: bar ? d : E.arrange(d), device, end, items };
}
/** Whether a finished job can hang from a bar at this voltage and phase. A panel takes a breaker, not a fused switch. */
function fits(r, bar, volts, phase) {
  if (!r || !['load-circuit', 'motor-circuit'].includes(r.job)) return false;
  const v = r.entered, tx = v.supply === 'transformer', want = tx ? v.primaryV : v.volts; if (Math.abs(volts - want) > want * .01) return false; if (phase !== v.phases && !(phase === 3 && (tx || r.job === 'load-circuit'))) return false;
  return bar.type !== 'panel' || (!tx && (r.job === 'load-circuit' || v.device === 'breaker'));
}
/* ---- a circuit already on the drawing ---- */
const tidy = n => Number(n.toPrecision(6)), GUARD = ['breaker', 'fuse'], BETWEEN = ['switch', 'starter'];
/** The circuit that ends at a motor or load: its bar, its breaker or fuse if drawn, and the wires after it. Throws the reason when the jobs cannot cover it. */
function branch(d, id) {
  const end = d.items.find(i => i.id === id); if (!end || !['motor', 'load'].includes(end.type)) throw Error('Pick a motor or a load.'); if (['arc', 'resistance'].includes(end.kind)) throw Error('A welder is sized from its duty cycle. Use the welder calculator.');
  if (end.type === 'motor' && end.continuous === false) throw Error('Complete Circuit sizes motors for continuous duty. This one is not marked continuous.');
  const calc = E.calculate(d), t = E.trace(d); let n = t.node.get(id), device = null; const wires = [], after = []; if (!calc.items[id].live || !n || !n.parent) throw Error('This is not connected to a live supply.');
  for (; n.parent; n = n.parent) {
    const up = n.parent.item; if (!device) { wires.unshift(n.wire); after.unshift(d.items.find(i => i.id === n.item.id)); } if (E.TYPES[up.type].bar || E.TYPES[up.type].source || up.type === 'transformer') return { end, device, wires, bar: up, calc, after };
    if (device) throw Error('There is more than one fuse or breaker ahead of it. Open the part you need by hand.'); if (GUARD.includes(up.type)) device = up; else if (!BETWEEN.includes(up.type)) throw Error('Complete Circuit does not cover a ' + E.TYPES[up.type].name.toLowerCase() + ' in this circuit.');
  }
  throw Error('This is not connected to a live supply.');
}
const lengths = wires => { const known = wires.map(w => E.pos(w.lenM)).filter(Boolean); return known.length ? known.reduce((a, b) => a + b, 0) : null; };
/** What the drawing says about that circuit, as inputs for a job. Only what is there is returned; gaps say what is not, or what is an estimate. */
function read(d, id) {
  const { end, device, wires, bar, calc } = branch(d, id), x = calc.items[id], w = wires.at(-1), motor = end.type === 'motor', gaps = [], values = { volts: tidy(x.v), phases: x.p, metal: w.material === 'aluminum' ? 'aluminum' : 'copper' };
  if (motor) { if (E.pos(end.fla)) values.flcA = tidy(end.fla); else gaps.push('Enter the motor’s nameplate amps. The drawing only estimates them from horsepower.'); values.device = device ? device.type === 'breaker' ? 'breaker' : end.ocf >= 2.9 ? 'fast' : 'fuse' : 'fuse'; if (E.pos(end.start) && end.start !== 6) gaps.push('The starting dip here uses 6 times full load. The drawing has ' + f(end.start) + '.'); }
  else { if (x.amps > 0) values.loadA = tidy(x.amps); values.continuous = end.continuous === true; if (values.loadA && !E.pos(end.amps)) gaps.push('The amps are worked out from the kVA or kW on the drawing.'); }
  const m = lengths(wires); if (m) values.branchM = m; if (E.pos(w.factor) && w.factor < 1) values.correction = tidy(w.factor * 100); if (w.raceway) { if (w.raceway in K.RACEWAY) { values.raceway = w.raceway; values.neutral = w.neutral === true; } else gaps.push('The drawing has ' + w.raceway + ', which is not sized here.'); }
  // The job adds this motor's own fault current, so it is taken out of the drawing's figure first.
  const at = calc.items[device ? device.id : bar.id], there = !device && bar.type === 'transformer' ? at.outFaultKA : at.faultKA, own = motor && d.motorFault && x.p === 3 && values.flcA ? 4 * values.flcA / 1000 : 0, ka = there ? there - own : null; if (ka > 0 && ka <= 300) { values.panelKA = tidy(ka); if (!at.faultKnown) gaps.push('The utility’s fault level is not on the drawing, so the fault current is the highest it could be.'); } else gaps.push('The drawing has no fault current here. Enter it if you know it.');
  if (device && E.pos(device.kaic)) values.ratedKA = tidy(device.kaic); if (!device) gaps.push('No breaker or fuse is drawn for it. Sending it back adds one.'); return { mode: motor ? 'motor' : 'load', values, gaps };
}
/**
 * Puts a finished job's sizes on the circuit it came from, and nothing else: tags, places, other equipment and unlisted values stay.
 * Changes d. Returns { changes: [name, before, after], end, device }. Throws, before any change, when the job no longer matches the drawing.
 */
function update(r, d, id) {
  const v = r.entered, o = k => r.steps[k].outputs, { end, device: was, wires, bar, calc, after } = branch(d, id), x = calc.items[id], motor = end.type === 'motor'; if (!r.complete || v.supply === 'transformer' || (r.job === 'motor-circuit') !== motor) throw Error('This is now a different kind of circuit. Put it on the drawing as a new one.');
  if (Math.abs(x.v - v.volts) > x.v * .01 || x.p !== v.phases) throw Error(`The drawing has ${f(x.v)} V, ${x.p}-phase there. The circuit is now ${f(v.volts)} V, ${v.phases}-phase. Change the supply on the drawing first, or put this on it as a new circuit.`);
  const type = motor ? v.device === 'breaker' ? 'breaker' : 'fuse' : was ? was.type : 'breaker'; if (bar.type === 'panel' && type !== 'breaker') throw Error('A panel takes a breaker, not a fused switch. Choose a breaker first.');
  const total = lengths(wires), last = wires.at(-1), rest = (total || 0) - (E.pos(last.lenM) || 0), same = total !== null && Math.abs(total - v.branchM) < .005, own = v.branchM - rest; if (!same && own <= 0) throw Error('The new run is shorter than the wire before the switch or starter on the drawing. Change those lengths there.');
  const changes = [], say = (name, a, b) => { if (String(a) !== String(b)) changes.push([name, a, b]); }, amps = a => E.pos(a) ? f(a) + ' A' : 'blank', kind = t => t === 'breaker' ? 'Breaker' : 'Fuses', wire = w => w.size ? (E.pos(w.sets) > 1 ? w.sets + ' × ' : '') + w.size + ' ' + w.material : 'sized by the drawing', b = o('branch'), size = o(motor ? 'motor' : 'load').deviceA; let device = was;
  if (!device) { device = E.item(d, type, after[0].x, after[0].y, { rating: null, kaic: null, notes: FROM }); for (const i of after) i.y += 104; const first = wires[0], from = first.from === bar.id ? 'from' : 'to'; first[from] = device.id; E.wire(d, bar.id, device.id, { tag: '', material: v.metal }); changes.push(['Protection', 'not drawn', kind(type)]); }
  else if (device.type !== type) { changes.push(['Protection', kind(device.type), kind(type)]); device.type = type; for (const [k, y] of Object.entries(E.TYPES[type].props)) if (!(k in device)) device[k] = y; }
  say(kind(type) + ' size', amps(was && was.rating), amps(size)); device.rating = size; if (v.ratedKA !== null) { say('Interrupting rating', was && E.pos(was.kaic) ? f(was.kaic) + ' kA' : 'blank', f(v.ratedKA) + ' kA'); device.kaic = v.ratedKA; }
  if (motor) { say('Motor current', amps(end.fla), amps(v.flcA)); end.fla = v.flcA; say('Fuse or breaker factor', end.ocf ?? 'blank', o('motor').factor); end.ocf = o('motor').factor; } else { say('Load current', amps(E.pos(end.amps) || x.amps), amps(v.loadA)); if (Math.abs((E.pos(end.amps) || x.amps) - v.loadA) > .0005 || E.pos(end.amps)) end.amps = v.loadA; say('Continuous', end.continuous ? 'Yes' : 'No', v.continuous ? 'Yes' : 'No'); end.continuous = v.continuous; }
  if (E.pos(last.ampacity)) changes.push(['Entered wire ampacity', amps(last.ampacity), 'worked out']); const before = wire(last); for (const w of wires) { w.size = part(b); w.sets = b.sets; w.material = v.metal; w.ampacity = null; if (v.correction && v.correction < 100) w.factor = v.correction / 100; else delete w.factor; } say('Wire', before, wire(last));
  if (!same) { changes.push(['Run', total === null ? 'blank' : f(total) + ' m', f(v.branchM) + ' m']); last.lenM = own; }
  const pipe = v.raceway && v.raceway !== 'none' ? v.raceway : null; if (pipe || last.raceway in K.RACEWAY) { say('Conduit', last.raceway || 'none', pipe || 'none'); if (pipe) { last.raceway = pipe; if (v.neutral) last.neutral = true; else delete last.neutral; } else delete last.raceway; }
  return { changes, end, device };
}
/** What the page hands to the drawing: the job and what was entered, for five minutes. The drawing works the job out again, so no size is ever carried as a number to trust. */
const DRAFT = 'ewb.circuit.drawing.v1', KEPT_MS = 300000;
const ref = t => t && typeof t === 'object' && ['drawing', 'item'].every(k => typeof t[k] === 'string' && t[k] && t[k].length < 61) ? { drawing: t.drawing, item: t.item } : null;
const pack = (r, now = Date.now(), target = null) => r && r.complete && ['load-circuit', 'motor-circuit'].includes(r.job) ? JSON.stringify({ v: 1, job: r.job, version: r.version, ...(ref(target) ? { target: ref(target) } : {}), values: Object.fromEntries(Object.entries(r.entered).filter(([, x]) => x !== null)), until: now + KEPT_MS }) : null;
function unpack(raw, now = Date.now()) {
  try { if (typeof raw !== 'string' || raw.length > 2048) return null; const x = JSON.parse(raw), job = X.job(x.job); if (x.v !== 1 || !job || !['load-circuit', 'motor-circuit'].includes(x.job) || job.version !== x.version || !Number.isSafeInteger(x.until) || x.until <= now || x.until > now + KEPT_MS || !x.values || typeof x.values !== 'object') return null; const r = X.solve(job, x.values); return r.complete ? 'target' in x ? ref(x.target) ? { ...r, target: ref(x.target) } : null : r : null; } catch (e) { return null; }
}
X.drawing = Object.freeze({ key: DRAFT, openKey: 'ewb.circuit.open.v1', draw, fits, read, update, pack, unpack });
if (node) module.exports = X;
})(typeof globalThis === 'object' ? globalThis : this);
