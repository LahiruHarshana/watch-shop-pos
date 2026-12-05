import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { salePaymentStatus } from "@/lib/customers/validate";
import { parseSaleCreditPayment } from "./credit-payment";

describe("parseSaleCreditPayment", () => {
  it("accepts a full cash sale when a customer is attached", () => {
    const parsed = parseSaleCreditPayment({
      totalCents: 10_000,
      payments: [{ amountCents: 10_000 }],
      customerId: "cust1",
    });
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.paidCents, 10_000);
      assert.equal(parsed.creditCents, 0);
    }
  });

  it("rejects a cash sale with no customer", () => {
    const parsed = parseSaleCreditPayment({
      totalCents: 10_000,
      payments: [{ amountCents: 10_000 }],
    });
    assert.equal(parsed.ok, false);
  });

  it("accepts partial pay and credit with a customer", () => {
    const parsed = parseSaleCreditPayment({
      totalCents: 25_000,
      payments: [{ amountCents: 5_000 }],
      paidCents: 5_000,
      creditCents: 20_000,
      customerId: "cust1",
    });
    assert.equal(parsed.ok, true);
  });

  it("rejects credit without a customer", () => {
    const parsed = parseSaleCreditPayment({
      totalCents: 25_000,
      payments: [],
      paidCents: 0,
      creditCents: 25_000,
    });
    assert.equal(parsed.ok, false);
  });
});

describe("salePaymentStatus", () => {
  it("labels paid, partial, and credit", () => {
    assert.equal(salePaymentStatus(10_000, 0), "paid");
    assert.equal(salePaymentStatus(5_000, 5_000), "partial");
    assert.equal(salePaymentStatus(0, 10_000), "credit");
  });
});