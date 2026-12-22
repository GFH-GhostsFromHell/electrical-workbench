// Export reviewed device counts only; no inferred material or pricing.
export function reviewedQuantityCsv(report) {
  if (report?.schemaVersion !== 2 || !/^[a-f0-9]{64}$/.test(report.reviewKey ?? '') || !/^[a-f0-9]{64}$/.test(report.sourceSha256 ?? '') || !Array.isArray(report.reviewedDeviceQuantityRows)) throw new Error('Expected reviewed quantity report');
  const seen = new Set();
  const cell = value => {
    let s = String(value ?? '');
    if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const rows = [['revision','source_sha256','review_key','page','category','association_state','panel','circuit','unit','quantity','source_device_ids']];
  for (const row of report.reviewedDeviceQuantityRows) {
    if (row.unit !== 'device' || !Number.isSafeInteger(row.page) || row.page < 1 || !Number.isSafeInteger(row.quantity) || row.quantity < 1 || !Array.isArray(row.sourceDeviceIds) || row.sourceDeviceIds.length !== row.quantity || typeof row.category !== 'string' || !row.category || typeof row.associationState !== 'string') throw new Error('Invalid reviewed quantity row');
    for (const id of row.sourceDeviceIds) {
      if (typeof id !== 'string' || !id || seen.has(id)) throw new Error('Invalid or duplicate device identity');
      seen.add(id);
    }
    const ref = row.associationState === 'explicit-reviewed-match' ? row.reference : null;
    rows.push([report.revision,report.sourceSha256,report.reviewKey,row.page,row.category,row.associationState,ref?.panel,ref?.circuit,row.unit,row.quantity,JSON.stringify(row.sourceDeviceIds)]);
  }
  return rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
