/**
 * The weekly rest day: Sunday for most staff, but rostered staff may rest on
 * any weekday. Values follow `Date.getDay()` (0 = Sunday … 6 = Saturday).
 * Client-safe: no database access here.
 */
import type { Locale } from "@/i18n/config";
import { cachedDateFormat } from "@/lib/utils";

export const DEFAULT_REST_WEEKDAY = 0;

/**
 * Full weekday name in the given language, from `Intl` (so Hindi names are never hand-written).
 * `day` follows `Date.getDay()`; out-of-range values wrap.
 */
export function weekdayName(day: number, locale: Locale): string {
  const index = Number.isFinite(day) ? ((Math.trunc(day) % 7) + 7) % 7 : 0;
  // 1 Jan 2023 was a Sunday; UTC keeps the weekday independent of the server's time zone.
  return cachedDateFormat(locale, "utcWeekday", { weekday: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2023, 0, 1 + index)),
  );
}

/** All seven names, Sunday first, in `Date.getDay()` order. */
export function weekdayNames(locale: Locale): string[] {
  return Array.from({ length: 7 }, (_, day) => weekdayName(day, locale));
}

const ENGLISH_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/**
 * The weekday a stored English name ("Sunday", as older CR entries keep in `dayLabel`) stands for,
 * as `Date.getDay()`; null for anything else (a holiday name, "Rest day").
 */
export function weekdayFromName(name: string | null | undefined): number | null {
  const index = ENGLISH_WEEKDAYS.indexOf((name ?? "").trim().toLowerCase());
  return index === -1 ? null : index;
}

/** A stored setting value as a weekday, falling back to Sunday. */
export function parseRestWeekday(value: string | null | undefined): number {
  if (value == null || value === "") return DEFAULT_REST_WEEKDAY;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : DEFAULT_REST_WEEKDAY;
}

export function isRestWeekday(date: Date, restWeekday: number): boolean {
  return date.getDay() === restWeekday;
}
