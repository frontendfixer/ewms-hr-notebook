"use client";

import type { ComponentProps } from "react";
import { hi } from "react-day-picker/locale/hi";
import { DatePicker as BaseDatePicker } from "@/components/ui/date-picker";
import { DateRangePicker as BaseDateRangePicker } from "@/components/ui/date-range-picker";
import { Label as BaseLabel } from "@/components/ui/input";
import { useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { formatLocalDisplayDate, formatLocalDisplayRange } from "@/lib/date-values";

// The shared pickers and label (components/ui) must not import i18n, so the app's screens use these:
// same components, with their words, month names and accessible labels in the active language.

// The library's Hindi labels spell dates through date-fns, which writes day numbers in Devanagari
// digits ("१ दिसंबर"). The app shows Latin digits (D3), so the spoken labels use them too.
const labelDate = new Intl.DateTimeFormat("hi-IN-u-nu-latn", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dayLabel = (date: Date, modifiers?: { today?: boolean; selected?: boolean }) => {
  let label = labelDate.format(date);
  if (modifiers?.today) label = `आज, ${label}`;
  if (modifiers?.selected) label = `${label}, चयनित`;
  return label;
};

/** The Hindi calendar locale, with day labels in Latin digits. Exported for tests. */
export const hindiCalendarLocale = {
  ...hi,
  labels: {
    ...hi.labels,
    labelDayButton: (date: Date, modifiers: { today?: boolean; selected?: boolean }) => dayLabel(date, modifiers),
    labelGridcell: (date: Date, modifiers?: { today?: boolean }) => dayLabel(date, modifiers),
  },
} as typeof hi;

/** English keeps the library's default locale; Hindi uses its own, which carries Hindi accessible labels. */
const calendarLocale = (locale: Locale) => (locale === "hi" ? hindiCalendarLocale : undefined);

export function DatePicker(props: ComponentProps<typeof BaseDatePicker>) {
  const { t, locale } = useI18n();
  return (
    <BaseDatePicker
      placeholder={t("date.pick")}
      doneLabel={t("common.done")}
      calendarLocale={calendarLocale(locale)}
      formatDate={(d) => formatLocalDisplayDate(d, locale)}
      {...props}
    />
  );
}

export function DateRangePicker(props: ComponentProps<typeof BaseDateRangePicker>) {
  const { t, locale } = useI18n();
  return (
    <BaseDateRangePicker
      placeholder={t("date.pickRange")}
      doneLabel={t("common.done")}
      calendarLocale={calendarLocale(locale)}
      formatRange={(from, to) => formatLocalDisplayRange(from, to, locale)}
      {...props}
    />
  );
}

export function Label(props: ComponentProps<typeof BaseLabel>) {
  const { t } = useI18n();
  return <BaseLabel requiredLabel={t("common.required")} {...props} />;
}
