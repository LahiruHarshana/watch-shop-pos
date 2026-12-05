import { connectDb } from "@/lib/db/mongoose";
import { requireRole, requireSession } from "@/lib/api/auth-guard";
import { jsonError, jsonOk, jsonPaginated } from "@/lib/api/response";
import { buildPaginationMeta, parsePagination } from "@/lib/api/pagination";
import { customerInputError, normalizeCustomerInput } from "@/lib/customers/validate";
import { generateCustomerNumber } from "@/lib/ids/generate";
import { Customer } from "@/models/Customer";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  const { response } = await requireSession();
  if (response) return response;
  await connectDb();
  const { searchParams } = new URL(request.url);
  const { page, limit, skip } = parsePagination(searchParams, { defaultLimit: 20, maxLimit: 100 });
  const q = searchParams.get("q")?.trim();
  const owingOnly = searchParams.get("owing") === "true";

  const filter: Record<string, unknown> = {};
  if (owingOnly) filter.outstandingCents = { $gt: 0 };
  if (q) {
    const pattern = escapeRegex(q);
    const regex = { $regex: pattern, $options: "i" };
    filter.$or = [{ name: regex }, { phone: regex }, { customerNumber: regex }];
  }

  const [total, customers] = await Promise.all([
    Customer.countDocuments(filter),
    Customer.find(filter).sort({ outstandingCents: -1, name: 1 }).skip(skip).limit(limit).lean(),
  ]);
  return jsonPaginated(customers, buildPaginationMeta(page, limit, total));
}

export async function POST(request: Request) {
  const { response } = await requireRole(["admin", "cashier"]);
  if (response) return response;
  await connectDb();
  const body = await request.json();
  const inputError = customerInputError(body);
  if (inputError) return jsonError("VALIDATION", inputError, 400);
  const normalized = normalizeCustomerInput(body);
  if (normalized.phone) {
    const exists = await Customer.findOne({ phone: normalized.phone }).lean();
    if (exists) return jsonError("CONFLICT", "A customer with this phone number already exists.", 409);
  }
  try {
    const customer = await Customer.create({
      customerNumber: await generateCustomerNumber(),
      ...normalized,
      outstandingCents: 0,
    });
    return jsonOk(customer, 201);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return jsonError("CONFLICT", "A customer with this phone number already exists.", 409);
    }
    throw error;
  }
}