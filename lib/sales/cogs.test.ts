import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sumSaleLinesCogs } from "./cogs";

describe("sumSaleLinesCogs", () => {
  it("sums known costs and flags unknown lines", () => {
    const result = sumSaleLinesCogs([
      { quantity: 2, lineTotalCents: 10000, unitCostCents: 3000, costUnknown: false },
      { quantity: 1, lineTotalCents: 5000, costUnknown: true },
    ]);
    assert.equal(result.cogsCents, 6000);
    assert.equal(result.retailWithCostCents, 10000);
    assert.equal(result.retailMissingCostCents, 5000);
    assert.equal(result.linesMissingCost, 1);
  });
});