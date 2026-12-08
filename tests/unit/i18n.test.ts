import { describe, expect, it } from "vitest";
import { LOCALES, intlLocale, isLocale, negotiateLocale } from "@/i18n/config";
import { ALLOWED_LATIN, GLOSSARY, GLOSSARY_EXEMPT_KEYS } from "@/i18n/glossary";
import { en } from "@/i18n/messages/en";
import { hi } from "@/i18n/messages/hi";
import { createTranslator, placeholdersOf, type Message, type Messages } from "@/i18n/translate";
import { loginErrorMessage } from "@/lib/login-errors";
import { formatCurrency, formatDate, formatDayWithWeekday } from "@/lib/utils";

const formsOf = (message: Message) =>
  typeof message === "string" ? [message] : [message.one, message.other];

const catalogs: Record<(typeof LOCALES)[number], Messages> = { en, hi };

describe("message catalogs", () => {
  it("have the same keys in every language", () => {
    for (const locale of LOCALES) {
      expect(Object.keys(catalogs[locale]).sort(), locale).toEqual(Object.keys(en).sort());
    }
  });

  it("use the same {placeholders} in every language, form by form", () => {
    const forms = (message: Message) =>
      typeof message === "string"
        ? { text: placeholdersOf(message) }
        : { one: placeholdersOf(message.one), other: placeholdersOf(message.other) };
    for (const [key, message] of Object.entries(en) as [keyof typeof en, Message][]) {
      for (const locale of LOCALES) {
        const other = catalogs[locale][key];
        // Same shape (string vs one/other) and, per plural form, the same placeholders.
        expect(typeof other, `${locale}:${key} shape`).toBe(typeof message);
        expect(forms(other), `${locale}:${key}`).toEqual(forms(message));
      }
    }
  });

  it("have no blank text", () => {
    for (const locale of LOCALES) {
      for (const [key, message] of Object.entries(catalogs[locale]) as [string, Message][]) {
        for (const text of formsOf(message)) expect(text.trim(), `${locale}:${key}`).not.toBe("");
      }
    }
  });

  it("keeps Hindi in Devanagari: no Latin or other scripts, no Devanagari digits", () => {
    // ALLOWED_LATIN (brand and product names) stays Latin; {placeholders} are variable names.
    // Digits, punctuation, spaces and ₹ are script-neutral; the danda (।) is allowed.
    const strip = (text: string) =>
      ALLOWED_LATIN.reduce((t, word) => t.replaceAll(word, ""), text.replace(/\{\w+\}/g, ""));
    for (const [key, message] of Object.entries(hi) as [string, Message][]) {
      for (const text of formsOf(message)) {
        expect(strip(text), `hi:${key} script`).not.toMatch(
          /[^\p{Script=Devanagari}\p{Script=Common}\p{Script=Inherited}]/u,
        );
        expect(strip(text), `hi:${key} digits`).not.toMatch(/[\u0966-\u096F]/);
      }
    }
  });

  it("spells glossary terms the glossary way wherever English uses them", () => {
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Abbreviations (CR, CL, TA ...) are matched exactly; ordinary terms ignoring case, with an
    // optional plural "s". Hindi must have the glossary spelling as a whole word, so क्लेम्स
    // does not satisfy क्लेम.
    const usedIn = (english: string, term: string) =>
      new RegExp(
        `(?<![A-Za-z])${escape(term)}${term === term.toUpperCase() ? "" : "s?"}(?![A-Za-z])`,
        term === term.toUpperCase() ? "" : "i",
      ).test(english);
    const hasWord = (hindi: string, term: string) =>
      new RegExp(`(?<![\\p{L}\\p{M}])${escape(term)}(?![\\p{L}\\p{M}])`, "u").test(hindi);
    for (const [key, message] of Object.entries(en) as [keyof typeof en, Message][]) {
      if (GLOSSARY_EXEMPT_KEYS.has(key)) continue;
      const formsEn = formsOf(message);
      const formsHi = formsOf(hi[key]);
      formsEn.forEach((english, i) => {
        for (const term of GLOSSARY) {
          // {placeholder} names are code, not English words.
          if (usedIn(english.replace(/\{\w+\}/g, ""), term.en)) {
            expect(
              hasWord(formsHi[i], term.hi),
              `hi:${key} should contain the word "${term.hi}" for "${term.en}"`,
            ).toBe(true);
          }
        }
      });
    }
  });
});

