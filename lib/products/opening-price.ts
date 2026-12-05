import { costInputError } from "@/lib/products/cost";
import {
  resolveMarkupBps,
  suggestedPriceCents,
} from "@/lib/products/markup";

export type PricingMode = "follow" | "custom";

export function openingQuantityError(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return "Enter an opening quantity. Use 0 if you have none yet.";
  if (!/^\d+$/.test(trimmed)) return "Opening quantity must be a whole number, zero or greater.";
  return null;
}

/** Total paid for the opening quantity. Required only when quantity is above zero. */
export function openingTotalCostError(quantity: number, totalCostInput: string): string | null {
  if (quantity <= 0) return null;
  if (!totalCostInput.trim()) {
    return "Enter the total amount paid for all opening units (not the cost of one unit).";
  }
  const shape = costInputError(totalCostInput);
  if (shape) return "Enter the total purchase cost with up to two decimal places.";
  const cents = Math.round(Number(totalCostInput.trim().replace(/,/g, "")) * 100);
  if (cents <= 0) return "Opening stock total cost must be greater than zero.";
  return null;
}

export function openingUnitCostCents(quantity: number, totalCostCents: number): number | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null;
  if (!Number.isInteger(totalCostCents) || totalCostCents < 1) return null;
  return Math.round(totalCostCents / quantity);
}

export type ShelfQuote = {
  unitCostCents: number | null;
  markupBps: number | undefined;
  markupSource: "product" | "category" | "none";
  markupAmountCents: number | null;
  suggestedPriceCents: number | null;
  sellingPriceCents: number | null;
  grossProfitCents: number | null;
};

export function quoteShelfPrice(input: {
  unitCostCents: number | null;
  productMarkupBps?: number;
  categoryMarkupBps?: number;
  pricingMode: PricingMode;
  customPriceCents: number | null;
}): ShelfQuote {
  const productMarkup = input.productMarkupBps;
  const categoryMarkup = input.categoryMarkupBps;
  const markupBps = resolveMarkupBps(productMarkup, categoryMarkup);
  const markupSource: ShelfQuote["markupSource"] =
    productMarkup != null ? "product" : categoryMarkup != null ? "category" : "none";
  const unit = input.unitCostCents != null && input.unitCostCents > 0 ? input.unitCostCents : null;
  const suggested =
    unit != null && markupBps != null ? suggestedPriceCents(unit, markupBps) : null;
  const usableSuggested = suggested != null && suggested >= 1 ? suggested : null;
  const selling =
    input.pricingMode === "follow"
      ? usableSuggested ?? (input.customPriceCents != null && input.customPriceCents >= 1 ? input.customPriceCents : null)
      : input.customPriceCents != null && input.customPriceCents >= 1
        ? input.customPriceCents
        : null;
  return {
    unitCostCents: unit,
    markupBps,
    markupSource,
    markupAmountCents: unit != null && usableSuggested != null ? usableSuggested - unit : null,
    suggestedPriceCents: usableSuggested,
    sellingPriceCents: selling,
    grossProfitCents: unit != null && selling != null ? selling - unit : null,
  };
}

/** Shelf price after a cost change. Locked (custom) prices stay put. */
export function shelfPriceAfterCostChange(input: {
  currentPriceCents: number;
  priceLocked: boolean;
  unitCostCents: number | null | undefined;
  markupBps: number | undefined;
}): number {
  if (input.priceLocked) return input.currentPriceCents;
  if (input.unitCostCents == null || input.unitCostCents <= 0 || input.markupBps == null) {
    return input.currentPriceCents;
  }
  const next = suggestedPriceCents(input.unitCostCents, input.markupBps);
  return next >= 1 ? next : input.currentPriceCents;
}