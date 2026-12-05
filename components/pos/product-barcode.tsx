"use client";

import { useEffect, useId, useRef } from "react";
import JsBarcode from "jsbarcode";
import { Button } from "@/components/ui/button";
import { skuBarcodeValue } from "@/lib/products/barcode";
import { cn } from "@/lib/utils";

type ProductBarcodeProps = {
  sku: string;
  productName?: string;
  priceLabel?: string;
  className?: string;
};

export function ProductBarcode({ sku, productName, priceLabel, className }: ProductBarcodeProps) {
  const code = skuBarcodeValue(sku);
  const svgId = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !code) {
      if (svg) svg.innerHTML = "";
      return;
    }
    try {
      JsBarcode(svg, code, {
        format: "CODE128",
        displayValue: true,
        fontSize: 14,
        height: 56,
        margin: 8,
        width: 1.4,
      });
    } catch {
      svg.innerHTML = "";
    }
  }, [code]);

  function printLabel() {
    if (!code) return;
    const win = window.open("", "_blank", "noopener,noreferrer,width=420,height=560");
    if (!win) return;
    const title = (productName?.trim() || code).replace(/</g, "&lt;");
    const price = priceLabel ? `<p style="margin:4px 0 0;font-size:14px;">${priceLabel.replace(/</g, "&lt;")}</p>` : "";
    const svgMarkup = svgRef.current?.outerHTML ?? "";
    win.document.write(`<!doctype html><html><head><title>${title}</title>
<style>
@page { size: auto; margin: 12mm; }
body { font-family: system-ui, sans-serif; text-align: center; padding: 16px; }
h1 { font-size: 16px; margin: 0 0 12px; font-weight: 600; }
svg { max-width: 100%; height: auto; }
</style></head><body>
<h1>${title}</h1>
${price}
<div style="margin-top:8px;">${svgMarkup}</div>
<script>window.onload = () => { window.print(); };</script>
</body></html>`);
    win.document.close();
  }

  if (!code) {
    return (
      <p className={cn("rounded-xl border border-dashed border-border/80 bg-muted/20 px-3 py-4 text-xs text-muted-foreground", className)}>
        Enter a SKU to generate a Code 128 barcode for shelf labels and scanners.
      </p>
    );
  }

  return (
    <div className={cn("rounded-xl border border-border/70 bg-white p-3", className)}>
      <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Shelf barcode (Code 128)
      </p>
      <svg id={svgId} ref={svgRef} role="img" aria-label={`Barcode ${code}`} className="mx-auto max-w-full" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-muted-foreground">{code}</p>
        <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg" onClick={printLabel}>
          Print label
        </Button>
      </div>
    </div>
  );
}