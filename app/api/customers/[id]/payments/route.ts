import { connectDb } from "@/lib/db/mongoose";
import {
  abortTransactionIfActive,
  withOptionalTransaction,
} from "@/lib/db/with-optional-transaction";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { postCreditPayment } from "@/lib/customers/credit-ledger";
import { generateCreditPaymentNumber } from "@/lib/ids/generate";
import { Customer } from "@/models/Customer";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const body = await request.json();
  const amountCents = body.amountCents;
  if (typeof amountCents !== "number" || !Number.isInteger(amountCents) || amountCents < 1) {
    return jsonError("VALIDATION", "Enter a payment amount greater than zero.", 400);
  }
  const method = body.method;
  if (method !== "cash" && method !== "card" && method !== "bank_transfer") {
    return jsonError("VALIDATION", "Choose a payment method.", 400);
  }
  const clientRequestId =
    typeof body.clientRequestId === "string" && body.clientRequestId.trim()
      ? body.clientRequestId.trim()
      : null;
  if (!clientRequestId) {
    return jsonError("VALIDATION", "Missing payment request id.", 400);
  }

  const customer = await Customer.findById(id);
  if (!customer) return jsonError("NOT_FOUND", "Customer not found", 404);
  if (amountCents > customer.outstandingCents) {
    return jsonError(
      "VALIDATION",
      `Payment cannot exceed the amount due (${customer.outstandingCents} cents outstanding).`,
      400,
    );
  }

  try {
    return await withOptionalTransaction(async (session) => {
      const receiptNumber = await generateCreditPaymentNumber();
      const { ledger, customer: updated } = await postCreditPayment(
        {
          customerId: id,
          amountCents,
          paymentMethod: method,
          performedBy: user!.id,
          note: typeof body.note === "string" ? body.note.trim() : undefined,
          clientRequestId,
          receiptNumber,
        },
        session,
      );
      return jsonOk({
        receiptNumber,
        ledger,
        customer: updated,
      }, 201);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Payment could not be recorded";
    return jsonError("VALIDATION", message, 400);
  }
}