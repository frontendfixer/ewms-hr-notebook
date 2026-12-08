// The three national holidays the app adds itself (`addNationalHolidays`) are stored with these English
// names. Shown through the active language; any other name is the user's own text and is never touched.
import type { Translator } from "@/i18n/translate";

const PRESET_KEYS = {
  "Republic Day": "holiday.preset.republicDay",
  "Independence Day": "holiday.preset.independenceDay",
  "Gandhi Jayanti": "holiday.preset.gandhiJayanti",
} as const;

/**
 * The display name of a holiday. Rows can't tell a preset from a custom holiday typed with the same
 * words, so only the exact spelling the app stores is translated. A name typed in another case
 * ("republic day") is the user's own text and stays as typed.
 */
export function holidayName(name: string, t: Translator): string {
  return Object.hasOwn(PRESET_KEYS, name) ? t(PRESET_KEYS[name as keyof typeof PRESET_KEYS]) : name;
}
