import type { ClientSession } from "mongoose";
import {
  nextMovingAverageCostCents,
  purchaseUnitCostCents,
} from "@/lib/inventory/moving-average-cost";
import { applySuggestedPriceToProduct } from "@/lib/products/apply-suggested-price";
import type { IProduct } from "@/models/Product";
import { Product } from "@/models/Product";
import { StockAdjustment } from "@/models/StockAdjustment";

export type ApplyPurchaseInput = {
  productId: string;
  quantity: number;
  totalCostCents: number;
  performedBy: string;
  supplierId?: string;
  goodsReceiptId?: string;
  note?: string;
};

export async function applyPurchaseToInventory(
  input: ApplyPurchaseInput,
  session?: ClientSession | null,
): Promise<{ product: IProduct; adjustmentId: string; unitCostCents: number }> {
  const qty = input.quantity;
  if (!Number.isInteger(qty) || qty < 1) {
    throw new Error("Quantity must be a positive whole number.");
  }
  const productQuery = Product.findById(input.productId);
  const product = session ? await productQuery.session(session) : await productQuery;
  if (!product) throw new Error("Product not found.");

  const unitCostCents = purchaseUnitCostCents(input.totalCostCents, qty);
  const onHandBefore = product.quantity;
  product.quantity = onHandBefore + qty;
  product.costCents = nextMovingAverageCostCents(
    onHandBefore,
    product.costCents,
    qty,
    input.totalCostCents,
  );
  await applySuggestedPriceToProduct(product);
  await product.save(session ? { session } : undefined);

  const adjustment = {
    productId: input.productId,
    delta: qty,
    reason: "purchase" as const,
    note: input.note,
    unitCostCents,
    totalCostCents: input.totalCostCents,
    supplierId: input.supplierId,
    goodsReceiptId: input.goodsReceiptId,
    performedBy: input.performedBy,
  };
  const created = session
    ? await StockAdjustment.create([adjustment], { session })
    : await StockAdjustment.create([adjustment]);

  return { product, adjustmentId: String(created[0]._id), unitCostCents };
}