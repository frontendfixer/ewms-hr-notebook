import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { DEFAULT_LOCALE, intlLocale, type Locale } from "@/i18n/config";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** One formatter per locale and options: building an `Intl` object costs far more than using one. */
const formatters = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();
function dateFormat(locale: Locale, key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const id = `d:${locale}:${key}`;
  let f = formatters.get(id);
  if (!f) formatters.set(id, (f = new Intl.DateTimeFormat(intlLocale(locale), options)));
  return f as Intl.DateTimeFormat;
}
function numberFormat(locale: Locale, key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const id = `n:${locale}:${key}`;
  let f = formatters.get(id);
  if (!f) formatters.set(id, (f = new Intl.NumberFormat(intlLocale(locale), options)));
  return f as Intl.NumberFormat;
}
/** Cached `Intl.DateTimeFormat` for other lib modules (month names, tiles ...). */
export const cachedDateFormat = dateFormat;

export function formatCurrency(amount: number, locale: Locale = DEFAULT_LOCALE): string {
  return numberFormat(locale, "inr0", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Currency with paise, for statements where per-entry amounts must add up. */
export function formatCurrencyExact(amount: number, locale: Locale = DEFAULT_LOCALE): string {
  return numberFormat(locale, "inr2", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** All user-facing dates are shown in Indian Standard Time. */
export const APP_TIME_ZONE = "Asia/Kolkata";

export function formatDate(date: Date | string, locale: Locale = DEFAULT_LOCALE): string {
  return dateFormat(locale, "date", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(date));
}

export function formatMonthYear(date: Date | string, locale: Locale = DEFAULT_LOCALE): string {
  return dateFormat(locale, "monthYear", {
    month: "long",
    year: "numeric",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(date));
}

/** Whole calendar days from `date` to `now`, in India time (0 = same day). */
export function daysSince(date: Date | string, now: Date = new Date()): number {
  return Math.round((Date.parse(dayKey(now)) - Date.parse(dayKey(date))) / 86_400_000);
}

/** "Sat, 7 Nov": the weekday matters when checking a duty or journey against a roster. */
export function formatDayWithWeekday(date: Date | string, locale: Locale = DEFAULT_LOCALE): string {
  return dateFormat(locale, "dayWeekday", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(date));
}

export function formatShortDate(date: Date | string, locale: Locale = DEFAULT_LOCALE): string {
  return dateFormat(locale, "short", {
    day: "numeric",
    month: "short",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(date));
}

/** `YYYY-MM-DD` for an instant, as seen in India. */
const keyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE });
export function dayKey(date: Date | string): string {
  return keyFormat.format(new Date(date));
}

/**
 * Today's calendar date in India. The server runs in UTC, so between midnight and 05:30 IST its own
 * `getMonth()`/`getDate()` still say yesterday: every "this month", "this year" and "today" cutoff
 * starts from this instead. `month` is 1-12.
 */
export function indiaDate(now: Date = new Date()): { year: number; month: number; day: number } {
  const [year, month, day] = dayKey(now).split("-").map(Number);
  return { year, month, day };
}

/**
 * Dates are stored as server-local midnights (UTC midnight: the server runs with TZ=UTC), so the
 * bounds of India's current day, month and year are built the same way, from India's calendar.
 * `monthOffset` of 1 is the first of next month.
 */
export function indiaDayStart(now: Date = new Date()): Date {
  const { year, month, day } = indiaDate(now);
  return new Date(year, month - 1, day);
}
export function indiaMonthStart(now: Date = new Date(), monthOffset = 0): Date {
  const { year, month } = indiaDate(now);
  return new Date(year, month - 1 + monthOffset, 1);
}
export function indiaYearStart(now: Date = new Date()): Date {
  return new Date(indiaDate(now).year, 0, 1);
}

/** A day range as compactly as it reads: "7 Dec", "3–5 Dec", "28 Nov – 2 Dec", or with years when they differ. */
export function formatDateRange(
  start: Date | string,
  end: Date | string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const a = dayKey(start);
  const b = dayKey(end);
  if (a === b) return formatShortDate(start, locale);
  if (a.slice(0, 7) === b.slice(0, 7)) {
    const day = dateFormat(locale, "day", { day: "numeric", timeZone: APP_TIME_ZONE });
    return `${day.format(new Date(start))}–${formatShortDate(end, locale)}`;
  }
  if (a.slice(0, 4) === b.slice(0, 4)) {
    return `${formatShortDate(start, locale)} – ${formatShortDate(end, locale)}`;
  }
  return `${formatDate(start, locale)} – ${formatDate(end, locale)}`;
}

/** A count or amount with the locale's grouping (Latin digits in both languages, D3). */
export function formatNumber(value: number, locale: Locale = DEFAULT_LOCALE): string {
  return value.toLocaleString(intlLocale(locale));
}

/** Floats from the ledger (0.5 CR, 9.6 h) lose their noise but keep the half. */
export function trimNumber(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function isSunday(date: Date): boolean {
  return date.getDay() === 0;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function eachDayInclusive(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const cursor = startOfDay(start);
  const last = startOfDay(end);
  if (cursor > last) return days;
  while (cursor <= last) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function getFinancialYearStart(year?: number): Date {
  const now = new Date();
  const y = year ?? now.getFullYear();
  const fyStart = new Date(y, 3, 1);
  if (now < fyStart && !year) {
    return new Date(y - 1, 3, 1);
  }
  return fyStart;
}
