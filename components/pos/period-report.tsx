"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Package, ShoppingBag, TrendingUp, Truck, Wallet } from "lucide-react";
import { ExpenseBreakdown } from "@/components/pos/expense-breakdown";
import { formatLkr } from "@/lib/money/format";
import { formatMarkupPercent } from "@/lib/products/markup";
import type { PeriodReport } from "@/lib/reports/period-summary";
import {
  reportPeriodForPreset,
  type ReportPeriodPreset,
} from "@/lib/reports/period-presets";
import { formatSaleDateRangeLabel } from "@/lib/sales/date-filter";
import { businessTodayKey } from "@/lib/time/business-day";
import { cn } from "@/lib/utils";

const PRESETS: { id: ReportPeriodPreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
  { id: "custom", label: "Custom" },
];

function Comparison({ current, previous, label }: { current: number; previous: number; label?: string }) {
  if (previous === 0 && current === 0) return null;
  const delta = current - previous;
  const up = delta >= 0;
  const pct = previous !== 0 ? Math.round((delta / previous) * 100) : null;
  return (
    <p className={cn("text-xs", up ? "text-emerald-700" : "text-red-700")}>
      {up ? "+" : ""}
      {formatLkr(delta)}
      {pct != null ? ` (${up ? "+" : ""}${pct}% vs prior period)` : " vs prior period"}
      {label ? ` · ${label}` : ""}
    </p>
  );
}

