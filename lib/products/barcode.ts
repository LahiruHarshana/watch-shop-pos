/** Code 128 value for labels and scanners — same normalization as saved SKU. */

export function normalizeSkuBarcode(value: string): string {
  return value.trim().toUpperCase();
}

export function skuBarcodeValue(value: string | null | undefined): string | null {
  if (value == null) return null;
  const normalized = normalizeSkuBarcode(value);
  return normalized.length > 0 ? normalized : null;
}