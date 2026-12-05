import type { PeriodReport } from "@/lib/reports/period-summary";
import { formatLkr } from "@/lib/money/format";
import { formatMarkupPercent } from "@/lib/products/markup";
import { formatSaleDateRangeLabel } from "@/lib/sales/date-filter";

function formatRealizedMarkup(bps: number | null): string {
  if (bps == null) return "—";
  return `${formatMarkupPercent(bps)}%`;
}

export function periodReportTitle(report: PeriodReport): string {
  return formatSaleDateRangeLabel(report.from, report.to);
}

export function periodReportCsvRows(report: PeriodReport): string[][] {
  const c = report.current;
  const p = report.previous;
  const rows: string[][] = [
    ["Period", periodReportTitle(report)],
    ["Timezone", report.timezone],
    ["Days in period", String(report.dayCount)],
    [],
    ["Metric", "This period", "Previous period"],
    ["Retail revenue", formatLkr(c.retailCents), formatLkr(p.retailCents)],
    ["Repair revenue", formatLkr(c.repairCents), formatLkr(p.repairCents)],
    ["Total revenue", formatLkr(c.revenueCents), formatLkr(p.revenueCents)],
    ["Discounts", formatLkr(c.discountCents), formatLkr(p.discountCents)],
    ["Cost of goods sold", formatLkr(c.cogsCents), formatLkr(p.cogsCents)],
    ["Gross profit", formatLkr(c.grossProfitCents), formatLkr(p.grossProfitCents)],
    [
      "Realized markup on cost",
      formatRealizedMarkup(c.realizedMarkupBps),
      formatRealizedMarkup(p.realizedMarkupBps),
    ],
    ["Expenses", formatLkr(c.expenseCents), formatLkr(p.expenseCents)],
    ["Net profit", formatLkr(c.netProfitCents), formatLkr(p.netProfitCents)],
    ["Completed sales", String(c.saleCount), String(p.saleCount)],
    ["Paid repairs", String(c.repairCount), String(p.repairCount)],
    ["Voids", String(c.voidCount), String(p.voidCount)],
    ["Credit issued (period)", formatLkr(c.creditIssuedCents), formatLkr(p.creditIssuedCents)],
    ["Credit payments collected", formatLkr(c.creditPaymentsCents), formatLkr(p.creditPaymentsCents)],
    ["Receivables (now)", formatLkr(c.receivablesCents), formatLkr(p.receivablesCents)],
    ["Purchase receipts", String(c.purchaseReceiptCount), String(p.purchaseReceiptCount)],
    ["Stock purchases (paid)", formatLkr(c.purchaseTotalCents), formatLkr(p.purchaseTotalCents)],
    ["Retail excluded (no unit cost)", formatLkr(c.retailMissingCostCents), formatLkr(p.retailMissingCostCents)],
    ["Cash", formatLkr(c.paymentBreakdown.cash ?? 0), formatLkr(p.paymentBreakdown.cash ?? 0)],
    ["Card", formatLkr(c.paymentBreakdown.card ?? 0), formatLkr(p.paymentBreakdown.card ?? 0)],
    ["Bank transfer", formatLkr(c.paymentBreakdown.bank_transfer ?? 0), formatLkr(p.paymentBreakdown.bank_transfer ?? 0)],
    [],
    ["Stock on hand (now)", ""],
    ["Products tracked", String(report.stock.productCount)],
    ["Units on hand", String(report.stock.unitCount)],
    ["Value at cost", formatLkr(report.stock.costValueCents)],
    ["Value at retail price", formatLkr(report.stock.retailValueCents)],
  ];

  if (c.expenseCategories.length) {
    rows.push([], ["Expenses by category", "Amount"]);
    for (const cat of c.expenseCategories) {
      rows.push([cat.name, formatLkr(cat.amountCents)]);
    }
  }
  if (c.purchaseBySupplier.length) {
    rows.push([], ["Purchases by supplier", "Amount"]);
    for (const row of c.purchaseBySupplier) {
      rows.push([row.name, formatLkr(row.amountCents)]);
    }
  }
  if (c.topByRevenue.length) {
    rows.push([], ["Top products by revenue", "SKU", "Qty", "Revenue"]);
    for (const row of c.topByRevenue) {
      rows.push([row.name, row.sku, String(row.quantity), formatLkr(row.revenueCents)]);
    }
  }
  if (c.topByGrossProfit.length) {
    rows.push([], ["Top products by gross profit", "SKU", "Qty", "Gross profit", "Realized markup %"]);
    for (const row of c.topByGrossProfit) {
      rows.push([
        row.name,
        row.sku,
        String(row.quantity),
        formatLkr(row.grossProfitCents),
        formatRealizedMarkup(row.realizedMarkupBps),
      ]);
    }
  }
  return rows;
}

export function periodReportPdfLines(report: PeriodReport): [string, string][] {
  const c = report.current;
  const p = report.previous;
  return [
    ["Retail", `${formatLkr(c.retailCents)} (prev ${formatLkr(p.retailCents)})`],
    ["Repairs", `${formatLkr(c.repairCents)} (prev ${formatLkr(p.repairCents)})`],
    ["COGS", formatLkr(c.cogsCents)],
    ["Gross profit", formatLkr(c.grossProfitCents)],
    ["Realized markup on cost", formatRealizedMarkup(c.realizedMarkupBps)],
    ["Expenses", formatLkr(c.expenseCents)],
    ["Net profit", formatLkr(c.netProfitCents)],
    ["Stock purchases", formatLkr(c.purchaseTotalCents)],
    ["Sales count", String(c.saleCount)],
    ["Voids", `${c.voidCount} (${formatLkr(c.voidCents)})`],
    ["Stock at cost (now)", formatLkr(report.stock.costValueCents)],
    ["Stock at retail (now)", formatLkr(report.stock.retailValueCents)],
    ["Customer receivables (now)", formatLkr(c.receivablesCents)],
    ...c.expenseCategories.slice(0, 8).map(
      (cat) => [`Expense: ${cat.name}`, formatLkr(cat.amountCents)] as [string, string],
    ),
  ];
}