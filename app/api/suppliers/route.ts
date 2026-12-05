import { connectDb } from "@/lib/db/mongoose";
import { requireRole, requireSession } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import {
  normalizeSupplierName,
  supplierNameError,
  supplierPhoneError,
} from "@/lib/suppliers/validate";
import { Supplier } from "@/models/Supplier";

export async function GET(request: Request) {
  const { user, response } = await requireSession();
  if (response) return response;
  await connectDb();
  const includeInactive = user?.role === "admin" && new URL(request.url).searchParams.get("all") === "true";
  const filter = includeInactive ? {} : { isActive: true };
  const suppliers = await Supplier.find(filter).sort({ name: 1 }).lean();
  return jsonOk(suppliers);
}

export async function POST(request: Request) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  await connectDb();
  const body = await request.json();
  const nameError = supplierNameError(body.name);
  if (nameError) return jsonError("VALIDATION", nameError, 400);
  const phoneError = supplierPhoneError(body.phone);
  if (phoneError) return jsonError("VALIDATION", phoneError, 400);
  const name = normalizeSupplierName(body.name);
  const existing = await Supplier.findOne({
    name: { $regex: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
  });
  if (existing) {
    return jsonError("CONFLICT", "A supplier with this name already exists.", 409);
  }
  const supplier = await Supplier.create({
    name,
    phone: body.phone?.trim() || undefined,
    note: body.note?.trim() || undefined,
    isActive: body.isActive !== false,
  });
  return jsonOk(supplier, 201);
}