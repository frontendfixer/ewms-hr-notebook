import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, negotiateLocale, type Locale } from "@/i18n/config";
import { createI18n, type I18n, type Messages, type Translator } from "@/i18n/translate";

const loaders: Record<Locale, () => Promise<Messages>> = {
  en: () => import("@/i18n/messages/en").then((m) => m.en),
  hi: () => import("@/i18n/messages/hi").then((m) => m.hi),
};

export function loadMessages(locale: Locale): Promise<Messages> {
  return loaders[locale]();
}

/** The `locale` cookie, else the browser's `Accept-Language`, else English. Reading never writes. */
export const getLocale = cache(async (): Promise<Locale> => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  return negotiateLocale((await headers()).get("accept-language")) ?? DEFAULT_LOCALE;
});

/** Translator and locale for server components and actions: `const { t, locale } = await getI18n()`. */
export const getI18n = cache(async (): Promise<I18n> => {
  const locale = await getLocale();
  return createI18n(locale, await loadMessages(locale));
});

/** Translator for server components and actions: `const t = await getT()`. */
export const getT = async (): Promise<Translator> => (await getI18n()).t;
