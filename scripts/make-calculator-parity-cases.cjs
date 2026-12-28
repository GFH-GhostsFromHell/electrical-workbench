'use strict';
// Repeatable input cases for OfflineCalculatorParityTest and offline-calculators.test.cjs. Answers are filled in by the Java test.
const fs = require('node:fs'), path = require('node:path');
let seed = 20261224;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = list => list[Math.floor(rand() * list.length)], chance = p => rand() < p;
const n = (low, high, digits = 1) => Number((low + (high - low) * rand() ** 2).toFixed(digits));
const bool = () => chance(.5), volts = () => pick([120, 208, 240, 347, 480, 600]), phases = () => pick([1, 3, 3, 3]), metal = () => pick(['COPPER', 'ALUMINUM', 'Copper', 'Aluminum']);
const many = (low, high, make) => Array.from({ length: low + Math.floor(rand() * (high - low + 1)) }, make);
const shapes = {
  'conductor-review': () => ({ requiredLoadA: n(5, 500), tableAmpacityA: n(15, 600), terminationTemperatureC: pick([60, 75, 75, 90]), insulationTemperatureC: pick([75, 90, 90]), ambientCorrection: n(.4, 1, 2), groupingCorrection: n(.5, 1, 2), tableReference: pick(['TABLE_1', 'TABLE_2', 'TABLE_3', 'TABLE_4']) }),
  'transformer': () => ({ kva: n(1, 3000), primaryVoltage: volts(), secondaryVoltage: volts(), phases: phases(), designFactor: 1.25, primaryOcpdFactor: pick([1.25, 1.5, 3]), secondaryOcpdFactor: 1.25 }),
  'motor': () => ({ flc: n(1, 400), conductorFactor: 1.25, overloadFactor: pick([1.15, 1.25]), ocpdFactor: pick([1.5, 1.75, 2, 2.5, 3, 13]), disconnectFactor: 1.15, ocpdDeviceType: pick(['TIME_DELAY_FUSE', 'NON_TIME_DELAY_FUSE', 'INVERSE_TIME_BREAKER', 'INSTANTANEOUS_TRIP', 'other', null]), motorFailsToStart: bool() }),
  'refrigeration': () => ({ rla: n(2, 150), lra: pick([null, 0, n(20, 900)]), mca: pick([null, null, n(10, 200)]), mocp: pick([null, null, n(15, 300, 0)]), motorFailsToStart: bool() }),
  'refrigeration-group': () => ({ compressors: many(1, 6, () => ({ rla: n(2, 90), lra: pick([0, n(20, 500)]), failsToStart: bool(), overloadType: pick(['RELAY', 'OTHER', 'relay', null]) })), otherLoadA: n(0, 30), equipmentMca: pick([null, null, n(10, 300)]), equipmentMocp: pick([null, null, n(15, 400, 0)]), conductorMaterial: metal() }),
  'multi-motor': () => ({ flcs: many(1, 7, () => n(1, 120)), largestConductorFactor: 1.25, largestBranchOcpdFactor: pick([1.75, 2.5]), simultaneousStartExtra: pick([0, 0, .5]) }),
  'multi-motor-detailed': () => ({ motors: many(1, 7, () => ({ flc: n(1, 150), continuous: bool(), dutyFactor: pick([.85, .9, 1.1, 1.4]), branchOcpdFactor: pick([1.5, 1.75, 2.5]), motorType: 'Three phase', deviceType: 'Time-delay fuse' })), simultaneousStartExtra: pick([0, 0, n(0, 80), -5]), conductorMaterial: metal() }),
  'motor-splitter-tap': () => ({ motorFlc: n(1, 150), continuous: bool(), dutyFactor: pick([.85, 1.1, 1.4]), feederAmpacity: n(20, 600), tapLengthM: pick([0, 2, 3, 5, 7.5, 9]), enclosedInMetal: bool(), mechanicallyProtected: bool(), conductorMaterial: metal() }),
  'capacitor-bank': () => ({ kw: n(5, 900), existingPf: n(.6, .85, 2), targetPf: n(.88, 1, 2), voltage: volts(), phases: phases() }),
  'welder': () => ({ ratedInputA: n(5, 200), dutyCycleFactor: n(.4, 1, 2), conductorFactor: 1, ocpdFactor: pick([2, 3]), units: pick([1, 2, 5]), groupDemandFactor: n(.6, 1, 2) }),
  'tap': () => ({ sourceOcpd: n(20, 800, 0), tapAmpacity: n(15, 500), minimumRatio: pick([.1, .3333, 1]), lengthM: pick([0, 3, 7.5]), downstreamOcpd: pick([null, n(15, 400, 0)]) }),
  'conduit-fill': () => { const areas = many(1, 5, () => n(6, 300, 2)); return { racewayArea: n(150, 9000, 1), conductorAreas: areas, counts: areas.map(() => Math.floor(rand() * 9) + 1), maxFillPercent: pick([31, 40, 53]) }; },
  'box-fill': () => ({ boxVolume: n(100, 2000, 0), conductorAllowance: pick([24.6, 28.7, 36.9, 45.1]), insulatedConductors: Math.floor(rand() * 20), deviceEquivalents: pick([0, 2, 4]), bondClampEquivalents: 1 }),
  'service': () => { const loads = many(1, 6, () => n(0, 40000, 0)); return { loadsVA: loads.concat(1200), demandFactors: loads.map(() => pick([.25, .5, .75, 1, 1.25])).concat(1), voltage: volts(), phases: phases(), sparePercent: pick([0, 10, 25]) }; },
  'transformer-dry-worksheet': () => ({ kva: n(1, 3000), primaryVoltage: volts(), secondaryVoltage: volts(), phases: phases() }),
  'transformer-hv-worksheet': () => ({ mva: n(.1, 30, 2), primaryKv: pick([13.8, 27.6, 44, 69]), secondaryKv: pick([.6, 2.4, 4.16, 13.8]), protection: pick(['FUSE', 'BREAKER', null]), protectionFactor: pick([1.5, 3]), material: metal(), wiringMethod: pick(['Direct buried', 'Outdoor', 'Tray']), voltageClass: pick(['25-46 kV', '5-15 kV', null]) }),
  'capacitor-worksheet': () => ({ kvar: n(1, 900), voltage: volts(), phases: phases() }),
  'refrigeration-worksheet': () => ({ rla: n(1, 200), lra: pick([null, 0, n(10, 900)]) }),
  'welder-worksheet': () => ({ kva: n(1, 100), voltage: volts(), ratedPrimaryCurrentA: n(5, 200), dutyFactor: n(.3, 1, 2), type: pick(['TRANSFORMER_ARC', 'RESISTANCE', 'MOTOR_GENERATOR', null]), selectedConductorAmpacity: pick([0, 40, 65, 130]) }),
  'service/residential': () => ({ groundArea: n(30, 300), upperArea: pick([0, n(20, 200)]), basementArea: pick([0, n(20, 200)]), rangeKw: pick([0, 12, 14.5]), roomHeatKw: pick([0, 8, 22]), centralHeatKw: pick([0, 15]), acKw: pick([0, 5]), interlocked: bool(), otherOver1500Kw: pick([0, 4.5, 11]), dedicated100Kw: pick([0, 6]), evseKw: pick([0, 7.7, 9.6]), voltage: 240 }),
  'service/apartment': () => Object.assign({ suites: pick([1, 2, 3, 4, 5, 6, 12, 20, 21, 60]), suiteArea: pick([40, 45, 80, 90, 95, 181]), rangeKw: pick([0, 12, 16]), suiteOtherKw: pick([0, 3]), suiteAcKw: pick([0, 2.5]), suiteInterlocked: bool(), houseLoadKw: n(0, 80), voltage: pick([208, 240, 600]), phases: phases() }, bool() ? { calculatedHeatDemandKw: n(0, 90), evseDemandKw: pick([0, 30]) } : { suiteHeatKw: pick([0, 4, 7]) }),
  'service/school': () => { const area = n(300, 9000, 0); return { totalArea: area, classroomArea: Math.round(area * rand()), otherKw: n(0, 80), heatKw: pick([0, 8, 120]), acKw: pick([0, 60]), interlocked: bool(), evseKw: pick([0, 30]), highPowerCordKw: pick([0, 12]), voltage: volts(), phases: phases() }; },
  'service/hospital': () => { const area = n(300, 9000, 0); return { totalArea: area, highIntensityArea: Math.round(area * rand()), otherKw: n(0, 80), heatKw: pick([0, 8, 120]), acKw: pick([0, 60]), interlocked: bool(), evseKw: pick([0, 30]), highPowerCordKw: pick([0, 12]), voltage: volts(), phases: phases() }; },
  'service/other': () => ({ area: n(50, 5000, 0), wattsPerM2: pick([10, 30, 50]), tableDemand: pick([.7, .9, 1]), specialKw: n(0, 50), heatKw: pick([0, 9, 60]), acKw: pick([0, 25]), interlocked: bool(), motorKw: n(0, 40), evseKw: pick([0, 20]), voltage: volts(), phases: phases(), occupancy: pick(['Office', 'Restaurant', null]) })
};
const cases = [], add = (route, request) => cases.push({ route, request });
for (const [route, make] of Object.entries(shapes)) {
  add(route, {});
  for (let i = 0; i < 24; i++) add(route, make());
  // Each entry once missing, zero and negative, so the defaults and the refusals match too.
  for (const key of Object.keys(make())) {
    if (typeof make()[key] === 'boolean') continue;
    add(route, { ...make(), [key]: null });
    if (typeof make()[key] === 'number') for (const value of [0, -1, 100000]) add(route, { ...make(), [key]: value });
  }
}
// Fixed cases from the calculation audit (docs/CALCULATION_ENGINE_AUDIT.md). Added last so the random cases above do not move.
const tap = { sourceOcpd: 225, sourceConductorAmpacity: 230, tapAmpacity: 100, minimumRatio: 1 / 3, lengthM: 3, downstreamOcpd: 100, mechanicallyProtected: true };
for (const change of [{}, { mechanicallyProtected: false }, { lengthM: null }, { lengthM: 7.5 }, { lengthM: 7.51 }, { lengthM: 50 }, { downstreamOcpd: null }, { downstreamOcpd: 110 }, { tapAmpacity: 70 }, { minimumRatio: .1 }, { sourceConductorAmpacity: null }, { sourceConductorAmpacity: 380 }, { sourceConductorAmpacity: -1 }, { tapAmpacity: 225, downstreamOcpd: 200, lengthM: 50, mechanicallyProtected: false }]) add('tap', { ...tap, ...change });
for (const change of [{ protection: 'FUSE' }, { protection: 'BREAKER' }, { protection: 'FUSE', protectionFactor: 3 }]) add('transformer-hv-worksheet', { mva: 1, primaryKv: 27.6, secondaryKv: .6, ...change });
for (const [kva, primaryVoltage, secondaryVoltage, phases] of [[60, 480, 208, 3], [52, 600, 480, 3], [75, 600, 208, 3], [30, 600, 240, 1], [175, 600, 208, 3]]) add('transformer-dry-worksheet', { kva, primaryVoltage, secondaryVoltage, phases });
for (const [kvar, voltage] of [[25, 600], [115, 480], [900, 600]]) add('capacitor-worksheet', { kvar, voltage, phases: 3 });
add('capacitor-bank', { kw: 100, existingPf: .8, targetPf: .95, voltage: 600, phases: 3 });
add('multi-motor', { flcs: [77, 41, 22, 11] });
// Audit of 2026-12-27: small equipment with no listed device within its limit, and motors that start together.
add('transformer-dry-worksheet', { kva: 3, primaryVoltage: 600, secondaryVoltage: 208, phases: 3 });
add('transformer-hv-worksheet', { mva: .1, primaryKv: 27.6, secondaryKv: .6, protection: 'BREAKER' });
add('capacitor-worksheet', { kvar: 3, voltage: 600, phases: 3 });
add('capacitor-bank', { kw: 5, existingPf: .8, targetPf: .95, voltage: 600, phases: 3 });
const motor = (flc, startsTogether, branchOcpdFactor = 1.75) => ({ flc, continuous: true, branchOcpdFactor, startsTogether });
for (const motors of [[motor(40, true), motor(40, true), motor(10, false)], [motor(40, true), motor(40, false)], [motor(40, true, 1.75), motor(20, true, 2.5), motor(10, false)], [motor(30, true, 3), motor(30, true, 3), motor(30, true, 3)], [motor(2, true), motor(3, true)]]) add('multi-motor-detailed', { motors });
add('multi-motor-detailed', { motors: [motor(40, false), motor(40, false), motor(10, false)], simultaneousStartExtra: 500 });
fs.writeFileSync(path.join(__dirname, '../portal/src/test/resources/calculator-parity.json'), '[\n' + cases.map(c => JSON.stringify(c)).join(',\n') + '\n]\n');
console.log(cases.length + ' cases for ' + Object.keys(shapes).length + ' calculators written. Now record the answers with OfflineCalculatorParityTest.');
