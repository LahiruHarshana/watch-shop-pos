"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supplierNameError, supplierPhoneError } from "@/lib/suppliers/validate";
import { toast } from "sonner";

type Supplier = {
  _id: string;
  name: string;
  phone?: string;
  note?: string;
  isActive: boolean;
};

const inputClass =
  "min-h-11 rounded-xl border border-border bg-white shadow-sm placeholder:text-muted-foreground/70";

export function SuppliersAdmin() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [form, setForm] = useState({ name: "", phone: "", note: "" });
  const [saving, setSaving] = useState(false);

  function load() {
    fetch("/api/suppliers?all=true")
      .then((r) => r.json())
      .then((j) => setSuppliers(j.data ?? []));
  }

  useEffect(() => {
    load();
  }, []);

  async function createSupplier(e: React.FormEvent) {
    e.preventDefault();
    const nameErr = supplierNameError(form.name);
    if (nameErr) {
      toast.error(nameErr);
      return;
    }
    const phoneErr = supplierPhoneError(form.phone);
    if (phoneErr) {
      toast.error(phoneErr);
      return;
    }
    setSaving(true);
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        phone: form.phone.trim() || undefined,
        note: form.note.trim() || undefined,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error(json.error?.message ?? "Could not add supplier");
      return;
    }
    setForm({ name: "", phone: "", note: "" });
    toast.success("Supplier added");
    load();
  }

  async function toggleActive(supplier: Supplier) {
    const res = await fetch(`/api/suppliers/${supplier._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !supplier.isActive }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error?.message ?? "Update failed");
      return;
    }
    toast.success(supplier.isActive ? "Supplier hidden from receipts" : "Supplier active again");
    load();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      <Link
        href="/inventory/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to inventory
      </Link>

      <header className="flex items-start gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Truck className="size-5" aria-hidden />
        </span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Suppliers</h1>
          <p className="text-sm text-muted-foreground">
            Who you buy stock from. Required when you record a goods receipt.
          </p>
        </div>
      </header>

      <form
        onSubmit={createSupplier}
        className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-sm"
      >
        <h2 className="font-semibold">Add supplier</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Name</Label>
            <Input
              className={inputClass}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Phone (optional)</Label>
            <Input
              className={inputClass}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Note (optional)</Label>
            <Textarea
              className={inputClass}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              rows={2}
            />
          </div>
        </div>
        <Button type="submit" disabled={saving} className="rounded-xl">
          {saving ? "Adding…" : "Add supplier"}
        </Button>
      </form>

      <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
        {suppliers.length === 0 ? (
          <li className="p-8 text-center text-sm text-muted-foreground">No suppliers yet.</li>
        ) : (
          suppliers.map((supplier) => (
            <li key={supplier._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{supplier.name}</p>
                <p className="text-xs text-muted-foreground">
                  {supplier.phone || "No phone"}
                  {supplier.note ? ` · ${supplier.note}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {supplier.isActive ? "Active" : "Inactive"}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => toggleActive(supplier)}
                >
                  {supplier.isActive ? "Stop using" : "Use again"}
                </Button>
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}