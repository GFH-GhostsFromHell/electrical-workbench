// Aggregate across reviewed rows before rounding; do not change estimate CSV.
export function procurementSummary(rows) {
  const groups = new Map();
  for (const row of rows) {
    const m = row.material;
    if (!m) continue;
    let g = groups.get(row.sku);
    if (!g) {
      g = {sku:row.sku,unit:row.unit,material:{...m},quantity:0,sourceRows:[]};
      groups.set(row.sku,g);
    }
    g.quantity += row.quantity;
    g.sourceRows.push(row.row);
  }
  return [...groups.values()].map(g => {
    const m = g.material;
    const ratio = g.quantity/m.unitsPerPurchase;
    // Snap only floating-point noise near a whole package.
    const nearest = Math.round(ratio);
    const packages = Math.max(1,Math.abs(ratio-nearest)<=Number.EPSILON*Math.max(1,ratio)*2 ? nearest : Math.ceil(ratio));
    const purchasedQuantity = packages*m.unitsPerPurchase;
    const purchaseCost = packages*m.purchasePrice;
    const consumptionCost = ratio*m.purchasePrice;
    if (!Number.isSafeInteger(packages) || ![purchasedQuantity,purchaseCost,consumptionCost].every(Number.isFinite))
      throw new Error('Procurement overflow for '+g.sku);
    return {...g,packages,purchasedQuantity,surplusQuantity:Math.max(0,purchasedQuantity-g.quantity),purchaseCost,consumptionCost};
  });
}
