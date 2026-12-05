"use client";

import { useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatLkr } from "@/lib/money/format";
import { customerInputError, normalizeCustomerInput } from "@/lib/customers/validate";
import { toast } from "sonner";

export type CheckoutCustomer = {
  _id: string;
  customerNumber: string;
  name: string;
  phone?: string;
  outstandingCents: number;
};

type CustomerSearchRow = CheckoutCustomer;

export function CheckoutCustomerPanel({
  selected,
  onSelect,
  onClear,
}: {
  selected: CheckoutCustomer | null;
  onSelect: (customer: CheckoutCustomer) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerSearchRow[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({ name: "", phone: "", email: "", address: "", notes: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      fetch(`/api/customers?q=${encodeURIComponent(query.trim())}&limit=8`)
        .then((r) => r.json())
        .then((j) => setResults(j.data ?? []));
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  async function createCustomer(e: React.FormEvent) {
    e.preventDefault();
    const err = customerInputError(newForm);
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalizeCustomerInput(newForm)),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error(json.error?.message ?? "Could not create customer");
      return;
    }
    onSelect(json.data);
    setShowNew(false);
    setNewForm({ name: "", phone: "", email: "", address: "", notes: "" });
    setQuery("");
    toast.success("Customer added");
  }

  if (selected) {
    return (
      <div className="rounded-2xl border border-border/80 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Customer</p>
            <p className="font-semibold">{selected.name}</p>
            <p className="font-mono text-xs text-muted-foreground">{selected.customerNumber}</p>
            {selected.phone ? <p className="text-xs text-muted-foreground">{selected.phone}</p> : null}
          </div>
          <Button type="button" variant="ghost" size="sm" className="rounded-lg" onClick={onClear}>
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        <p className="mt-3 text-sm">
          Amount due now:{" "}
          <span className="font-semibold text-amber-900">{formatLkr(selected.outstandingCents)}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border/80 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-semibold">Customer</Label>
        <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg" onClick={() => setShowNew(true)}>
          <UserPlus className="mr-1 size-3.5" aria-hidden />
          New
        </Button>
      </div>
      <Input
        className="min-h-10 rounded-xl"
        placeholder="Search name, phone, or customer ID…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {results.length > 0 ? (
        <ul className="max-h-40 overflow-y-auto rounded-xl border border-border/70 divide-y divide-border/60 text-sm">
          {results.map((row) => (
            <li key={row._id}>
              <button
                type="button"
                className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-muted/40"
                onClick={() => {
                  onSelect(row);
                  setQuery("");
                  setResults([]);
                }}
              >
                <span className="font-medium">{row.name}</span>
                <span className="text-xs text-muted-foreground">
                  {row.customerNumber}
                  {row.phone ? ` · ${row.phone}` : ""}
                  {row.outstandingCents > 0 ? ` · Due ${formatLkr(row.outstandingCents)}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {showNew ? (
        <form onSubmit={createCustomer} className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
          <Input className="rounded-xl" placeholder="Customer name *" value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} required />
          <Input className="rounded-xl" placeholder="Phone (recommended)" value={newForm.phone} onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })} />
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => setShowNew(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="rounded-lg" disabled={saving}>
              {saving ? "Saving…" : "Save customer"}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}