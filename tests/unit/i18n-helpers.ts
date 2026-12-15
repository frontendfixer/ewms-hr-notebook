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

/**
 * Spellings that drift from the glossary: English plurals (the plural rule), the older words the Phase 6
 * audit unified ("इतिहास" not "हिस्ट्री", "चरण" not "स्टेप"), and variants of "entry". Neither the Hindi
 * catalog nor the Hindi user guide may use them.
 */
export const HINDI_BANNED_VARIANTS = [
  "क्लेम्स",
  "लीव्स",
  "रिपोर्ट्स",
  "बिल्स",
  "क्रेडिट्स",
  "ट्रैवल्स",
  "एन्ट्री",
  "इंट्री",
  "हिस्ट्री",
  "स्टेप",
] as const;
