import { connectDb } from "@/lib/db/mongoose";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError, jsonOk } from "@/lib/api/response";
import { buildPeriodReport } from "@/lib/reports/period-summary";
import { reportPeriodForPreset } from "@/lib/reports/period-presets";
import { businessTodayKey } from "@/lib/time/business-day";

export async function GET(request: Request) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  await connectDb();
  const { searchParams } = new URL(request.url);
  let from = searchParams.get("from")?.trim();
  let to = searchParams.get("to")?.trim();
  const preset = searchParams.get("preset");
  if (!from || !to) {
    const range = reportPeriodForPreset(
      preset === "week" || preset === "month" || preset === "year" || preset === "custom"
        ? preset
        : "today",
      from && to ? { from, to } : undefined,
    );
    from = range.from;
    to = range.to;
  }
  if (!from || !to) {
    const today = businessTodayKey();
    from = today;
    to = today;
  }
  try {
    return jsonOk(await buildPeriodReport(from, to));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid date range";
    return jsonError("VALIDATION", message, 400);
  }
}