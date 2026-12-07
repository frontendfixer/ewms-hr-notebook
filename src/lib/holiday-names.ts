// The three national holidays the app adds itself (`addNationalHolidays`) are stored with these English
// names. Shown through the active language; any other name is the user's own text and is never touched.
import type { Translator } from "@/i18n/translate";

const PRESET_KEYS = {
  "republic day": "holiday.preset.republicDay",
  "independence day": "holiday.preset.independenceDay",
  "gandhi jayanti": "holiday.preset.gandhiJayanti",
} as const;

/**
 * The display name of a holiday. Rows can't tell a preset from a custom holiday typed with the same
 * words, so an exact (case-insensitive) match is translated: harmless, and it only changes how the
 * name reads in Hindi.
 */
export function holidayName(name: string, t: Translator): string {
  const key = name.trim().toLowerCase();
  return Object.hasOwn(PRESET_KEYS, key) ? t(PRESET_KEYS[key as keyof typeof PRESET_KEYS]) : name;
}
