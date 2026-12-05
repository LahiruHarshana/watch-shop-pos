"use client";

import { readResponseJson } from "@/lib/api/read-response-json";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Search,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  Package,
  CreditCard,
  PlusCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateLineTotal, type DiscountType } from "@/lib/money/calculate-sale";
import type { PaginationMeta } from "@/lib/api/pagination";
import { DataPagination } from "@/components/ui/data-pagination";
import { formatLkr, parseLkrInput } from "@/lib/money/format";
import { normalizeSkuBarcode } from "@/lib/products/barcode";
import { isLowStock } from "@/lib/products/low-stock";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { CheckoutCustomerPanel } from "@/components/pos/checkout-customer";
import {
  createEmptyTicket,
  defaultParkedState,
  hasTicketContent,
  loadParkedTicketsFromSession,
  MAX_PARKED_TICKETS,
  saveParkedTicketsToSession,
  ticketItemCount,
  ticketTotals,
  type CartLine,
  type ParkedTicket,
  type ParkedTicketsState,
} from "@/lib/checkout/parked-tickets";

type Category = { _id: string; name: string; slug: string };
type Product = {
  _id: string;
  name: string;
  sku: string;
  priceCents: number;
  quantity: number;
  lowStockThreshold?: number;
  categoryId: { _id: string; name: string } | string;
};

