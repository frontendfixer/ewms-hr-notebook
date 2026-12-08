import { format, parse } from "date-fns";
import { DEFAULT_LOCALE, intlLocale, type Locale } from "@/i18n/config";

const VALUE_FORMAT = "yyyy-MM-dd";
const DISPLAY_FORMAT = "d MMM yyyy";

/** Parse `yyyy-MM-dd` as local calendar date (no UTC shift). */
export function parseLocalDateValue(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const parsed = parse(value, VALUE_FORMAT, new Date());
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function formatLocalDateValue(date: Date | undefined): string {
  if (!date) return "";
  return format(date, VALUE_FORMAT);
}

export function formatDisplayDate(date: Date | undefined): string {
  if (!date) return "";
  return format(date, DISPLAY_FORMAT);
}

export function formatDisplayDateRange(
  from: Date | undefined,
  to: Date | undefined,
): string {
  if (!from) return "";
  if (!to || from.getTime() === to.getTime()) {
    return formatDisplayDate(from);
  }
  return `${formatDisplayDate(from)} – ${formatDisplayDate(to)}`;
}

/**
 * A local calendar date (what the pickers hold) in the active language: "7 Dec 2026" / "7 दिस॰ 2026".
 * No time zone is applied: the date is already the user's own calendar day. Latin digits in both (D3).
 */
export function formatLocalDisplayDate(date: Date, locale: Locale = DEFAULT_LOCALE): string {
  return cachedLocalFormat(locale).format(date);
}

export function formatLocalDisplayRange(
  from: Date,
  to: Date | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!to || from.getTime() === to.getTime()) return formatLocalDisplayDate(from, locale);
  return `${formatLocalDisplayDate(from, locale)} – ${formatLocalDisplayDate(to, locale)}`;
}

const localFormats = new Map<Locale, Intl.DateTimeFormat>();
const optionFormats = new Map<string, Intl.DateTimeFormat>();
function cachedFormat(locale: Locale, name: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}:${name}`;
  let f = optionFormats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), options);
    optionFormats.set(key, f);
  }
  return f;
}

function cachedLocalFormat(locale: Locale): Intl.DateTimeFormat {
  let f = localFormats.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", year: "numeric" });
    localFormats.set(locale, f);
  }
  return f;
}

/** The day number alone ("30"), for a list of dates that names the month once. */
export function formatLocalDay(date: Date, locale: Locale = DEFAULT_LOCALE): string {
  return cachedFormat(locale, "day", { day: "numeric" }).format(date);
}

/** Day and short month ("30 Dec" / "30 दिस॰") of a local calendar date. */
export function formatLocalShortDate(date: Date, locale: Locale = DEFAULT_LOCALE): string {
  return cachedFormat(locale, "short", { day: "numeric", month: "short" }).format(date);
}
