import { summarizeExpenses } from "@/lib/expenses/summary";
import { realizedMarkupBps } from "@/lib/products/markup";
import {
  assertValidPeriod,
  countBusinessDaysInclusive,
  previousPeriodBounds,
} from "@/lib/reports/period-presets";
import { sumSalesCogs } from "@/lib/sales/cogs";
import { CreditLedger } from "@/models/CreditLedger";
import { Customer } from "@/models/Customer";
import { Expense } from "@/models/Expense";
import { ExpenseCategory } from "@/models/ExpenseCategory";
import { GoodsReceipt } from "@/models/GoodsReceipt";
import { Product } from "@/models/Product";
import { RepairTicket } from "@/models/RepairTicket";
import { Sale } from "@/models/Sale";
import { Shift } from "@/models/Shift";

export type PeriodMetrics = {
  retailCents: number;
  repairCents: number;
  revenueCents: number;
  discountCents: number;
  cogsCents: number;
  grossProfitCents: number;
  realizedMarkupBps: number | null;
  expenseCents: number;
  expenseCount: number;
  netProfitCents: number;
  retailMissingCostCents: number;
  linesMissingCost: number;
  saleCount: number;
  repairCount: number;
  voidCount: number;
  voidCents: number;
  purchaseReceiptCount: number;
  purchaseTotalCents: number;
  purchaseLineCount: number;
  drawerVarianceCents: number | null;
  creditIssuedCents: number;
  creditPaymentsCents: number;
  receivablesCents: number;
  customersWithBalance: number;
  paymentBreakdown: Record<string, number>;
  expenseCategories: { name: string; amountCents: number; count: number }[];
  purchaseBySupplier: { name: string; amountCents: number; receiptCount: number }[];
  topByRevenue: { name: string; sku: string; revenueCents: number; quantity: number }[];
  topByGrossProfit: {
    name: string;
    sku: string;
    grossProfitCents: number;
    quantity: number;
    realizedMarkupBps: number | null;
  }[];
};

export type StockValuation = {
  productCount: number;
  unitCount: number;
  costValueCents: number;
  retailValueCents: number;
  missingCostProducts: { name: string; sku: string; quantity: number }[];
};

export type PeriodReport = {
  from: string;
  to: string;
  timezone: "Asia/Colombo";
  dayCount: number;
  current: PeriodMetrics;
  previous: PeriodMetrics;
  stock: StockValuation;
};

type LineAgg = {
  name: string;
  sku: string;
  revenueCents: number;
  grossProfitCents: number;
  cogsCents: number;
  quantity: number;
};

function rollupLines(sales: { lineItems: { name: string; sku: string; quantity: number; lineTotalCents: number; unitCostCents?: number | null; costUnknown?: boolean | null }[] }[]) {
  const map = new Map<string, LineAgg>();
  for (const sale of sales) {
    for (const line of sale.lineItems) {
      const existing = map.get(line.sku) ?? {
        name: line.name,
        sku: line.sku,
        revenueCents: 0,
        grossProfitCents: 0,
        cogsCents: 0,
        quantity: 0,
      };
      existing.revenueCents += line.lineTotalCents;
      existing.quantity += line.quantity;
      if (line.costUnknown !== true && line.unitCostCents != null) {
        const lineCogs = line.quantity * line.unitCostCents;
        existing.cogsCents += lineCogs;
        existing.grossProfitCents += line.lineTotalCents - lineCogs;
      }
      map.set(line.sku, existing);
    }
  }
  const rows = [...map.values()];
  const topByRevenue = [...rows]
    .sort((a, b) => b.revenueCents - a.revenueCents)
    .slice(0, 10)
    .map((r) => ({
      name: r.name,
      sku: r.sku,
      revenueCents: r.revenueCents,
      quantity: r.quantity,
    }));
  const topByGrossProfit = [...rows]
    .filter((r) => r.grossProfitCents > 0)
    .sort((a, b) => b.grossProfitCents - a.grossProfitCents)
    .slice(0, 10)
    .map((r) => ({
      name: r.name,
      sku: r.sku,
      grossProfitCents: r.grossProfitCents,
      quantity: r.quantity,
      realizedMarkupBps: realizedMarkupBps(r.grossProfitCents, r.cogsCents),
    }));
  return { topByRevenue, topByGrossProfit };
}

export async function loadStockValuation(): Promise<StockValuation> {
  const products = await Product.find({
    isActive: true,
    trackInventory: true,
    quantity: { $gt: 0 },
  })
    .select("name sku quantity costCents priceCents")
    .lean();

  let costValueCents = 0;
  let retailValueCents = 0;
  let unitCount = 0;
  const missingCostProducts: StockValuation["missingCostProducts"] = [];

  for (const product of products) {
    unitCount += product.quantity;
    retailValueCents += product.quantity * product.priceCents;
    if (product.costCents == null) {
      missingCostProducts.push({
        name: product.name,
        sku: product.sku,
        quantity: product.quantity,
      });
      continue;
    }
    costValueCents += product.quantity * product.costCents;
  }

  missingCostProducts.sort((a, b) => b.quantity - a.quantity);

  return {
    productCount: products.length,
    unitCount,
    costValueCents,
    retailValueCents,
    missingCostProducts: missingCostProducts.slice(0, 12),
  };
}

