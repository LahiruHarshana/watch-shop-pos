import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { connectDb } from "@/lib/db/mongoose";
import { requireRole } from "@/lib/api/auth-guard";
import { jsonError } from "@/lib/api/response";
import { periodReportPdfLines, periodReportTitle } from "@/lib/reports/period-export";
import { buildPeriodReport } from "@/lib/reports/period-summary";

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 11, fontFamily: "Helvetica" },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
});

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
  let report;
  try {
    report = await buildPeriodReport(from, to);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid date range";
    return jsonError("VALIDATION", message, 400);
  }
  const lines = periodReportPdfLines(report);
  const filename = from === to ? `report-${from}` : `report-${from}-to-${to}`;
  const buffer = await renderToBuffer(
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>Period report — {periodReportTitle(report)}</Text>
        <Text style={{ marginBottom: 12 }}>Asia/Colombo · {report.dayCount} days</Text>
        {lines.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text>{label}</Text>
            <Text>{value}</Text>
          </View>
        ))}
      </Page>
    </Document>,
  );
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}.pdf"`,
    },
  });
}