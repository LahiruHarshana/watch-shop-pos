"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { formatLkr, parseLkrInput } from "@/lib/money/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Customer = {
  _id: string;
  customerNumber: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  outstandingCents: number;
  createdAt?: string;
};

type SaleLine = { name: string; sku: string; quantity: number; lineTotalCents: number };
type SalePayment = { method: string; amountCents: number };
type SaleRow = {
  _id: string;
  invoiceNumber: string;
  createdAt: string;
  status?: string;
  totalCents: number;
  paidCents?: number;
  creditCents?: number;
  paymentStatus?: string;
  payments?: SalePayment[];
  lineItems?: SaleLine[];
};

type LedgerRow = {
  _id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  createdAt: string;
  paymentMethod?: string;
  note?: string;
};

const statusLabel: Record<string, string> = {
  paid: "Paid",
  partial: "Partially paid",
  credit: "On credit",
};

export function CustomerDetailClient({
  customerId,
  initial,
}: {
  customerId: string;
  initial: {
    customer: Customer;
    sales: SaleRow[];
    ledger: LedgerRow[];
    summary: {
      totalPurchasesCents: number;
      paymentsReceivedCents: number;
      outstandingCents: number;
    };
  };
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "card" | "bank_transfer">("cash");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);
  const [tab, setTab] = useState<"purchases" | "payments" | "credit">("purchases");

  async function reload() {
    const res = await fetch(`/api/customers/${customerId}`);
    const json = await res.json();
    if (res.ok) setData(json.data);
  }

  async function receivePayment(e: React.FormEvent) {
    e.preventDefault();
    const amountCents = parseLkrInput(amount);
    if (amountCents < 1) {
      toast.error("Enter a payment amount greater than zero.");
      return;
    }
    setPaying(true);
    const res = await fetch(`/api/customers/${customerId}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountCents,
        method,
        note: note.trim() || undefined,
        clientRequestId: crypto.randomUUID(),
      }),
    });
    const json = await res.json();
    setPaying(false);
    if (!res.ok) {
      toast.error(json.error?.message ?? "Payment failed");
      return;
    }
    setAmount("");
    setNote("");
    toast.success(`Payment recorded — ${json.data.receiptNumber}`);
    await reload();
    router.refresh();
  }

  const { customer, sales, ledger, summary } = data;
  const completed = sales.filter((sale) => sale.status !== "voided");
  const paidAtTill = completed.reduce(
    (sum, sale) => sum + (sale.paidCents ?? sale.totalCents - (sale.creditCents ?? 0)),
    0,
  );

  const activity = useMemo(() => {
    const rows = [
      ...sales.map((sale) => ({
        id: sale._id,
        at: sale.createdAt,
        title: sale.status === "voided" ? `Voided ${sale.invoiceNumber}` : `Sale ${sale.invoiceNumber}`,
        detail: `${statusLabel[sale.paymentStatus ?? "paid"] ?? "Paid"} · ${formatLkr(sale.totalCents)}`,
      })),
      ...ledger
        .filter((row) => row.type === "payment")
        .map((row) => ({
          id: row._id,
          at: row.createdAt,
          title: row.description,
          detail: `${row.paymentMethod ?? "payment"} · ${formatLkr(row.amountCents)}`,
        })),
    ];
    return rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [ledger, sales]);

  return (
    <div className="space-y-6">
      <Link href="/customers" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        Customers
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-muted-foreground">{customer.customerNumber}</p>
          <h1 className="text-3xl font-bold">{customer.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {customer.phone ?? "No phone"}
            {customer.email ? ` · ${customer.email}` : ""}
          </p>
          {customer.address ? <p className="text-sm">{customer.address}</p> : null}
          {customer.notes ? <p className="mt-2 max-w-xl text-sm text-muted-foreground">{customer.notes}</p> : null}
          {customer.createdAt ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Customer since {new Date(customer.createdAt).toLocaleDateString()}
            </p>
          ) : null}
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-right">
          <p className="text-xs text-amber-900">Outstanding credit</p>
          <p className="text-2xl font-bold text-amber-950">{formatLkr(summary.outstandingCents)}</p>
        </div>
      </header>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Purchases" value={String(completed.length)} />
        <Stat label="Total purchased" value={formatLkr(summary.totalPurchasesCents)} />
        <Stat label="Paid at checkout" value={formatLkr(paidAtTill)} />
        <Stat label="Credit payments" value={formatLkr(summary.paymentsReceivedCents)} />
      </dl>

      {summary.outstandingCents > 0 ? (
        <form onSubmit={receivePayment} className="pos-surface grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Receive credit payment</h2>
          <Input className="min-h-11 rounded-xl" inputMode="decimal" placeholder="Amount (LKR)" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <select className="min-h-11 rounded-xl border border-border px-3 text-sm" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank transfer</option>
          </select>
          <Input className="min-h-11 rounded-xl" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit" className="min-h-11 rounded-xl" disabled={paying}>
            {paying ? "Saving…" : "Record payment"}
          </Button>
        </form>
      ) : null}

      <div className="flex gap-2">
        {(
          [
            ["purchases", "Purchases"],
            ["payments", "Payments"],
            ["credit", "Credit history"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium",
              tab === id ? "bg-primary text-primary-foreground" : "bg-white text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "purchases" ? (
        <section className="space-y-3">
          {sales.length === 0 ? <Empty text="No sales for this customer yet." /> : null}
          {sales.map((sale) => (
            <article key={sale._id} className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/sales/${sale._id}`} className="font-mono text-sm font-semibold hover:text-primary">
                    {sale.invoiceNumber}
                  </Link>
                  <p className="text-xs text-muted-foreground">{new Date(sale.createdAt).toLocaleString()}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold tabular-nums">{formatLkr(sale.totalCents)}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {sale.status === "voided" ? "Voided" : statusLabel[sale.paymentStatus ?? "paid"]}
                  </p>
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-sm">
                {(sale.lineItems ?? []).map((line) => (
                  <li key={`${sale._id}-${line.sku}`} className="flex justify-between gap-3">
                    <span>
                      {line.name} <span className="text-muted-foreground">× {line.quantity}</span>
                    </span>
                    <span className="tabular-nums">{formatLkr(line.lineTotalCents)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                Paid {formatLkr(sale.paidCents ?? sale.totalCents)} · Credit {formatLkr(sale.creditCents ?? 0)}
                {(sale.payments ?? []).length
                  ? ` · ${(sale.payments ?? []).map((p) => `${p.method} ${formatLkr(p.amountCents)}`).join(", ")}`
                  : ""}
              </p>
            </article>
          ))}
        </section>
      ) : null}

      {tab === "payments" ? (
        <section className="space-y-3">
          {ledger.filter((row) => row.type === "payment").length === 0 &&
          completed.every((sale) => (sale.paidCents ?? sale.totalCents) === 0) ? (
            <Empty text="No payments recorded yet." />
          ) : null}
          {completed.flatMap((sale) =>
            (sale.payments ?? []).map((payment, index) => (
              <article key={`${sale._id}-${index}`} className="rounded-xl border border-border/70 bg-white px-4 py-3 text-sm">
                <div className="flex justify-between gap-3">
                  <div>
                    <p className="font-medium capitalize">{payment.method.replace("_", " ")} at checkout</p>
                    <p className="text-xs text-muted-foreground">
                      {sale.invoiceNumber} · {new Date(sale.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatLkr(payment.amountCents)}</p>
                </div>
              </article>
            )),
          )}
          {ledger
            .filter((row) => row.type === "payment")
            .map((row) => (
              <article key={row._id} className="rounded-xl border border-border/70 bg-white px-4 py-3 text-sm">
                <div className="flex justify-between gap-3">
                  <div>
                    <p className="font-medium">{row.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(row.createdAt).toLocaleString()}
                      {row.paymentMethod ? ` · ${row.paymentMethod.replace("_", " ")}` : ""}
                      {row.note ? ` · ${row.note}` : ""}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatLkr(row.amountCents)}</p>
                </div>
              </article>
            ))}
        </section>
      ) : null}

      {tab === "credit" ? (
        <section className="space-y-2">
          {ledger.length === 0 ? <Empty text="No credit activity." /> : null}
          {ledger.map((row) => (
            <article key={row._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-white px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{row.description}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {row.type} · {new Date(row.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold tabular-nums">
                  {row.type === "charge" ? "+" : "−"}
                  {formatLkr(row.amountCents)}
                </p>
                <p className="text-muted-foreground">Due after {formatLkr(row.balanceAfterCents)}</p>
              </div>
            </article>
          ))}
          <div className="pt-4">
            <h2 className="mb-2 text-sm font-semibold">Recent activity</h2>
            <ul className="space-y-2 text-sm">
              {activity.map((row) => (
                <li key={row.id} className="flex justify-between gap-3 rounded-xl bg-muted/30 px-3 py-2">
                  <span>
                    {row.title}
                    <span className="block text-xs text-muted-foreground">{new Date(row.at).toLocaleString()}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{row.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-white p-3 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{text}</p>;
}