export async function buildPeriodMetrics(from: string, to: string): Promise<PeriodMetrics> {
  const { start, end } = assertValidPeriod(from, to);
  const createdWindow = { $gte: start, $lte: end };

  const [sales, voids, repairs, shifts, expenseRows, receipts, ledgerRows, customerTotals] =
    await Promise.all([
    Sale.find({ status: "completed", createdAt: createdWindow }).lean(),
    Sale.find({ status: "voided", voidedAt: createdWindow }).select("totalCents").lean(),
    RepairTicket.find({ status: "delivered", "payment.paidAt": createdWindow }).lean(),
    Shift.find({ status: "closed", closedAt: createdWindow }).select("varianceCents").lean(),
    Expense.find({ spentOn: { $gte: from, $lte: to } })
      .select("amountCents categoryId spentOn")
      .lean(),
    GoodsReceipt.find({ receivedOn: { $gte: from, $lte: to } })
      .populate("supplierId", "name")
      .lean(),
    CreditLedger.find({ createdAt: createdWindow }).select("type amountCents").lean(),
    Customer.aggregate([
      {
        $group: {
          _id: null,
          receivablesCents: { $sum: "$outstandingCents" },
          customersWithBalance: {
            $sum: { $cond: [{ $gt: ["$outstandingCents", 0] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const categoryIds = [...new Set(expenseRows.map((row) => String(row.categoryId)))];
  const categories = categoryIds.length
    ? await ExpenseCategory.find({ _id: { $in: categoryIds } }).select("name").lean()
    : [];
  const categoryNames = new Map(categories.map((c) => [String(c._id), c.name]));

  const expenseSummary = summarizeExpenses(
    from,
    expenseRows.map((row) => ({
      amountCents: row.amountCents,
      categoryId: String(row.categoryId),
      categoryName: categoryNames.get(String(row.categoryId)) ?? "Uncategorized",
    })),
  );

  let retailCents = 0;
  let discountCents = 0;
  const paymentBreakdown: Record<string, number> = { cash: 0, card: 0, bank_transfer: 0 };
  for (const sale of sales) {
    retailCents += sale.totalCents;
    discountCents += sale.discountTotalCents ?? 0;
    for (const payment of sale.payments) {
      paymentBreakdown[payment.method] = (paymentBreakdown[payment.method] ?? 0) + payment.amountCents;
    }
  }

  let repairCents = 0;
  for (const ticket of repairs) {
    if (!ticket.payment?.amountCents) continue;
    repairCents += ticket.payment.amountCents;
    const method = ticket.payment.method ?? "cash";
    paymentBreakdown[method] = (paymentBreakdown[method] ?? 0) + ticket.payment.amountCents;
  }

  const cogs = sumSalesCogs(sales);
  const grossProfitCents = retailCents - cogs.cogsCents;
  const netProfitCents = grossProfitCents + repairCents - expenseSummary.totalCents;

  const supplierTotals = new Map<string, { name: string; amountCents: number; receiptCount: number }>();
  let purchaseTotalCents = 0;
  let purchaseLineCount = 0;
  for (const receipt of receipts) {
    const supplierName =
      typeof receipt.supplierId === "object" && receipt.supplierId && "name" in receipt.supplierId
        ? String(receipt.supplierId.name)
        : "Supplier";
    purchaseTotalCents += receipt.totalCostCents;
    purchaseLineCount += receipt.lineItems.length;
    const key = supplierName;
    const row = supplierTotals.get(key) ?? { name: supplierName, amountCents: 0, receiptCount: 0 };
    row.amountCents += receipt.totalCostCents;
    row.receiptCount += 1;
    supplierTotals.set(key, row);
  }

  let creditIssuedCents = 0;
  let creditPaymentsCents = 0;
  for (const row of ledgerRows) {
    if (row.type === "charge") creditIssuedCents += row.amountCents;
    if (row.type === "void") creditIssuedCents -= row.amountCents;
    if (row.type === "payment") creditPaymentsCents += row.amountCents;
  }

  const { topByRevenue, topByGrossProfit } = rollupLines(sales);

  const drawerVarianceCents = shifts.length
    ? shifts.reduce((sum, shift) => sum + (shift.varianceCents ?? 0), 0)
    : null;

  return {
    retailCents,
    repairCents,
    revenueCents: retailCents + repairCents,
    discountCents,
    cogsCents: cogs.cogsCents,
    grossProfitCents,
    realizedMarkupBps: realizedMarkupBps(grossProfitCents, cogs.cogsCents),
    expenseCents: expenseSummary.totalCents,
    expenseCount: expenseSummary.count,
    netProfitCents,
    retailMissingCostCents: cogs.retailMissingCostCents,
    linesMissingCost: cogs.linesMissingCost,
    saleCount: sales.length,
    repairCount: repairs.filter((t) => t.payment?.amountCents).length,
    voidCount: voids.length,
    voidCents: voids.reduce((sum, s) => sum + s.totalCents, 0),
    purchaseReceiptCount: receipts.length,
    purchaseTotalCents,
    purchaseLineCount,
    drawerVarianceCents,
    creditIssuedCents,
    creditPaymentsCents,
    receivablesCents: customerTotals[0]?.receivablesCents ?? 0,
    customersWithBalance: customerTotals[0]?.customersWithBalance ?? 0,
    paymentBreakdown,
    expenseCategories: expenseSummary.categories.map((c) => ({
      name: c.name,
      amountCents: c.amountCents,
      count: c.count,
    })),
    purchaseBySupplier: [...supplierTotals.values()].sort((a, b) => b.amountCents - a.amountCents),
    topByRevenue,
    topByGrossProfit,
  };
}

export async function buildPeriodReport(from: string, to: string): Promise<PeriodReport> {
  assertValidPeriod(from, to);
  const prev = previousPeriodBounds(from, to);

  const [current, previous, stock] = await Promise.all([
    buildPeriodMetrics(from, to),
    buildPeriodMetrics(prev.from, prev.to),
    loadStockValuation(),
  ]);

  return {
    from,
    to,
    timezone: "Asia/Colombo",
    dayCount: countBusinessDaysInclusive(from, to),
    current,
    previous,
    stock,
  };
}