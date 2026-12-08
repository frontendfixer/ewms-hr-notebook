// Pure locale settings: no React, no Next, so lib code and unit tests can import it.

export const LOCALES = ["en", "hi"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie that holds the user's chosen language; written only by the language picker. */
export const LOCALE_COOKIE = "locale";

/** Each language in its own script, so a user can find theirs whatever language the page is in. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * BCP 47 tag handed to `Intl`. Hindi keeps Latin digits (`nu-latn`): amounts and dates are copied
 * into HRMS and bills, which use them. Month and weekday names are still Devanagari.
 */
export function intlLocale(locale: Locale): string {
  return locale === "hi" ? "hi-IN-u-nu-latn" : "en-IN";
}

// RFC 9110 grammar: a language range is 1-8 letters then `-` subtags of 1-8 letters/digits (or `*`);
// a weight is `0`-`1` with at most three decimals, and nothing above 1.
const LANGUAGE_RANGE = /^(?:[a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)$/i;
const WEIGHT = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

/**
 * The best supported locale for an `Accept-Language` header, honouring the browser's own order
 * (`en-IN,hi;q=0.9` is English; equal weights keep header order). Malformed entries are skipped,
 * never guessed at. Null when none of its languages is supported.
 */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale | null {
  if (!acceptLanguage) return null;
  const ranked: { primary: string; weight: number; index: number }[] = [];
  acceptLanguage.split(",").forEach((entry, index) => {
    const [range, ...params] = entry.split(";").map((part) => part.trim());
    if (!LANGUAGE_RANGE.test(range)) return;
    let weight = 1;
    if (params.length > 0) {
      const match = /^q=(.*)$/i.exec(params[0]);
      if (params.length > 1 || !match || !WEIGHT.test(match[1])) return;
      weight = Number(match[1]);
    }
    if (weight > 0) ranked.push({ primary: range.toLowerCase().split("-")[0], weight, index });
  });
  ranked.sort((a, b) => b.weight - a.weight || a.index - b.index);
  return ranked.map((entry) => entry.primary).find(isLocale) ?? null;
}
