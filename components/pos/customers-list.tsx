"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { formatLkr } from "@/lib/money/format";
import { Input } from "@/components/ui/input";
import { DataPagination } from "@/components/ui/data-pagination";
import type { PaginationMeta } from "@/lib/api/pagination";

type CustomerRow = {
  _id: string;
  customerNumber: string;
  name: string;
  phone?: string;
  outstandingCents: number;
  updatedAt?: string;
};

export function CustomersList() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [owingOnly, setOwingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [summary, setSummary] = useState({
    totalOutstandingCents: 0,
    customersWithBalance: 0,
    creditPaymentsCents: 0,
    creditChargesCents: 0,
  });

  useEffect(() => {
    fetch("/api/customers/summary")
      .then((r) => r.json())
      .then((j) => setSummary(j.data ?? summary));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (q.trim()) params.set("q", q.trim());
    if (owingOnly) params.set("owing", "true");
    const t = setTimeout(() => {
      fetch(`/api/customers?${params}`)
        .then((r) => r.json())
        .then((j) => {
          setRows(j.data ?? []);
          setPagination(j.pagination ?? null);
        });
    }, 200);
    return () => clearTimeout(t);
  }, [q, page, owingOnly]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-4xl md:text-5xl">Customers & credit</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Outstanding balances are amounts customers owe the shop — not prepaid wallet money.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Amount due (all customers)" value={formatLkr(summary.totalOutstandingCents)} />
        <StatCard label="Customers owing" value={String(summary.customersWithBalance)} />
        <StatCard label="Credit issued (recent)" value={formatLkr(summary.creditChargesCents)} />
        <StatCard label="Payments collected (recent)" value={formatLkr(summary.creditPaymentsCents)} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          className="max-w-md min-h-11 rounded-xl"
          placeholder="Search name, phone, or ID…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={owingOnly} onChange={(e) => setOwingOnly(e.target.checked)} />
          Only customers with balance
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3 text-right">Amount due</th>
              <th className="px-4 py-3 text-right">
                <span className="sr-only">View</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((row) => (
              <tr
                key={row._id}
                className="cursor-pointer hover:bg-muted/20"
                onClick={() => router.push(`/customers/${row._id}`)}
              >
                <td className="px-4 py-3">
                  <span className="font-medium text-foreground">{row.name}</span>
                  <p className="font-mono text-[10px] text-muted-foreground">{row.customerNumber}</p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{row.phone ?? "—"}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">
                  {formatLkr(row.outstandingCents)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/customers/${row._id}`}
                    className="inline-flex items-center gap-0.5 text-sm font-medium text-primary"
                    onClick={(e) => e.stopPropagation()}
                  >
                    View
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 0 ? (
          <p className="border-t border-border/60 px-4 py-2 text-xs text-muted-foreground">
            Click a row to open the full record — purchases, payments, credit history, and repairs.
          </p>
        ) : null}
        {rows.length === 0 ? <p className="p-8 text-center text-muted-foreground">No customers found.</p> : null}
        {pagination && pagination.total > pagination.limit ? (
          <div className="border-t border-border/60 p-3">
            <DataPagination pagination={pagination} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}