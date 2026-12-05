import { addBusinessDays, businessDayRange, businessTodayKey, BUSINESS_TIME_ZONE } from "@/lib/time/business-day";
import { MAX_SALE_DATE_RANGE_DAYS } from "@/lib/sales/date-filter";

export type ReportPeriodPreset = "today" | "week" | "month" | "year" | "custom";

export function mondayOfBusinessWeek(dateStr: string): string {
  const { start } = businessDayRange(dateStr);
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    weekday: "short",
  }).format(start);
  const offsets: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  return addBusinessDays(dateStr, -(offsets[short] ?? 0));
}

export function countBusinessDaysInclusive(from: string, to: string): number {
  const start = businessDayRange(from).start;
  const end = businessDayRange(to).end;
  return Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
}

export function reportPeriodForPreset(
  preset: ReportPeriodPreset,
  custom?: { from: string; to: string },
): { from: string; to: string } {
  const today = businessTodayKey();
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "week":
      return { from: mondayOfBusinessWeek(today), to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "custom":
      if (!custom?.from || !custom?.to) {
        return { from: today, to: today };
      }
      return { from: custom.from, to: custom.to };
    default:
      return { from: today, to: today };
  }
}

export function previousPeriodBounds(from: string, to: string): { from: string; to: string } {
  const days = countBusinessDaysInclusive(from, to);
  const prevTo = addBusinessDays(from, -1);
  const prevFrom = addBusinessDays(from, -days);
  return { from: prevFrom, to: prevTo };
}

export function assertValidPeriod(from: string, to: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    throw new Error("from and to must be YYYY-MM-DD");
  }
  const start = businessDayRange(from).start;
  const end = businessDayRange(to).end;
  if (start > end) {
    throw new Error("from must be on or before to");
  }
  const span = countBusinessDaysInclusive(from, to);
  if (span > MAX_SALE_DATE_RANGE_DAYS) {
    throw new Error(`Date range cannot exceed ${MAX_SALE_DATE_RANGE_DAYS} days`);
  }
  return { start, end };
}