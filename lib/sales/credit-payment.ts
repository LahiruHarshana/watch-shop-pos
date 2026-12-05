export function parseSaleCreditPayment(input: {
  totalCents: number;
  payments?: { amountCents: number }[];
  paidCents?: unknown;
  creditCents?: unknown;
  customerId?: unknown;
}): { ok: true; paidCents: number; creditCents: number } | { ok: false; message: string } {
  const paymentSum = (input.payments ?? []).reduce((s, p) => s + (p.amountCents ?? 0), 0);
  let paidCents =
    typeof input.paidCents === "number" && Number.isInteger(input.paidCents) ? input.paidCents : paymentSum;
  let creditCents =
    typeof input.creditCents === "number" && Number.isInteger(input.creditCents) ? input.creditCents : 0;

  if (input.creditCents == null && input.paidCents == null) {
    paidCents = paymentSum;
    creditCents = Math.max(0, input.totalCents - paidCents);
  }

  if (paidCents < 0 || creditCents < 0) {
    return { ok: false, message: "Paid and credit amounts cannot be negative." };
  }
  if (paidCents + creditCents !== input.totalCents) {
    return { ok: false, message: "Paid amount plus credit must equal the sale total." };
  }
  if (paymentSum !== paidCents) {
    return { ok: false, message: "Payment lines must equal the amount paid now." };
  }
  if (!input.customerId) {
    return { ok: false, message: "Select or add a customer before completing the sale." };
  }
  return { ok: true, paidCents, creditCents };
}