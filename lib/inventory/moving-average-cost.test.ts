import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  averageAfterVoidReturn,
  nextMovingAverageCostCents,
  purchaseUnitCostCents,
} from "./moving-average-cost";

describe("moving-average-cost", () => {
  it("computes unit cost from delivery total", () => {
    assert.equal(purchaseUnitCostCents(24000, 24), 1000);
  });

  it("sets average on first receipt", () => {
    assert.equal(nextMovingAverageCostCents(0, undefined, 10, 50000), 5000);
  });

  it("blends prior stock with a new delivery", () => {
    assert.equal(nextMovingAverageCostCents(10, 5000, 10, 60000), 5500);
  });

  it("restores average after void return", () => {
    assert.equal(averageAfterVoidReturn(8, 5000, 2, 4000), 4800);
  });
});