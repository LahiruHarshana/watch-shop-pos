import mongoose from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import {
  abortTransactionIfActive,
  withOptionalTransaction,
} from "@/lib/db/with-optional-transaction";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { averageAfterVoidReturn } from "@/lib/inventory/moving-average-cost";
import { postCreditVoid } from "@/lib/customers/credit-ledger";
import { Product } from "@/models/Product";
import { Sale } from "@/models/Sale";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, response } = await requireRole(["admin"]);
  if (response) return response;
  const { id } = await params;
  const body = await request.json();
  if (!body.voidReason) {
    return jsonError("VALIDATION", "Void reason required", 400);
  }
  await connectDb();
  try {
    return await withOptionalTransaction(async (session) => {
      const saleQuery = Sale.findById(id);
      const sale = session ? await saleQuery.session(session) : await saleQuery;
      if (!sale) {
        await abortTransactionIfActive(session);
        return jsonError("NOT_FOUND", "Sale not found", 404);
      }
      if (sale.status === "voided") {
        await abortTransactionIfActive(session);
        return jsonError("VALIDATION", "Sale already voided", 400);
      }
      const creditCents = sale.creditCents ?? 0;
      if (creditCents > 0 && sale.customerId) {
        try {
          await postCreditVoid(
            {
              customerId: String(sale.customerId),
              amountCents: creditCents,
              saleId: String(sale._id),
              invoiceNumber: sale.invoiceNumber,
              performedBy: user!.id,
            },
            session,
          );
        } catch (error) {
          await abortTransactionIfActive(session);
          const message =
            error instanceof Error
              ? error.message
              : "Cannot void sale while customer payments exceed the reversed credit.";
          return jsonError("VALIDATION", message, 400);
        }
      }
      for (const line of sale.lineItems) {
        const productQuery = Product.findById(line.productId);
        const product = session ? await productQuery.session(session) : await productQuery;
        if (product?.trackInventory) {
          const onHandBefore = product.quantity;
          product.quantity += line.quantity;
          if (
            line.costUnknown !== true &&
            line.unitCostCents != null &&
            line.quantity > 0
          ) {
            product.costCents = averageAfterVoidReturn(
              onHandBefore,
              product.costCents,
              line.quantity,
              line.unitCostCents,
            );
          }
          await product.save(session ? { session } : undefined);
        }
      }
      sale.status = "voided";
      sale.voidReason = body.voidReason;
      sale.voidedBy = new mongoose.Types.ObjectId(user!.id);
      sale.voidedAt = new Date();
      await sale.save(session ? { session } : undefined);
      return jsonOk(sale);
    });
  } catch (error) {
    console.error("POST /api/sales/[id]/void failed:", error);
    const message = error instanceof Error ? error.message : "Sale could not be voided";
    return jsonError("SERVER_ERROR", message, 500);
  }
}
