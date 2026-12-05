import type { ClientSession } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import {
  abortTransactionIfActive,
  withOptionalTransaction,
} from "@/lib/db/with-optional-transaction";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk, jsonPaginated } from "@/lib/api/response";
import { buildPaginationMeta, parsePagination } from "@/lib/api/pagination";
import { calculateSaleTotals, type CartLineInput } from "@/lib/money/calculate-sale";
import { generateInvoiceNumber } from "@/lib/ids/generate";
import { Product } from "@/models/Product";
import { Sale } from "@/models/Sale";
import { Shift } from "@/models/Shift";
import { User } from "@/models/User";
import { postCreditCharge } from "@/lib/customers/credit-ledger";
import { salePaymentStatus } from "@/lib/customers/validate";
import { parseSaleCreditPayment } from "@/lib/sales/credit-payment";
import { saleCreatedAtFilter } from "@/lib/sales/date-filter";
import { Customer } from "@/models/Customer";

export async function GET(request: Request) {
  const { response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  await connectDb();
  const { searchParams } = new URL(request.url);
  const { page, limit, skip } = parsePagination(searchParams, { defaultLimit: 20, maxLimit: 50 });
  const filter: Record<string, unknown> = {};
  const status = searchParams.get("status");
  if (status === "completed" || status === "voided") filter.status = status;
  const method = searchParams.get("method");
  if (method === "cash" || method === "card" || method === "bank_transfer") {
    filter["payments.method"] = method;
  }
  try {
    const createdAt = saleCreatedAtFilter({
      date: searchParams.get("date"),
      dateFrom: searchParams.get("dateFrom"),
      dateTo: searchParams.get("dateTo"),
    });
    if (createdAt) filter.createdAt = createdAt;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid date filter";
    return jsonError("VALIDATION", message, 400);
  }
  const q = searchParams.get("q")?.trim();
  if (q) {
    const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = { $regex: pattern, $options: "i" };
    const cashiers = await User.find({ name: regex }).select("_id").lean();
    filter.$or = [
      { invoiceNumber: regex },
      { "lineItems.sku": regex },
      { "lineItems.name": regex },
      { soldBy: { $in: cashiers.map((user) => user._id) } },
    ];
  }
  const [total, sales] = await Promise.all([
    Sale.countDocuments(filter),
    Sale.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("soldBy", "name")
      .lean(),
  ]);
  return jsonPaginated(sales, buildPaginationMeta(page, limit, total));
}

export async function POST(request: Request) {
  const { user, response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  await connectDb();
  const body = await request.json();
  const { lineItems, cartDiscount, payments } = body;
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return jsonError("VALIDATION", "At least one line item required", 400);
  }

  const openShift = await Shift.findOne({ status: "open" });
  if (!openShift) {
    return jsonError("SHIFT_REQUIRED", "Open a shift before making a sale.", 400);
  }

  const clientRequestId =
    typeof body.clientRequestId === "string" && body.clientRequestId.trim()
      ? body.clientRequestId.trim()
      : undefined;
  if (clientRequestId) {
    const existing = await Sale.findOne({ clientRequestId }).lean();
    if (existing) return jsonOk(existing);
  }

  const cartLines: CartLineInput[] = lineItems.map((l: CartLineInput) => ({
    unitPriceCents: l.unitPriceCents,
    quantity: l.quantity,
    lineDiscount: l.lineDiscount,
  }));
  const totals = calculateSaleTotals(cartLines, cartDiscount);

  const creditParse = parseSaleCreditPayment({
    totalCents: totals.totalCents,
    payments,
    paidCents: body.paidCents,
    creditCents: body.creditCents,
    customerId: body.customerId,
  });
  if (!creditParse.ok) return jsonError("VALIDATION", creditParse.message, 400);
  const { paidCents, creditCents } = creditParse;

  const customerId = body.customerId ? String(body.customerId) : undefined;
  if (customerId) {
    const customer = await Customer.findById(customerId).select("_id").lean();
    if (!customer) return jsonError("VALIDATION", "Customer not found.", 400);
  }

  if (paidCents > 0) {
    for (const p of payments ?? []) {
      if (p.method === "cash") {
        if (!p.tenderedCents || p.tenderedCents < p.amountCents) {
          return jsonError("VALIDATION", "Insufficient cash tendered", 400);
        }
        p.changeCents = p.tenderedCents - p.amountCents;
      }
    }
  }

  try {
    return await withOptionalTransaction(async (session) => {
      const productQuery = (id: string) => {
        const query = Product.findById(id);
        return session ? query.session(session) : query;
      };

      const enrichedLines = [];
      for (const line of lineItems) {
        const product = await productQuery(line.productId);
        if (!product) {
          await abortTransactionIfActive(session);
          return jsonError("NOT_FOUND", `Product not found`, 404);
        }
        if (product.trackInventory && product.quantity < line.quantity) {
          await abortTransactionIfActive(session);
          return jsonError(
            "STOCK_INSUFFICIENT",
            `Not enough stock for ${product.name}. Available: ${product.quantity}.`,
            400,
          );
        }
        const lineTotal = calculateSaleTotals([
          {
            unitPriceCents: line.unitPriceCents,
            quantity: line.quantity,
            lineDiscount: line.lineDiscount,
          },
        ]).totalCents;
        const costUnknown = product.costCents == null;
        if (product.trackInventory) {
          product.quantity -= line.quantity;
          await product.save(session ? { session } : undefined);
        }
        enrichedLines.push({
          productId: product._id,
          name: product.name,
          sku: product.sku,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          lineDiscount: line.lineDiscount
            ? {
                ...line.lineDiscount,
                amountCents: line.unitPriceCents * line.quantity - lineTotal,
              }
            : undefined,
          lineTotalCents: lineTotal,
          unitCostCents: costUnknown ? undefined : product.costCents,
          costUnknown,
        });
      }

      const invoiceNumber = await generateInvoiceNumber();
      const cartDiscountDoc = cartDiscount
        ? {
            type: cartDiscount.type,
            value: cartDiscount.value,
            amountCents: totals.cartDiscountCents,
          }
        : undefined;

      const saleDoc = {
        invoiceNumber,
        lineItems: enrichedLines,
        cartDiscount: cartDiscountDoc,
        subtotalCents: totals.subtotalCents,
        discountTotalCents: totals.discountTotalCents,
        totalCents: totals.totalCents,
        paidCents,
        creditCents,
        paymentStatus: salePaymentStatus(paidCents, creditCents),
        customerId: customerId ?? undefined,
        payments: paidCents > 0 ? payments : [],
        clientRequestId,
        soldBy: user!.id,
        discountAppliedBy: totals.discountTotalCents > 0 ? user!.id : undefined,
        shiftId: openShift._id,
      };

      const sale = session
        ? await Sale.create([saleDoc], { session: session as ClientSession })
        : await Sale.create([saleDoc]);

      if (creditCents > 0 && customerId) {
        await postCreditCharge(
          {
            customerId,
            amountCents: creditCents,
            saleId: String(sale[0]._id),
            invoiceNumber,
            performedBy: user!.id,
            clientRequestId: clientRequestId ? `${clientRequestId}:charge` : undefined,
          },
          session,
        );
      }

      return jsonOk(sale[0], 201);
    });
  } catch (e) {
    console.error("POST /api/sales failed:", e);
    const message = e instanceof Error ? e.message : "Sale could not be completed";
    return jsonError("SERVER_ERROR", message, 500);
  }
}
