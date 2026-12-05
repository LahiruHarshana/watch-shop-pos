"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DataPagination } from "@/components/ui/data-pagination";
import type { PaginationMeta } from "@/lib/api/pagination";
import { formatLkr } from "@/lib/money/format";
import {
  formatSaleDateRangeLabel,
  saleDateRangeForPreset,
  type SaleDatePreset,
} from "@/lib/sales/date-filter";

type Sale = {
  _id: string;
  invoiceNumber: string;
  createdAt: string;
  status: "completed" | "voided";
  totalCents: number;
  payments: { method: string; amountCents: number }[];
  soldBy?: { name?: string } | null;
};

const DATE_PRESETS: { id: SaleDatePreset; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom" },
];

function inferDatePreset(from: string, to: string): SaleDatePreset {
  if (!from && !to) return "all";
  const quick: SaleDatePreset[] = ["today", "yesterday", "7d", "30d", "month"];
  for (const id of quick) {
    const r = saleDateRangeForPreset(id);
    if (r && r.from === from && r.to === to) return id;
  }
  return "custom";
}

function normalizeRange(from: string, to: string): { from: string; to: string } {
  if (!from || !to) return { from, to };
  if (from <= to) return { from, to };
  return { from: to, to: from };
}

export function SalesHistory() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [q, setQ] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [datePreset, setDatePreset] = useState<SaleDatePreset>("all");
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const dateRangeLabel = useMemo(() => {
    if (!dateFrom || !dateTo) return null;
    return formatSaleDateRangeLabel(dateFrom, dateTo);
  }, [dateFrom, dateTo]);

  const hasDateFilter = Boolean(dateFrom && dateTo);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (hasDateFilter) {
      params.set("dateFrom", dateFrom);
      params.set("dateTo", dateTo);
    }
    if (method) params.set("method", method);
    if (status) params.set("status", status);
    params.set("page", String(page));
    const timer = setTimeout(() => {
      fetch(`/api/sales?${params}`)
        .then((r) => r.json())
        .then((json) => {
          setSales(json.data ?? []);
          setPagination(json.pagination ?? null);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [q, dateFrom, dateTo, hasDateFilter, method, status, page]);

  function applyPreset(preset: SaleDatePreset) {
    setPage(1);
    setDatePreset(preset);
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    if (preset === "custom") {
      if (!dateFrom || !dateTo) {
        const today = saleDateRangeForPreset("today");
        if (today) {
          setDateFrom(today.from);
          setDateTo(today.to);
        }
      }
      return;
    }
    const range = saleDateRangeForPreset(preset);
    if (range) {
      setDateFrom(range.from);
      setDateTo(range.to);
    }
  }

  function onDateFieldChange(nextFrom: string, nextTo: string) {
    setPage(1);
    const { from, to } = normalizeRange(nextFrom, nextTo);
    setDateFrom(from);
    setDateTo(to);
    setDatePreset(inferDatePreset(from, to));
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Ledger</p>
          <h1 className="text-4xl md:text-5xl">Sales</h1>
          <p className="text-sm text-muted-foreground">Find an invoice to reprint, download, or void.</p>
        </div>
      </header>
      <div className="pos-surface space-y-3 p-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Invoice, SKU, item, or cashier"
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm sm:col-span-1"
          />
          <select
            value={method}
            onChange={(e) => {
              setPage(1);
              setMethod(e.target.value);
            }}
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
          >
            <option value="">All payments</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank transfer</option>
          </select>
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
          >
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="voided">Voided</option>
          </select>
        </div>
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">When</p>
          <div className="flex flex-wrap gap-1.5">
            {DATE_PRESETS.map(({ id, label }) => {
              const active = datePreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyPreset(id)}
                  className={
                    active
                      ? "rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background"
                      : "rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted"
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
          {hasDateFilter && (
            <div className="flex flex-wrap items-end gap-3 pt-1">
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                From
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => onDateFieldChange(e.target.value, dateTo)}
                  className="min-h-10 rounded-xl border border-border bg-white px-3 text-sm text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                To
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => onDateFieldChange(dateFrom, e.target.value)}
                  className="min-h-10 rounded-xl border border-border bg-white px-3 text-sm text-foreground"
                />
              </label>
              {dateRangeLabel && (
                <p className="pb-2 text-sm text-muted-foreground">
                  Showing sales <span className="font-medium text-foreground">{dateRangeLabel}</span>
                </p>
              )}
              <button
                type="button"
                onClick={() => applyPreset("all")}
                className="mb-0.5 text-xs font-medium text-brand hover:underline"
              >
                Clear dates
              </button>
            </div>
          )}
        </div>
      </div>
      {pagination && (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{pagination.total}</span>{" "}
          {pagination.total === 1 ? "sale" : "sales"}
          {dateRangeLabel ? ` · ${dateRangeLabel}` : ""}
          {q || method || status ? " (filtered)" : ""}
        </p>
      )}
      <div className="pos-surface overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Invoice</th>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Cashier</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => (
              <tr key={sale._id} className="border-t border-border transition-colors hover:bg-surface-muted">
                <td className="px-4 py-3 font-medium">
                  <Link href={`/sales/${sale._id}`} className="text-brand hover:underline">
                    {sale.invoiceNumber}
                  </Link>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{new Date(sale.createdAt).toLocaleString("en-LK")}</td>
                <td className="px-4 py-3">{sale.soldBy?.name ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs capitalize">
                    {sale.payments[0]?.method.replace("_", " ") ?? "—"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={sale.status === "voided" ? "status-pill bg-red-50 text-danger" : "status-pill status-pill-ready"}>
                    {sale.status}
                  </span>
                </td>
                <td className="metric px-4 py-3 text-right font-semibold">{formatLkr(sale.totalCents)}</td>
              </tr>
            ))}
            {sales.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  No sales match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <DataPagination pagination={pagination} onPageChange={setPage} />
    </div>
  );
}