export function CheckoutClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const reduceMotion = useReducedMotion();
  const instant = reduceMotion === true;

  const [parked, setParked] = useState<ParkedTicketsState>(() => loadParkedTicketsFromSession());
  const { tickets, activeId, nextSaleNumber } = parked;

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === activeId) ?? tickets[0] ?? createEmptyTicket("Sale 1"),
    [tickets, activeId],
  );

  const cart = activeTicket.lines;
  const cartDiscount = activeTicket.cartDiscount;
  const paymentMethod = activeTicket.paymentMethod;
  const tendered = activeTicket.tendered;
  const ticketCustomer = activeTicket.customer;
  const useCredit = activeTicket.useCredit;
  const amountPaidNow = activeTicket.amountPaidNow;

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [draftQ, setDraftQ] = useState(urlQuery);
  const [trackedQuery, setTrackedQuery] = useState(urlQuery);
  if (trackedQuery !== urlQuery) {
    setTrackedQuery(urlQuery);
    setDraftQ(urlQuery);
    setPage(1);
  }
  const q = draftQ;
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [productsReady, setProductsReady] = useState(false);

  useEffect(() => {
    saveParkedTicketsToSession(parked);
  }, [parked]);

  const updateActiveTicket = useCallback(
    (patch: Partial<Omit<ParkedTicket, "id" | "label">>) => {
      setParked((prev) => ({
        ...prev,
        tickets: prev.tickets.map((t) => (t.id === prev.activeId ? { ...t, ...patch } : t)),
      }));
    },
    [],
  );

  const setActiveTicketId = useCallback((id: string) => {
    setParked((prev) => ({ ...prev, activeId: id }));
  }, []);

  const loadProducts = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categoryId) params.set("categoryId", categoryId);
    params.set("page", String(page));
    params.set("limit", "12");
    const res = await fetch(`/api/products?${params}`);
    const json = await res.json();
    setProducts(json.data ?? []);
    setPagination(json.pagination ?? null);
    setProductsReady(true);
  }, [q, categoryId, page]);

  useEffect(() => {
    fetch("/api/categories").then((r) => r.json()).then((j) => setCategories(j.data ?? []));
  }, []);

  useEffect(() => {
    const t = setTimeout(loadProducts, 200);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const totals = useMemo(() => ticketTotals(activeTicket), [activeTicket]);

  const paymentSplit = useMemo(() => {
    if (!useCredit) return { paidCents: totals.totalCents, creditCents: 0 };
    const paid = amountPaidNow.trim() ? parseLkrInput(amountPaidNow) : 0;
    const credit = Math.max(0, totals.totalCents - paid);
    return { paidCents: paid, creditCents: credit };
  }, [amountPaidNow, totals.totalCents, useCredit]);

  const changeCents =
    paymentMethod === "cash" && paymentSplit.paidCents > 0
      ? Math.max(
          0,
          parseLkrInput(tendered || String(paymentSplit.paidCents / 100)) - paymentSplit.paidCents,
        )
      : 0;

  const cartCount = ticketItemCount(activeTicket);

  function addNewSale() {
    if (tickets.length >= MAX_PARKED_TICKETS) {
      toast.error(`You can keep at most ${MAX_PARKED_TICKETS} open sales at once. Finish or discard one first.`);
      return;
    }
    const ticket = createEmptyTicket(`Sale ${nextSaleNumber}`);
    setParked((prev) => ({
      tickets: [...prev.tickets, ticket],
      activeId: ticket.id,
      nextSaleNumber: prev.nextSaleNumber + 1,
    }));
  }

  function discardActiveTicket() {
    if (hasTicketContent(activeTicket)) {
      const ok = window.confirm("Discard this sale? The items on this ticket will be removed.");
      if (!ok) return;
    }
    setParked((prev) => {
      const remaining = prev.tickets.filter((t) => t.id !== prev.activeId);
      if (remaining.length === 0) {
        const fresh = createEmptyTicket("Sale 1");
        return { tickets: [fresh], activeId: fresh.id, nextSaleNumber: 2 };
      }
      const nextActive = remaining[0]!.id;
      return { ...prev, tickets: remaining, activeId: nextActive };
    });
  }

  async function tryScanSkuIntoCart() {
    const scanned = normalizeSkuBarcode(q);
    if (!scanned) return;
    const fromGrid = products.filter((p) => p.sku.toUpperCase() === scanned);
    if (fromGrid.length === 1) {
      addToCart(fromGrid[0]!);
      setDraftQ("");
      setPage(1);
      return;
    }
    const params = new URLSearchParams({ q: scanned, limit: "50", picker: "true" });
    const res = await fetch(`/api/products?${params}`);
    const json = await readResponseJson(res);
    const matches = ((json.data ?? []) as Product[]).filter((p) => p.sku.toUpperCase() === scanned);
    if (matches.length === 1) {
      addToCart(matches[0]!);
      setDraftQ("");
      setPage(1);
    }
  }

  function addToCart(p: Product) {
    updateActiveTicket({
      lines: (() => {
        const prev = cart;
        const existing = prev.find((l) => l.productId === p._id);
        if (existing) {
          return prev.map((l) =>
            l.productId === p._id ? { ...l, quantity: l.quantity + 1 } : l,
          );
        }
        return [
          ...prev,
          {
            productId: p._id,
            name: p.name,
            sku: p.sku,
            unitPriceCents: p.priceCents,
            quantity: 1,
          },
        ];
      })(),
    });
  }

  async function completeSale() {
    if (cart.length === 0) return;
    if (!ticketCustomer) {
      toast.error("Select or add a customer before completing the sale.");
      return;
    }
    if (useCredit && paymentSplit.paidCents + paymentSplit.creditCents !== totals.totalCents) {
      toast.error("Amount paid now must not exceed the sale total.");
      return;
    }
    setLoading(true);
    const cartDisc = cartDiscount
      ? {
          type: cartDiscount.type,
          value:
            cartDiscount.type === "flat"
              ? parseLkrInput(cartDiscount.value)
              : Number(cartDiscount.value),
          amountCents: totals.cartDiscountCents,
        }
      : undefined;

    const payments =
      paymentSplit.paidCents > 0
        ? [
            {
              method: paymentMethod,
              amountCents: paymentSplit.paidCents,
              ...(paymentMethod === "cash"
                ? {
                    tenderedCents: parseLkrInput(
                      tendered || String(paymentSplit.paidCents / 100),
                    ),
                    changeCents,
                  }
                : {}),
            },
          ]
        : [];

    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lineItems: cart,
        cartDiscount: cartDisc,
        payments,
        paidCents: paymentSplit.paidCents,
        creditCents: paymentSplit.creditCents,
        customerId: ticketCustomer?._id,
        clientRequestId: crypto.randomUUID(),
      }),
    });
    const json = await readResponseJson(res);
    setLoading(false);
    if (!res.ok) {
      toast.error(
        json.error?.message ??
          (res.status >= 500 ? "Server error — check MongoDB is running" : "Sale failed"),
      );
      return;
    }
    const sale = json.data as { invoiceNumber: string; _id: string };
    const otherTickets = tickets.filter((t) => t.id !== activeId);

    if (otherTickets.length > 0) {
      setParked((prev) => ({
        ...prev,
        tickets: otherTickets,
        activeId: otherTickets[0]!.id,
      }));
      toast.success(`Sale completed — ${sale.invoiceNumber}`, {
        action: {
          label: "View receipt",
          onClick: () => router.push(`/sales/${sale._id}`),
        },
      });
      return;
    }

    setParked(defaultParkedState());
    toast.success(`Sale completed — ${sale.invoiceNumber}`);
    router.push(`/sales/${sale._id}`);
  }

  return (
    <div className="space-y-6">
      <motion.header
        initial={instant ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Counter</p>
          <h1 className="text-4xl md:text-5xl">Checkout</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tap a piece to add it. Use <strong className="font-medium text-foreground">New sale</strong> on the ticket when another customer is waiting.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-2xl border border-border bg-white px-4 py-2 text-sm">
            {cartCount} {cartCount === 1 ? "item" : "items"}
          </span>
          <span className="font-display metric rounded-2xl bg-[#141218] px-4 py-2 text-lg text-[#f6f1ea]">
            {formatLkr(totals.totalCents)}
          </span>
        </div>
      </motion.header>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-3">
          <CheckoutCustomerPanel
            selected={ticketCustomer}
            onSelect={(customer) => updateActiveTicket({ customer })}
            onClear={() => updateActiveTicket({ customer: null, useCredit: false })}
          />
          <div className="relative">
            <Search
              className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              className="min-h-12 rounded-2xl border-border bg-white pl-11 shadow-[var(--shadow-surface)]"
              placeholder="Search name or SKU…"
              value={q}
              onChange={(e) => {
                setDraftQ(e.target.value);
                setPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                void tryScanSkuIntoCart();
              }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <CategoryPill
              active={categoryId === null}
              onClick={() => {
                setCategoryId(null);
                setPage(1);
              }}
              label="All"
            />
            {categories.map((c) => (
              <CategoryPill
                key={c._id}
                active={categoryId === c._id}
                onClick={() => {
                  setCategoryId(c._id);
                  setPage(1);
                }}
                label={c.name}
              />
            ))}
          </div>

          <motion.div
            key={categoryId ?? "all"}
            initial={instant ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
          >
            {products.length === 0 ? (
              <p className="col-span-full rounded-2xl border border-dashed border-border bg-surface-muted px-4 py-10 text-center text-sm text-muted-foreground">
                {productsReady ? "No products match your search." : "Loading products…"}
              </p>
            ) : (
              products.map((p, i) => (
                <ProductCard
                  key={p._id}
                  product={p}
                  index={i}
                  instant={instant}
                  inCart={cart.some((l) => l.productId === p._id)}
                  onAdd={() => addToCart(p)}
                />
              ))
            )}
          </motion.div>
          {pagination && pagination.total > pagination.limit && (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
              <DataPagination pagination={pagination} onPageChange={setPage} />
            </div>
          )}
        </div>

        <motion.aside
          initial={instant ? false : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1, duration: 0.4 }}
          className="lg:col-span-2"
        >
          <div className="pos-ink sticky top-24 overflow-hidden">
            <div className="border-b border-white/10 px-6 py-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f6f1ea] text-[#141218]">
                    <ShoppingBag className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl text-[#f6f1ea]">Ticket</h2>
                    <p className="text-xs text-white/50 truncate">
                      {activeTicket.label}
                      {cart.length === 0 ? " · add products to start" : ` · ${cart.length} line items`}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 rounded-xl text-white/70 hover:bg-white/10 hover:text-white"
                    onClick={addNewSale}
                  >
                    <PlusCircle className="mr-1 size-4" aria-hidden />
                    New sale
                  </Button>
                  {tickets.length > 1 || hasTicketContent(activeTicket) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 rounded-xl text-white/50 hover:bg-white/10 hover:text-white"
                      onClick={discardActiveTicket}
                    >
                      Discard
                    </Button>
                  ) : null}
                </div>
              </div>
              {tickets.length > 1 && (
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Open sales">
                  {tickets.map((t) => {
                    const active = t.id === activeId;
                    const count = ticketItemCount(t);
                    const total = ticketTotals(t).totalCents;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTicketId(t.id)}
                        className={cn(
                          "max-w-full rounded-xl border px-2.5 py-1.5 text-left text-xs transition",
                          active
                            ? "border-[#f6f1ea] bg-[#f6f1ea] text-[#141218]"
                            : "border-white/20 bg-white/5 text-white/80 hover:bg-white/10",
                        )}
                      >
                        <span className="font-medium">{t.label}</span>
                        <span className={cn("ml-1.5", active ? "text-[#141218]/70" : "text-white/50")}>
                          {count > 0 ? `${count} · ${formatLkr(total)}` : "empty"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-4 p-6">
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 px-4 py-10 text-center">
                  <Package className="mx-auto mb-2 size-8 text-white/40" aria-hidden />
                  <p className="text-sm text-white/55">Your cart is empty.</p>
                </div>
              ) : (
                <ul className="max-h-[min(40vh,320px)] space-y-3 overflow-y-auto pr-1">
                  <AnimatePresence initial={false}>
                    {cart.map((line) => (
                      <CartLineItem
                        key={line.productId}
                        line={line}
                        onRemove={() =>
                          updateActiveTicket({
                            lines: cart.filter((l) => l.productId !== line.productId),
                          })
                        }
                        onDecrement={() =>
                          updateActiveTicket({
                            lines: cart.map((l) =>
                              l.productId === line.productId && l.quantity > 1
                                ? { ...l, quantity: l.quantity - 1 }
                                : l,
                            ),
                          })
                        }
                        onIncrement={() =>
                          updateActiveTicket({
                            lines: cart.map((l) =>
                              l.productId === line.productId ? { ...l, quantity: l.quantity + 1 } : l,
                            ),
                          })
                        }
                        onDiscount={(lineDiscount) =>
                          updateActiveTicket({
                            lines: cart.map((l) =>
                              l.productId === line.productId ? { ...l, lineDiscount } : l,
                            ),
                          })
                        }
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              )}

              <div className="space-y-2 rounded-2xl bg-white/6 p-4 text-sm">
                <div className="flex justify-between text-white/55">
                  <span>Subtotal</span>
                  <span>{formatLkr(totals.subtotalCents)}</span>
                </div>
                {totals.discountTotalCents > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Discount</span>
                    <span>-{formatLkr(totals.discountTotalCents)}</span>
                  </div>
                )}
                <div
                  className="flex items-end justify-between border-t border-white/10 pt-3"
                  aria-live="polite"
                >
                  <span className="text-sm text-white/55">Total</span>
                  <span className="font-display metric text-4xl text-[#f6f1ea]">{formatLkr(totals.totalCents)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={cartDiscount?.type ?? "none"}
                  onValueChange={(v) =>
                    updateActiveTicket({
                      cartDiscount: v === "none" ? null : { type: v as DiscountType, value: "0" },
                    })
                  }
                >
                  <SelectTrigger className="min-h-10 rounded-xl border-white/15 bg-white/8 text-[#f6f1ea]">
                    <SelectValue placeholder="Cart discount" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No cart discount</SelectItem>
                    <SelectItem value="flat">Flat LKR</SelectItem>
                    <SelectItem value="percent">Percent %</SelectItem>
                  </SelectContent>
                </Select>
                {cartDiscount && (
                  <Input
                    className="rounded-xl border-white/15 bg-white/8 text-[#f6f1ea]"
                    placeholder={cartDiscount.type === "flat" ? "LKR" : "%"}
                    value={cartDiscount.value}
                    onChange={(e) =>
                      updateActiveTicket({
                        cartDiscount: { ...cartDiscount, value: e.target.value },
                      })
                    }
                  />
                )}
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white/80">
                <input
                  type="checkbox"
                  checked={useCredit}
                  onChange={(e) => updateActiveTicket({ useCredit: e.target.checked })}
                />
                Buy on credit (amount paid now + remainder on account)
              </label>

              {useCredit ? (
                <div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-[#f6f1ea]">
                  <label className="block text-xs text-white/70">Amount paid now (LKR)</label>
                  <Input
                    className="min-h-10 rounded-xl border-white/15 bg-white/8 text-[#f6f1ea]"
                    inputMode="decimal"
                    placeholder="0 for full credit"
                    value={amountPaidNow}
                    onChange={(e) => updateActiveTicket({ amountPaidNow: e.target.value })}
                  />
                  <p>On this sale: credit {formatLkr(paymentSplit.creditCents)}</p>
                  {ticketCustomer ? (
                    <p>
                      New amount due:{" "}
                      <strong>
                        {formatLkr(ticketCustomer.outstandingCents + paymentSplit.creditCents)}
                      </strong>
                      <span className="text-white/50">
                        {" "}
                        (was {formatLkr(ticketCustomer.outstandingCents)})
                      </span>
                    </p>
                  ) : (
                    <p className="text-amber-200">Select a customer to record credit.</p>
                  )}
                </div>
              ) : null}

              <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Payment method">
                {(
                  [
                    ["cash", "Cash"],
                    ["card", "Card"],
                    ["bank_transfer", "Bank"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={paymentMethod === value}
                    onClick={() => updateActiveTicket({ paymentMethod: value })}
                    className={cn(
                      "h-11 rounded-xl border text-sm font-medium transition",
                      paymentMethod === value
                        ? "border-[#f6f1ea] bg-[#f6f1ea] text-[#141218]"
                        : "border-white/15 bg-transparent text-white/60 hover:text-white",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {paymentMethod === "cash" && paymentSplit.paidCents > 0 && (
                <div className="space-y-1">
                  <Input
                    placeholder="Amount tendered (LKR)"
                    value={tendered}
                    onChange={(e) => updateActiveTicket({ tendered: e.target.value })}
                    className="min-h-11 rounded-xl border-white/15 bg-white/8 text-[#f6f1ea] placeholder:text-white/40"
                  />
                  <p className="text-sm text-white/55" aria-live="polite">
                    Change: <strong className="text-[#f6f1ea]">{formatLkr(changeCents)}</strong>
                  </p>
                </div>
              )}

              {!ticketCustomer ? (
                <p className="text-sm text-amber-200">Add or select a customer. Every sale needs one, including cash, card, and bank.</p>
              ) : null}
              <Button
                className="h-12 w-full rounded-xl bg-[#f6f1ea] text-base font-semibold text-[#141218] hover:bg-white"
                disabled={cart.length === 0 || loading || !ticketCustomer}
                onClick={completeSale}
              >
                <CreditCard className="mr-2 size-4" aria-hidden />
                {loading ? "Processing…" : "Complete sale"}
              </Button>
            </div>
          </div>
        </motion.aside>
      </div>
    </div>
  );
}

function CategoryPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative rounded-full px-4 py-2 text-sm font-medium transition-colors",
        active ? "text-primary-foreground" : "bg-white/80 text-muted-foreground hover:text-foreground",
      )}
    >
      {active && (
        <motion.span
          layoutId="checkout-category-pill"
          className="absolute inset-0 rounded-full bg-primary shadow-md"
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
        />
      )}
      <span className="relative z-10">{label}</span>
    </button>
  );
}

function ProductCard({
  product,
  index,
  instant,
  inCart,
  onAdd,
}: {
  product: Product;
  index: number;
  instant: boolean;
  inCart: boolean;
  onAdd: () => void;
}) {
  const low = isLowStock(product.quantity, product.lowStockThreshold);
  return (
    <motion.button
      type="button"
      onClick={onAdd}
      initial={instant ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: instant ? 0 : Math.min(index * 0.04, 0.35), duration: 0.35 }}
      whileHover={instant ? undefined : { y: -4, scale: 1.01 }}
      whileTap={instant ? undefined : { scale: 0.98 }}
        className={cn(
          "group relative rounded-2xl border bg-card p-4 text-left shadow-[var(--shadow-surface)] transition-colors",
          inCart ? "border-[#141218]" : "border-border hover:border-[#141218]/30",
          low && "bg-[#fff6ea]",
        )}
    >
      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{product.sku}</p>
      <p className="mt-2 font-medium leading-snug tracking-tight">{product.name}</p>
      {typeof product.categoryId === "object" && (
        <p className="mt-0.5 text-xs text-muted-foreground">{product.categoryId.name}</p>
      )}
      <div className="mt-4 flex items-end justify-between gap-2">
        <span className="font-display text-xl text-foreground">{formatLkr(product.priceCents)}</span>
        <Badge
          variant={low ? "destructive" : "secondary"}
          className={cn("rounded-full", !low && "bg-muted text-muted-foreground")}
        >
          {product.quantity} in stock
        </Badge>
      </div>
      {inCart && (
        <span className="absolute right-3 top-3 size-2 rounded-full bg-brand" />
      )}
    </motion.button>
  );
}

function CartLineItem({
  line,
  onRemove,
  onDecrement,
  onIncrement,
  onDiscount,
}: {
  line: CartLine;
  onRemove: () => void;
  onDecrement: () => void;
  onIncrement: () => void;
  onDiscount: (discount?: { type: DiscountType; value: number }) => void;
}) {
  const lineTotal = calculateLineTotal({
    unitPriceCents: line.unitPriceCents,
    quantity: line.quantity,
    lineDiscount: line.lineDiscount,
  });
  return (
    <motion.li
      layout
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.25 }}
      className="overflow-hidden rounded-2xl border border-border bg-white p-3 text-foreground shadow-sm"
    >
      <div className="flex justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{line.name}</p>
          <p className="text-xs text-muted-foreground">{line.sku}</p>
        </div>
        <Button variant="ghost" size="icon" className="shrink-0 rounded-xl text-muted-foreground hover:text-foreground" onClick={onRemove}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Button
          size="icon"
          variant="outline"
          className="size-9 rounded-xl border-border bg-white text-foreground"
          onClick={onDecrement}
        >
          <Minus className="size-4" />
        </Button>
        <span className="w-8 text-center font-semibold text-foreground">{line.quantity}</span>
        <Button
          size="icon"
          variant="outline"
          className="size-9 rounded-xl border-border bg-white text-foreground"
          onClick={onIncrement}
        >
          <Plus className="size-4" />
        </Button>
        <span className="ml-auto text-sm font-semibold text-foreground">{formatLkr(lineTotal)}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Select
          value={line.lineDiscount?.type ?? "none"}
          onValueChange={(v) => {
            if (!v || v === "none") onDiscount(undefined);
            else onDiscount({ type: v as DiscountType, value: line.lineDiscount?.value ?? 0 });
          }}
        >
          <SelectTrigger className="h-8 rounded-lg border-border bg-white text-xs text-foreground">
            <SelectValue placeholder="Line discount" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No line discount</SelectItem>
            <SelectItem value="flat">Flat LKR</SelectItem>
            <SelectItem value="percent">Percent %</SelectItem>
          </SelectContent>
        </Select>
        {line.lineDiscount && (
          <Input
            className="h-8 rounded-lg border-border bg-white text-xs text-foreground"
            placeholder={line.lineDiscount.type === "flat" ? "LKR" : "%"}
            value={
              line.lineDiscount.type === "flat"
                ? line.lineDiscount.value
                  ? String(line.lineDiscount.value / 100)
                  : ""
                : line.lineDiscount.value
                  ? String(line.lineDiscount.value)
                  : ""
            }
            onChange={(e) => {
              const raw = e.target.value;
              const value =
                line.lineDiscount?.type === "flat" ? parseLkrInput(raw) : Number(raw || 0);
              onDiscount({ type: line.lineDiscount!.type, value });
            }}
          />
        )}
      </div>
    </motion.li>
  );
}