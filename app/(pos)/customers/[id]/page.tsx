import { connectDb } from "@/lib/db/mongoose";
import { CustomerDetailClient } from "@/components/pos/customer-detail-client";
import { CreditLedger } from "@/models/CreditLedger";
import { Customer } from "@/models/Customer";
import { Sale } from "@/models/Sale";
import { notFound } from "next/navigation";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await connectDb();
  const customer = await Customer.findById(id).lean();
  if (!customer) notFound();

  const [sales, ledger] = await Promise.all([
    Sale.find({ customerId: id })
      .sort({ createdAt: -1 })
      .limit(100)
      .select("invoiceNumber createdAt status totalCents paidCents creditCents paymentStatus payments lineItems")
      .lean(),
    CreditLedger.find({ customerId: id }).sort({ createdAt: -1 }).limit(200).lean(),
  ]);

  let totalPurchasesCents = 0;
  for (const sale of sales) {
    if (sale.status === "voided") continue;
    totalPurchasesCents += sale.totalCents;
  }
  const paymentsReceivedCents = ledger
    .filter((row) => row.type === "payment")
    .reduce((sum, row) => sum + row.amountCents, 0);

  return (
    <CustomerDetailClient
      customerId={id}
      initial={{
        customer: JSON.parse(JSON.stringify(customer)),
        sales: JSON.parse(JSON.stringify(sales)),
        ledger: JSON.parse(JSON.stringify(ledger)),
        summary: {
          totalPurchasesCents,
          paymentsReceivedCents,
          outstandingCents: customer.outstandingCents,
        },
      }}
    />
  );
}