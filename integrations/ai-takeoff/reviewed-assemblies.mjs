import { reviewedQuantityCsv } from './reviewed-quantity-export.mjs';

// Explicit user-configured assemblies only. No default installation assumptions.
export function expandReviewedAssemblies(report, assemblies) {
  reviewedQuantityCsv(report);
  if (!Array.isArray(assemblies) || assemblies.length > 500) throw new Error('Invalid assemblies');
  const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
  const map = new Map();
  for (const a of assemblies) {
    if (!text(a.category) || !text(a.id) || !text(a.revision) || map.has(a.category) || !Array.isArray(a.items) || !a.items.length || a.items.length > 100) throw new Error('Invalid or duplicate assembly');
    const ids = new Set();
    for (const i of a.items) {
      if (!text(i.sku) || ids.has(i.sku) || !text(i.description) || !['ea','m'].includes(i.unit) || !Number.isFinite(i.perDevice) || i.perDevice <= 0 || (i.unit === 'ea' && !Number.isSafeInteger(i.perDevice)) || !Number.isFinite(i.wastePercent) || i.wastePercent < 0 || i.wastePercent > 100) throw new Error('Invalid assembly item');
      ids.add(i.sku);
    }
    map.set(a.category,a);
  }
  const rows = [], unmapped = [];
  for (const row of report.reviewedDeviceQuantityRows) {
    const a = map.get(row.category);
    if (!a) { unmapped.push({...row}); continue; }
    for (const i of a.items) {
      const baseQuantity = row.quantity * i.perDevice;
      const allowance = baseQuantity * (1 + i.wastePercent / 100);
      if (!Number.isFinite(allowance) || allowance > Number.MAX_SAFE_INTEGER) throw new Error('Assembly quantity overflow');
      rows.push({assemblyId:a.id,assemblyRevision:a.revision,sku:i.sku,description:i.description,unit:i.unit,baseQuantity,quantity:i.unit === 'ea' ? Math.ceil(allowance) : allowance,wastePercent:i.wastePercent,page:row.page,category:row.category,associationState:row.associationState,reference:row.associationState === 'explicit-reviewed-match' ? row.reference : null,sourceDeviceIds:[...row.sourceDeviceIds],basis:'user-configured allowance, not measured route'});
    }
  }
  return {reviewKey:report.reviewKey,sourceSha256:report.sourceSha256,revision:report.revision,rows,unmapped,bidReady:false};
}
