// Compare explicitly reviewed device identities, not inferred geometry or loads.
// Absence from an incomplete takeoff is not proof of removal.
export function compareReviewedDevices(before, after) {
  function index(report) {
    if (report?.schemaVersion !== 2 || !/^[a-f0-9]{64}$/.test(report.sourceSha256 ?? '') ||
        !/^[a-f0-9]{64}$/.test(report.reviewKey ?? '') || !report.revision ||
        !Array.isArray(report.devices)) throw new Error('Expected revision-labelled reviewed report.');
    const result = new Map();
    for (const d of report.devices) {
      if (d.status !== 'accepted') continue;
      if (typeof d.tag !== 'string' || !d.tag || result.has(d.tag)) throw new Error('Ambiguous reviewed identity.');
      result.set(d.tag, {id:d.id, tag:d.tag, category:d.category, page:d.page,
        reference:d.reference ?? null});
    }
    return result;
  }
  const a=index(before), b=index(after);
  if (before.reviewKey === after.reviewKey) throw new Error('Choose distinct review snapshots.');
  const rows=[];
  for (const tag of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    const previous=a.get(tag) ?? null, current=b.get(tag) ?? null;
    const changedFields=[];
    if(previous && current) {
      for(const key of ['category','page']) if(previous[key]!==current[key]) changedFields.push(key);
      if(previous.reference?.panel!==current.reference?.panel ||
         previous.reference?.circuit!==current.reference?.circuit) changedFields.push('reference');
    }
    rows.push({tag,previous,current,changedFields,state:!previous?'newly-reviewed':!current?'not-reviewed-in-current':changedFields.length?'reviewed-fields-changed':'reviewed-fields-unchanged'});
  }
  return {before:{revision:before.revision,reviewKey:before.reviewKey,sourceSha256:before.sourceSha256},
    after:{revision:after.revision,reviewKey:after.reviewKey,sourceSha256:after.sourceSha256},
    rows,coverage:'reviewed-identities-only',limitations:['Absence does not prove physical removal. New review does not prove installation addition.','Page changes are not physical relocation. Verify tag continuity and drawing coverage manually.']};
}
