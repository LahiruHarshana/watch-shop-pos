import { shelfPriceAfterCostChange } from "@/lib/products/opening-price";
import { resolveMarkupBps } from "@/lib/products/markup";
import { Category } from "@/models/Category";

export async function loadCategoryDefaultMarkupBps(
  categoryId: unknown,
): Promise<number | undefined> {
  if (!categoryId) return undefined;
  const id = typeof categoryId === "object" && categoryId && "_id" in categoryId
    ? String((categoryId as { _id: unknown })._id)
    : String(categoryId);
  const category = await Category.findById(id).select("defaultMarkupBps").lean();
  return category?.defaultMarkupBps ?? undefined;
}

/** Update priceCents from average cost when unlocked and markup is configured. */
export async function applySuggestedPriceToProduct(product: {
  costCents?: number | null;
  markupBps?: number | null;
  priceLocked?: boolean | null;
  categoryId: unknown;
  priceCents: number;
}): Promise<boolean> {
  const categoryDefault = await loadCategoryDefaultMarkupBps(product.categoryId);
  const next = shelfPriceAfterCostChange({
    currentPriceCents: product.priceCents,
    priceLocked: product.priceLocked === true,
    unitCostCents: product.costCents,
    markupBps: resolveMarkupBps(product.markupBps, categoryDefault),
  });
  if (next === product.priceCents) return false;
  product.priceCents = next;
  return true;
}