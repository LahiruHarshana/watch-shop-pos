import { customerNameError, normalizeCustomerName } from "@/lib/repairs/customer-name";
import { normalizeSriLankaPhone, phoneError } from "@/lib/repairs/phone";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function customerEmailError(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !EMAIL_PATTERN.test(value.trim())) {
    return "Enter a valid email address or leave it blank.";
  }
  return null;
}

export function customerInputError(input: {
  name?: unknown;
  phone?: unknown;
  email?: unknown;
}): string | null {
  const nameErr = customerNameError(input.name);
  if (nameErr) return nameErr;
  if ("phone" in input && input.phone != null && String(input.phone).trim()) {
    const err = phoneError(input.phone);
    if (err) return err;
  }
  const emailErr = customerEmailError(input.email);
  if (emailErr) return emailErr;
  return null;
}

export function normalizeCustomerInput(input: {
  name: unknown;
  phone?: unknown;
  email?: unknown;
  address?: unknown;
  notes?: unknown;
}) {
  const name = normalizeCustomerName(input.name);
  const phoneRaw = typeof input.phone === "string" ? input.phone.trim() : "";
  return {
    name: name!,
    phone: phoneRaw ? normalizeSriLankaPhone(input.phone) : undefined,
    email: typeof input.email === "string" && input.email.trim() ? input.email.trim().toLowerCase() : undefined,
    address: typeof input.address === "string" && input.address.trim() ? input.address.trim() : undefined,
    notes: typeof input.notes === "string" && input.notes.trim() ? input.notes.trim() : undefined,
  };
}

export function salePaymentStatus(paidCents: number, creditCents: number): "paid" | "partial" | "credit" {
  if (creditCents <= 0) return "paid";
  if (paidCents <= 0) return "credit";
  return "partial";
}