"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, PackagePlus } from "lucide-react";
import { formatLkr, parseLkrInput } from "@/lib/money/format";
import { markupBpsFromPercentString } from "@/lib/products/markup";
import {
  openingQuantityError,
  openingTotalCostError,
  openingUnitCostCents,
  quoteShelfPrice,
} from "@/lib/products/opening-price";
import { priceInputError } from "@/lib/products/price";
import {
  ProductForm,
  productMarkupInputError,
  type ProductFormValues,
} from "@/components/pos/product-form";
import { toast } from "sonner";
import { useSession } from "next-auth/react";

type Category = { _id: string; name: string; defaultMarkupBps?: number };

export function ProductNewClient() {
  const router = useRouter();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "admin";
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [openingCostError, setOpeningCostError] = useState<string | null>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [markupError, setMarkupError] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormValues>({
    name: "",
    sku: "",
    categoryId: "",
    price: "",
    markupPercent: "",
    pricingMode: "follow",
    quantity: "0",
    openingCost: "",
    averageCost: "",
    lowStockThreshold: "10",
    brand: "",
    batterySize: "",
    isActive: true,
  });

  useEffect(() => {
    fetch("/api/categories").then((r) => r.json()).then((j) => setCategories(j.data ?? []));
  }, []);

  const quote = useMemo(() => {
    const quantity = /^\d+$/.test(form.quantity.trim()) ? Number(form.quantity) : 0;
    const total = form.openingCost.trim() ? parseLkrInput(form.openingCost) : null;
    const category = categories.find((item) => item._id === form.categoryId);
    return quoteShelfPrice({
      unitCostCents: quantity > 0 && total != null && total > 0 ? openingUnitCostCents(quantity, total) : null,
      productMarkupBps: form.markupPercent.trim() ? markupBpsFromPercentString(form.markupPercent) : undefined,
      categoryMarkupBps: category?.defaultMarkupBps,
      pricingMode: form.pricingMode,
      customPriceCents: form.price.trim() ? parseLkrInput(form.price) : null,
    });
  }, [categories, form]);

  const previewPrice = quote.sellingPriceCents != null ? formatLkr(quote.sellingPriceCents) : "—";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const invalidQuantity = openingQuantityError(form.quantity);
    if (invalidQuantity) {
      setQuantityError(invalidQuantity);
      toast.error(invalidQuantity);
      return;
    }
    const openingQty = Number(form.quantity);
    const invalidOpeningCost = openingTotalCostError(openingQty, form.openingCost);
    if (invalidOpeningCost) {
      setOpeningCostError(invalidOpeningCost);
      toast.error(invalidOpeningCost);
      return;
    }
    const invalidMarkup = productMarkupInputError(form.markupPercent);
    if (invalidMarkup) {
      setMarkupError(invalidMarkup);
      toast.error(invalidMarkup);
      return;
    }
    const needsTypedPrice = form.pricingMode === "custom" || quote.suggestedPriceCents == null;
    if (needsTypedPrice) {
      const invalidPrice = priceInputError(form.price);
      if (invalidPrice) {
        setPriceError(invalidPrice);
        toast.error(invalidPrice);
        return;
      }
    }
    if (quote.sellingPriceCents == null) {
      toast.error("Enter a selling price before creating the product.");
      return;
    }
    setOpeningCostError(null);
    setQuantityError(null);
    setPriceError(null);
    setMarkupError(null);
    setSaving(true);
    const payload: Record<string, unknown> = {
        name: form.name,
        sku: form.sku,
        categoryId: form.categoryId,
        priceCents: quote.sellingPriceCents,
        markupPercent: form.markupPercent.trim() || null,
        priceLocked: form.pricingMode === "custom",
        quantity: openingQty,
        lowStockThreshold: Number(form.lowStockThreshold),
        isActive: form.isActive,
        attributes: {
          brand: form.brand.trim() || undefined,
          batterySize: form.batterySize.trim() || undefined,
        },
      };
    if (openingQty > 0) {
      payload.openingTotalCostCents = parseLkrInput(form.openingCost);
    }
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error(json.error?.message ?? "Failed to create product");
      return;
    }
    toast.success("Product created");
    router.push(`/inventory/products/${json.data._id}`);
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
        Only admins can add products.{" "}
        <Link href="/inventory/products" className="font-medium text-primary hover:underline">
          Back to inventory
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 pb-8">
      <Link
        href="/inventory/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to inventory
      </Link>

      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_12px_32px_rgb(120_140_180/0.1)]">
        <div className="border-b border-border/60 bg-gradient-to-r from-primary/8 to-violet-500/5 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <PackagePlus className="size-5" aria-hidden />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Add product</h1>
              <p className="text-sm text-muted-foreground">
                New catalog item — you can edit details anytime from inventory.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="p-5 sm:p-6">
            <ProductForm
              categories={categories}
              values={form}
              priceError={priceError}
              markupError={markupError}
              quantityError={quantityError}
              openingCostError={openingCostError}
              onChange={(next) => {
                setForm(next);
                if (priceError && next.price !== form.price) setPriceError(priceInputError(next.price));
                if (markupError && next.markupPercent !== form.markupPercent) {
                  setMarkupError(productMarkupInputError(next.markupPercent));
                }
                if (quantityError && next.quantity !== form.quantity) {
                  setQuantityError(openingQuantityError(next.quantity));
                }
                if (openingCostError && (next.openingCost !== form.openingCost || next.quantity !== form.quantity)) {
                  const qty = /^\d+$/.test(next.quantity.trim()) ? Number(next.quantity) : 0;
                  setOpeningCostError(openingTotalCostError(qty, next.openingCost));
                }
              }}
              onSubmit={submit}
              submitLabel={saving ? "Creating…" : "Create product"}
              disabled={saving}
              onCancel={() => router.push("/inventory/products")}
            />
          </div>

          <aside className="border-t border-border/60 bg-muted/25 p-5 lg:border-l lg:border-t-0">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Preview
            </p>
            <div className="rounded-xl border border-border/60 bg-white p-4 text-sm shadow-sm">
              <p className="font-semibold leading-snug">
                {form.name.trim() || "Product name"}
              </p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {(form.sku || "SKU").toUpperCase()}
              </p>
              <p className="mt-3 text-lg font-bold text-primary">{previewPrice}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Stock: <strong>{form.quantity || "0"}</strong> units
              </p>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
              After saving, record new deliveries with a <strong>goods receipt</strong>. Write-offs stay on stock adjustments.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
