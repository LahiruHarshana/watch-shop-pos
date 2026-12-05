import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  openingQuantityError,
  openingTotalCostError,
  openingUnitCostCents,
  quoteShelfPrice,
  shelfPriceAfterCostChange,
} from "./opening-price";

describe("opening stock cost", () => {
  it("divides total cost by quantity", () => {
    assert.equal(openingUnitCostCents(20, 10_000_000), 500_000);
  });

  it("rejects a fractional quantity and a missing cost when stock exists", () => {
    assert.ok(openingQuantityError("20.5"));
    assert.equal(openingQuantityError("0"), null);
    assert.ok(openingTotalCostError(20, ""));
    assert.ok(openingTotalCostError(20, "0"));
    assert.equal(openingTotalCostError(0, ""), null);
  });
});

describe("suggested selling price", () => {
  it("applies 40% markup on a LKR 5,000 unit cost", () => {
    const quote = quoteShelfPrice({
      unitCostCents: 500_000,
      productMarkupBps: 4000,
      pricingMode: "follow",
      customPriceCents: null,
    });
    assert.equal(quote.suggestedPriceCents, 700_000);
    assert.equal(quote.markupAmountCents, 200_000);
    assert.equal(quote.sellingPriceCents, 700_000);
    assert.equal(quote.grossProfitCents, 200_000);
    assert.equal(quote.markupSource, "product");
  });

  it("inherits the category markup when the product markup is blank", () => {
    const quote = quoteShelfPrice({
      unitCostCents: 500_000,
      categoryMarkupBps: 3000,
      pricingMode: "follow",
      customPriceCents: null,
    });
    assert.equal(quote.markupSource, "category");
    assert.equal(quote.suggestedPriceCents, 650_000);
  });

  it("keeps a custom price and still shows the suggestion", () => {
    const quote = quoteShelfPrice({
      unitCostCents: 500_000,
      productMarkupBps: 4000,
      pricingMode: "custom",
      customPriceCents: 1_000_000,
    });
    assert.equal(quote.suggestedPriceCents, 700_000);
    assert.equal(quote.sellingPriceCents, 1_000_000);
    assert.equal(quote.grossProfitCents, 500_000);
  });

  it("reports cost as unavailable when quantity is zero", () => {
    const quote = quoteShelfPrice({
      unitCostCents: openingUnitCostCents(0, 0),
      productMarkupBps: 4000,
      pricingMode: "follow",
      customPriceCents: 1_000_000,
    });
    assert.equal(quote.unitCostCents, null);
    assert.equal(quote.suggestedPriceCents, null);
    assert.equal(quote.sellingPriceCents, 1_000_000);
  });
});

describe("later deliveries", () => {
  it("updates the shelf price when the product follows markup", () => {
    assert.equal(
      shelfPriceAfterCostChange({
        currentPriceCents: 700_000,
        priceLocked: false,
        unitCostCents: 600_000,
        markupBps: 4000,
      }),
      840_000,
    );
  });

  it("preserves a custom price when average cost changes", () => {
    assert.equal(
      shelfPriceAfterCostChange({
        currentPriceCents: 1_000_000,
        priceLocked: true,
        unitCostCents: 600_000,
        markupBps: 4000,
      }),
      1_000_000,
    );
  });

  it("leaves the price alone when there is no markup", () => {
    assert.equal(
      shelfPriceAfterCostChange({
        currentPriceCents: 1_000_000,
        priceLocked: false,
        unitCostCents: 600_000,
        markupBps: undefined,
      }),
      1_000_000,
    );
  });
});