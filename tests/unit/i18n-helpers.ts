// Shared by tests that assert text: one ready translator per language.
import { LOCALES, type Locale } from "@/i18n/config";
import { en } from "@/i18n/messages/en";
import { hi } from "@/i18n/messages/hi";
import { createI18n, type I18n, type Messages } from "@/i18n/translate";

export const CATALOGS: Record<Locale, Messages> = { en, hi };
export const I18N: Record<Locale, I18n> = { en: createI18n("en", en), hi: createI18n("hi", hi) };
export const EN = I18N.en;
export const HI = I18N.hi;
export { LOCALES };
