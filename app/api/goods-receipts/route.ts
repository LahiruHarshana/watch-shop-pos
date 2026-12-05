import type { ClientSession } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import {
  abortTransactionIfActive,
  withOptionalTransaction,
} from "@/lib/db/with-optional-transaction";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk, jsonPaginated } from "@/lib/api/response";
import { buildPaginationMeta, parsePagination } from "@/lib/api/pagination";
import {
  receivedOnError,
  validateGoodsReceiptLines,
  type GoodsReceiptLineInput,
} from "@/lib/goods-receipts/validate";
import { applyPurchaseToInventory } from "@/lib/inventory/apply-purchase";
import { purchaseUnitCostCents } from "@/lib/inventory/moving-average-cost";
import { generateGoodsReceiptNumber } from "@/lib/ids/generate";
import { GoodsReceipt } from "@/models/GoodsReceipt";
import { Product } from "@/models/Product";
import { Supplier } from "@/models/Supplier";

export async function GET(request: Request) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  await connectDb();
  const { searchParams } = new URL(request.url);
  const { page, limit, skip } = parsePagination(searchParams, { defaultLimit: 10 });
  const receivedOn = searchParams.get("receivedOn")?.trim();
  const filter: Record<string, unknown> = {};
  if (receivedOn) filter.receivedOn = receivedOn;

  const [total, items] = await Promise.all([
    GoodsReceipt.countDocuments(filter),
    GoodsReceipt.find(filter)
      .populate("supplierId", "name")
      .populate("receivedBy", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);
  return jsonPaginated(items, buildPaginationMeta(page, limit, total));
}

export async function POST(request: Request) {
  const { user, response } = await requireRole(["admin"]);
  if (response) return response;
  await connectDb();
  const body = await request.json();
  const { supplierId, receivedOn, invoiceRef, note, lineItems } = body;
  if (!supplierId) return jsonError("VALIDATION", "Choose a supplier.", 400);
  const dateError = receivedOnError(receivedOn);
  if (dateError) return jsonError("VALIDATION", dateError, 400);
  const linesError = validateGoodsReceiptLines(lineItems);
  if (linesError) return jsonError("VALIDATION", linesError, 400);
  const lines = lineItems as GoodsReceiptLineInput[];

  try {
    return await withOptionalTransaction(async (session) => {
      const supplierQuery = Supplier.findById(supplierId);
      const supplier = session ? await supplierQuery.session(session) : await supplierQuery;
      if (!supplier || !supplier.isActive) {
        await abortTransactionIfActive(session);
        return jsonError("VALIDATION", "Choose an active supplier.", 400);
      }

      const receiptNumber = await generateGoodsReceiptNumber();
      const noteParts = [`Goods receipt ${receiptNumber}`];
      if (invoiceRef?.trim()) noteParts.push(`Ref ${invoiceRef.trim()}`);
      const adjustmentNote = noteParts.join(" · ");

      let totalCostCents = 0;
      const draftLines: {
        productId: string;
        name: string;
        sku: string;
        quantity: number;
        totalCostCents: number;
        unitCostCents: number;
      }[] = [];

      for (const line of lines) {
        const productQuery = Product.findById(line.productId);
        const product = session ? await productQuery.session(session) : await productQuery;
        if (!product) {
          await abortTransactionIfActive(session);
          return jsonError("NOT_FOUND", "Product not found", 404);
        }
        totalCostCents += line.totalCostCents;
        draftLines.push({
          productId: line.productId,
          name: product.name,
          sku: product.sku,
          quantity: line.quantity,
          totalCostCents: line.totalCostCents,
          unitCostCents: purchaseUnitCostCents(line.totalCostCents, line.quantity),
        });
      }

      const receiptCreated = session
        ? await GoodsReceipt.create(
            [
              {
                receiptNumber,
                supplierId,
                receivedOn: receivedOn.trim(),
                invoiceRef: invoiceRef?.trim() || undefined,
                note: note?.trim() || undefined,
                lineItems: draftLines,
                totalCostCents,
                receivedBy: user!.id,
              },
            ],
            { session: session as ClientSession },
          )
        : await GoodsReceipt.create([
            {
              receiptNumber,
              supplierId,
              receivedOn: receivedOn.trim(),
              invoiceRef: invoiceRef?.trim() || undefined,
              note: note?.trim() || undefined,
              lineItems: draftLines,
              totalCostCents,
              receivedBy: user!.id,
            },
          ]);
      const receipt = receiptCreated[0];
      const receiptId = String(receipt._id);

      const finalLines = [];
      for (const line of draftLines) {
        const applied = await applyPurchaseToInventory(
          {
            productId: line.productId,
            quantity: line.quantity,
            totalCostCents: line.totalCostCents,
            performedBy: user!.id,
            supplierId,
            goodsReceiptId: receiptId,
            note: adjustmentNote,
          },
          session,
        );
        finalLines.push({ ...line, stockAdjustmentId: applied.adjustmentId });
      }

      await GoodsReceipt.findByIdAndUpdate(
        receipt._id,
        { $set: { lineItems: finalLines } },
        session ? { session } : {},
      );
      receipt.set("lineItems", finalLines);

      return jsonOk(receipt, 201);
    });
  } catch (error) {
    console.error("POST /api/goods-receipts failed:", error);
    const message = error instanceof Error ? error.message : "Goods receipt could not be saved";
    return jsonError("SERVER_ERROR", message, 500);
  }
}