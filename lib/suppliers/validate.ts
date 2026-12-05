const NAME_MAX = 80;

export function supplierNameError(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "Enter a supplier name.";
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length > NAME_MAX) return "Keep the supplier name to 80 characters.";
  if (!/\p{L}/u.test(name)) return "Enter a supplier name with letters.";
  return null;
}

export function normalizeSupplierName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function supplierPhoneError(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return "Enter a valid phone number.";
  const phone = value.trim();
  if (phone.length > 40) return "Keep the phone number to 40 characters.";
  return null;
}