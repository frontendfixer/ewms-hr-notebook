/**
 * The weekly rest day: Sunday for most staff, but rostered staff may rest on
 * any weekday. Values follow `Date.getDay()` (0 = Sunday … 6 = Saturday).
 * Client-safe: no database access here.
 */
export const DEFAULT_REST_WEEKDAY = 0;

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** A stored setting value as a weekday, falling back to Sunday. */
export function parseRestWeekday(value: string | null | undefined): number {
  if (value == null || value === "") return DEFAULT_REST_WEEKDAY;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : DEFAULT_REST_WEEKDAY;
}

export function isRestWeekday(date: Date, restWeekday: number): boolean {
  return date.getDay() === restWeekday;
}
