"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatLkr, parseLkrInput } from "@/lib/money/format";
import {
  formatMarkupPercent,
  markupBpsFromPercentString,
} from "@/lib/products/markup";
import {
  openingUnitCostCents,
  quoteShelfPrice,
  type PricingMode,
} from "@/lib/products/opening-price";
import { ProductBarcode } from "@/components/pos/product-barcode";
import { cn } from "@/lib/utils";

export type ProductFormValues = {
  name: string;
  sku: string;
  categoryId: string;
  price: string;
  markupPercent: string;
  pricingMode: PricingMode;
  quantity: string;
  openingCost: string;
  averageCost: string;
  lowStockThreshold: string;
  brand: string;
  batterySize: string;
  isActive: boolean;
};

type Category = { _id: string; name: string; defaultMarkupBps?: number };

const inputClass =
  "min-h-11 rounded-xl border border-border bg-white shadow-sm placeholder:text-muted-foreground/70";

function moneyOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const cents = parseLkrInput(value);
  return Number.isFinite(cents) ? cents : null;
}

export function ProductForm({
  categories,
  values,
  onChange,
  onSubmit,
  submitLabel,
  disabled,
  onCancel,
  cancelLabel = "Cancel",
  lockQuantity = false,
  priceError,
  markupError,
  quantityError,
  openingCostError,
  averageCostError,
  allowSetAverageCost = false,
}: {
  categories: Category[];
  values: ProductFormValues;
  onChange: (values: ProductFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
  submitLabel: string;
  disabled?: boolean;
  onCancel?: () => void;
  cancelLabel?: string;
  lockQuantity?: boolean;
  priceError?: string | null;
  markupError?: string | null;
  quantityError?: string | null;
  openingCostError?: string | null;
  averageCostError?: string | null;
  allowSetAverageCost?: boolean;
}) {
  const openingQty = /^\d+$/.test(values.quantity.trim()) ? Number(values.quantity) : NaN;
  const showOpeningCost = !lockQuantity && !Number.isNaN(openingQty) && openingQty > 0;

  const category = categories.find((c) => c._id === values.categoryId);
  const categoryDefaultMarkupBps = category?.defaultMarkupBps;

  const unitCostCents = useMemo(() => {
    if (lockQuantity) {
      const average = moneyOrNull(values.averageCost);
      return average != null && average > 0 ? average : null;
    }
    if (!showOpeningCost) return null;
    const total = moneyOrNull(values.openingCost);
    if (total == null || total <= 0 || Number.isNaN(openingQty)) return null;
    return openingUnitCostCents(openingQty, total);
  }, [lockQuantity, openingQty, showOpeningCost, values.averageCost, values.openingCost]);

  const productMarkupBps = values.markupPercent.trim()
    ? markupBpsFromPercentString(values.markupPercent)
    : undefined;

  const quote = quoteShelfPrice({
    unitCostCents,
    productMarkupBps,
    categoryMarkupBps: categoryDefaultMarkupBps,
    pricingMode: values.pricingMode,
    customPriceCents: moneyOrNull(values.price),
  });

  const needsManualPrice = values.pricingMode === "custom" || quote.suggestedPriceCents == null;
  const markupHint = values.markupPercent.trim()
    ? "This product uses its own markup. Leave blank to use the category default."
    : categoryDefaultMarkupBps != null
      ? `Using ${category?.name ?? "category"} default of ${formatMarkupPercent(categoryDefaultMarkupBps)}%.`
      : "Optional. Percent added on top of the unit cost.";

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <FormSection title="Product details" description="What customers see at checkout.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Product name" hint="Display name on receipts and search." className="sm:col-span-2">
            <Input
              className={inputClass}
              placeholder="e.g. Classic Men's Dress Watch"
              value={values.name}
              onChange={(e) => onChange({ ...values, name: e.target.value })}
              required
              autoFocus
            />
          </Field>
          <Field label="SKU" hint="Unique stock code. Scanners and checkout search use this value (saved uppercase).">
            <Input
              className={cn(inputClass, "font-mono text-sm uppercase")}
              placeholder="WCH-M-CLASSIC"
              value={values.sku}
              onChange={(e) => onChange({ ...values, sku: e.target.value })}
              required
            />
          </Field>
          <div className="sm:col-span-2">
            <ProductBarcode
              sku={values.sku}
              productName={values.name}
              priceLabel={
                quote.sellingPriceCents != null ? formatLkr(quote.sellingPriceCents) : undefined
              }
            />
          </div>
          <Field label="Category">
            <Select
              value={values.categoryId || null}
              items={categories.map((c) => ({ value: c._id, label: c.name }))}
              onValueChange={(v) => onChange({ ...values, categoryId: v ?? "" })}
            >
              <SelectTrigger className={inputClass}>
                <SelectValue placeholder="Choose category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </FormSection>

      <FormSection
        title="Opening stock"
        description="Quantity already in the shop, and the total you paid for those units."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {lockQuantity ? (
            <Field label="Quantity on hand" hint="Change stock with a goods receipt or stock adjustment.">
              <Input className={inputClass} value={values.quantity} readOnly />
            </Field>
          ) : (
            <Field label="Opening quantity" hint="Use 0 if this item is not in stock yet.">
              <Input
                className={inputClass}
                inputMode="numeric"
                placeholder="0"
                aria-invalid={quantityError ? true : undefined}
                value={values.quantity}
                onChange={(e) => onChange({ ...values, quantity: e.target.value })}
              />
              {quantityError ? <p className="text-sm text-destructive">{quantityError}</p> : null}
            </Field>
          )}
          <Field label="Low stock alert" hint="Warn when stock falls to this level or below.">
            <Input
              className={inputClass}
              inputMode="numeric"
              value={values.lowStockThreshold}
              onChange={(e) => onChange({ ...values, lowStockThreshold: e.target.value })}
            />
          </Field>
          {showOpeningCost ? (
            <Field
              label="Opening stock total cost (LKR)"
              hint="Total purchase cost for all opening units, not the cost of one unit. Example: 20 units bought for 100,000 in total."
              className="sm:col-span-2"
            >
              <Input
                className={inputClass}
                inputMode="decimal"
                placeholder="100000.00"
                aria-invalid={openingCostError ? true : undefined}
                value={values.openingCost}
                onChange={(e) => onChange({ ...values, openingCost: e.target.value })}
                required
              />
              {openingCostError ? <p className="text-sm text-destructive">{openingCostError}</p> : null}
            </Field>
          ) : null}
          {lockQuantity && allowSetAverageCost ? (
            <Field
              label="Average unit cost (LKR)"
              hint="One-time only, for stock already on hand. Later cost changes come from goods receipts."
              className="sm:col-span-2"
            >
              <Input
                className={inputClass}
                inputMode="decimal"
                placeholder="Cost of one unit"
                aria-invalid={averageCostError ? true : undefined}
                value={values.averageCost}
                onChange={(e) => onChange({ ...values, averageCost: e.target.value })}
              />
              {averageCostError ? <p className="text-sm text-destructive">{averageCostError}</p> : null}
            </Field>
          ) : null}
        </div>
      </FormSection>

      <FormSection
        title="Selling price"
        description="Markup is added on top of unit cost. You can follow that price, or keep your own."
      >
        <div className="grid gap-4">
          <Field label="Target markup (%)" hint={markupHint}>
            <Input
              className={cn(inputClass, "max-w-xs")}
              inputMode="decimal"
              placeholder={categoryDefaultMarkupBps != null ? formatMarkupPercent(categoryDefaultMarkupBps) : "40"}
              aria-invalid={markupError ? true : undefined}
              value={values.markupPercent}
              onChange={(e) => onChange({ ...values, markupPercent: e.target.value })}
            />
            {markupError ? <p className="text-sm text-destructive">{markupError}</p> : null}
          </Field>

          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Selling price choice">
            <PriceChoice
              selected={values.pricingMode === "follow"}
              title="Use suggested selling price"
              body="Checkout uses cost plus markup. A later delivery can update the price when the average cost changes."
              onSelect={() => onChange({ ...values, pricingMode: "follow" })}
            />
            <PriceChoice
              selected={values.pricingMode === "custom"}
              title="Keep my own selling price"
              body="Checkout keeps the price you type. New deliveries update cost and quantity, and leave this price as it is."
              onSelect={() => onChange({ ...values, pricingMode: "custom" })}
            />
          </div>

          {needsManualPrice ? (
            <Field
              label={values.pricingMode === "follow" ? "Starting price (LKR)" : "Your selling price (LKR)"}
              hint={
                values.pricingMode === "follow"
                  ? "Cost is not known yet, so there is no suggested price. This starting price is replaced when stock cost is recorded."
                  : "This is the price customers pay. It stays until you change it."
              }
            >
              <Input
                className={cn(inputClass, "max-w-xs")}
                inputMode="decimal"
                placeholder="10000.00"
                aria-invalid={priceError ? true : undefined}
                value={values.price}
                onChange={(e) => onChange({ ...values, price: e.target.value })}
                required
              />
              {priceError ? <p className="text-sm text-destructive">{priceError}</p> : null}
            </Field>
          ) : (
            <p className="text-sm text-muted-foreground">
              Selling price will be{" "}
              <span className="font-semibold text-foreground">{formatLkr(quote.sellingPriceCents ?? 0)}</span>
              {values.pricingMode === "follow" ? " — the suggested price." : "."}
            </p>
          )}

          <PriceSummary quote={quote} />
        </div>
      </FormSection>

      <FormSection title="Attributes" description="Brand and battery size help staff find the right item.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Brand" hint="Optional. Used by inventory filters.">
            <Input
              className={inputClass}
              placeholder="e.g. Premier"
              value={values.brand}
              onChange={(e) => onChange({ ...values, brand: e.target.value })}
            />
          </Field>
          <Field label="Battery size" hint="For batteries, e.g. CR2032.">
            <Input
              className={inputClass}
              placeholder="CR2032"
              value={values.batterySize}
              onChange={(e) => onChange({ ...values, batterySize: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={values.isActive}
              onChange={(e) => onChange({ ...values, isActive: e.target.checked })}
            />
            Active in catalog
          </label>
        </div>
      </FormSection>

      <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={onCancel}>
            {cancelLabel}
          </Button>
        )}
        <Button
          type="submit"
          disabled={disabled || !values.categoryId}
          className="h-10 w-full rounded-xl font-semibold sm:w-auto sm:min-w-[180px]"
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function PriceChoice({
  selected,
  title,
  body,
  onSelect,
}: {
  selected: boolean;
  title: string;
  body: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "rounded-xl border p-3 text-left transition-colors",
        selected ? "border-primary bg-primary/5" : "border-border bg-white hover:bg-muted/40",
      )}
    >
      <span className="block text-sm font-semibold">{title}</span>
      <span className="mt-1 block text-xs leading-snug text-muted-foreground">{body}</span>
    </button>
  );
}

function PriceSummary({
  quote,
}: {
  quote: ReturnType<typeof quoteShelfPrice>;
}) {
  const markupLabel =
    quote.markupBps == null
      ? "Not set"
      : `${formatMarkupPercent(quote.markupBps)}%${quote.markupSource === "category" ? " from category" : ""}`;
  return (
    <dl className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-4 text-sm sm:grid-cols-2">
      <SummaryItem
        label="Unit cost"
        value={quote.unitCostCents != null ? formatLkr(quote.unitCostCents) : "Cost not available yet"}
      />
      <SummaryItem label="Target markup" value={markupLabel} />
      <SummaryItem
        label="Markup amount"
        value={quote.markupAmountCents != null ? formatLkr(quote.markupAmountCents) : "—"}
      />
      <SummaryItem
        label="Suggested selling price"
        value={quote.suggestedPriceCents != null ? formatLkr(quote.suggestedPriceCents) : "—"}
      />
      <SummaryItem
        label="Selling price to save"
        value={quote.sellingPriceCents != null ? formatLkr(quote.sellingPriceCents) : "Enter a price"}
      />
      <SummaryItem
        label="Expected profit per unit"
        value={quote.grossProfitCents != null ? formatLkr(quote.grossProfitCents) : "—"}
      />
    </dl>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="pos-surface p-4 sm:p-5">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-sm font-medium text-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function productMarkupPercentFromBps(bps: number | null | undefined): string {
  if (bps == null) return "";
  return (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2);
}

export { markupPercentInputError as productMarkupInputError } from "@/lib/products/markup";
