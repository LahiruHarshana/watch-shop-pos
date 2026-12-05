import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeSkuBarcode, skuBarcodeValue } from "./barcode";

describe("barcode value", () => {
  it("uppercases and trims like the API", () => {
    assert.equal(normalizeSkuBarcode("  wch-m-classic  "), "WCH-M-CLASSIC");
  });

  it("returns null for empty input", () => {
    assert.equal(skuBarcodeValue(""), null);
    assert.equal(skuBarcodeValue("   "), null);
  });

  it("returns normalized SKU", () => {
    assert.equal(skuBarcodeValue("bat-cr2032"), "BAT-CR2032");
  });
});