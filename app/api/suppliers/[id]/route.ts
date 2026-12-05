import { connectDb } from "@/lib/db/mongoose";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import {
  normalizeSupplierName,
  supplierNameError,
  supplierPhoneError,
} from "@/lib/suppliers/validate";
import { Supplier } from "@/models/Supplier";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const body = await request.json();
  const update: Record<string, unknown> = {};
  if ("name" in body) {
    const nameError = supplierNameError(body.name);
    if (nameError) return jsonError("VALIDATION", nameError, 400);
    update.name = normalizeSupplierName(body.name);
  }
  if ("phone" in body) {
    const phoneError = supplierPhoneError(body.phone);
    if (phoneError) return jsonError("VALIDATION", phoneError, 400);
    update.phone = body.phone?.trim() || undefined;
  }
  if ("note" in body) update.note = body.note?.trim() || undefined;
  if ("isActive" in body) update.isActive = Boolean(body.isActive);

  const supplier = await Supplier.findByIdAndUpdate(id, update, { new: true }).lean();
  if (!supplier) return jsonError("NOT_FOUND", "Supplier not found", 404);
  return jsonOk(supplier);
}