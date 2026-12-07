import Link from "next/link";
import { ChevronRight, Moon, Train } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { claimPillLabel, DOMAIN_STYLES, claimStatusVariant } from "@/lib/design-tokens";
import { getI18n } from "@/i18n/server";
import type { I18n } from "@/i18n/translate";
import { waitingNote, type SettlementView } from "@/lib/claim-summary";
import { cn, formatCurrencyExact, formatDateRange, formatShortDate } from "@/lib/utils";

const DOMAIN = {
  NIGHT_DUTY: { icon: Moon, label: "event.nightDuty", count: "claims.row.nightDuty" },
  TRAVEL: { icon: Train, label: "event.travel", count: "claims.row.travel" },
} as const;

/** What to show under the headline: the facts a person chasing the bill needs. */
function metaFor(view: SettlementView, i18n: I18n): string[] {
  const { t, locale } = i18n;
  const meta: string[] = [];
  // Most important first: the narrow middle column clips from the end.
  const waiting = waitingNote(view, i18n);
  if (waiting) meta.push(waiting);
  if (view.status === "PAID") {
    const last = view.payments.at(-1);
    if (view.shortPaid > 0) meta.push(t("claim.row.shortBy", { amount: formatCurrencyExact(view.shortPaid, locale) }));
    else if (last) meta.push(t("claim.row.paid", { date: formatShortDate(last.at, locale) }));
  } else if (view.paid > 0) {
    meta.push(t("claim.row.received", { amount: formatCurrencyExact(view.paid, locale) }));
  }
  if (view.firstEntry && view.lastEntry) meta.push(formatDateRange(view.firstEntry, view.lastEntry, locale));
  // A reopened (draft again) month no longer has a live bill to show a number for.
  if (view.bill?.number && view.status !== "DRAFT") meta.push(t("claim.step.bill", { number: view.bill.number }));
  return meta;
}

/** One monthly bill: what it is, where it stands, and the amount still to come. */
export async function SettlementRow({ view }: { view: SettlementView }) {
  const i18n = await getI18n();
  const { t, locale } = i18n;
  const { icon: Icon, label, count } = DOMAIN[view.domain];
  const styles = DOMAIN_STYLES[view.domain];
  const open = view.outstanding > 0;
  const meta = metaFor(view, i18n);

  return (
    <Link
      href={`/claims/${view.id}`}
      className="flex min-h-16 items-center gap-3 px-3 py-2.5 transition-colors hover:bg-accent/40 active:bg-accent/60"
    >
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", styles.icon)}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">
          {t(label)}
          <span className="font-normal text-muted-foreground">
            {" "}
            · {t(count, { count: view.entryCount })}
          </span>
        </span>
        {meta.length > 0 && (
          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
            {meta.join(" · ")}
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            !open && "font-medium text-muted-foreground",
          )}
        >
          {formatCurrencyExact(open ? view.outstanding : view.total, locale)}
        </span>
        <Badge
          variant={view.shortPaid > 0 ? "critical" : claimStatusVariant(view.status)}
          className="px-2 py-0 text-[11px] leading-5"
        >
          {view.shortPaid > 0 ? t("claim.shortPaid") : claimPillLabel(view.status, t)}
        </Badge>
      </span>
      <ChevronRight className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
