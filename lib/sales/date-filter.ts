import { addBusinessDays, businessDayRange, businessTodayKey } from "@/lib/time/business-day";

export const MAX_SALE_DATE_RANGE_DAYS = 366;

export type SaleDateFilterInput = {
  date?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
};

export type SaleDatePreset = "all" | "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

export function saleDateRangeForPreset(
  preset: SaleDatePreset,
  custom?: { from: string; to: string },
): { from: string; to: string } | null {
  if (preset === "all") return null;
  if (preset === "custom") {
    if (!custom?.from || !custom?.to) return null;
    return { from: custom.from, to: custom.to };
  }
  const today = businessTodayKey();
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const day = addBusinessDays(today, -1);
      return { from: day, to: day };
    }
    case "7d":
      return { from: addBusinessDays(today, -6), to: today };
    case "30d":
      return { from: addBusinessDays(today, -29), to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    default:
      return null;
  }
}

function assertDateKey(value: string, field: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${field} must be YYYY-MM-DD`);
  }
  businessDayRange(value);
}

/** MongoDB `createdAt` bounds for sales list filters (Colombo calendar days). */
export function saleCreatedAtFilter(input: SaleDateFilterInput): { $gte: Date; $lte: Date } | null {
  const from = input.dateFrom?.trim() || null;
  const to = input.dateTo?.trim() || null;
  const legacyDay = input.date?.trim() || null;

  if (from || to) {
    if (from) assertDateKey(from, "dateFrom");
    if (to) assertDateKey(to, "dateTo");
    if (from && to) {
      const endDay = businessDayRange(to).end;
      const startDay = businessDayRange(from).start;
      if (startDay > endDay) {
        throw new Error("dateFrom must be on or before dateTo");
      }
      const spanDays =
        Math.floor((endDay.getTime() - startDay.getTime()) / (24 * 60 * 60 * 1000)) + 1;
      if (spanDays > MAX_SALE_DATE_RANGE_DAYS) {
        throw new Error(`Date range cannot exceed ${MAX_SALE_DATE_RANGE_DAYS} days`);
      }
      return { $gte: startDay, $lte: endDay };
    }
    if (from && !to) {
      return { $gte: businessDayRange(from).start, $lte: businessDayRange(from).end };
    }
    if (!from && to) {
      return { $gte: new Date(0), $lte: businessDayRange(to).end };
    }
    return null;
  }

  if (legacyDay) {
    assertDateKey(legacyDay, "date");
    const { start, end } = businessDayRange(legacyDay);
    return { $gte: start, $lte: end };
  }

  return null;
}

export function formatSaleDateRangeLabel(from: string, to: string): string {
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: "Asia/Colombo",
    month: "short",
    day: "numeric",
    year: "numeric",
  };
  const start = businessDayRange(from).start;
  const end = businessDayRange(to).start;
  const f = new Intl.DateTimeFormat("en-LK", opts).format(start);
  if (from === to) return f;
  const t = new Intl.DateTimeFormat("en-LK", opts).format(end);
  return `${f} – ${t}`;
}