"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, PackagePlus, Plus, Trash2 } from "lucide-react";
import { readResponseJson } from "@/lib/api/read-response-json";
import { costInputError } from "@/lib/products/cost";
import { parseLkrInput, formatLkr } from "@/lib/money/format";
import { defaultReceivedOn } from "@/lib/goods-receipts/validate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Supplier = { _id: string; name: string };
type Product = { _id: string; name: string; sku: string };

type LineDraft = {
  key: string;
  productId: string;
  quantity: string;
  lineCost: string;
};

const inputClass =
  "min-h-11 rounded-xl border border-border bg-white shadow-sm placeholder:text-muted-foreground/70";

function newLine(): LineDraft {
  return { key: Math.random().toString(36).slice(2), productId: "", quantity: "", lineCost: "" };
}

export function GoodsReceiptForm() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [receivedOn, setReceivedOn] = useState(defaultReceivedOn());
  const [invoiceRef, setInvoiceRef] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const [submitting, setSubmitting] = useState(false);

  const loadMeta = useCallback(() => {
    fetch("/api/suppliers")
      .then((r) => r.json())
      .then((j) => setSuppliers(j.data ?? []));
    fetch("/api/products?picker=true&limit=200&page=1")
      .then((r) => r.json())
      .then((j) => setProducts(j.data ?? []));
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  function updateLine(key: string, patch: Partial<LineDraft>) {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierId) {
      toast.error("Choose a supplier.");
      return;
    }
    const payloadLines: { productId: string; quantity: number; totalCostCents: number }[] = [];
    for (const line of lines) {
      if (!line.productId) continue;
      const qty = Number(line.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        toast.error("Enter a whole-number quantity on each line.");
        return;
      }
      const costErr = costInputError(line.lineCost);
      if (costErr) {
        toast.error(costErr);
        return;
      }
      payloadLines.push({
        productId: line.productId,
        quantity: qty,
        totalCostCents: parseLkrInput(line.lineCost),
      });
    }
    if (payloadLines.length === 0) {
      toast.error("Add at least one product line.");
      return;
    }
    setSubmitting(true);
    const res = await fetch("/api/goods-receipts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId,
        receivedOn,
        invoiceRef: invoiceRef.trim() || undefined,
        note: note.trim() || undefined,
        lineItems: payloadLines,
      }),
    });
    const json = await readResponseJson(res);
    setSubmitting(false);
    if (!res.ok) {
      toast.error(json.error?.message ?? "Could not save receipt");
      return;
    }
    const saved = json.data as { receiptNumber?: string } | undefined;
    toast.success(`Saved ${saved?.receiptNumber ?? "goods receipt"}`);
    setSupplierId("");
    setInvoiceRef("");
    setNote("");
    setLines([newLine()]);
    setReceivedOn(defaultReceivedOn());
    loadMeta();
  }

  const lineTotalPreview = lines.reduce((sum, line) => {
    try {
      if (!line.lineCost.trim()) return sum;
      return sum + parseLkrInput(line.lineCost);
    } catch {
      return sum;
    }
  }, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-8">
      <Link
        href="/inventory/adjustments"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to stock
      </Link>

      <header className="flex items-start gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <PackagePlus className="size-5" aria-hidden />
        </span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Receive stock</h1>
          <p className="text-sm text-muted-foreground">
            Record a supplier delivery in one receipt. Quantities and costs update inventory and profit.
          </p>
        </div>
      </header>

      <form onSubmit={submit} className="space-y-5">
        <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
          <h2 className="mb-4 font-semibold">Delivery details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Supplier</Label>
              <Select
                value={supplierId || null}
                items={suppliers.map((s) => ({ value: s._id, label: s.name }))}
                onValueChange={(v) => setSupplierId(v ?? "")}
              >
                <SelectTrigger className={inputClass}>
                  <SelectValue placeholder="Choose supplier…" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                <Link href="/inventory/suppliers" className="text-primary hover:underline">
                  Manage suppliers
                </Link>
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Received on</Label>
              <Input
                type="date"
                className={inputClass}
                value={receivedOn}
                onChange={(e) => setReceivedOn(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Invoice / delivery ref (optional)</Label>
              <Input
                className={inputClass}
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                placeholder="DN-4521"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Note (optional)</Label>
              <Textarea
                className={inputClass}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Products on this delivery</h2>
            <p className="text-sm text-muted-foreground">
              Receipt total: <strong>{formatLkr(lineTotalPreview)}</strong>
            </p>
          </div>
          <ul className="space-y-4">
            {lines.map((line, index) => (
              <li
                key={line.key}
                className="grid gap-3 rounded-xl border border-border/60 bg-muted/20 p-4 sm:grid-cols-12"
              >
                <div className="space-y-1.5 sm:col-span-5">
                  <Label>Product {index + 1}</Label>
                  <Select
                    value={line.productId || null}
                    items={products.map((p) => ({
                      value: p._id,
                      label: `${p.name} — ${p.sku}`,
                    }))}
                    onValueChange={(v) => updateLine(line.key, { productId: v ?? "" })}
                  >
                    <SelectTrigger className={inputClass}>
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {products.map((p) => (
                        <SelectItem key={p._id} value={p._id} multiline>
                          {p.name} — {p.sku}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Qty</Label>
                  <Input
                    className={cn(inputClass, "tabular-nums")}
                    inputMode="numeric"
                    aria-label="Qty"
                    value={line.quantity}
                    onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-4">
                  <Label>Line total paid (LKR)</Label>
                  <Input
                    className={cn(inputClass, "tabular-nums")}
                    inputMode="decimal"
                    placeholder="Total for this line"
                    value={line.lineCost}
                    onChange={(e) => updateLine(line.key, { lineCost: e.target.value })}
                  />
                </div>
                <div className="flex items-end sm:col-span-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    disabled={lines.length === 1}
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                    aria-label="Remove line"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            className="mt-4 rounded-xl"
            onClick={() => setLines((prev) => [...prev, newLine()])}
          >
            <Plus className="mr-1.5 size-4" />
            Add line
          </Button>
        </section>

        <Button type="submit" disabled={submitting} className="h-11 w-full rounded-xl font-semibold sm:w-auto sm:min-w-[220px]">
          {submitting ? "Saving…" : "Save goods receipt"}
        </Button>
      </form>
    </div>
  );
}