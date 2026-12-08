import { Card } from "@/components/ui/card";
import { SlotText, slotMarker } from "@/components/slot-text";
import { getI18n } from "@/i18n/server";
import type { Translator } from "@/i18n/translate";
import { claimPillLabel, DOMAIN_STYLES } from "@/lib/design-tokens";
import type { ClaimsOverview, Stage } from "@/lib/claim-summary";
import { cn, formatCurrencyExact } from "@/lib/utils";
import { Moon, Train } from "lucide-react";

const STAGES: { key: Stage; bar: string }[] = [
  { key: "DRAFT", bar: "bg-slate-400" },
  { key: "BILL_SUBMITTED", bar: "bg-amber-500" },
  { key: "PASSED", bar: "bg-blue-500" },
  { key: "SHORT_PAID", bar: "bg-red-500" },
];

function stageLabel(stage: Stage, t: Translator): string {
  return stage === "SHORT_PAID" ? t("claim.shortPaid") : claimPillLabel(stage, t);
}

export async function ClaimsOverviewCard({ overview }: { overview: ClaimsOverview }) {
  const { t, locale } = await getI18n();
  const money = (n: number) => formatCurrencyExact(n, locale);
  const { due, openBills, stages } = overview;
  const active = STAGES.filter((s) => stages[s.key].amount > 0).map((s) => ({
    ...s,
    label: stageLabel(s.key, t),
  }));

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{t("claims.overview.due")}</p>
          <p className="text-3xl font-bold leading-tight tabular-nums">{money(due)}</p>
        </div>
        <span
          className={cn(
            "mt-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
            openBills > 0
              ? "bg-amber-500/10 text-amber-800 dark:text-amber-300"
              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          )}
        >
          {openBills > 0 ? t("claims.overview.openBills", { count: openBills }) : t("claims.overview.allSettled")}
        </span>
      </div>

      {due > 0 && (
        <div>
          <div
            className="flex h-1.5 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={active.map((s) => `${s.label} ${money(stages[s.key].amount)}`).join(", ")}
          >
            {active.map((s) => (
              <span
                key={s.key}
                className={cn("h-full", s.bar)}
                style={{ width: `${(stages[s.key].amount / due) * 100}%` }}
              />
            ))}
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {active.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", s.bar)} aria-hidden />
                <span className="min-w-0 truncate">
                  {s.label}{" "}
                  <b className="font-semibold tabular-nums text-foreground">
                    {money(stages[s.key].amount)}
                  </b>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1.5 border-t border-border/60 pt-3 text-xs">
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-medium text-muted-foreground">
            {t("claims.overview.yearSoFar", { year: overview.year })}
          </span>
          <span className="text-muted-foreground">
            <SlotText
              message={t("claims.overview.yearReceived", {
                received: slotMarker("received"),
                claimed: slotMarker("claimed"),
              })}
              slots={{
                received: (
                  <b className="font-semibold tabular-nums text-foreground">{money(overview.yearReceived)}</b>
                ),
                claimed: (
                  <b className="font-semibold tabular-nums text-foreground">{money(overview.yearClaimed)}</b>
                ),
              }}
            />
          </span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["NIGHT_DUTY", "claims.overview.nda", Moon, overview.nightDuty],
              ["TRAVEL", "claims.overview.ta", Train, overview.travel],
            ] as const
          ).map(([domain, key, Icon, seg]) => (
            <p key={domain} className="flex items-center gap-2">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                  DOMAIN_STYLES[domain].icon,
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="min-w-0">
                <b className="block truncate text-sm font-semibold tabular-nums">
                  {money(seg.amount)}
                </b>
                <span className="text-muted-foreground">
                  {t(key, { count: seg.count })}
                </span>
              </span>
            </p>
          ))}
        </div>
      </div>
    </Card>
  );
}