describe("createTranslator", () => {
  const messages = {
    ...en,
    "t.plain": "Hello",
    "t.named": "Hi {name}, {count} left",
    "t.plural": { one: "{count} day", other: "{count} days" },
  } as unknown as Messages;
  const t = createTranslator("en", messages) as (key: string, params?: Record<string, string | number>) => string;

  it("returns plain text and fills placeholders", () => {
    expect(t("t.plain")).toBe("Hello");
    expect(t("t.named", { name: "Asha", count: 3 })).toBe("Hi Asha, 3 left");
  });

  it("leaves an unknown placeholder visible rather than hiding it", () => {
    expect(t("t.named", { name: "Asha" })).toBe("Hi Asha, {count} left");
  });

  it("picks the plural form from count", () => {
    expect(t("t.plural", { count: 1 })).toBe("1 day");
    expect(t("t.plural", { count: 2 })).toBe("2 days");
    expect(t("t.plural", { count: 0 })).toBe("0 days");
  });

  it("treats 0 as singular in Hindi, as Hindi grammar does", () => {
    const hindi = createTranslator("hi", messages) as typeof t;
    expect(hindi("t.plural", { count: 0 })).toBe("0 day");
    expect(hindi("t.plural", { count: 1 })).toBe("1 day");
    expect(hindi("t.plural", { count: 2 })).toBe("2 days");
  });

  it("falls back to the key if a message is missing", () => {
    expect(t("nope")).toBe("nope");
  });

  it("never reads inherited properties as messages or params", () => {
    expect(t("constructor", { a: 1 })).toBe("constructor");
    expect(t("toString")).toBe("toString");
    const odd = { ...en, "t.odd": "x {constructor} y" } as unknown as Messages;
    const tOdd = createTranslator("en", odd) as typeof t;
    expect(tOdd("t.odd", { a: 1 })).toBe("x {constructor} y");
  });

  it("inserts parameter text verbatim, even if it looks like a pattern or placeholder", () => {
    expect(t("t.named", { name: "{count} $& $1", count: 2 })).toBe("Hi {count} $& $1, 2 left");
  });
});

describe("locale detection", () => {
  it("recognises supported locales only", () => {
    expect(isLocale("hi")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it("follows the browser's own preference order", () => {
    expect(negotiateLocale("hi-IN,hi;q=0.9,en;q=0.8")).toBe("hi");
    expect(negotiateLocale("en-IN,hi;q=0.9")).toBe("en");
    expect(negotiateLocale("fr-FR,fr;q=0.9,hi;q=0.5")).toBe("hi");
    expect(negotiateLocale("hi;q=0,en")).toBe("en");
  });

  it("skips malformed entries instead of guessing, and accepts valid spacing", () => {
    expect(negotiateLocale("hi ;q=1,en;q=0.8")).toBe("hi");
    expect(negotiateLocale("en;q=0.1,hi;Q=0.9")).toBe("hi");
    expect(negotiateLocale("en;q=0.8 , hi ; q=0.9")).toBe("hi");
    for (const bad of [
      "hi;q=Infinity,en",
      "hi;q=0x1,en",
      "hi;q=1.5,en",
      "hi;q=-1,en",
      "hi;q=,en",
      "hi;q=0.9;x=1,en",
      "hi-@,en;q=0.8",
      "hijklmnopq,en",
    ]) {
      expect(negotiateLocale(bad), bad).toBe("en");
    }
  });

  it("keeps header order for equal weights", () => {
    expect(negotiateLocale("en;q=0.5,hi;q=0.5")).toBe("en");
    expect(negotiateLocale("hi,en")).toBe("hi");
  });

  it("returns null when nothing is supported or nothing is sent", () => {
    expect(negotiateLocale("fr-FR,de;q=0.8")).toBeNull();
    expect(negotiateLocale("")).toBeNull();
    expect(negotiateLocale(null)).toBeNull();
  });
});

describe("locale-aware formatting", () => {
  const day = new Date("2026-12-07T06:30:00Z");

  it("leaves English output exactly as before", () => {
    expect(formatDate(day)).toBe("7 Dec 2026");
    expect(formatDayWithWeekday(day)).toBe("Mon, 7 Dec");
    expect(formatCurrency(125000)).toBe("₹1,25,000");
  });

  it("uses Devanagari month names but Latin digits and lakh grouping in Hindi", () => {
    expect(intlLocale("hi")).toContain("nu-latn");
    expect(formatDate(day, "hi")).toMatch(/^7 \S+ 2026$/);
    expect(formatDate(day, "hi")).toMatch(/[ऀ-ॿ]/);
    expect(formatCurrency(125000, "hi")).toBe("₹1,25,000");
  });
});

describe("login error messages in both languages", () => {
  const expectedKey = {
    access_denied: "login.error.cancelled",
    state_mismatch: "login.error.expired",
    please_restart_the_process: "login.error.expired",
    banned_user: "login.error.suspended",
    account_not_linked: "login.error.linked",
    something_unknown: "login.error.default",
  } as const;

  it("map each cause to its own message, in both languages, without echoing the raw code", () => {
    for (const locale of LOCALES) {
      const t = createTranslator(locale, catalogs[locale]);
      for (const [code, key] of Object.entries(expectedKey)) {
        const message = loginErrorMessage(code, t);
        expect(message, `${locale}:${code}`).toBe(t(key));
        expect(message, `${locale}:${code}`).not.toContain(code);
      }
    }
    const tHi = createTranslator("hi", hi);
    expect(loginErrorMessage("access_denied", tHi)).toMatch(/[\u0900-\u097F]/);
  });
});
