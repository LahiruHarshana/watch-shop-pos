import { connectDb } from "@/lib/db/mongoose";
import { requireRole, requireSession } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { customerInputError, normalizeCustomerInput } from "@/lib/customers/validate";
import { CreditLedger } from "@/models/CreditLedger";
import { Customer } from "@/models/Customer";
import { Sale } from "@/models/Sale";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const customer = await Customer.findById(id).lean();
  if (!customer) return jsonError("NOT_FOUND", "Customer not found", 404);

  const [sales, ledger] = await Promise.all([
    Sale.find({ customerId: id })
      .sort({ createdAt: -1 })
      .limit(100)
      .select("invoiceNumber createdAt status totalCents paidCents creditCents paymentStatus payments lineItems")
      .lean(),
    CreditLedger.find({ customerId: id }).sort({ createdAt: -1 }).limit(200).lean(),
  ]);

  let totalPurchasesCents = 0;
  let totalPaidOnSalesCents = 0;
  for (const sale of sales) {
    if (sale.status === "voided") continue;
    totalPurchasesCents += sale.totalCents;
    totalPaidOnSalesCents += sale.paidCents ?? sale.totalCents - (sale.creditCents ?? 0);
  }

  const paymentsReceivedCents = ledger
    .filter((row) => row.type === "payment")
    .reduce((sum, row) => sum + row.amountCents, 0);

  return jsonOk({
    customer,
    sales,
    ledger,
    summary: {
      totalPurchasesCents,
      totalPaidOnSalesCents,
      paymentsReceivedCents,
      outstandingCents: customer.outstandingCents,
    },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const body = await request.json();
  const inputError = customerInputError(body);
  if (inputError) return jsonError("VALIDATION", inputError, 400);
  const normalized = normalizeCustomerInput(body);
  if (normalized.phone) {
    const exists = await Customer.findOne({ phone: normalized.phone, _id: { $ne: id } }).lean();
    if (exists) return jsonError("CONFLICT", "Another customer uses this phone number.", 409);
  }
  const customer = await Customer.findByIdAndUpdate(id, normalized, { new: true }).lean();
  if (!customer) return jsonError("NOT_FOUND", "Customer not found", 404);
  return jsonOk(customer);
}