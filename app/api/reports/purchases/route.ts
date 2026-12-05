import { connectDb } from "@/lib/db/mongoose";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { buildPurchasesReport } from "@/lib/reports/purchases-summary";
import { businessTodayKey } from "@/lib/time/business-day";

export async function GET(request: Request) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  await connectDb();
  const date = new URL(request.url).searchParams.get("date") ?? businessTodayKey();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonError("VALIDATION", "Date must be YYYY-MM-DD", 400);
  }
  const report = await buildPurchasesReport(date);
  return jsonOk(report);
}