import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { saleCreatedAtFilter, saleDateRangeForPreset } from "./date-filter";

describe("saleCreatedAtFilter", () => {
  it("returns one Colombo day for legacy date", () => {
    const range = saleCreatedAtFilter({ date: "2026-10-28" });
    assert.ok(range);
    assert.equal(range!.$gte.toISOString(), "2026-10-27T18:30:00.000Z");
    assert.equal(range!.$lte.toISOString(), "2026-10-28T18:29:59.999Z");
  });

  it("returns inclusive span for dateFrom and dateTo", () => {
    const range = saleCreatedAtFilter({ dateFrom: "2026-10-26", dateTo: "2026-10-28" });
    assert.ok(range);
    assert.equal(range!.$gte.toISOString(), "2026-10-25T18:30:00.000Z");
    assert.equal(range!.$lte.toISOString(), "2026-10-28T18:29:59.999Z");
  });

  it("rejects from after to", () => {
    assert.throws(
      () => saleCreatedAtFilter({ dateFrom: "2026-10-30", dateTo: "2026-10-28" }),
      /dateFrom must be on or before dateTo/,
    );
  });
});

describe("saleDateRangeForPreset", () => {
  it("returns null for all", () => {
    assert.equal(saleDateRangeForPreset("all"), null);
  });

  it("returns custom range when provided", () => {
    assert.deepEqual(
      saleDateRangeForPreset("custom", { from: "2026-01-01", to: "2026-01-07" }),
      { from: "2026-01-01", to: "2026-01-07" },
    );
  });
});