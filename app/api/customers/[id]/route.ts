import { connectDb } from "@/lib/db/mongoose";
import { requireRole, requireSession } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { customerInputError, normalizeCustomerInput } from "@/lib/customers/validate";
import { loadCustomerDetail } from "@/lib/customers/detail-load";
import { Customer } from "@/models/Customer";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const detail = await loadCustomerDetail(id);
  if (!detail) return jsonError("NOT_FOUND", "Customer not found", 404);
  return jsonOk(detail);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  const { id } = await params;
  await connectDb();
  const body = await request.json();
  const inputError = customerInputError(body);
  if (inputError) return jsonError("VALIDATION", inputError, 400);
  const normalized = normalizeCustomerInput(body);
  if (normalized.phone) {
    const exists = await Customer.findOne({ phone: normalized.phone, _id: { $ne: id } }).lean();
    if (exists) return jsonError("CONFLICT", "Another customer uses this phone number.", 409);
  }
  const customer = await Customer.findByIdAndUpdate(id, normalized, { new: true }).lean();
  if (!customer) return jsonError("NOT_FOUND", "Customer not found", 404);
  return jsonOk(customer);
}