import { connectDb } from "@/lib/db/mongoose";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonOk } from "@/lib/api/response";
import { CreditLedger } from "@/models/CreditLedger";
import { Customer } from "@/models/Customer";
import { saleCreatedAtFilter } from "@/lib/sales/date-filter";

export async function GET(request: Request) {
  const { response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  await connectDb();
  const { searchParams } = new URL(request.url);
  let window: { $gte: Date; $lte: Date } | undefined;
  try {
    const createdAt = saleCreatedAtFilter({
      dateFrom: searchParams.get("from") ?? undefined,
      dateTo: searchParams.get("to") ?? undefined,
    });
    if (createdAt) window = createdAt;
  } catch {
    window = undefined;
  }

  const [totals, owingCount] = await Promise.all([
    Customer.aggregate([
      {
        $group: {
          _id: null,
          totalOutstandingCents: { $sum: "$outstandingCents" },
          customerCount: { $sum: 1 },
        },
      },
    ]),
    Customer.countDocuments({ outstandingCents: { $gt: 0 } }),
  ]);

  const ledgerMatch = window ? { createdAt: window } : {};
  const ledgerAgg = await CreditLedger.aggregate([
    { $match: ledgerMatch },
    {
      $group: {
        _id: "$type",
        totalCents: { $sum: "$amountCents" },
        count: { $sum: 1 },
      },
    },
  ]);

  const byType = new Map(ledgerAgg.map((row) => [row._id, row]));
  return jsonOk({
    totalOutstandingCents: totals[0]?.totalOutstandingCents ?? 0,
    customerCount: totals[0]?.customerCount ?? 0,
    customersWithBalance: owingCount,
    creditChargesCents: (byType.get("charge")?.totalCents ?? 0) - (byType.get("void")?.totalCents ?? 0),
    creditPaymentsCents: byType.get("payment")?.totalCents ?? 0,
    chargeCount: (byType.get("charge")?.count ?? 0) + (byType.get("void")?.count ?? 0),
    paymentCount: byType.get("payment")?.count ?? 0,
  });
}