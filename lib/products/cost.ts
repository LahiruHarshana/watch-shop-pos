/** Stock cost amounts: same shape rules as shelf price, but zero is allowed for free goods. */
export function costInputError(value: string): string | null {
  const trimmed = value.trim().replace(/,/g, "");
  if (!trimmed || /[a-z]/i.test(trimmed)) {
    return "Enter the amount paid (0 allowed). Letters are not allowed.";
  }
  if (trimmed.includes("-")) return "Amount paid cannot be negative.";
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return "Enter the amount paid with up to two decimal places.";
  }
  return null;
}

export function totalCostCentsError(cents: unknown): string | null {
  if (typeof cents !== "number" || !Number.isInteger(cents)) {
    return "Enter the amount paid for this delivery.";
  }
  if (cents < 0) return "Amount paid cannot be negative.";
  return null;
}

export function unitCostCentsError(cents: unknown): string | null {
  const err = totalCostCentsError(cents);
  if (err) return err;
  if ((cents as number) === 0) return "Enter a cost greater than zero for this stock.";
  return null;
}