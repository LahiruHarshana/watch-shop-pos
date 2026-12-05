/** Integer-cent moving average for SKU-level inventory. */

export function purchaseUnitCostCents(
  totalCostCents: number,
  receiveQty: number,
): number {
  if (receiveQty <= 0) throw new Error("receiveQty must be positive");
  return Math.round(totalCostCents / receiveQty);
}

export function nextMovingAverageCostCents(
  onHandQty: number,
  currentAvgCents: number | null | undefined,
  receiveQty: number,
  totalCostCents: number,
): number {
  if (receiveQty <= 0) throw new Error("receiveQty must be positive");
  if (totalCostCents < 0) throw new Error("totalCostCents cannot be negative");
  const newQty = onHandQty + receiveQty;
  if (newQty <= 0) throw new Error("newQty must be positive");
  if (onHandQty <= 0 || currentAvgCents == null) {
    return purchaseUnitCostCents(totalCostCents, receiveQty);
  }
  return Math.round((onHandQty * currentAvgCents + totalCostCents) / newQty);
}

/** After a void, put units back at the sale snapshot cost. */
export function averageAfterVoidReturn(
  onHandQtyBeforeReturn: number,
  currentAvgCents: number | null | undefined,
  returnQty: number,
  snapshottedUnitCostCents: number,
): number {
  const totalCostCents = returnQty * snapshottedUnitCostCents;
  return nextMovingAverageCostCents(
    onHandQtyBeforeReturn,
    currentAvgCents,
    returnQty,
    totalCostCents,
  );
}