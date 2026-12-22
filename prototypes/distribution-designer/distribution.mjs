// Preliminary, balanced 3-phase capacity arithmetic only. Not an OESC selection engine.
export const DEMO = Object.freeze({
  transformers: [15, 30, 45, 75, 112.5, 150, 225, 300, 500],
  panels: [100, 125, 150, 200, 225, 400, 600, 800],
  breakers: [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200],
  spaces: [12, 18, 24, 30, 42, 54, 72]
});
function number(value, name, min, max) {
  if (value == null || String(value).trim() === '') throw Error(name + ' is required');
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw Error(name + ' must be ' + min + '–' + max);
  return n;
}
function choose(list, minimum, maximum = Infinity) {
  return list.find(n => n + 1e-9 >= minimum && n <= maximum) ?? null;
}
export function amps(kva, volts) { return kva * 1000 / (Math.sqrt(3) * volts); }
export function plan(input) {
  if (!['transformer', 'direct'].includes(input.mode)) throw Error('Select topology');
  if (!['service', 'feeder'].includes(input.scope)) throw Error('Select demand origin');
  const demandKva = number(input.demandKva, 'Reviewed demand kVA', 0.01, 100000);
  const reserve = number(input.reserve, 'Planning reserve %', 0, 100);
  const sourceV = number(input.sourceV, 'Source line-line volts', 1, 750);
  const outputV = input.mode === 'direct' ? sourceV : number(input.outputV, 'Output line-line volts', 1, 750);
  const designKva = demandKva * (1 + reserve / 100);
  const transformerKva = input.mode === 'transformer' ? choose(DEMO.transformers, designKva) : null;
  const hasCapacity = input.mode === 'direct' || transformerKva !== null;
  const demandA = amps(demandKva, outputV);
  const designA = amps(designKva, outputV);
  const primaryA = transformerKva === null ? null : amps(transformerKva, sourceV);
  const secondaryA = transformerKva === null ? null : amps(transformerKva, outputV);
  const panelMinimumA = input.panelMinimumA == null || String(input.panelMinimumA).trim() === '' ? null :
    number(input.panelMinimumA, 'Reviewed panel minimum A', 1, 100000);
  // Planning target only. Do not infer bus protection, conductor sizing or permitted OCPD from this comparison.
  const capacityFloorA = Math.max(designA, secondaryA ?? 0, panelMinimumA ?? 0);
  const panelCandidateA = hasCapacity ? choose(DEMO.panels, capacityFloorA) : null;
  return {demandKva, designKva, sourceV, outputV, transformerKva, demandA, designA,
    sourceDemandA: amps(demandKva, sourceV), primaryA, secondaryA,
    primary125A: primaryA === null ? null : primaryA * 1.25,
    secondary125A: secondaryA === null ? null : secondaryA * 1.25,
    panelMinimumA, capacityFloorA, panelCandidateA,
    needsReview: true};
}
export function breakerCandidate(row) {
  const poles = number(row.poles, 'Poles', 1, 3);
  if (!Number.isInteger(poles)) throw Error('Poles must be an integer');
  if ([row.minA,row.maxA].some(v => v == null || String(v).trim() === '')) return {poles, rating: null, status: 'Enter reviewed min/max'};
  const minimum = number(row.minA, 'Reviewed minimum breaker A', 1, 10000);
  const maximum = number(row.maxA, 'Reviewed maximum breaker A', 1, 10000);
  if (minimum > maximum) return {poles, rating: null, status: 'Minimum exceeds maximum'};
  const rating = choose(DEMO.breakers, minimum, maximum);
  return {poles, rating, status: rating === null ? 'No sample rating matches' : 'Sample rating match'};
}
export function arrange(circuits, spaceOptions = DEMO.spaces) {
  if (!Array.isArray(circuits) || circuits.length > 72) throw Error('Enter at most 72 circuit rows');
  const entries = circuits.map((row, index) => ({
    name: String(row.name || ('Circuit ' + (index+1))).slice(0, 80), ...breakerCandidate(row)
  }));
  // Generic two-column visual: one multi-pole breaker occupies consecutive positions in one column.
  // This is NOT a manufacturer's bus/phase map.
  for (const spaces of spaceOptions) {
    const rows = spaces / 2, columns = [0,0], placements = [];
    for (const entry of entries) {
      const preferred = columns[0] <= columns[1] ? [0,1] : [1,0];
      const col = preferred.find(c => columns[c] + entry.poles <= rows);
      if (col === undefined) break;
      placements.push({...entry, col, start: columns[col]});
      columns[col] += entry.poles;
    }
    if (placements.length === entries.length)
      return {spaces: entries.length ? spaces : null, placements, used: columns[0] + columns[1], count: entries.length};
  }
  return {spaces: null, placements: [], used: entries.reduce((n,e)=>n+e.poles,0), count: entries.length};
}
