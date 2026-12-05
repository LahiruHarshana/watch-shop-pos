import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countBusinessDaysInclusive,
  previousPeriodBounds,
  reportPeriodForPreset,
} from "./period-presets";

describe("period-presets", () => {
  it("counts inclusive Colombo days", () => {
    assert.equal(countBusinessDaysInclusive("2026-11-01", "2026-11-01"), 1);
    assert.equal(countBusinessDaysInclusive("2026-11-01", "2026-11-03"), 3);
  });

  it("steps back one equal-length period", () => {
    const prev = previousPeriodBounds("2026-11-08", "2026-11-14");
    assert.equal(prev.to, "2026-11-07");
    assert.equal(prev.from, "2026-11-01");
  });

  it("month preset starts on first of month", () => {
    const range = reportPeriodForPreset("month");
    assert.ok(range.from.endsWith("-01"));
  });
});