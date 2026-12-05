import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  markupBpsFromPercentString,
  realizedMarkupBps,
  suggestedPriceCents,
} from "./markup";

describe("markup", () => {
  it("applies 30% markup on cost", () => {
    assert.equal(suggestedPriceCents(500000, 3000), 650000);
  });

  it("converts percent input to bps", () => {
    assert.equal(markupBpsFromPercentString("30"), 3000);
    assert.equal(markupBpsFromPercentString("12.5"), 1250);
  });

  it("computes realized markup on cost", () => {
    assert.equal(realizedMarkupBps(150000, 500000), 3000);
  });
});