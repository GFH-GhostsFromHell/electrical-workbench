import { reviewedQuantityCsv } from './reviewed-quantity-export.mjs';

// Handoff only: existing desktop estimator owns pricing and bid arithmetic.
export function desktopEstimateHandoff(report) {
  reviewedQuantityCsv(report); // reuse provenance and duplicate validation
  const cell = v => {
    let s = String(v ?? '');
    if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const rows = [['system','phase','drawing','description','quantity','unit','material_unit','equipment_unit','labour_hours_unit','productivity_factor','price_source','price_date']];
  for (const row of report.reviewedDeviceQuantityRows) {
    const ref = row.associationState === 'explicit-reviewed-match' ? row.reference : null;
    const circuit = ref ? `panel ${ref.panel} circuit ${ref.circuit}` : row.associationState;
    rows.push([row.category === 'fire-alarm' ? 'Fire alarm' : 'Electrical', '', `Revision ${report.revision ?? 'unlabelled'} / page ${row.page}`, `${row.category} — ${circuit}`, row.quantity, 'ea', '', '', '', '1', '', '']);
  }
  return {csv: rows.map(row => row.map(cell).join(',')).join('\r\n')+'\r\n',
    reviewKey:report.reviewKey, sourceSha256:report.sourceSha256,
    unpricedRows:rows.length-1, bidReady:false,
    warning:'Device counts only; verify scope, material assemblies, supplier pricing and labour before bidding.'};
}
