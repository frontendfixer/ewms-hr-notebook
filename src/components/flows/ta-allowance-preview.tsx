"use client";

import { LinkedText } from "@/components/linked-text";
import { useI18n } from "@/i18n/client";
import { calculateTaAmount, type TourDay } from "@/lib/calculations/allowances";
import { formatCurrencyExact } from "@/lib/utils";
import { formatLocalShortDate, parseLocalDateValue } from "@/lib/date-values";

type TaAllowancePreviewProps = {
  dailyRate: number;
  claimPercent: number;
  slabs: TourDay[];
  manual: boolean;
  beyond8Km: boolean;
  payLevel: number | null;
  usingOverride: boolean;
};

export function TaAllowancePreview({
  dailyRate,
  claimPercent,
  slabs,
  manual,
  beyond8Km,
  payLevel,
  usingOverride,
}: TaAllowancePreviewProps) {
  const { t, locale } = useI18n();
  const amount = calculateTaAmount(dailyRate, claimPercent);

  return (
    <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
      <p className="font-medium">{t("ta.title")}</p>
      <p className="text-lg">{formatCurrencyExact(amount, locale)}</p>
      {!beyond8Km && !manual ? (
        <p className="text-xs text-muted-foreground">
          {t("ta.within8")}
        </p>
      ) : (
        <>
          {!manual && slabs.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
              {slabs.map((d) => (
                <li key={d.date}>
                  {t("ta.slab", {
                    date: formatLocalShortDate(parseLocalDateValue(d.date) ?? new Date(d.date), locale),
                    hours: d.hours,
                    percent: d.percent,
                  })}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            <LinkedText
              message={t(
                usingOverride ? "ta.rate.override" : payLevel != null ? "ta.rate.level" : "ta.rate.plain",
                { rate: formatCurrencyExact(dailyRate, locale), percent: claimPercent, level: payLevel ?? "" },
              )}
              href="/settings"
              linkClassName="text-primary hover:underline"
            />
          </p>
        </>
      )}
    </div>
  );
}
