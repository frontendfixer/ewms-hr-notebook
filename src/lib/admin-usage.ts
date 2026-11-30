// How much each account is used, for the admin overview: counts only. Admins see
// how many items a person added and when they last added one, never what the
// items are, so none of the entries' content (titles, dates, amounts, types)
// reaches the admin pages.

/**
 * What counts as "an item added": the four things people record by hand. The
 * events derived from them (CR credit issued/consumed, claim status changes,
 * settlements, opening balances, voids) are not separate acts. Edits replace the
 * old entry and deletes void it, so counting live entries (voidedAt null) keeps
 * both from inflating the numbers.
 */
export const ITEM_EVENT_TYPES = [
  "HOLIDAY_WORK_RECORDED",
  "LEAVE_RECORDED",
  "NIGHT_DUTY_RECORDED",
  "TRAVEL_RECORDED",
] as const;

/** The overview's period switch: the one the list shows (and filters "No items" by). */
export const ADMIN_PERIODS = ["month", "year", "all"] as const;
export type AdminPeriod = (typeof ADMIN_PERIODS)[number];
export const DEFAULT_PERIOD: AdminPeriod = "month";

export const PERIOD_LABELS: Record<AdminPeriod, { short: string; phrase: string }> = {
  month: { short: "Month", phrase: "this month" },
  year: { short: "Year", phrase: "this year" },
  all: { short: "All", phrase: "all time" },
};

/** `?period=` as a known period; anything else (missing, repeated, misspelt) is the default. */
export function parsePeriod(value: unknown): AdminPeriod {
  const raw = Array.isArray(value) ? value[0] : value;
  return ADMIN_PERIODS.find((p) => p === raw) ?? DEFAULT_PERIOD;
}

// India has no daylight saving, so a fixed offset is exact for APP_TIME_ZONE.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Start of the current month or year in the app's time zone (the first moment
 * of the 1st, as a UTC instant), or null for "all time". "This month" means the
 * calendar month in India, not the server's UTC month.
 */
export function periodStart(period: AdminPeriod, now: Date = new Date()): Date | null {
  if (period === "all") return null;
  const local = new Date(now.getTime() + IST_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = period === "month" ? local.getUTCMonth() : 0;
  return new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS);
}