export function PeriodReport() {
  const [preset, setPreset] = useState<ReportPeriodPreset>("today");
  const [from, setFrom] = useState(businessTodayKey());
  const [to, setTo] = useState(businessTodayKey());
  const [report, setReport] = useState<PeriodReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const rangeLabel = useMemo(() => {
    if (!from || !to) return "";
    return formatSaleDateRangeLabel(from, to);
  }, [from, to]);

  const load = useCallback(() => {
    if (!from || !to) return;
    setLoading(true);
    setError(null);
    fetch(`/api/reports/period?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.error) {
          setError(j.error.message ?? "Could not load report");
          setReport(null);
          return;
        }
        setReport(j.data);
      })
      .catch(() => {
        setError("Could not load report");
        setReport(null);
      })
      .finally(() => setLoading(false));
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  function applyPreset(next: ReportPeriodPreset) {
    setPreset(next);
    if (next === "custom") return;
    const range = reportPeriodForPreset(next);
    setFrom(range.from);
    setTo(range.to);
  }

  function onCustomDateChange(nextFrom: string, nextTo: string) {
    setPreset("custom");
    setFrom(nextFrom);
    setTo(nextTo);
  }

  const c = report?.current;
  const p = report?.previous;
  const payments = useMemo(() => {
    if (!c?.paymentBreakdown) return [];
    return Object.entries(c.paymentBreakdown).filter(([, v]) => v > 0);
  }, [c]);

  const exportQuery = from && to ? `from=${from}&to=${to}` : "";

  return (
    <div className="space-y-6">
      <header className="pos-surface flex flex-col gap-4 px-5 py-5">
        <div>
          <p className="mb-1 text-xs font-medium text-primary">Shop performance</p>
          <h1 className="text-4xl md:text-5xl">Reports</h1>
          <p className="text-sm text-muted-foreground">
            Sales, purchases, expenses, and profit for any Colombo date range. Stock value is on hand now.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => applyPreset(id)}
              className={
                preset === id
                  ? "rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background"
                  : "rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium hover:bg-muted/50"
              }
            >
              {label}
            </button>
          ))}
        </div>
        {(preset === "custom" || preset !== "today") && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              From
              <input
                type="date"
                value={from}
                onChange={(e) => onCustomDateChange(e.target.value, to)}
                className="min-h-10 rounded-xl border border-border bg-white px-3 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              To
              <input
                type="date"
                value={to}
                onChange={(e) => onCustomDateChange(from, e.target.value)}
                className="min-h-10 rounded-xl border border-border bg-white px-3 text-sm"
              />
            </label>
            {rangeLabel ? (
              <p className="pb-2 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{rangeLabel}</span>
                {report ? ` · ${report.dayCount} days` : ""}
              </p>
            ) : null}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <a
            className="inline-flex h-10 items-center rounded-xl border bg-white px-3 text-sm font-medium"
            href={`/api/reports/period/export.csv?${exportQuery}`}
          >
            CSV
          </a>
          <a
            className="inline-flex h-10 items-center rounded-xl border bg-white px-3 text-sm font-medium"
            href={`/api/reports/period/export.pdf?${exportQuery}`}
          >
            PDF
          </a>
        </div>
      </header>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted/50" />
          ))}
        </div>
      ) : null}

      {c && p && report && !loading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard title="Net profit" value={formatLkr(c.netProfitCents)} highlight>
              <Comparison current={c.netProfitCents} previous={p.netProfitCents} />
            </SummaryCard>
            <SummaryCard title="Gross profit" value={formatLkr(c.grossProfitCents)} icon={TrendingUp}>
              <Comparison current={c.grossProfitCents} previous={p.grossProfitCents} />
              {c.realizedMarkupBps != null ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Realized markup on cost:{" "}
                  <span className="font-medium text-foreground">{formatMarkupPercent(c.realizedMarkupBps)}%</span>
                </p>
              ) : null}
            </SummaryCard>
            <SummaryCard title="Revenue" value={formatLkr(c.revenueCents)} icon={ShoppingBag}>
              <Comparison current={c.revenueCents} previous={p.revenueCents} />
            </SummaryCard>
            <SummaryCard title="Expenses" value={formatLkr(c.expenseCents)} icon={Wallet}>
              <Comparison current={c.expenseCents} previous={p.expenseCents} />
            </SummaryCard>
          </div>

          {c.linesMissingCost > 0 ? (
            <p className="text-sm text-amber-800">
              {c.linesMissingCost} sale line(s) ({formatLkr(c.retailMissingCostCents)} retail) had no unit cost and
              are excluded from gross profit.
            </p>
          ) : null}

          <section className="grid gap-4 lg:grid-cols-2">
            <BreakdownCard title="Sales" icon={ShoppingBag}>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <Stat label="Retail" value={formatLkr(c.retailCents)} />
                <Stat label="Repairs" value={formatLkr(c.repairCents)} />
                <Stat label="Discounts" value={formatLkr(c.discountCents)} />
                <Stat label="COGS" value={formatLkr(c.cogsCents)} />
                <Stat label="Credit issued" value={formatLkr(c.creditIssuedCents)} />
                <Stat label="Credit payments" value={formatLkr(c.creditPaymentsCents)} />
                <Stat label="Receivables (now)" value={formatLkr(c.receivablesCents)} />
                <Stat
                  label="Realized markup"
                  value={c.realizedMarkupBps != null ? `${formatMarkupPercent(c.realizedMarkupBps)}%` : "—"}
                />
                <Stat label="Completed sales" value={String(c.saleCount)} />
                <Stat label="Paid repairs" value={String(c.repairCount)} />
                <Stat label="Voids" value={`${c.voidCount} (${formatLkr(c.voidCents)})`} />
                {c.drawerVarianceCents != null ? (
                  <Stat label="Drawer variance" value={formatLkr(c.drawerVarianceCents)} />
                ) : null}
              </dl>
              {payments.length > 0 ? (
                <ul className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
                  {payments.map(([method, cents]) => (
                    <li key={method} className="flex justify-between">
                      <span className="capitalize text-muted-foreground">
                        {method === "bank_transfer" ? "Bank transfer" : method}
                      </span>
                      <span className="font-medium">{formatLkr(cents)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </BreakdownCard>

            <BreakdownCard title="Purchases" icon={Truck}>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <Stat label="Goods receipts" value={String(c.purchaseReceiptCount)} />
                <Stat label="Lines received" value={String(c.purchaseLineCount)} />
                <Stat label="Total paid" value={formatLkr(c.purchaseTotalCents)} className="sm:col-span-2" />
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">
                Inventory spend in this period. Not subtracted from net profit again.
              </p>
              {c.purchaseBySupplier.length > 0 ? (
                <ul className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
                  {c.purchaseBySupplier.map((row) => (
                    <li key={row.name} className="flex justify-between gap-2">
                      <span>{row.name}</span>
                      <span className="font-medium tabular-nums">{formatLkr(row.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </BreakdownCard>
          </section>

          {c.expenseCategories.length > 0 ? (
            <section className="pos-surface p-5">
              <h2 className="mb-4 font-semibold">Expenses by category</h2>
              <ExpenseBreakdown
                totalCents={c.expenseCents}
                categories={c.expenseCategories.map((cat) => ({
                  name: cat.name,
                  amountCents: cat.amountCents,
                }))}
              />
            </section>
          ) : null}

          <section className="grid gap-4 lg:grid-cols-2">
            <ProductTable title="Top products by revenue" rows={c.topByRevenue} kind="revenue" />
            <ProductTable title="Top products by gross profit" rows={c.topByGrossProfit} kind="profit" />
          </section>

          <section className="pos-surface p-5">
            <div className="mb-4 flex items-center gap-2">
              <Package className="size-4 text-muted-foreground" aria-hidden />
              <div>
                <h2 className="font-semibold">Stock on hand now</h2>
                <p className="text-xs text-muted-foreground">Not limited to the selected date range.</p>
              </div>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Tracked SKUs" value={String(report.stock.productCount)} />
              <Stat label="Units" value={String(report.stock.unitCount)} />
              <Stat label="Value at average cost" value={formatLkr(report.stock.costValueCents)} />
              <Stat label="Value at retail price" value={formatLkr(report.stock.retailValueCents)} />
            </dl>
            {report.stock.missingCostProducts.length > 0 ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm">
                <p className="font-medium text-amber-900">Products with quantity but no unit cost</p>
                <ul className="mt-2 space-y-1 text-amber-900/90">
                  {report.stock.missingCostProducts.map((row) => (
                    <li key={row.sku}>
                      {row.name} <span className="font-mono text-xs">({row.sku})</span> — {row.quantity} units
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  children,
  icon: Icon,
  highlight,
}: {
  title: string;
  value: string;
  children?: React.ReactNode;
  icon?: typeof TrendingUp;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-5 shadow-sm",
        highlight ? "border-primary/25 bg-primary/5" : "border-border/80 bg-card",
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{title}</p>
        {Icon ? <Icon className="size-4 text-muted-foreground" aria-hidden /> : null}
      </div>
      <p className="text-2xl font-bold tracking-tight">{value}</p>
      {children}
    </div>
  );
}

function BreakdownCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof ShoppingBag;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Icon className="size-4 text-primary" aria-hidden />
        <h2 className="font-semibold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function ProductTable({
  title,
  rows,
  kind,
}: {
  title: string;
  rows: {
    name: string;
    sku: string;
    quantity: number;
    revenueCents?: number;
    grossProfitCents?: number;
    realizedMarkupBps?: number | null;
  }[];
  kind: "revenue" | "profit";
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
      <div className="border-b border-border/60 px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      {rows.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">No sales in this period.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2">Product</th>
              <th className="px-4 py-2 text-right">Qty</th>
              <th className="px-4 py-2 text-right">{kind === "revenue" ? "Revenue" : "Gross"}</th>
              {kind === "profit" ? <th className="px-4 py-2 text-right">Markup %</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((row) => (
              <tr key={row.sku}>
                <td className="px-4 py-2">
                  <p className="font-medium">{row.name}</p>
                  <p className="font-mono text-[10px] text-muted-foreground">{row.sku}</p>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{row.quantity}</td>
                <td className="px-4 py-2 text-right font-medium tabular-nums">
                  {formatLkr(kind === "revenue" ? row.revenueCents ?? 0 : row.grossProfitCents ?? 0)}
                </td>
                {kind === "profit" ? (
                  <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                    {row.realizedMarkupBps != null ? `${formatMarkupPercent(row.realizedMarkupBps)}%` : "—"}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}