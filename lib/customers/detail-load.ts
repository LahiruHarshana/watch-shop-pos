import { CreditLedger } from "@/models/CreditLedger";
import { Customer } from "@/models/Customer";
import { RepairTicket } from "@/models/RepairTicket";
import { Sale } from "@/models/Sale";

const SALE_SELECT =
  "invoiceNumber createdAt status totalCents subtotalCents discountTotalCents paidCents creditCents paymentStatus payments lineItems voidReason";

export async function loadCustomerDetail(id: string) {
  const customer = await Customer.findById(id).lean();
  if (!customer) return null;

  const phone = customer.phone?.trim();

  const [sales, ledger, repairs] = await Promise.all([
    Sale.find({ customerId: id })
      .sort({ createdAt: -1 })
      .limit(100)
      .select(SALE_SELECT)
      .lean(),
    CreditLedger.find({ customerId: id }).sort({ createdAt: -1 }).limit(200).lean(),
    phone
      ? RepairTicket.find({ customerPhone: phone })
          .sort({ createdAt: -1 })
          .limit(50)
          .select(
            "ticketId customerName watchBrand watchModel issueDescription status estimatedCostCents payment createdAt updatedAt",
          )
          .lean()
      : Promise.resolve([]),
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

  return {
    customer,
    sales,
    ledger,
    repairs,
    summary: {
      totalPurchasesCents,
      totalPaidOnSalesCents,
      paymentsReceivedCents,
      outstandingCents: customer.outstandingCents,
    },
  };
}