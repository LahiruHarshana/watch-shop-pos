import { GoodsReceipt } from "@/models/GoodsReceipt";

export type PurchasesReportLine = {
  receiptNumber: string;
  receiptId: string;
  supplierName: string;
  invoiceRef: string | null;
  productName: string;
  sku: string;
  quantity: number;
  totalCostCents: number;
  receivedOn: string;
};

export type PurchasesReport = {
  date: string;
  receiptCount: number;
  totalCostCents: number;
  lineCount: number;
  lines: PurchasesReportLine[];
};

export async function buildPurchasesReport(date: string): Promise<PurchasesReport> {
  const receipts = await GoodsReceipt.find({ receivedOn: date })
    .populate("supplierId", "name")
    .sort({ createdAt: -1 })
    .lean();

  const lines: PurchasesReportLine[] = [];
  let totalCostCents = 0;

  for (const receipt of receipts) {
    const supplierName =
      typeof receipt.supplierId === "object" && receipt.supplierId && "name" in receipt.supplierId
        ? String(receipt.supplierId.name)
        : "Supplier";
    for (const line of receipt.lineItems) {
      lines.push({
        receiptNumber: receipt.receiptNumber,
        receiptId: String(receipt._id),
        supplierName,
        invoiceRef: receipt.invoiceRef ?? null,
        productName: line.name,
        sku: line.sku,
        quantity: line.quantity,
        totalCostCents: line.totalCostCents,
        receivedOn: receipt.receivedOn,
      });
      totalCostCents += line.totalCostCents;
    }
  }

  return {
    date,
    receiptCount: receipts.length,
    totalCostCents,
    lineCount: lines.length,
    lines,
  };
}