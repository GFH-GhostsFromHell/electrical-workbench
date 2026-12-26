import { procurementSummary } from './procurement-summary.mjs';
import { expandReviewedAssemblies } from './reviewed-assemblies.mjs';

// Draft #2's estimator accepts per-use-unit costs and hours, then owns all
// extension, labour rate, overhead, markup and tax calculations.
const headers = ['system','phase','drawing','description','quantity','unit',
  'material_unit','equipment_unit','labour_hours_unit','productivity_factor',
  'price_source','price_date'];
const validText = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const nonnegative = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const positive = v => nonnegative(v) && v > 0;
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const cell = value => {
  let s = String(value ?? '');
  if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"','""') + '"';
};
const limit = 10000; // Existing desktop import stops after 10,000 records.

// Only explicit CAD catalogue entries; no defaults, inferred rates or live
// prices. A missing item cannot silently enter the legacy importer as zero.
export function assemblyEstimateHandoff(report, assemblies, catalogue) {
  if (catalogue?.currency !== 'CAD' || !validText(catalogue.revision) ||
      !Array.isArray(catalogue.items) || catalogue.items.length > limit)
    throw new Error('Expected explicit CAD catalogue with revision and items');
  const prices = new Map();
  for (const item of catalogue.items) {
    if (!validText(item?.sku) || prices.has(item.sku) || !['ea','m'].includes(item.unit))
      throw new Error('Invalid or duplicate catalogue SKU');
    if (item.material != null) {
      const m = item.material;
      if (!nonnegative(m.purchasePrice) || !positive(m.unitsPerPurchase) ||
          (item.unit === 'ea' && !Number.isSafeInteger(m.unitsPerPurchase)) ||
          !validText(m.purchaseUnit) || !validText(m.source) || !isoDate(m.date))
        throw new Error('Invalid material price for ' + item.sku);
    }
    if (item.labour != null) {
      const l = item.labour;
      if (!nonnegative(l.hoursPerInstalledUnit) || !positive(l.productivityFactor) ||
          !validText(l.source))
        throw new Error('Invalid labour unit for ' + item.sku);
    }
    prices.set(item.sku,item);
  }
  // Cap expansion before materializing rows; also protect the importer's cap.
  if (Array.isArray(report?.reviewedDeviceQuantityRows) &&
      Array.isArray(assemblies)) {
    const sizes = new Map(assemblies.map(a => [a?.category,
      Array.isArray(a?.items) ? a.items.length : 0]));
    let count = 0;
    for (const row of report.reviewedDeviceQuantityRows) {
      count += sizes.get(row?.category) ?? 0;
      if (count > limit) throw new Error('Desktop import row limit exceeded');
    }
  }
  const expanded = expandReviewedAssemblies(report, assemblies);
  const issues = expanded.unmapped.map(row => ({
    type:'unmapped-category', category:row.category, page:row.page,
    sourceDeviceIds:row.sourceDeviceIds
  }));
  const rows = expanded.rows.map((row,index) => {
    const item = prices.get(row.sku);
    if (item && item.unit !== row.unit)
      throw new Error('Catalogue unit mismatch for ' + row.sku);
    const material = item?.material ?? null;
    const labour = item?.labour ?? null;
    for (const [field,value] of [['material',material],['labour',labour]]) {
      if (!value) issues.push({type:'missing-'+field,sku:row.sku,row:index+1});
    }
    const materialUnit = material ? material.purchasePrice/material.unitsPerPurchase : null;
    // The CSV quantity includes purchasing waste. Labour is for installed base
    // quantity, not discarded stock. Convert to the importer's effective rate.
    const labourHoursUnit = labour ? labour.hoursPerInstalledUnit*(row.baseQuantity/row.quantity) : null;
    if ((material && (!nonnegative(materialUnit) ||
        !Number.isFinite(materialUnit*row.quantity) ||
        (material.purchasePrice > 0 && materialUnit === 0))) ||
        (labour && (!nonnegative(labourHoursUnit) ||
        !Number.isFinite(labourHoursUnit*row.quantity*labour.productivityFactor) ||
        (labour.hoursPerInstalledUnit > 0 && labourHoursUnit === 0))))
      throw new Error('Estimate unit conversion overflow or underflow for ' + row.sku);
    return {...row, row:index+1, materialUnit, labourHoursUnit,
      productivityFactor:labour?.productivityFactor ?? null,
      material:material ? {...material} : null, labour:labour ? {...labour} : null};
  });
  const warnings = [
    'Draft only; review scope, installation allowances, electrical requirements, prices and labour before bidding.',
    'Purchase-unit prices are prorated; this is not a whole-package purchase order.',
    'Equipment costs are excluded (zero in CSV); add required equipment in the estimator.',
    'Desktop estimator owns rate, overhead, contingency, markup and tax; no bid total is generated here.'
  ];
  if (!rows.length) warnings.push('No mapped reviewed devices to export.');
  if (report.pendingDeviceReviews > 0 || report.pendingScheduleReviews > 0)
    warnings.push('Pending drawing or schedule reviews are excluded; takeoff is incomplete.');
  // The older importer converts empty numeric fields to zero. Do not generate
  // an import file if *any* assembly, price, or labour item is incomplete.
  const exportReady = rows.length > 0 && issues.length === 0;
  let csv = null;
  if (exportReady) {
    const records = rows.map(row => {
      const circuit = row.reference ? ' / panel '+row.reference.panel+' circuit '+row.reference.circuit : ' / '+row.associationState;
      return [row.category === 'fire-alarm' ? 'Fire alarm' : 'Electrical','',
        'Revision '+(expanded.revision ?? 'unlabelled')+' / page '+row.page,
        row.description+' ['+row.sku+']'+circuit,row.quantity,row.unit,row.materialUnit,
        0,row.labourHoursUnit,row.productivityFactor,row.material.source,row.material.date];
    });
    csv = [headers,...records].map(record => record.map(cell).join(',')).join('\r\n')+'\r\n';
  }
  return {schemaVersion:1,reviewKey:expanded.reviewKey,sourceSha256:expanded.sourceSha256,
    revision:expanded.revision,catalogueRevision:catalogue.revision,currency:catalogue.currency,
    rows,issues,warnings,exportReady,bidReady:false,csv,
    procurement: {completeForReviewedScope: rows.length > 0 && !issues.some(i=>i.type==='missing-material'||i.type==='unmapped-category'), orderReady:false, items:procurementSummary(rows)}};
}
