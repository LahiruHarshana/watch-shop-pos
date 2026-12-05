import { totalCostCentsError } from "@/lib/products/cost";
import { businessDateKey } from "@/lib/time/business-day";

export type GoodsReceiptLineInput = {
  productId: string;
  quantity: number;
  totalCostCents: number;
};

export function receivedOnError(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return "Choose a valid receipt date (YYYY-MM-DD).";
  }
  return null;
}

export function normalizeReceivedOn(value: string): string {
  return value.trim();
}

export function defaultReceivedOn(): string {
  return businessDateKey(new Date());
}

export function validateGoodsReceiptLines(lines: unknown): string | null {
  if (!Array.isArray(lines) || lines.length === 0) {
    return "Add at least one product line.";
  }
  const seen = new Set<string>();
  for (const raw of lines) {
    if (!raw || typeof raw !== "object") return "Each line must include a product, quantity, and amount paid.";
    const line = raw as GoodsReceiptLineInput;
    if (!line.productId) return "Each line needs a product.";
    if (seen.has(line.productId)) return "Use one line per product on the same receipt.";
    seen.add(line.productId);
    const qty = Number(line.quantity);
    if (!Number.isInteger(qty) || qty < 1) return "Enter a whole-number quantity for each line.";
    const costError = totalCostCentsError(line.totalCostCents);
    if (costError) return costError;
  }
  return null;
}