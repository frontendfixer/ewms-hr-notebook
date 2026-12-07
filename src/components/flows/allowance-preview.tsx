"use client";

import { useMemo } from "react";
import {
  calculateNda,
  daPercentOn,
  NDA_BASIC_PAY_CEILING,
  NDA_MAX_PAY_LEVEL,
} from "@/lib/calculations/allowances";
import { LinkedText } from "@/components/linked-text";
import { useI18n } from "@/i18n/client";
import { durationLabel } from "@/lib/event-summary";
import { parseLocalDateValue } from "@/lib/date-values";
import { eachDayInclusive, formatCurrencyExact } from "@/lib/utils";

type AllowancePreviewProps = {
  basicPay: number;
  payLevel: number | null;
  daPercentOverride: number | null;
  startDate?: string;
  endDate?: string;
  startTime: string;
  endTime: string;
};

export function AllowancePreview({
  basicPay,
  payLevel,
  daPercentOverride,
  startDate,
  endDate,
  startTime,
  endTime,
}: AllowancePreviewProps) {
  const { t, locale } = useI18n();
  const configured = basicPay > 0;

  const preview = useMemo(() => {
    const start = parseLocalDateValue(startDate);
    if (!configured || !start) return null;
    const end = parseLocalDateValue(endDate) ?? start;
    const nights = eachDayInclusive(start, end);
    if (nights.length === 0) return null;
    const perNight = nights.map((d) =>
      calculateNda(basicPay, daPercentOn(d, daPercentOverride), startTime, endTime),
    );
    const total = perNight.reduce((sum, n) => sum + n.amount, 0);
    const daPercents = [...new Set(perNight.map((n) => n.daPercent))];
    return { nights: nights.length, first: perNight[0], total, daPercents };
  }, [basicPay, daPercentOverride, configured, startDate, endDate, startTime, endTime]);

  if (!configured) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <LinkedText message={t("allow.setBasicPay")} href="/settings" linkClassName="font-medium underline" />
      </p>
    );
  }

  const levelWarning =
    payLevel != null && payLevel > NDA_MAX_PAY_LEVEL ? (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        {payLevel === NDA_MAX_PAY_LEVEL + 1
          ? t("allow.levelCapMacp", { max: NDA_MAX_PAY_LEVEL, next: NDA_MAX_PAY_LEVEL + 1 })
          : t("allow.levelCap", { max: NDA_MAX_PAY_LEVEL })}
      </p>
    ) : null;

  if (!preview) return levelWarning;

  const { first } = preview;
  return (
    <div className="space-y-2">
      {levelWarning}
      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
        <p className="font-medium">
          {t("allow.nights", { count: preview.nights })}
        </p>
        <p className="text-lg">{formatCurrencyExact(preview.total, locale)}</p>
        {first.nightMinutes === 0 ? (
          <p className="text-xs text-destructive">
            {t("allow.noNight")}
          </p>
        ) : (
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            <li>
              {t("allow.nightHours", {
                night: durationLabel(first.nightMinutes, t),
                weight: durationLabel(first.weightageHours * 60, t),
              })}
            </li>
            <li>
              {t("allow.hourlyRate", {
                rate: formatCurrencyExact(first.hourlyRate, locale),
                basic: formatCurrencyExact(first.ndaBasicPay, locale),
                da: preview.daPercents.join("/"),
              })}
            </li>
            {basicPay > NDA_BASIC_PAY_CEILING && (
              <li>
                {t("allow.capped", { amount: formatCurrencyExact(NDA_BASIC_PAY_CEILING, locale) })}
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
