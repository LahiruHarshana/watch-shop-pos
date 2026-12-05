import { connection } from "next/server";
import { PeriodReport } from "@/components/pos/period-report";

export const instant = false;

export default async function ReportsPage() {
  await connection();
  return <PeriodReport />;
}