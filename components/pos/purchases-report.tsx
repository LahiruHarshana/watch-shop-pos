"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Truck } from "lucide-react";
import { formatLkr } from "@/lib/money/format";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Report = {
  date: string;
  receiptCount: number;
  totalCostCents: number;
  lineCount: number;
  lines: {
    receiptNumber: string;
    supplierName: string;
    invoiceRef: string | null;
    productName: string;
    sku: string;
    quantity: number;
    totalCostCents: number;
  }[];
};

export function PurchasesReport({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const fromUrl = new URLSearchParams(window.location.search).get("date");
      if (fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)) setDate(fromUrl);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    fetch(`/api/reports/purchases?date=${date}`)
      .then((r) => r.json())
      .then((j) => {
        if (!ignore) setReport(j.data);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [date]);

  return (
    <div className="space-y-6">
      <header className="pos-surface flex flex-wrap items-end justify-between gap-4 px-5 py-5">
        <div>
          <p className="mb-1 text-xs font-medium text-primary">Inventory</p>
          <h1 className="text-4xl md:text-5xl">Purchases</h1>
          <p className="text-sm text-muted-foreground">
            Goods receipts for the selected Colombo date. This is what you paid suppliers — not counted again in net profit.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[200px] items-center gap-2 rounded-2xl border border-border/60 bg-white/90 px-3 py-2 shadow-sm">
            <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
            />
          </label>
          <Link
            href="/reports/daily"
            className="inline-flex h-10 items-center rounded-xl border bg-white px-3 text-sm font-medium"
          >
            Daily profit
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-muted/50" />
      ) : report ? (
        <>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border bg-card p-4 shadow-sm">
              <dt className="text-xs font-medium text-muted-foreground">Receipts</dt>
              <dd className="mt-1 text-2xl font-bold">{report.receiptCount}</dd>
            </div>
            <div className="rounded-2xl border bg-card p-4 shadow-sm">
              <dt className="text-xs font-medium text-muted-foreground">Lines</dt>
              <dd className="mt-1 text-2xl font-bold">{report.lineCount}</dd>
            </div>
            <div className="rounded-2xl border border-primary/20 bg-card p-4 shadow-sm">
              <dt className="text-xs font-medium text-muted-foreground">Total paid</dt>
              <dd className="mt-1 text-2xl font-bold text-primary">{formatLkr(report.totalCostCents)}</dd>
            </div>
          </dl>

          {report.lines.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">No goods receipts on this date.</p>
          ) : (
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {report.lines.map((line, i) => (
                    <tr key={`${line.receiptNumber}-${line.sku}-${i}`}>
                      <td className="px-4 py-3 font-mono text-xs">{line.receiptNumber}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1">
                          <Truck className="size-3.5 text-muted-foreground" aria-hidden />
                          {line.supplierName}
                        </span>
                        {line.invoiceRef ? (
                          <p className="text-[11px] text-muted-foreground">Ref {line.invoiceRef}</p>
                        ) : null}
                      </td>
                      <td className={cn("px-4 py-3")}>
                        {line.productName}
                        <p className="font-mono text-[11px] text-muted-foreground">{line.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{line.quantity}</td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatLkr(line.totalCostCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}