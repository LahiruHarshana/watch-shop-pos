/** Markup on cost: price = cost × (1 + markup%). Stored as basis points (3000 = 30%). */

export function suggestedPriceCents(costCents: number, markupBps: number): number {
  if (costCents <= 0 || markupBps < 0) return 0;
  return Math.round((costCents * (10000 + markupBps)) / 10000);
}

export function markupPercentInputError(value: string): string | null {
  const trimmed = value.trim().replace(/,/g, "");
  if (trimmed === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return "Enter markup as a number with up to two decimal places.";
  }
  const n = Number(trimmed);
  if (n < 0) return "Markup cannot be negative.";
  if (n > 1000) return "Markup cannot exceed 1000%.";
  return null;
}

export function markupBpsFromPercentString(value: string): number | undefined {
  const err = markupPercentInputError(value);
  if (err || !value.trim()) return undefined;
  const trimmed = value.trim().replace(/,/g, "");
  return Math.round(Number(trimmed) * 100);
}

export function markupPercentNumberError(percent: unknown): string | null {
  if (percent == null || percent === "") return null;
  if (typeof percent !== "number" || !Number.isFinite(percent)) {
    return "Enter a valid markup percent.";
  }
  if (percent < 0) return "Markup cannot be negative.";
  if (percent > 1000) return "Markup cannot exceed 1000%.";
  return null;
}

export function markupBpsFromApiBody(value: unknown): { bps?: number | null; error?: string } {
  if (value === undefined) return {};
  if (value === null || value === "") return { bps: null };
  if (typeof value === "number" && Number.isInteger(value)) {
    const err = markupBpsError(value);
    return err ? { error: err } : { bps: value };
  }
  if (typeof value === "string") {
    const err = markupPercentInputError(value);
    if (err) return { error: err };
    if (!value.trim()) return { bps: null };
    return { bps: markupBpsFromPercentString(value) };
  }
  return { error: "Invalid markup." };
}

export function markupBpsError(bps: unknown): string | null {
  if (bps == null || bps === "") return null;
  if (typeof bps !== "number" || !Number.isInteger(bps)) return "Invalid markup.";
  if (bps < 0) return "Markup cannot be negative.";
  if (bps > 100000) return "Markup is too large.";
  return null;
}

export function formatMarkupPercent(markupBps: number | null | undefined): string {
  if (markupBps == null) return "—";
  return (markupBps / 100).toFixed(markupBps % 100 === 0 ? 0 : 2);
}

export function realizedMarkupBps(grossProfitCents: number, cogsCents: number): number | null {
  if (cogsCents <= 0) return null;
  return Math.round((grossProfitCents * 10000) / cogsCents);
}

export function resolveMarkupBps(
  productMarkupBps: number | null | undefined,
  categoryDefaultMarkupBps: number | null | undefined,
): number | undefined {
  if (productMarkupBps != null) return productMarkupBps;
  if (categoryDefaultMarkupBps != null) return categoryDefaultMarkupBps;
  return undefined;
}