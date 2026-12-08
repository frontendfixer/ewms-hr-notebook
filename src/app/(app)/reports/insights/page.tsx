import Link from "next/link";
import {
  ArrowLeft,
  Award,
  Calendar,
  MapPin,
  Moon,
  Palmtree,
  Train,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { requireUserId } from "@/lib/auth-server";
import { insightService } from "@/lib/services/insight-service";
import { Card } from "@/components/ui/card";
import { DOMAIN_STYLES } from "@/lib/design-tokens";
import type { EventDomain } from "@/generated/prisma/client";
import { cn, formatCurrency } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import { monthLabel } from "@/lib/report-summary";

function Stat({
  icon: Icon,
  domain,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  domain?: EventDomain;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card className="flex items-center gap-3 p-3">
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          domain ? DOMAIN_STYLES[domain].icon : "bg-primary/10 text-primary",
        )}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-bold leading-tight tabular-nums">{value}</span>
        <span className="block break-words text-xs font-medium">{label}</span>
        <span className="block break-words text-xs text-muted-foreground">{hint}</span>
      </span>
    </Card>
  );
}

export default async function InsightsPage() {
  const userId = await requireUserId();
  const { t, locale } = await getI18n();
  const insights = await insightService.getInsights(userId);
  const month = monthLabel(insights.month, locale);
  const { yearToDate, thisMonth } = insights;

  return (
    <div className="mx-auto min-w-0 max-w-2xl space-y-3">
      <header className="flex items-center gap-2 px-1">
        <Link
          href="/reports"
          aria-label={t("insights.back")}
          className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div>
          <h1 className="text-lg font-semibold leading-tight">{t("report.insights")}</h1>
          <p className="text-xs text-muted-foreground">{t("insights.sub")}</p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2">
        <Stat
          icon={Calendar}
          domain="CR"
          label={t("insights.restDaysWorked")}
          value={String(insights.restDaysWorkedThisYear)}
          hint={t("insights.thisYear")}
        />
        <Stat
          icon={Award}
          domain="CR"
          label={t("insights.crCredits")}
          value={String(yearToDate.crCredits)}
          hint={t("insights.crHint", { count: thisMonth.cr })}
        />
        <Stat
          icon={Moon}
          domain="NIGHT_DUTY"
          label={t("insights.nightDuties")}
          value={String(yearToDate.nightDuty)}
          hint={t("insights.avgNight", { avg: insights.avgNightDutyPerMonth })}
        />
        <Stat
          icon={Train}
          domain="TRAVEL"
          label={t("insights.journeys")}
          value={String(yearToDate.travel)}
          hint={t("insights.thisMonth", { count: thisMonth.travel })}
        />
        <Stat
          icon={Palmtree}
          domain="LEAVE"
          label={t("insights.leaveEntries")}
          value={String(yearToDate.leaveRecords)}
          hint={t("insights.thisMonth", { count: thisMonth.leave })}
        />
        <Stat
          icon={Wallet}
          label={t("insights.pendingClaims")}
          value={formatCurrency(thisMonth.pendingAmount, locale)}
          hint={t(thisMonth.pendingAmount > 0 ? "insights.pendingHint" : "insights.nothingPending", { month })}
        />
      </div>

      {insights.mostVisited && (
        <Card className="flex items-center gap-3 p-3">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", DOMAIN_STYLES.TRAVEL.icon)}>
            <MapPin className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold leading-tight">{insights.mostVisited}</span>
            <span className="block text-xs text-muted-foreground">
              {t("insights.mostVisited", { count: insights.mostVisitedCount })}
            </span>
          </span>
        </Card>
      )}
    </div>
  );
}
