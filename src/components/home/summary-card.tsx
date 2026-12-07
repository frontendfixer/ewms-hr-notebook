"use client";

import { useId, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Award, Moon, Palmtree, Train } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DOMAIN_STYLES } from "@/lib/design-tokens";
import { cn, formatCurrency, trimNumber } from "@/lib/utils";
import { monthLabel } from "@/lib/report-summary";
import { useI18n } from "@/i18n/client";
import type { PlainKey } from "@/i18n/translate";
import type { InsightsData } from "@/lib/services/insight-service";

const PERIODS = [
  { id: "month", label: "summary.thisMonth" },
  { id: "year", label: "summary.thisYear" },
] as const;
type Period = (typeof PERIODS)[number]["id"];

type Counts = { nightDuty: number; leave: number; travel: number; cr: number };

const STATS = [
  { key: "nightDuty", label: "event.nightDuty", icon: Moon, domain: "NIGHT_DUTY" },
  { key: "leave", label: "domain.LEAVE", icon: Palmtree, domain: "LEAVE" },
  { key: "travel", label: "event.travel", icon: Train, domain: "TRAVEL" },
  { key: "cr", label: "summary.crEarned", icon: Award, domain: "CR" },
] as const satisfies ReadonlyArray<{
  key: keyof Counts;
  label: PlainKey;
  icon: typeof Moon;
  domain: keyof typeof DOMAIN_STYLES;
}>;

function StatGrid({ counts }: { counts: Counts }) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-4 gap-2">
      {STATS.map(({ key, label, icon: Icon, domain }) => {
        const styles = DOMAIN_STYLES[domain];
        return (
          <div
            key={key}
            className={cn(
              "flex flex-col items-center rounded-lg px-1 py-2 ring-1",
              styles.card,
              styles.ring,
            )}
          >
            <Icon className={cn("h-4 w-4", styles.label)} aria-hidden />
            <span className="mt-1 text-xl font-bold tabular-nums leading-none">
              {counts[key]}
            </span>
            <span className={cn("mt-1 text-[10px] font-medium", styles.label)}>{t(label)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function SummaryCard({ insights }: { insights: InsightsData }) {
  const { t, locale } = useI18n();
  const [period, setPeriod] = useState<Period>("month");
  const baseId = useId();
  const { thisMonth, yearToDate } = insights;

  const monthCounts: Counts = {
    nightDuty: thisMonth.nightDuty,
    leave: thisMonth.leave,
    travel: thisMonth.travel,
    cr: thisMonth.cr,
  };
  const yearCounts: Counts = {
    nightDuty: yearToDate.nightDuty,
    leave: yearToDate.leaveRecords,
    travel: yearToDate.travel,
    cr: yearToDate.crCredits,
  };
  const monthTotal = thisMonth.total;
  const yearTotal =
    yearCounts.nightDuty + yearCounts.leave + yearCounts.travel + yearCounts.cr;
  const total = period === "month" ? monthTotal : yearTotal;

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: Period = period === "month" ? "year" : "month";
    setPeriod(next);
    document.getElementById(`${baseId}-tab-${next}`)?.focus();
  }

  // Only the active panel takes space, so the card stays as short as its content.
  const panelClass = (id: Period) => cn("space-y-2.5", period !== id && "hidden");

  return (
    <Card className="p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label={t("summary.periodLabel")}
          className="inline-flex rounded-lg bg-muted p-0.5"
        >
          {PERIODS.map(({ id, label }) => (
            <button
              key={id}
              id={`${baseId}-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={period === id}
              aria-controls={`${baseId}-panel-${id}`}
              tabIndex={period === id ? 0 : -1}
              onClick={() => setPeriod(id)}
              onKeyDown={onKeyDown}
              className={cn(
                "h-8 rounded-md px-3 text-xs font-medium transition-colors",
                period === id
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(label)}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          {period === "month"
            ? t("summary.monthRecords", { month: monthLabel(insights.month, locale), count: total })
            : t("summary.records", { count: total })}
        </span>
      </div>

      <div>
        <div
          role="tabpanel"
          id={`${baseId}-panel-month`}
          aria-labelledby={`${baseId}-tab-month`}
          className={panelClass("month")}
        >
          <StatGrid counts={monthCounts} />
          <div className="flex items-center justify-between gap-3 text-xs">
            {thisMonth.pendingAmount > 0 ? (
              <span className={cn("font-medium", DOMAIN_STYLES.TRAVEL.label)}>
                {t("summary.claimsPending", { amount: formatCurrency(thisMonth.pendingAmount, locale) })}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("summary.noClaimsPending")}</span>
            )}
            <Link
              href="/timeline?filter=month"
              className="shrink-0 font-medium text-primary hover:underline"
            >
              {t("summary.timelineLink")}
            </Link>
          </div>
        </div>

        <div
          role="tabpanel"
          id={`${baseId}-panel-year`}
          aria-labelledby={`${baseId}-tab-year`}
          className={panelClass("year")}
        >
          <StatGrid counts={yearCounts} />
          <div className="flex items-start justify-between gap-3 text-xs">
            <p className="min-w-0 text-muted-foreground">
              {[
                t("summary.restDaysWorked", { count: insights.restDaysWorkedThisYear }),
                t("summary.nightDutiesPerMonth", { avg: trimNumber(insights.avgNightDutyPerMonth) }),
                // The place is the user's own text; the sentence around it is translated whole.
                insights.mostVisited
                  ? t("summary.topTrip", { place: insights.mostVisited, count: insights.mostVisitedCount })
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <Link
              href="/reports/insights"
              className="shrink-0 font-medium text-primary hover:underline"
            >
              {t("summary.reportsLink")}
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
