/*
 * CEC worksheet arithmetic for the apps, so the calculators and their pictures work without a connection.
 * It mirrors ElectricalCalculatorService, WorksheetCalculatorService, ServiceCalculationService and the
 * request defaults in their resources. offline-calculators.test.cjs compares every route with answers
 * recorded from the Java code (OfflineCalculatorParityTest); change both sides together.
 *
 * In an app the answer always comes from here. In a normal browser the server answers, and this is used
 * only when the server cannot be reached.
 */
(function (root) {
'use strict';
const EDITION = 'CEC_2024', UNVERIFIED = 'AUTHORIZED_TABLE_VERIFICATION_REQUIRED', SQRT3 = Math.sqrt(3);
const CU = [['14 AWG', 20], ['12 AWG', 25], ['10 AWG', 35], ['8 AWG', 50], ['6 AWG', 65], ['4 AWG', 85], ['3 AWG', 100], ['2 AWG', 115], ['1 AWG', 130], ['1/0 AWG', 150], ['2/0 AWG', 175], ['3/0 AWG', 200], ['4/0 AWG', 230], ['250 kcmil', 255], ['300 kcmil', 285], ['350 kcmil', 310], ['400 kcmil', 335], ['500 kcmil', 380], ['600 kcmil', 420], ['750 kcmil', 475], ['1000 kcmil', 545]];
const AL = [['12 AWG', 20], ['10 AWG', 30], ['8 AWG', 40], ['6 AWG', 50], ['4 AWG', 65], ['3 AWG', 75], ['2 AWG', 90], ['1 AWG', 100], ['1/0 AWG', 120], ['2/0 AWG', 135], ['3/0 AWG', 155], ['4/0 AWG', 180], ['250 kcmil', 205], ['300 kcmil', 230], ['350 kcmil', 250], ['400 kcmil', 270], ['500 kcmil', 310], ['600 kcmil', 340], ['750 kcmil', 385], ['1000 kcmil', 445]];
const RATINGS = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000, 5000, 6000];
// Common disconnect switch sizes, which are not the fuse and breaker sizes.
const DISCONNECTS = [30, 60, 100, 200, 400, 600, 800, 1200, 1600, 2000, 2500, 3000, 4000];
const SERVICES = [60, 100, 125, 150, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000];

const bad = message => { throw new RangeError(message); };
const rd = v => Math.round(v * 100) / 100;
const fin = Number.isFinite;
const missing = v => v === null || v === undefined || v === '';
const num = v => { if (missing(v)) return null; const n = Number(v); return Number.isNaN(n) ? bad('Enter a valid number.') : n; };
const n0 = v => num(v) ?? 0, dv = (v, d) => num(v) ?? d, whole = (v, d) => { const n = num(v); return n === null ? d : Math.trunc(n); };
const yes = v => v === true;
const text = v => missing(v) ? null : String(v);
const pos = (v, name) => { if (!fin(v) || v <= 0) bad(name + ' must be finite and greater than zero'); };
const positive = (v, name) => { if (v <= 0) bad(name + ' must be greater than zero'); };
const phase = p => { if (p !== 1 && p !== 3) bad('Phases must be 1 or 3'); };
const factor = (v, name) => { if (v <= 0 || v > 5) bad(name + ' invalid'); };
const checked = (v, name) => fin(v) && v > 0 ? v : bad(name + ' is outside the supported finite worksheet range');
const notAbove = a => RATINGS.reduce((best, v) => v <= a ? v : best, RATINGS[0]);
const within = a => a < RATINGS[0] ? null : notAbove(a); // null when even 15 A is over the limit
const nextUp = a => RATINGS.find(v => v >= a) ?? Math.ceil(a);
const disconnectFor = a => DISCONNECTS.find(v => v >= a) ?? Math.ceil(a);
const next = a => { if (!fin(a) || a <= 0) bad('OCPD demand must be positive and finite.'); return RATINGS.find(v => v >= a) ?? bad('OCPD exceeds available worksheet standard-rating dataset; verify a supported device independently.'); };
const amps = (va, v, p) => p === 3 ? va / (SQRT3 * v) : va / v;

function cond(a, material) {
  const aluminum = String(material || '').toUpperCase() === 'ALUMINUM', row = (aluminum ? AL : CU).find(r => r[1] >= a);
  return { material: aluminum ? 'Aluminum' : 'Copper', size: row ? row[0] : 'Above worksheet dataset', ampacityA: row ? row[1] : 0, found: !!row, candidateOnly: true, codeComplianceVerified: false,
    basis: 'UNADJUSTED 75°C raceway/cable example only — terminal temperature not verified',
    requiredReview: row ? 'Confirm applicable 60°C/75°C terminal column, Table 5A/5C corrections, wiring method, and protection.' : 'Use appropriate CEC conductor tables and verified termination limits.' };
}
function base(calculator, r) {
  const edition = missing(r.edition) || !String(r.edition).trim() ? EDITION : r.edition;
  if (edition !== EDITION) bad('Unsupported code edition');
  return { edition, dataRevision: 'starter-3', calculator, referenceProfileId: 'OESC_ON_2024', numericDatasetVerificationStatus: UNVERIFIED, numericDatasetVerified: false, codeComplianceVerified: false };
}
const sheet = calculator => ({ edition: EDITION, calculator });
function transformerOcpd(out, side, a, f) {
  if (!fin(a) || a <= 0) bad('OCPD limit must be finite and positive');
  const standard = a < 15 ? null : notAbove(a);
  out[side + 'OcpdCalculatedA'] = rd(a); out[side + 'OcpdStandardA'] = standard; out[side + 'NoListedStandardWithinLimit'] = standard === null; out[side + 'OcpdFactor'] = rd(f);
}
function nextStandardCandidate(limit) {
  for (const rating of RATINGS) { if (Math.abs(rating - limit) < 1e-8) return null; if (rating > limit) return rating; }
  return null;
}

const routes = {
  'conductor-review'(r) {
    const load = n0(r.requiredLoadA), table = n0(r.tableAmpacityA), term = whole(r.terminationTemperatureC, 0), ins = whole(r.insulationTemperatureC, 0), ambient = n0(r.ambientCorrection), group = n0(r.groupingCorrection);
    const out = base('CONDUCTOR_REVIEW', r);
    pos(load, 'Required/design load'); pos(table, 'Termination-column table ampacity');
    if (![60, 75, 90].includes(term)) bad('Select a verified termination-temperature column: 60, 75 or 90 C.');
    if (![60, 75, 90].includes(ins)) bad('Conductor insulation rating must be 60, 75 or 90 C.');
    if (ins < term) bad('Insulation temperature rating cannot be lower than the selected termination column.');
    if (!['TABLE_1', 'TABLE_2', 'TABLE_3', 'TABLE_4'].includes(r.tableReference)) bad('Choose the appropriate CEC conductor ampacity Table 1, 2, 3 or 4.');
    if (!fin(ambient) || ambient <= 0 || ambient > 1) bad('Ambient correction factor must be positive and no greater than 1; choose a verified factor.');
    if (!fin(group) || group <= 0 || group > 1) bad('Grouping correction factor must be positive and no greater than 1; choose a verified factor.');
    const corrected = checked(table * ambient * group, 'Corrected conductor ampacity'), meets = corrected + 1e-9 >= load;
    return Object.assign(out, { tableReference: r.tableReference.replace('_', ' '), selectedTerminationTemperatureC: term, conductorInsulationTemperatureC: ins, enteredTerminationColumnAmpacityA: rd(table),
      ambientCorrectionFactor: rd(ambient), groupingCorrectionFactor: rd(group), combinedCorrectionFactor: rd(ambient * group), adjustedAmpacityA: rd(corrected), requiredLoadA: rd(load), marginA: rd(corrected - load),
      meetsEnteredLoadArithmetically: meets, codeComplianceVerified: false, terminationMarkingVerified: false,
      status: meets ? 'ARITHMETIC CHECK ONLY — FIELD VERIFICATION REQUIRED' : 'FAIL — ENTERED DESIGN LOAD EXCEEDS CORRECTED AMPACITY',
      reference: 'CEC 2024 Rules 4-004 and 4-006; Tables 1 to 4 and applicable adjustment/correction tables (including Tables 5A and 5C).',
      note: 'Provide the ampacity from the selected 60/75/90 C TERMINATION temperature column, not the 90 C insulation column unless terminals are specifically permitted at 90 C. Use verified factors for the installation; this arithmetic result is NOT an approved conductor selection. Confirm markings or applicable Rule 4-006 defaults, raceway/cable method, actual load, neutral counting, equipment limits, bonding, overcurrent protection and voltage drop.' });
  },
  'transformer'(r) {
    const kva = n0(r.kva), pv = n0(r.primaryVoltage), sv = n0(r.secondaryVoltage), ph = whole(r.phases, 3), cf = dv(r.designFactor, 1.25), pof = dv(r.primaryOcpdFactor, 1.25), sof = dv(r.secondaryOcpdFactor, 1.25);
    const out = base('TRANSFORMER', r);
    pos(kva, 'kVA'); pos(pv, 'Primary voltage'); pos(sv, 'Secondary voltage'); phase(ph); pos(cf, 'Conductor design factor'); pos(pof, 'Primary protection factor'); pos(sof, 'Secondary protection factor');
    const ip = checked(amps(kva * 1000, pv, ph), 'Primary current'), is = checked(amps(kva * 1000, sv, ph), 'Secondary current');
    const pa = checked(ip * cf, 'Primary conductor ampacity'), sa = checked(is * cf, 'Secondary conductor ampacity'), pl = checked(ip * pof, 'Primary OCPD calculation'), sl = checked(is * sof, 'Secondary OCPD calculation');
    Object.assign(out, { formula: ph === 3 ? 'I = kVA × 1000 ÷ (√3 × V)' : 'I = kVA × 1000 ÷ V', voltageRatio: rd(checked(pv / sv, 'Voltage ratio')), primaryCurrentA: rd(ip), secondaryCurrentA: rd(is), requiredPrimaryAmpacityA: rd(pa), requiredSecondaryAmpacityA: rd(sa),
      primaryConductorStarter: cond(pa), secondaryConductorStarter: cond(sa), conductorSelectionVerified: false, terminationTemperatureChecked: false });
    transformerOcpd(out, 'primary', pl, pof); transformerOcpd(out, 'secondary', sl, sof);
    return Object.assign(out, { primaryNextStandardCandidateA: nextStandardCandidate(pl), nextStandardExceptionVerified: false, ocpdSelectionStatus: 'CONSERVATIVE_STANDARD_AT_OR_BELOW_INPUT_LIMIT', codeReviewRequired: true,
      reference: 'CEC 2024 Rules 26-250 or 26-254 (protection depends on transformer arrangement), 26-256 (conductor ampacity) and Rules 14-100/14-104',
      note: 'PRELIMINARY ONLY. Standard OCPD ratings shown do not exceed the supplied calculation. For a qualifying low-voltage dry-type primary device, Rule 26-254(3) may permit the next standard size; that exception is NOT automatically applied here, and cannot be assumed for secondary protection. Verify transformer type, voltage, primary-only versus primary-and-secondary protection, device type, equipment markings, conductor terminal ratings and applicable Ontario amendments. Conductor lookup is a simplified 75°C copper worksheet, NOT a finished installation design.' });
  },
  'motor'(r) {
    const flc = n0(r.flc), cf = dv(r.conductorFactor, 1.25), of = dv(r.overloadFactor, 1.15), oc = dv(r.ocpdFactor, 1.75), df = dv(r.disconnectFactor, 1.15), fails = yes(r.motorFailsToStart);
    const out = base('MOTOR', r);
    pos(flc, 'Motor FLC'); pos(cf, 'Conductor factor'); pos(of, 'Overload factor'); pos(oc, 'Branch OCPD factor'); pos(df, 'Disconnect factor');
    const conductor = checked(flc * cf, 'Required conductor ampacity'), overload = checked(flc * of, 'Overload setting'), disconnect = checked(flc * df, 'Disconnect minimum'), calc = checked(flc * oc, 'Motor branch OCPD calculation');
    const minimum = calc < 15, normal = notAbove(calc), device = (text(r.ocpdDeviceType) || '').toUpperCase(); let selected = normal;
    Object.assign(out, { requiredConductorAmpacityA: rd(conductor), starterConductor: cond(conductor), conductorSelectionVerified: false, terminationTemperatureChecked: false, overloadSettingA: rd(overload), disconnectMinimumA: rd(disconnect),
      branchOcpdCalculatedA: rd(calc), branchOcpdNormalStandardA: normal, branchOcpdFactor: rd(oc), minimum15AExceptionApplied: minimum, motorFailsToStart: fails });
    if (fails && !device.startsWith('INSTANTANEOUS')) {
      const candidate = RATINGS.find(v => v > normal) ?? normal;
      const ceiling = device === 'TIME_DELAY_FUSE' ? flc * 2.25 : device === 'NON_TIME_DELAY_FUSE' ? flc * (candidate <= 600 ? 4 : 3) : device === 'INVERSE_TIME_BREAKER' ? flc * (candidate <= 100 ? 4 : 3) : 0;
      const allowed = candidate > normal && candidate <= ceiling + 1e-9;
      // The most the starting rule allows. A breaker's percentage changes at 100 A and a non-time-delay fuse's at 600 A, so each size is tested by its own limit.
      const most = RATINGS.filter(v => v <= (device === 'TIME_DELAY_FUSE' ? flc * 2.25 : device === 'NON_TIME_DELAY_FUSE' ? flc * (v <= 600 ? 4 : 3) : device === 'INVERSE_TIME_BREAKER' ? flc * (v <= 100 ? 4 : 3) : 0) + 1e-9).pop() ?? null;
      Object.assign(out, { branchOcpdNextStandardCandidateA: candidate, startingReliefCeilingA: rd(ceiling), startingReliefAllowed: allowed, startingReliefMaximumStandardA: allowed ? most : null });
      if (allowed) selected = candidate;
      else if (ceiling <= 0) out.startingReliefNote = 'No recognized device type was supplied; Rule 28-200(4) starting relief cannot be established.';
    } else if (fails) Object.assign(out, { startingReliefAllowed: false, startingReliefNote: 'Instantaneous-trip motor protection follows Rule 28-210 rather than Rule 28-200(4) next-size relief.' });
    return Object.assign(out, { branchOcpdStandardA: selected, startingReliefApplied: fails && selected !== normal, codeReviewRequired: true,
      reference: 'CEC 2024 Rules 28-200 and 28-210, Table 29 and standard device ratings (Table 13), as applicable',
      note: minimum ? 'The normal 15 A worksheet result uses the explicit minimum-device exception in Rule 28-200(3)(a); verify equipment markings and suitability. Other motor overload, conductor, disconnect and protection factors are user-selected inputs, not independently code-approved by this worksheet.'
        : fails ? 'Starting relief is a conditional check, not authorization to increase protection. Verify motor starting behaviour, device type, motor table current, Table 29 and applicable equipment markings.'
        : 'Normal branch OCPD shown does not exceed the entered Table 29 calculation. Factor inputs and nameplate/table basis require independent confirmation.' });
  },
  'refrigeration'(r) {
    const rla = n0(r.rla), lra = num(r.lra), mca = num(r.mca), mocp = num(r.mocp), cf = dv(r.conductorFactor, 1.25), of = dv(r.overloadFactor, 1.25), fails = yes(r.motorFailsToStart);
    const out = base('REFRIGERATION', r); pos(rla, 'RLA');
    const given = lra !== null && lra > 0, locked = given ? lra : rla * 6, hasMca = mca !== null && mca > 0, hasMocp = mocp !== null && mocp > 0, ca = hasMca ? mca : rla * cf, op = hasMocp ? mocp : locked * (fails ? .65 : .5);
    return Object.assign(out, { rlaA: rd(rla), lraA: rd(locked), lraWasDerived: !given, motorFailsToStart: fails, mcaProvided: hasMca, mocpProvided: hasMocp, minimumCircuitAmpacityA: rd(ca), starterConductor: cond(ca), overloadWorksheetA: rd(rla * of),
      ocpdCalculationBasis: hasMocp ? 'Equipment nameplate MOCP' : fails ? '65% of LRA failed-start maximum' : '50% of LRA normal maximum', ocpdCalculatedA: rd(op), ocpdStandardA: hasMocp ? rd(op) : Math.max(15, notAbove(op)),
      reference: 'CEC 2024 Rules 28-704, 28-706, 28-708 and 28-710; marked equipment MCA/MOCP values take priority where applicable',
      note: hasMca || hasMocp ? 'Marked equipment MCA/MOCP values are used where entered. Verify the equipment nameplate and manufacturer instructions.' : 'When no MOCP is marked, this worksheet uses the refrigerant motor-compressor LRA protection path: 50% LRA normally, or up to 65% LRA when the normal device will not permit starting. Blank LRA is derived as 6 × RLA for worksheet practice only.' });
  },
  'refrigeration-group'(r) {
    const list = r.compressors || [], other = dv(r.otherLoadA, 0), mca = num(r.equipmentMca), mocp = num(r.equipmentMocp), out = base('MULTI_REFRIGERATION', r);
    if (!list.length) bad('Enter at least one refrigerant motor-compressor');
    if (other < 0) bad('Other load current cannot be negative');
    let sum = 0, largest = 0, highest = 0, at = -1;
    const items = list.map((c, i) => {
      const rla = n0(c.rla), lra = dv(c.lra, 0), relay = (text(c.overloadType) || 'RELAY').toUpperCase() === 'RELAY'; pos(rla, 'Compressor RLA');
      const locked = lra > 0 ? lra : rla * 6, limit = locked * (yes(c.failsToStart) ? .65 : .5), branch = Math.max(15, notAbove(limit));
      if (branch > highest) { highest = branch; at = i; }
      sum += rla; largest = Math.max(largest, rla);
      return { compressor: i + 1, rlaA: rd(rla), lraA: rd(locked), lraWasDerived: lra <= 0, failsToStart: yes(c.failsToStart), branchConductorMinimumA: rd(rla * 1.25), branchOcpdMaximumCalculatedA: rd(limit), branchOcpdStandardMaximumA: branch,
        overloadType: relay ? 'Current-responsive overload relay' : 'Other overload device / fuse', overloadMaximumA: rd(relay ? rla * 1.4 : rla * 1.25) };
    });
    const derived = largest * 1.25 + (sum - largest) + other, hasMca = mca !== null && mca > 0, supply = hasMca ? mca : derived, rest = at >= 0 ? sum - n0(list[at].rla) : sum, ocpd = highest + rest + other, standard = notAbove(ocpd), hasMocp = mocp !== null && mocp > 0;
    return Object.assign(out, { compressorCount: list.length, compressors: items, totalCompressorRlaA: rd(sum), largestCompressorRlaA: rd(largest), otherMotorOrLoadCurrentA: rd(other), derivedMinimumCircuitAmpacityA: rd(derived), equipmentMcaProvided: hasMca,
      minimumSupplyAmpacityA: rd(supply), minimumSupplyConductor: cond(supply, r.conductorMaterial), highestIndividualBranchOcpdA: rd(highest), derivedGroupOcpdMaximumA: rd(ocpd), derivedGroupOcpdStandardMaximumA: standard, equipmentMocpProvided: hasMocp,
      selectedMaximumOcpdA: rd(hasMocp ? mocp : standard), groupDisconnectMinimumCurrentA: rd(largest * 1.15 + (sum - largest) + other),
      reference: 'CEC 2024 Rules 28-700, 28-706, 28-708, 28-710 and 28-714, with the general Section 28 group/feeder rules including 28-108 and 28-204 as applicable',
      note: hasMca || hasMocp ? 'Marked equipment MCA/MOCP values are used where entered. Verify the equipment nameplate and manufacturer instructions before field selection.' : 'Worksheet group sizing uses 125% of the largest compressor RLA plus the other compressor RLA values and entered other loads. Group OCPD uses the highest permitted individual compressor branch OCPD plus the other simultaneous loads. Verify equipment markings because packaged HVAC/refrigeration equipment can provide governing MCA/MOCP values.' });
  },
  'multi-motor'(r) {
    const list = (r.flcs || []).map(n0), cf = dv(r.largestConductorFactor, 1.25), oc = dv(r.largestBranchOcpdFactor, 1.75), ss = dv(r.simultaneousStartExtra, 0), out = base('MULTI_MOTOR', r);
    if (!list.length) bad('Enter motor FLC values');
    let sum = 0, largest = 0; for (const v of list) { pos(v, 'Motor FLC'); sum += v; largest = Math.max(largest, v); }
    const others = sum - largest, extra = largest * ss, feeder = largest * cf + others, protection = largest * oc + others + extra;
    return Object.assign(out, { motorCount: list.length, largestMotorFLC_A: rd(largest), otherMotorsFLC_A: rd(others), simultaneousStartExtraA: rd(extra), feederAmpacityA: rd(feeder), starterFeederConductor: cond(feeder), feederOcpdCalculatedA: rd(protection), feederOcpdStandardA: notAbove(protection),
      reference: 'CEC 2024 Rule 28-204 and related Section 28 feeder/OCPD rules', note: 'Simultaneous-start allowance is explicit and should be zero unless the applicable design requires it.' });
  },
  'multi-motor-detailed'(r) {
    const list = r.motors || [], start = dv(r.simultaneousStartExtra, 0), out = base('MULTI_MOTOR_DETAILED', r);
    if (!list.length) bad('Enter at least one motor');
    let largest = 0, continuous = 0, partial = 0, total = 0, highest = 0, at = -1;
    const items = list.map((m, i) => {
      const flc = n0(m.flc), cont = yes(m.continuous), duty = cont ? 1 : dv(m.dutyFactor, 1); pos(flc, 'Motor FLC');
      if (!cont && duty <= 0) bad('Select a valid Table 27 duty factor for each non-continuous motor');
      const calc = flc * dv(m.branchOcpdFactor, 1.75), standard = notAbove(calc), limit = Math.max(15, calc);
      if (limit > highest) { highest = limit; at = i; }
      total += flc; if (cont) { continuous += flc; largest = Math.max(largest, flc); } else partial += flc * duty;
      return { motor: i + 1, motorType: m.motorType ?? null, deviceType: m.deviceType ?? null, flcA: rd(flc), duty: cont ? 'Continuous' : 'Non-continuous', dutyFactor: rd(duty), branchOcpdCalculatedA: rd(calc), branchOcpdStandardMaxA: standard };
    });
    const feeder = (largest > 0 ? continuous + .25 * largest : 0) + partial, others = at >= 0 ? total - n0(list[at].flc) : total, normal = highest + others, cap = 3 * feeder, extra = Math.max(0, start);
    // Rule 28-204(2) holds any starting increase to 300% of the feeder wire ampacity.
    const protection = extra > 0 ? Math.min(normal + extra, Math.max(normal, cap)) : normal;
    // Motors that start together count as one motor of their total current. Of different device limits, the lowest is used.
    const group = list.filter(m => yes(m.startsTogether)), together = group.length > 1, startSum = group.reduce((a, m) => a + n0(m.flc), 0), startFactor = Math.min(...group.map(m => dv(m.branchOcpdFactor, 1.75)));
    const startLimit = together ? Math.min(Math.max(normal, Math.max(15, startSum * startFactor) + total - startSum), Math.max(normal, cap)) : 0;
    return Object.assign(out, { motorCount: list.length, motors: items, splitterSupplyAmpacityA: rd(feeder), minimumSplitterSupplyConductor: cond(feeder, r.conductorMaterial), highestPermittedMotorBranchOcpdA: rd(highest), feederOcpdCalculatedMaximumA: rd(protection), feederOcpdStandardMaximumA: notAbove(protection), simultaneousStartExtraA: rd(extra), simultaneousStartMotorCount: together ? group.length : 0, simultaneousStartCalculatedMaximumA: together ? rd(startLimit) : null, simultaneousStartStandardMaximumA: together ? notAbove(startLimit) : null,
      reference: 'CEC 2024 Rules 28-108 and 28-204; non-continuous motor conductor contributions use the selected Table 27 duty factor',
      note: 'Splitter supply conductor sizing uses 125% of the largest continuous-duty motor plus the other continuous-duty motor FLCs, with Table 27 calculated contributions for non-continuous motors. Feeder OCPD adds the FLC of the other motors in operation to the highest calculated branch limit, before that limit is rounded to a standard size. The start-together maximum applies only when the normal device will not let those motors start; it is held to 300% of the feeder ampacity.' });
  },
  'motor-splitter-tap'(r) {
    const flc = n0(r.motorFlc), cont = yes(r.continuous), duty = dv(r.dutyFactor, 1.25), feeder = n0(r.feederAmpacity), len = dv(r.tapLengthM, 0), out = base('MOTOR_SPLITTER_TAP', r);
    pos(flc, 'Motor FLC'); pos(feeder, 'Feeder/splitter supply ampacity');
    if (len < 0) bad('Tap length cannot be negative');
    if (!cont && duty <= 0) bad('Select a valid Table 27 duty factor');
    const branch = flc * (cont ? 1.25 : duty); let required = feeder, path = 'Full feeder ampacity required', exception = false;
    if (len <= 3 && yes(r.enclosedInMetal)) { required = branch; path = 'Rule 28-110(2)(a): ≤3 m and enclosed in metal'; exception = true; }
    else if (len <= 7.5 && yes(r.mechanicallyProtected)) { required = Math.max(branch, feeder / 3); path = 'Rule 28-110(2)(b): ≤7.5 m, ≥1/3 feeder ampacity, mechanically protected'; exception = true; }
    return Object.assign(out, { motorFlcA: rd(flc), motorBranchMinimumAmpacityA: rd(branch), feederSplitterSupplyAmpacityA: rd(feeder), oneThirdFeederAmpacityA: rd(feeder / 3), tapLengthM: rd(len), shortTapExceptionQualified: exception, appliedRulePath: path, minimumTapAmpacityA: rd(required), minimumTapConductor: cond(required, r.conductorMaterial),
      reference: 'CEC 2024 Rule 28-110(2), with Rule 28-106/28-108 motor conductor calculations as applicable',
      note: len <= 3 ? 'For the ≤3 m exception, the tap must be enclosed in metal. If that condition is not met, this worksheet falls back to feeder ampacity.' : len <= 7.5 ? 'For the ≤7.5 m exception, the tap must be suitably protected from mechanical damage and cannot be less than one-third of feeder ampacity or the applicable motor/branch calculation, whichever is greater.' : 'Tap exceeds 7.5 m; the short feeder-tap exceptions in Rule 28-110(2) are not available.' });
  },
  'capacitor-bank'(r) {
    const kw = n0(r.kw), p1 = n0(r.existingPf), p2 = n0(r.targetPf), v = n0(r.voltage), ph = whole(r.phases, 3), cf = dv(r.conductorFactor, 1.35), oc = dv(r.ocpdFactor, 2.5), out = base('CAPACITOR_BANK', r);
    pos(kw, 'kW'); pos(v, 'Voltage'); phase(ph); if (p1 <= 0 || p1 > 1 || p2 <= p1 || p2 > 1) bad('Power factors are invalid');
    const kvar = kw * (Math.tan(Math.acos(p1)) - Math.tan(Math.acos(p2))), a = amps(kvar * 1000, v, ph);
    return Object.assign(out, { formula: 'kvar = kW × [tan(cos⁻¹ PF1) − tan(cos⁻¹ PF2)]', requiredKvar: rd(kvar), capacitorCurrentA: rd(a), requiredConductorAmpacityA: rd(a * cf), starterConductor: cond(a * cf), capacitorOcpdCalculatedA: rd(a * oc), capacitorOcpdStandardA: within(a * oc), capacitorOcpdFactor: rd(oc),
      reference: 'CEC 2024 capacitor installation/protection rules and applicable conductor/OCPD requirements', note: 'Check manufacturer requirements, inrush/switching and harmonics before final selection.' });
  },
  'welder'(r) {
    const a = n0(r.ratedInputA), duty = dv(r.dutyCycleFactor, 1), cf = dv(r.conductorFactor, 1), oc = dv(r.ocpdFactor, 2), units = whole(r.units, 1), group = dv(r.groupDemandFactor, 1), out = base('WELDER', r);
    pos(a, 'Input current'); if (units < 1) bad('Welder count must be at least 1');
    const each = a * duty * cf, total = each * units * group, limit = a * oc; next(limit); // refuses a limit that is not positive or is past the list
    return Object.assign(out, { effectiveConductorLoadEachA: rd(each), groupConductorLoadA: rd(total), starterGroupConductor: cond(total), singleWelderOcpdCalculatedA: rd(a * oc), singleWelderOcpdStandardA: within(limit),
      reference: 'CEC 2024 welder rules and duty-cycle/demand tables as applicable', note: 'Enter validated CEC duty-cycle/group-demand factors; they are not hard-coded in this starter dataset.' });
  },
  'tap'(r) {
    const src = n0(r.sourceOcpd), ta = n0(r.tapAmpacity), ratio = dv(r.minimumRatio, 1 / 3), len = num(r.lengthM), down = num(r.downstreamOcpd), guarded = yes(r.mechanicallyProtected), feeder = num(r.sourceConductorAmpacity), out = base('TAPS', r);
    pos(src, 'Source OCPD'); pos(ta, 'Tap ampacity');
    if (!fin(ratio) || ratio <= 0 || ratio > 1) bad('Enter a finite tap ratio greater than zero and no more than 1.');
    if (len !== null && (!fin(len) || len < 0)) bad('Tap length must be finite and cannot be negative.');
    if (down !== null && (!fin(down) || down <= 0)) bad('If a downstream OCPD is entered, its rating must be finite and positive.');
    if (feeder !== null && (!fin(feeder) || feeder <= 0)) bad('If the feeder wire ampacity is entered, it must be finite and positive.');
    // One-third is measured from the larger conductor being tapped, not from its fuse or breaker.
    const required = checked((feeder ?? src) * ratio, 'Minimum tap ampacity'), p = ta >= required, q = down === null || down <= ta;
    // A wire rated for the source device is not a reduced-size tap. The 7.5 m limit belongs to the one-third path; other ratios need their own limit looked up.
    const full = ta >= src, third = ratio >= 1 / 3 - 1e-3, known = len !== null && len > 0, fits = full ? true : known && third ? len <= 7.5 + 1e-9 : null, missing = [];
    if (feeder === null) missing.push('Enter the feeder wire ampacity');
    if (!full && !known) missing.push('Enter the tap length'); if (!full && known && !third) missing.push('Look up the length limit for this ratio');
    if (down === null) missing.push('Enter the downstream fuse or breaker'); if (!full && !guarded) missing.push('Confirm the tap is protected from damage');
    const status = !p || !q || fits === false ? 'FAIL' : missing.length ? 'INCOMPLETE' : 'PASS';
    return Object.assign(out, { minimumTapAmpacityA: rd(required), tapLengthM: len === null ? null : rd(len), maximumTapLengthM: full || !third ? null : 7.5, passesRatio: p, passesDownstreamOcpdCheck: q, passesLength: fits, tapStatus: status, missingChecks: missing, overallWorksheetPass: status === 'PASS', lengthRequirementVerified: fits !== null,
      reference: 'CEC 2024 tap-conductor rules (Rule 14-100); select the ratio and maximum-length condition matching the installation',
      note: 'Checks the one-third, 7.5 m feeder-tap path only. PASS means the entered numbers and confirmations fit that path. Terminations, enclosure, the single downstream device and other tap rules must be reviewed separately.' });
  },
  'conduit-fill'(r) {
    const area = n0(r.racewayArea), as = r.conductorAreas, cs = r.counts, pct = dv(r.maxFillPercent, 40), out = base('CONDUIT_FILL', r); pos(area, 'Raceway area');
    if (!fin(pct) || pct <= 0 || pct > 100) bad('Entered maximum fill percentage must be finite and between 0 and 100.');
    if (!as || !cs || as.length !== cs.length || !as.length || as.length > 200) bad('Provide 1–200 matching conductor areas and count groups.');
    let used = 0, total = 0;
    as.forEach((raw, i) => { const a = num(raw), c = whole(cs[i], null);
      if (a === null || !fin(a) || a <= 0) bad('Every conductor area must be finite and positive.');
      if (c === null || c < 0 || c > 10000) bad('Each conductor count must be between 0 and 10,000.');
      used += a * c; total += c; });
    if (!total) bad('Enter at least one conductor.');
    checked(used, 'Occupied raceway area'); const allowed = checked(area * pct / 100, 'Allowed raceway area'), actual = used / area * 100;
    if (!fin(actual) || !fin(allowed - used)) bad('Raceway fill is outside the supported numeric range.');
    return Object.assign(out, { totalConductors: total, usedArea: rd(used), allowedArea: rd(allowed), spareArea: rd(allowed - used), actualFillPercent: rd(actual), passes: used <= allowed,
      reference: 'CEC 2024 raceway fill rules/tables using matching raceway and conductor areas', note: 'Pass/fail reflects the user-entered maximum fill percentage only. Verify the wiring method, actual conductor and raceway dimensional data, applicable Section 12 rules and special conditions.' });
  },
  'box-fill'(r) {
    const vol = n0(r.boxVolume), allow = n0(r.conductorAllowance), c = whole(r.insulatedConductors, 0), d = whole(r.deviceEquivalents, 0), b = whole(r.bondClampEquivalents, 0), out = base('BOX_FILL', r);
    pos(vol, 'Box internal volume'); pos(allow, 'Volume per equivalent');
    if ([c, d, b].some(v => v < 0 || v > 10000)) bad('Box-fill equivalent counts must be between 0 and 10,000.');
    const eq = c + d + b; if (!eq) bad('Enter at least one box-fill equivalent.');
    const req = checked(allow * eq, 'Required box volume'); if (!fin(vol - req)) bad('Remaining box volume is outside the supported numeric range.');
    return Object.assign(out, { totalEquivalents: eq, requiredVolume: rd(req), remainingVolume: rd(vol - req), passes: vol >= req,
      reference: 'CEC 2024 box-fill rules and conductor/device/bond allowances', note: 'This is a user-entered volume/allowance arithmetic check; verify actual approved enclosure volume and applicable CEC device, fitting, bonding and conductor equivalencies.' });
  },
  'service'(r) {
    const loads = r.loadsVA, dfs = r.demandFactors, v = n0(r.voltage), ph = whole(r.phases, 1), spare = dv(r.sparePercent, 0), out = base('SERVICE', r); pos(v, 'Service voltage'); phase(ph);
    if (!loads || !dfs || loads.length !== dfs.length || !loads.length || loads.length > 500) bad('Provide 1–500 matching load and demand-factor values.');
    if (!fin(spare) || spare < 0 || spare > 100) bad('Entered spare capacity percentage must be 0–100.');
    let connected = 0, demand = 0;
    loads.forEach((raw, i) => { const load = num(raw), f = num(dfs[i]);
      if (load === null || !fin(load) || load < 0) bad('All service loads must be finite and nonnegative.');
      if (f === null || !fin(f) || f < 0 || f > 5) bad('Demand factors must be finite values between 0 and 5 (including any explicit 125% multiplier).');
      connected += load; demand += load * f; });
    checked(connected, 'Total connected load'); checked(demand, 'Demand-adjusted load');
    const design = checked(demand * (1 + spare / 100), 'Design load'), a = checked(amps(design, v, ph), 'Service current');
    return Object.assign(out, { connectedLoadVA: rd(connected), demandLoadVA: rd(demand), designLoadVA: rd(design), serviceCurrentA: rd(a), starterConductor: cond(a),
      reference: 'CEC 2024 Section 8 demand calculations; occupancy-specific rules must be applied to each component',
      note: 'The factors are user-entered and not automatically assigned under an occupancy-specific Rule 8 calculation. Any suggested conductor is an unverified example pending terminations, derating and Ontario amendments.' });
  },
  'transformer-dry-worksheet'(r) {
    const kva = n0(r.kva), pv = n0(r.primaryVoltage), sv = n0(r.secondaryVoltage), ph = whole(r.phases, 3); positive(kva, 'kVA'); positive(pv, 'Primary voltage'); positive(sv, 'Secondary voltage'); phase(ph);
    const ip = amps(kva * 1000, pv, ph), is = amps(kva * 1000, sv, ph), p125 = ip * 1.25, s125 = is * 1.25, max = nextUp(p125);
    return Object.assign(sheet('DRY_TYPE_TRANSFORMER_WORKSHEET'), { primaryCurrentA: rd(ip), primary125A: rd(p125), primaryMaximumCommonOcpdA: max, primaryAlternateCommonOcpdA: within(p125), primaryConductorAmpacityMaxMethodA: rd(max), primaryConductorAmpacityAlternateMethodA: rd(p125),
      secondaryCurrentA: rd(is), secondaryConductorAmpacityMaxMethodA: rd(max * (pv / sv)), secondaryConductorAmpacityAlternateMethodA: rd(s125), secondary125A: rd(s125), secondaryCommonOcpdA: within(s125), ratio: rd(pv / sv),
      reference: 'CEC 2024 Rules 26-254 and 26-256; Table 13 common sizes.', note: 'Reports required ampacities rather than inventing conductor/raceway sizes where the validated table dataset is not yet loaded.' });
  },
  'transformer-hv-worksheet'(r) {
    const mva = n0(r.mva), pv = n0(r.primaryKv), sv = n0(r.secondaryKv), fuse = (text(r.protection) || 'BREAKER').toUpperCase() === 'FUSE', limit = fuse ? 1.5 : 3, pf = dv(r.protectionFactor, limit); positive(mva, 'MVA'); positive(pv, 'Primary kV'); positive(sv, 'Secondary kV'); factor(pf, 'Protection factor');
    const ip = mva * 1e6 / (pv * 1000 * SQRT3), is = mva * 1e6 / (sv * 1000 * SQRT3), calc = ip * pf, prot = fuse ? nextUp(calc) : within(calc), set = prot ?? calc, p125 = ip * 1.25, s125 = is * 1.25, ratio = set * (pv / sv);
    const v = (text(r.voltageClass) || '').toUpperCase(), m = (text(r.material) || '').toUpperCase(), w = (text(r.wiringMethod) || '').toUpperCase();
    return Object.assign(sheet('HV_TRANSFORMER_WORKSHEET'), { primaryCurrentA: rd(ip), primaryProtectionCalculatedA: rd(calc), primaryProtectionCommonA: prot, protectionLimitFactor: limit, protectionFactorWithinLimit: pf <= limit + 1e-9, primary125AmpacityA: rd(p125), primaryRequiredAmpacityAfterOcpdCheckA: rd(Math.max(p125, set)), secondaryCurrentA: rd(is), secondary125AmpacityA: rd(s125), secondaryOcpdRatioMinimumA: rd(ratio), secondaryRequiredAmpacityA: rd(Math.max(s125, ratio)), voltageRatio: rd(pv / sv),
      tableFamilyHint: v.includes('25-46') && m.includes('COPPER') && w.includes('BURIED') ? 'Table D17G' : v.includes('5-15') && m.includes('ALUMINUM') && w.includes('OUTDOOR') ? 'Table D17N' : 'Select applicable CEC D17 table',
      reference: 'CEC 2024 Rules 26-250 and 26-256, including 26-256(4), plus the applicable D17 cable table.', note: 'General Rule 26-250 limits used here: 150% for a fuse, next standard size allowed, and 300% for a breaker. They come from published guidance, so confirm them and the protection arrangement in the Code.' });
  },
  'capacitor-worksheet'(r) {
    const kvar = n0(r.kvar), v = n0(r.voltage), ph = whole(r.phases, 3); positive(kvar, 'kVAR'); positive(v, 'Voltage'); phase(ph);
    const a = amps(kvar * 1000, v, ph);
    return Object.assign(sheet('CAPACITOR_WORKSHEET'), { flaA: rd(a), conductorAmpacityA: rd(a * 1.35), ocpdCalculatedA: rd(a * 2.5), maximumCommonOcpdA: within(a * 2.5), disconnectCalculatedA: rd(a * 1.35), minimumCommonNonFusedDisconnectA: disconnectFor(a * 1.35), minimumCommonFusibleDisconnectA: disconnectFor(Math.max(a * 1.35, within(a * 2.5) ?? a * 2.5)),
      reference: 'CEC 2024 Rules 26-208(1), 26-210 and 26-214; Table 13 common sizes.', note: 'If the disconnect is fusible, its physical rating must accommodate the selected fuses.' });
  },
  'refrigeration-worksheet'(r) {
    const rla = n0(r.rla), lra = num(r.lra); positive(rla, 'RLA');
    const given = lra !== null && lra > 0, locked = given ? lra : rla * 6, normal = locked * .5, start = locked * .65;
    return Object.assign(sheet('REFRIGERATION_WORKSHEET'), { rlaA: rd(rla), lraA: rd(locked), lraWasDerived: !given, conductorAmpacityA: rd(rla * 1.25), normalOcpdCalculatedA: rd(normal), normalCommonOcpdA: notAbove(normal), notStartingOcpdCalculatedA: rd(start), notStartingCommonOcpdA: notAbove(start), relayOverloadA: rd(rla * 1.4), fuseOverloadA: rd(rla * 1.25),
      reference: 'Worksheet flow based on uploaded hermetic refrigerant motor exercises.', note: 'Use nameplate RLA/LRA where provided; examples derive LRA as 6 × RLA when needed.' });
  },
  'welder-worksheet'(r) {
    const kva = n0(r.kva), v = n0(r.voltage), rated = n0(r.ratedPrimaryCurrentA), duty = dv(r.dutyFactor, 1), type = (text(r.type) || 'TRANSFORMER_ARC').toUpperCase(), chosen = n0(r.selectedConductorAmpacity); factor(duty, 'Duty-cycle factor');
    const mg = type === 'MOTOR_GENERATOR', res = type === 'RESISTANCE'; let input;
    if (mg) { positive(rated, 'Rated primary current'); input = rated; } else { positive(kva, 'kVA'); positive(v, 'Voltage'); input = kva * 1000 / v; }
    const out = Object.assign(sheet('WELDER_WORKSHEET'), { welderType: mg ? 'MOTOR_GENERATOR_ARC' : res ? 'RESISTANCE' : 'TRANSFORMER_INVERTER_ARC', inputCurrentA: rd(input), dutyAdjustedConductorLoadA: rd(input * duty), dutyTable: mg ? '42B' : res ? '42C' : '42A', selectedConductorAmpacityA: rd(chosen) });
    if (mg) return Object.assign(out, { protectionMethod: 'Use Section 28 motor overcurrent, overload, controller and disconnect rules; Rule 42-012 routes motor-generator welders through Sections 4 and 28.', reference: 'CEC 2024 Rule 42-012 and Table 42B; Sections 4 and 28 for protection/control.', note: 'Motor-generator arc welders use rated primary current in amperes. The 200% transformer-arc and 300% resistance-welder shortcuts are not applied to this type.' });
    const mult = res ? 3 : 2, s1 = input * mult, s2 = chosen > 0 ? chosen * mult : 0, c1 = within(s1), c2 = chosen > 0 ? nextUp(s2) : 0, outcome = c1 === null ? null : chosen > 0 ? Math.min(c1, c2) : c1, higher = outcome === null ? undefined : RATINGS.find(v => v > outcome);
    return Object.assign(out, { ocpdMultiplier: mult, subrule1CalculatedA: rd(s1), subrule1CommonA: c1, subrule2CalculatedA: rd(s2), subrule2CommonA: c2, startingOutcomeA: outcome, nuisanceTripMaximumA: chosen > 0 && higher !== undefined && higher <= c1 ? higher : null,
      reference: res ? 'CEC 2024 Rules 42-014 and 42-016; Table 42C.' : 'CEC 2024 Rules 42-006 and 42-008; Table 42A.',
      note: res ? 'Resistance-welder worksheet uses the selected Table 42C duty factor and the 300% overcurrent limits.' : 'Transformer/inverter arc-welder worksheet uses the selected Table 42A duty factor and the 200% overcurrent limits.' });
  },
  'service/residential'(r) {
    const g = n0(r.groundArea), u = n0(r.upperArea), basement = n0(r.basementArea), rangeKw = n0(r.rangeKw), room = n0(r.roomHeatKw), v = dv(r.voltage, 240); positive(g + u, 'Above-ground living area'); positive(v, 'Voltage');
    const living = g + u + Math.max(0, basement) * .75, basic = 5000 + Math.ceil(Math.max(0, living - 90) / 90) * 1000, range = rangeDemand(rangeKw), heat = (room <= 10 ? room * 1000 : 10000 + (room - 10) * 1000 * .75) + watts(r.centralHeatKw), ac = watts(r.acKw), hvac = yes(r.interlocked) ? Math.max(heat, ac) : heat + ac;
    const other = watts(r.otherOver1500Kw), otherDemand = rangeKw > 0 ? other * .25 : other <= 6000 ? other : 6000 + (other - 6000) * .25, calc = basic + range + hvac + otherDemand + watts(r.dedicated100Kw) + watts(r.evseKw), minimum = g + u >= 80 ? 24000 : 14400, demand = Math.max(calc, minimum);
    return serviceResult('RESIDENTIAL', demand, demand / v, v, 1, Math.max(calc + watts(r.evseKw) * .25, minimum) / v, { livingAreaM2: rd(living), basicLoadW: rd(basic), rangeDemandW: rd(range), heatingDemandW: rd(heat), airConditioningW: rd(ac), hvacDemandW: rd(hvac), otherLoadsDemandW: rd(otherDemand), minimumRuleLoadW: rd(minimum), calculatedBeforeMinimumW: rd(calc),
      reference: 'CEC 2024 Rules 8-110 and 8-200; Section 62 heating demand; Rule 8-106 interlocked heating/A/C', note: 'Basement area is counted at 75%. Range demand is 6000 W plus 40% of rating above 12 kW. Loads over 1500 W use the Rule 8-200 range/no-range treatment. Verify EVEMS and special-load exceptions where applicable.' });
  },
  'service/apartment'(r) {
    const suites = whole(r.suites, 1), area = dv(r.suiteArea, 90), v = dv(r.voltage, 240), ph = whole(r.phases, 1), old = missing(r.calculatedHeatDemandKw) && missing(r.evseDemandKw);
    const heatKw = old ? section62(n0(r.suiteHeatKw) * suites) / 1000 : n0(r.calculatedHeatDemandKw), evKw = old ? 0 : n0(r.evseDemandKw);
    if (suites < 1) bad('Suite count must be at least 1'); positive(area, 'Suite area'); positive(v, 'Voltage'); phase(ph); if (!fin(evKw) || evKw < 0) bad('EVSE demand must be finite and non-negative');
    const basic = area <= 45 ? 3500 : area <= 90 ? 5000 : 5000 + Math.ceil((area - 90) / 90) * 1000, range = rangeDemand(n0(r.rangeKw)), each = basic + range + watts(r.suiteOtherKw), heat = Math.max(0, heatKw) * 1000, ac = watts(r.suiteAcKw) * suites, hvac = yes(r.suiteInterlocked) ? Math.max(heat, ac) : heat + ac;
    const n65 = Math.min(suites - 1, 2), n40 = Math.min(Math.max(suites - 3, 0), 2), n25 = Math.min(Math.max(suites - 5, 0), 15), n10 = Math.max(suites - 20, 0), suiteDemand = each * (1 + n65 * .65 + n40 * .40 + n25 * .25 + n10 * .10), house = watts(r.houseLoadKw), total = suiteDemand + hvac + house * .75 + evKw * 1000;
    return serviceResult('APARTMENT', total, amps(total, v, ph), v, ph, amps(total + (house * .75 + evKw * 1000) * .25, v, ph), { suiteCount: suites, suiteAreaM2: rd(area), calculatedLoadPerSuiteW: rd(each), basicLoadPerSuiteW: rd(basic), rangeDemandPerSuiteW: rd(range), totalSuiteHvacDemandW: rd(hvac), suiteDemandAfterDiversityW: rd(suiteDemand), houseConnectedLoadW: rd(house), houseDemandW: rd(house * .75), evseDemandW: rd(evKw * 1000),
      firstSuite100Percent: 1, nextSuites65Percent: n65, nextSuites40Percent: n40, remainingSuites25Percent: n25, remainingSuites10Percent: n10, reference: 'Ontario Rule 8-202(3)', note: 'Identical suites only. Enter other suite demand after the applicable load-specific factors. Enter total EVSE demand at 100% unless an applicable Ontario energy management provision changes it. Enter total heating demand calculated under Section 62.' });
  },
  'service/school'(r) {
    const total = n0(r.totalArea), rooms = n0(r.classroomArea), v = dv(r.voltage, 240), ph = whole(r.phases, 1); subArea(total, rooms); phase(ph); positive(v, 'Voltage');
    const basic = rooms * 50 + (total - rooms) * 10, d = areaDemand(r, basic, total, .75, .5);
    return serviceResult('SCHOOL', d.demand, amps(d.demand, v, ph), v, ph, amps(d.demand, v, ph) * 1.25, { basicLoadW: rd(basic), classroomLoadW: rd(rooms * 50), remainingAreaLoadW: rd((total - rooms) * 10), heatingDemandW: rd(d.heat), airConditioningW: rd(d.ac),
      reference: 'CEC 2024 Rule 8-204', note: 'Up to 900 m² the non-heating balance uses 75%. Above 900 m² the balance is converted to W/m², with 75% applied to the first 900 m² and 50% to the excess area. Electric space heating is taken at 75%. High-power cord-connected load is entered here using the 80% receptacle-rating option.' });
  },
  'service/hospital'(r) {
    const total = n0(r.totalArea), high = n0(r.highIntensityArea), v = dv(r.voltage, 600), ph = whole(r.phases, 3); subArea(total, high); phase(ph); positive(v, 'Voltage');
    const d = areaDemand(r, total * 20 + high * 100, total, .8, .65);
    return serviceResult('HOSPITAL', d.demand, amps(d.demand, v, ph), v, ph, amps(d.demand, v, ph) * 1.25, { basicAreaLoadW: rd(total * 20), highIntensityAdditionalW: rd(high * 100), heatingDemandW: rd(d.heat), airConditioningW: rd(d.ac),
      reference: 'CEC 2024 Rule 8-206', note: 'Up to 900 m² the non-heating balance uses 80%. Above 900 m², use 80% of the average W/m² for the first 900 m² and 65% for the excess area. High-intensity area is added at 100 W/m². Electric space heating is taken at 75%.' });
  },
  'service/other'(r) {
    const area = n0(r.area), w = n0(r.wattsPerM2), table = dv(r.tableDemand, 1), v = dv(r.voltage, 208), ph = whole(r.phases, 3); positive(area, 'Area'); positive(w, 'Table 14 W/m²'); if (table <= 0 || table > 1) bad('Table demand factor must be >0 and <=1'); phase(ph); positive(v, 'Voltage');
    const basic = area * w * table, heat = section62(n0(r.heatKw)), ac = watts(r.acKw), specials = (Math.max(0, n0(r.specialKw)) + Math.max(0, n0(r.motorKw)) + Math.max(0, n0(r.evseKw))) * 1000, demand = basic + specials + (yes(r.interlocked) ? Math.max(heat, ac) : heat + ac);
    return serviceResult('OTHER_OCCUPANCY', demand, amps(demand, v, ph), v, ph, amps(demand, v, ph) * 1.25, { occupancy: r.occupancy ?? 'Other', basicTable14LoadW: rd(basic), heatingDemandW: rd(heat), airConditioningW: rd(ac), specialAndMotorLoadsW: rd(specials),
      reference: 'CEC 2024 Rule 8-210 and Table 14', note: 'Enter the W/m² and demand factor for the exact Table 14 occupancy. Special loads such as heating, A/C, motors, show-window/stage lighting and EVSE require their applicable Code demand treatment and are not assumed to be covered by the area load.' });
  }
};
const watts = kw => Math.max(0, n0(kw)) * 1000;
const rangeDemand = kw => kw <= 0 ? 0 : 6000 + Math.max(0, kw - 12) * 1000 * .4;
const section62 = kw => { kw = Math.max(0, kw); return kw <= 10 ? kw * 1000 : 10000 + (kw - 10) * 1000 * .75; };
const subArea = (total, part) => { positive(total, 'Total area'); if (part < 0 || part > total) bad('Sub-area must be between 0 and total area'); };
function areaDemand(r, basic, area, first, excess) {
  const factored = balance => { if (area <= 900) return balance * first; const w = balance / area; return w * 900 * first + w * (area - 900) * excess; };
  const load = basic + watts(r.otherKw) + watts(r.evseKw) + watts(r.highPowerCordKw) * .8, heat = watts(r.heatKw) * .75, ac = watts(r.acKw);
  return { heat, ac, demand: yes(r.interlocked) ? Math.max(factored(load) + heat, factored(load + ac)) : factored(load + ac) + heat };
}
// a80: the current to size from when the breaker or fused switch is rated for 80% continuous load. Dwelling loads count as non-continuous; vehicle charging and common loads do not.
const serviceResult = (type, w, a, v, ph, a80, details) => Object.assign(sheet(type), { calculatedDemandW: rd(w), serviceCurrentA: rd(a), suggestedStandardServiceA: SERVICES.find(x => x >= a) ?? Math.ceil(a), sizingCurrentForEightyPercentMainA: rd(a80), suggestedServiceForEightyPercentMainA: SERVICES.find(x => x >= rd(a80)) ?? Math.ceil(rd(a80)), voltage: rd(v), phases: ph }, details);

// Ontario Rule 8-202(3): the largest suite in full, then 65% of the next 2, 40% of the next 2, 25% of the next 15 and 10% of the rest.
function suiteTiers(demands) {
  if (!Array.isArray(demands) || demands.length < 2 || demands.some(v => !fin(v) || v <= 0)) bad('Enter the demand of at least two suites, each more than 0.');
  const sorted = [...demands].sort((a, b) => b - a); let from = 0;
  return [[1, 1], [2, .65], [2, .40], [15, .25], [Infinity, .10]].map(([count, share]) => { const loads = sorted.slice(from, from + count), connected = loads.reduce((sum, v) => sum + v, 0); from += count; return { factor: share, count: loads.length, connected, demand: connected * share }; }).filter(t => t.count);
}
// Suites that are not alike. Works on the phone and on the website without a server call.
function mixedSuites(r) {
  const tiers = suiteTiers(r.suiteDemandsKw), v = n0(r.voltage), ph = whole(r.phases, 1), extras = [r.hvacDemandKw, r.evseDemandKw, r.commonLoadKw].map(n0);
  positive(v, 'Voltage'); phase(ph); if (extras.some(x => !fin(x) || x < 0)) bad('Heating and cooling, EV charging and common loads must be 0 or more.');
  const [hvac, evse, common] = extras.map(x => x * 1000), suite = tiers.reduce((sum, t) => sum + t.demand, 0) * 1000, total = checked(suite + hvac + evse + common * .75, 'Demand');
  return serviceResult('APARTMENT', total, amps(total, v, ph), v, ph, amps(total + (common * .75 + evse) * .25, v, ph), { suiteCount: r.suiteDemandsKw.length, largestSuiteLoadW: rd(Math.max(...r.suiteDemandsKw) * 1000), totalSuiteLoadBeforeDiversityW: rd(tiers.reduce((sum, t) => sum + t.connected, 0) * 1000), suiteDemandAfterDiversityW: rd(suite), totalSuiteHvacDemandW: rd(hvac), houseConnectedLoadW: rd(common), houseDemandW: rd(common * .75), evseDemandW: rd(evse),
    reference: 'Ontario Rule 8-202(3)', note: 'Leave heating, air conditioning and EV charging out of each suite and enter them as building totals, after their own rules.' });
}

/* ---- Shared rules used by more than one page. Each is a plain function: no page code, no Code table text. ---- */

/** Smallest to largest device for one circuit. The Code sets the upper limits; the smallest is only the first listed size that carries the load. */
function deviceRange(load, normal, maximum) {
  const least = RATINGS.find(v => v + 1e-9 >= load) ?? null, usable = v => v && least !== null && v >= least ? v : null;
  const top = usable(maximum) ?? usable(normal), usual = usable(normal);
  return { minimumA: top === null ? null : least, recommendedA: usual, maximumA: top };
}

/**
 * Neutral size, Rule 4-018. The load is the largest load from the neutral to any ONE line, because the other lines can be off.
 * The part over 200 A may be taken at 70%, except discharge lighting and non-linear load, which get no reduction.
 * operatingNeutralA is what would flow with every line loaded as entered. It is information, never the size.
 */
function neutral(r) {
  const three = whole(r.phases, 3) === 3, loads = [r.lineA, r.lineB].concat(three ? [r.lineC] : []).map(n0), nonLinear = n0(r.nonLinearA), chosen = num(r.selectedAmpacityA);
  if (loads.some(v => !fin(v) || v < 0) || !loads.some(v => v > 0)) bad('Enter the load from each line to the neutral. At least one must be more than zero.');
  const largest = Math.max(...loads); if (!fin(nonLinear) || nonLinear < 0 || nonLinear > largest) bad('The non-linear part cannot be more than the largest line load.');
  const linear = largest - nonLinear, reduced = yes(r.reduceOver200) ? Math.max(0, linear - 200) * .3 : 0, required = checked(largest - reduced, 'Neutral load'), [a, b, c = 0] = loads;
  const flowing = three ? Math.sqrt(Math.max(0, a * a + b * b + c * c - a * b - b * c - c * a)) : Math.abs(a - b);
  return { calculator: 'NEUTRAL', edition: EDITION, largestLineToNeutralLoadA: rd(largest), nonLinearA: rd(nonLinear), reductionA: rd(reduced), requiredNeutralAmpacityA: rd(required), operatingNeutralA: rd(flowing),
    selectedAmpacityA: chosen === null ? null : rd(chosen), passes: chosen === null ? null : chosen + 1e-9 >= required, neutralCarriesHarmonics: nonLinear > 0,
    reference: 'CEC 2024 Rule 4-018. The neutral must also be at least the size Rule 10-210 requires for a service.' };
}

/** Fire pump supply wire, Rule 32-200: 125% of the pump, jockey pump and auxiliary loads added together. */
function firePump(r) {
  const pump = n0(r.pumpA), jockey = n0(r.jockeyA), other = n0(r.auxiliaryA); pos(pump, 'Fire pump current'); if (!(jockey >= 0) || !(other >= 0)) bad('Jockey pump and auxiliary loads cannot be negative');
  return { calculator: 'FIRE_PUMP', edition: EDITION, totalCurrentA: rd(pump + jockey + other), requiredConductorAmpacityA: rd(checked((pump + jockey + other) * 1.25, 'Fire pump supply')), reference: 'CEC 2024 Rule 32-200' };
}

/** Hotel, motel and dormitory, Rule 8-208, up to 900 m². Larger buildings are refused: the factor for the extra area has not been confirmed. */
function hotel(r) {
  const area = n0(r.totalArea), v = dv(r.voltage, 208), ph = whole(r.phases, 3); positive(area, 'Total area'); phase(ph); positive(v, 'Voltage');
  if (area > 900) bad('This tool covers hotels up to 900 m². For a larger building, choose "My own demand factors" and enter the factors from Rule 8-208.');
  const basic = area * 20, d = areaDemand(r, basic, area, .8, .8);
  return serviceResult('HOTEL', d.demand, amps(d.demand, v, ph), v, ph, amps(d.demand, v, ph) * 1.25, { basicAreaLoadW: rd(basic), heatingDemandW: rd(d.heat), airConditioningW: rd(d.ac),
    reference: 'CEC 2024 Rule 8-208', note: '20 W/m² plus the other loads, all at 80% up to 900 m². Electric space heating is taken at 75%, outside the 80%. Enter ballroom and other special lighting with the other loads. Units with cooking may need the apartment rule instead.' });
}

/**
 * Smallest, suggested and largest transformer fuse or breaker.
 *  Over 750 V (26-250): fuse 150%, next size up allowed. Breaker 300%, not above.
 *  750 V or less, dry type (26-254): 125%, next size up allowed.
 *  750 V or less, liquid-filled (26-252): 150%, next size up allowed; under 9 A 167% and under 2 A 300%, not above.
 *  750 V or less with secondary protection at 125%: primary up to 300%, not above.
 * The Code gives no smallest size. minimumA is the first listed size that carries full load; inrush decides whether it holds.
 * recommendedA is the largest listed size within 125%, because wire sized at 125% is then protected with no further check.
 */
function transformerProtection(r) {
  const kva = n0(r.kva), pv = n0(r.primaryVoltage), sv = n0(r.secondaryVoltage), ph = whole(r.phases, 3), liquid = r.type === 'liquid', fuse = r.device === 'fuse', both = yes(r.secondaryProtected); pos(kva, 'kVA'); pos(pv, 'Primary voltage'); pos(sv, 'Secondary voltage'); phase(ph);
  const high = pv > 750, ip = checked(amps(kva * 1000, pv, ph), 'Primary current'), is = checked(amps(kva * 1000, sv, ph), 'Secondary current');
  if (high && both) bad('Over 750 V with secondary protection uses Table 50 and the transformer impedance. This tool does not hold Table 50. Untick secondary protection for the general limit.');
  let factor, up = false, rule;
  if (high) { factor = fuse ? 1.5 : 3; up = fuse; rule = '26-250'; }
  else if (both) { factor = 3; rule = liquid ? '26-252' : '26-254'; }
  else if (!liquid) { factor = 1.25; up = true; rule = '26-254'; }
  else { factor = ip < 2 ? 3 : ip < 9 ? 1.67 : 1.5; up = ip >= 9; rule = '26-252'; }
  const limit = ip * factor, within = a => a + 1e-9 < RATINGS[0] ? null : notAbove(a + 1e-9), largest = up ? RATINGS.find(v => v + 1e-9 >= limit) ?? null : within(limit), range = deviceRange(ip, within(ip * 1.25), largest);
  // Secondary device: 125%, not above. Liquid-filled secondaries of 9 A or more may go up a size; under 9 A it is 167%.
  const sLimit = is * (liquid && is < 9 ? 1.67 : 1.25), sUp = liquid && is >= 9, sMost = sv > 750 ? null : sUp ? RATINGS.find(v => v + 1e-9 >= sLimit) ?? null : within(sLimit), ratio = pv / sv;
  // A primary device over 125% must still protect the wire, through the voltage ratio when it is the only device.
  const wire = d => ({ primaryA: rd(Math.max(ip * 1.25, d ?? 0)), secondaryA: rd(both ? is * 1.25 : Math.max(is * 1.25, (d ?? 0) * ratio)) });
  return { calculator: 'TRANSFORMER_PROTECTION', edition: EDITION, rule, highVoltage: high, primaryCurrentA: rd(ip), secondaryCurrentA: rd(is), limitFactor: factor, nextSizeUpAllowed: up, primaryLimitA: rd(limit), minimumA: range.minimumA, recommendedA: range.recommendedA, maximumA: range.maximumA, noListedSize: range.maximumA === null,
    secondaryRequired: both, secondaryMaximumA: both ? deviceRange(is, sMost, sMost).maximumA : null, wireWithRecommended: range.recommendedA === null ? null : wire(range.recommendedA), wireWithMaximum: range.maximumA === null ? null : wire(range.maximumA),
    inrushAtTenthSecondA: rd(ip * 12), inrushAtHundredthSecondA: rd(ip * 25), reference: 'CEC 2024 Rule ' + rule + ' for the device and 26-256 for the wire' };
}

/** Rule 28-306: 125% of full load with a marked service factor of 1.15 or more, otherwise 115%. A blank service factor takes the lower setting. */
function overloadFactor(serviceFactor) { const sf = num(serviceFactor); if (sf !== null && !(fin(sf) && sf >= 1 && sf <= 2)) bad('Service factor must be between 1 and 2.'); return sf !== null && sf >= 1.15 - 1e-9 ? 1.25 : 1.15; }

/** Rule 28-104: least insulation temperature at a motor. The Table 37 value is entered by the user; every degree of room temperature over 30 °C is added. */
function motorWireTemperature(tableC, ambientC) { const t = num(tableC), a = num(ambientC); if (t === null) return null; if (!fin(t) || t < 60 || t > 250) bad('Enter the Table 37 insulation temperature, 60 to 250 °C.'); if (a !== null && (!fin(a) || a < -60 || a > 100)) bad('Room temperature must be between -60 and 100 °C.'); return t + Math.max(0, (a ?? 30) - 30); }

/**
 * Growth of a raceway between two temperatures. PVC needs a joint once movement passes 45 mm (Rule 12-1118, unless grouted in concrete); other raceways follow Rule 12-1012.
 * 45 mm is when a joint is needed, not how far one moves, so a joint count needs the maker's travel.
 */
const EXPANSION = Object.freeze({ pvc: 0.052, steel: 0.0114, aluminum: 0.022 }); // mm per m per °C, ordinary material values
function conduitExpansion(r) {
  const k = EXPANSION[r.material] ?? bad('Choose PVC, steel or aluminum raceway.'), m = num(r.lengthM), low = num(r.minC), high = num(r.maxC), travel = num(r.travelMm);
  if (m === null || low === null || high === null) bad('Enter the length and both temperatures.'); pos(m, 'Raceway length'); if (!fin(low) || !fin(high) || low < -80 || high > 120 || high < low) bad('Enter the lowest and highest temperatures, lowest first.'); if (travel !== null) pos(travel, 'Joint travel');
  const mm = m * (high - low) * k, needed = r.material === 'pvc' ? mm > 45 + 1e-9 : null;
  return { calculator: 'RACEWAY_EXPANSION', edition: EDITION, coefficient: k, differenceC: rd(high - low), movementMm: rd(mm), jointNeeded: needed, joints: travel === null ? null : needed === false ? 0 : Math.ceil(mm / travel - 1e-9), codeComplianceVerified: false,
    reference: r.material === 'pvc' ? 'CEC 2024 Rule 12-1118' : 'CEC 2024 Rule 12-1012', note: needed ? 'At least one expansion joint is needed unless the conduit is grouted in concrete.' : needed === false ? 'Movement is 45 mm or less, so Rule 12-1118 does not call for a joint.' : 'No fixed limit applies here. Check long runs and anchors under Rule 12-1012.' };
}

/** Works out one worksheet. Throws RangeError with a readable message when an entry is not usable. */
function calculate(route, request) {
  if (!Object.prototype.hasOwnProperty.call(routes, route)) bad('This calculator is not available offline.');
  return routes[route](request && typeof request === 'object' ? request : {});
}
const api = Object.freeze({ calculate, overloadFactor, motorWireTemperature, conduitExpansion, EXPANSION, suiteTiers, mixedSuites, deviceRange, neutral, firePump, hotel, transformerProtection, routes: Object.freeze(Object.keys(routes)), tables: Object.freeze({ copper: CU, aluminum: AL, ratings: RATINGS }) });
if (typeof module === 'object' && module.exports) { module.exports = api; return; }
root.EWBOfflineCalculators = api;
if (typeof root.fetch !== 'function' || root.fetch.ewbOffline) return;

// Packaged pages: Android and iPhone assets, or the user-agent mark set by an app that keeps the portal address.
const inApp = location.protocol === 'file:' || /(^|\.)appassets\.androidplatform\.net$/.test(location.hostname) || location.hostname === 'ewb-preview.invalid' || /ElectricalWorkbenchApp/.test(navigator.userAgent);
const server = root.fetch.bind(root);
function local(route, options) {
  const reply = (status, type, body) => new Response(body, { status, headers: { 'Content-Type': type } });
  try { return reply(200, 'application/json', JSON.stringify(calculate(route, JSON.parse(options.body || '{}')))); }
  catch (e) { return reply(400, 'text/plain', e.message || 'Check the entered values.'); }
}
function offlineFetch(input, options) {
  const prefix = '/api/calculators/', path = typeof input === 'string' && input.startsWith(prefix) ? input.slice(prefix.length) : '';
  if (!path || !options || String(options.method).toUpperCase() !== 'POST' || !api.routes.includes(path)) return server(input, options);
  if (inApp) return Promise.resolve(local(path, options));
  return server(input, options).catch(e => { if (e && e.name === 'AbortError') throw e; return local(path, options); });
}
offlineFetch.ewbOffline = true;
root.fetch = offlineFetch;
})(typeof globalThis === 'object' ? globalThis : this);
