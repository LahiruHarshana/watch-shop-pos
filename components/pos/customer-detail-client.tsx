"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { formatLkr, parseLkrInput } from "@/lib/money/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  subtotalCents?: number;
  discountTotalCents?: number;
  totalCents: number;
  paidCents?: number;
  creditCents?: number;
  paymentStatus?: string;
  voidReason?: string;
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

type RepairRow = {
  _id: string;
  ticketId: string;
  watchBrand: string;
  watchModel: string;
  issueDescription: string;
  status: string;
  estimatedCostCents: number;
  payment?: { method?: string; amountCents?: number; paidAt?: string };
  createdAt: string;
};

type DetailPayload = {
  customer: Customer;
  sales: SaleRow[];
  ledger: LedgerRow[];
  repairs: RepairRow[];
  summary: {
    totalPurchasesCents: number;
    totalPaidOnSalesCents: number;
    paymentsReceivedCents: number;
    outstandingCents: number;
  };
};

const statusLabel: Record<string, string> = {
  paid: "Paid",
  partial: "Partially paid",
  credit: "On credit",
};

const repairStatusLabel: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  ready: "Ready",
  delivered: "Delivered",
};

export function CustomerDetailClient({
  customerId,
  initial,
}: {
  customerId: string;
  initial: DetailPayload;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "card" | "bank_transfer">("cash");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);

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

  const { customer, sales, ledger, repairs, summary } = data;
  const completed = sales.filter((sale) => sale.status !== "voided");

  const paymentEvents = useMemo(() => {
    const fromSales = completed.flatMap((sale) =>
      (sale.payments ?? []).map((payment, index) => ({
        id: `sale-${sale._id}-${index}`,
        at: sale.createdAt,
        title: `${payment.method.replace("_", " ")} at checkout`,
        subtitle: sale.invoiceNumber,
        amountCents: payment.amountCents,
      })),
    );
    const fromLedger = ledger
      .filter((row) => row.type === "payment")
      .map((row) => ({
        id: row._id,
        at: row.createdAt,
        title: row.description,
        subtitle: [row.paymentMethod?.replace("_", " "), row.note].filter(Boolean).join(" · "),
        amountCents: row.amountCents,
      }));
    return [...fromSales, ...fromLedger].sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
    );
  }, [completed, ledger]);

  return (
    <div className="space-y-8 pb-10">
      <Link
        href="/customers"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Customers
      </Link>

      <section className="pos-surface space-y-4 p-5" aria-labelledby="customer-profile-heading">
        <h2 id="customer-profile-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Profile
        </h2>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{customer.customerNumber}</p>
            <h1 className="text-3xl font-bold">{customer.name}</h1>
            <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2 sm:gap-x-8">
              <div>
                <dt className="text-muted-foreground">Phone</dt>
                <dd>{customer.phone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd>{customer.email ?? "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd>{customer.address ?? "—"}</dd>
              </div>
              {customer.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Notes</dt>
                  <dd>{customer.notes}</dd>
                </div>
              ) : null}
              {customer.createdAt ? (
                <div>
                  <dt className="text-muted-foreground">Customer since</dt>
                  <dd>{new Date(customer.createdAt).toLocaleDateString()}</dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-right">
            <p className="text-xs text-amber-900">Outstanding credit</p>
            <p className="text-2xl font-bold text-amber-950">{formatLkr(summary.outstandingCents)}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="customer-summary-heading">
        <h2 id="customer-summary-heading" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Summary
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Purchases" value={String(completed.length)} />
          <Stat label="Total purchased" value={formatLkr(summary.totalPurchasesCents)} />
          <Stat label="Paid at checkout" value={formatLkr(summary.totalPaidOnSalesCents)} />
          <Stat label="Credit payments" value={formatLkr(summary.paymentsReceivedCents)} />
          <Stat label="Repairs" value={String(repairs.length)} />
        </dl>
      </section>

      {summary.outstandingCents > 0 ? (
        <form onSubmit={receivePayment} className="pos-surface grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Receive credit payment</h2>
          <Input
            className="min-h-11 rounded-xl"
            inputMode="decimal"
            placeholder="Amount (LKR)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <select
            className="min-h-11 rounded-xl border border-border px-3 text-sm"
            value={method}
            onChange={(e) => setMethod(e.target.value as typeof method)}
          >
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank transfer</option>
          </select>
          <Input
            className="min-h-11 rounded-xl"
            placeholder="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" className="min-h-11 rounded-xl" disabled={paying}>
            {paying ? "Saving…" : "Record payment"}
          </Button>
        </form>
      ) : null}

      <section aria-labelledby="customer-purchases-heading">
        <h2 id="customer-purchases-heading" className="mb-3 text-lg font-semibold">
          Purchases
        </h2>
        {sales.length === 0 ? <Empty text="No sales for this customer yet." /> : null}
        <div className="space-y-3">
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
              {(sale.discountTotalCents ?? 0) > 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Subtotal {formatLkr(sale.subtotalCents ?? sale.totalCents)} · Discount −
                  {formatLkr(sale.discountTotalCents ?? 0)}
                </p>
              ) : null}
              {sale.status === "voided" && sale.voidReason ? (
                <p className="mt-2 text-xs text-destructive">Void reason: {sale.voidReason}</p>
              ) : null}
              <ul className="mt-3 space-y-1 text-sm">
                {(sale.lineItems ?? []).map((line) => (
                  <li key={`${sale._id}-${line.sku}`} className="flex justify-between gap-3">
                    <span>
                      {line.name}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {line.sku} × {line.quantity}
                      </span>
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
        </div>
      </section>

      <section aria-labelledby="customer-payments-heading">
        <h2 id="customer-payments-heading" className="mb-3 text-lg font-semibold">
          Payments
        </h2>
        {paymentEvents.length === 0 ? <Empty text="No payments recorded yet." /> : null}
        <div className="space-y-2">
          {paymentEvents.map((event) => (
            <article
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-white px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium capitalize">{event.title}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(event.at).toLocaleString()}
                  {event.subtitle ? ` · ${event.subtitle}` : ""}
                </p>
              </div>
              <p className="font-semibold tabular-nums">{formatLkr(event.amountCents)}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="customer-credit-heading">
        <h2 id="customer-credit-heading" className="mb-3 text-lg font-semibold">
          Credit history
        </h2>
        {ledger.length === 0 ? <Empty text="No credit activity." /> : null}
        <div className="space-y-2">
          {ledger.map((row) => (
            <article
              key={row._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-white px-4 py-3 text-sm"
            >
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
                <p className="text-muted-foreground">Balance after {formatLkr(row.balanceAfterCents)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="customer-repairs-heading">
        <h2 id="customer-repairs-heading" className="mb-3 text-lg font-semibold">
          Repairs
        </h2>
        {!customer.phone ? (
          <Empty text="Add a phone number on this customer to match repair tickets." />
        ) : repairs.length === 0 ? (
          <Empty text="No repair tickets for this phone number." />
        ) : (
          <div className="space-y-3">
            {repairs.map((ticket) => (
              <article key={ticket._id} className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/repairs/${ticket._id}`} className="font-mono text-sm font-semibold hover:text-primary">
                      {ticket.ticketId}
                    </Link>
                    <p className="text-sm font-medium">
                      {ticket.watchBrand} {ticket.watchModel}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{ticket.issueDescription}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold tabular-nums">{formatLkr(ticket.estimatedCostCents)}</p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {repairStatusLabel[ticket.status] ?? ticket.status}
                    </p>
                  </div>
                </div>
                {ticket.payment?.amountCents ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Collected {formatLkr(ticket.payment.amountCents)} ({ticket.payment.method?.replace("_", " ")})
                    {ticket.payment.paidAt
                      ? ` · ${new Date(ticket.payment.paidAt).toLocaleString()}`
                      : ""}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">No payment recorded yet.</p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  Opened {new Date(ticket.createdAt).toLocaleString()}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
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
  return (
    <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}