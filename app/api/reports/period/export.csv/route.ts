import { connectDb } from "@/lib/db/mongoose";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError } from "@/lib/api/response";
import { periodReportCsvRows } from "@/lib/reports/period-export";
import { buildPeriodReport } from "@/lib/reports/period-summary";

function csvEscape(value: string | number) {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export async function GET(request: Request) {
  const { response } = await requireRole(["admin"]);
  if (response) return response;
  await connectDb();
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from")?.trim();
  const to = searchParams.get("to")?.trim();
  if (!from || !to) {
    return jsonError("VALIDATION", "from and to are required (YYYY-MM-DD)", 400);
  }
  try {
    const report = await buildPeriodReport(from, to);
    const body = periodReportCsvRows(report)
      .map((row) => row.map(csvEscape).join(","))
      .join("\n");
    const filename = from === to ? `report-${from}` : `report-${from}-to-${to}`;
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid date range";
    return jsonError("VALIDATION", message, 400);
  }
}