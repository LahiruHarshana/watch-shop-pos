import { connectDb } from "@/lib/db/mongoose";
import { requireRole, requireSession } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { Product } from "@/models/Product";
import { applySuggestedPriceToProduct } from "@/lib/products/apply-suggested-price";
import { totalCostCentsError } from "@/lib/products/cost";
import { markupBpsFromApiBody } from "@/lib/products/markup";
import { priceCentsError } from "@/lib/products/price";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const product = await Product.findById(id).populate("categoryId", "name slug defaultMarkupBps").lean();
  if (!product) return jsonError("NOT_FOUND", "Product not found", 404);
  return jsonOk(product);
}

const PATCH_FIELDS = [
  "name",
  "sku",
  "categoryId",
  "priceCents",
  "costCents",
  "lowStockThreshold",
  "trackInventory",
  "isActive",
] as const;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const body = await request.json();
  const existing = await Product.findById(id);
  if (!existing) return jsonError("NOT_FOUND", "Product not found", 404);

  const update: Record<string, unknown> = {};
  for (const key of PATCH_FIELDS) {
    if (key in body) update[key] = body[key];
  }
  if (update.sku) update.sku = String(update.sku).toUpperCase();
  if ("priceCents" in update) {
    const invalidPrice = priceCentsError(update.priceCents);
    if (invalidPrice) return jsonError("VALIDATION", invalidPrice, 400);
  }
  if ("costCents" in update) {
    const invalidCost = totalCostCentsError(update.costCents);
    if (invalidCost) return jsonError("VALIDATION", "Enter an average unit cost of zero or more.", 400);
    if (existing.costCents != null) {
      return jsonError(
        "VALIDATION",
        "Average cost is locked. Record new stock with a goods receipt to update cost.",
        400,
      );
    }
  }

  const lockWasSent = "priceLocked" in body;
  let priceLocked = existing.priceLocked ?? false;
  if (lockWasSent) priceLocked = Boolean(body.priceLocked);
  if (body.applySuggestedPrice === true) priceLocked = false;
  if (
    !lockWasSent &&
    body.applySuggestedPrice !== true &&
    "priceCents" in update &&
    Number(update.priceCents) !== existing.priceCents
  ) {
    priceLocked = true;
  }

  if ("markupBps" in body || "markupPercent" in body) {
    const markupField = markupBpsFromApiBody(body.markupBps ?? body.markupPercent);
    if (markupField.error) return jsonError("VALIDATION", markupField.error, 400);
    if (markupField.bps == null) {
      existing.set("markupBps", undefined);
    } else {
      update.markupBps = markupField.bps;
    }
  }

  if (body.attributes && typeof body.attributes === "object") {
    update.attributes = {
      brand: body.attributes.brand ? String(body.attributes.brand).trim() : undefined,
      batterySize: body.attributes.batterySize
        ? String(body.attributes.batterySize).trim()
        : undefined,
    };
  }

  existing.set({ ...update, priceLocked });

  if (!priceLocked && existing.costCents != null && existing.costCents > 0) {
    await applySuggestedPriceToProduct(existing);
  }

  await existing.save();
  const product = await Product.findById(id).populate("categoryId", "name slug defaultMarkupBps").lean();
  return jsonOk(product);
}

/** Soft-delete: hide the product from checkout and the default inventory list. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const product = await Product.findByIdAndUpdate(id, { isActive: false }, { new: true }).lean();
  if (!product) return jsonError("NOT_FOUND", "Product not found", 404);
  return jsonOk(product);
}