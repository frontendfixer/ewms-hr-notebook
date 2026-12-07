import { EVENT_ICONS } from "@/components/event-icons";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Download,
  Moon,
  Palmtree,
  Train,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SlotText, slotMarker } from "@/components/slot-text";
import { claimStatusLabel, domainLabel, DOMAIN_STYLES, claimStatusVariant } from "@/lib/design-tokens";
import { leaveTypeHeadline, leaveTypeShortLabel } from "@/lib/leave-types";
import { awayText, CR_STATUS_KEYS, crRowTitle } from "@/lib/report-text";
import { financialYearLabel } from "@/lib/report-summary";
import { getI18n } from "@/i18n/server";
import type { EventDomain } from "@/generated/prisma/client";
import type { CrRow, LeaveRow, NdaRow, SettlementInfo, TaRow } from "@/lib/services/report-service";
import {
  barPercents,
  monthDelta,
  monthInitial,
  rollUpClaims,
  sharePercent,
  shortMonthLabel,
} from "@/lib/report-summary";
import type { ReportMonth } from "@/lib/report-types";
import type { Locale } from "@/i18n/config";
import type { Translator } from "@/i18n/translate";
import {
  cn,
  formatCurrency,
  formatCurrencyExact,
  formatDate,
  formatDayWithWeekday,
} from "@/lib/utils";

/** 0.5 CR and 9.6 h lose float noise but keep the fraction. */
function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** "1 day" / "0.5 days" in the active language. */
function daysText(n: number, t: Translator): string {
  return t("event.days", { count: Math.round(n * 100) / 100 });
}

// ─── Summary ───────────────────────────────────────────────────

export async function SummaryCard({
  nda,
  ta,
  ndaCount,
  taCount,
  previousTotal,
  previousLabel,
  monthName,
  claims,
  crEarned,
  crUsed,
  leaveDays,
  leaveCount,
  balances,
}: {
  nda: number;
  ta: number;
  ndaCount: number;
  taCount: number;
  previousTotal: number;
  previousLabel: string;
  monthName: string;
  claims: { total: number; settlement: SettlementInfo }[];
  crEarned: number;
  crUsed: number;
  leaveDays: number;
  leaveCount: number;
  balances: { cr: number; cl: number; lap: number; lhap: number };
}) {
  const { t, locale } = await getI18n();
  const money = (n: number) => formatCurrencyExact(n, locale);
  const total = nda + ta;
  const delta = monthDelta(total, previousTotal);
  const bills = rollUpClaims(claims);
  const ndaShare = sharePercent(nda, total);

  return (
    <Card className="space-y-3 p-4 break-inside-avoid">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{t("report.claimsIn", { month: monthName })}</p>
          <p className="text-3xl font-bold leading-tight tabular-nums">{money(total)}</p>
        </div>
        {delta && (
          <span
            className={cn(
              "mt-1 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium",
              delta.direction === "up" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
              delta.direction === "down" && "bg-amber-500/10 text-amber-800 dark:text-amber-300",
              delta.direction === "same" && "bg-muted text-muted-foreground",
            )}
          >
            {delta.direction === "up" && <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />}
            {delta.direction === "down" && <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
            {delta.direction === "same"
              ? t("report.deltaSame", { month: previousLabel })
              : t("report.deltaVs", { amount: money(delta.diff), month: previousLabel })}
          </span>
        )}
      </div>

      {total > 0 && (
        <div>
          <div
            className="flex h-1.5 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={t("report.share", { nda: ndaShare, ta: 100 - ndaShare })}
          >
            <span className={cn("h-full", DOMAIN_STYLES.NIGHT_DUTY.bar)} style={{ width: `${ndaShare}%` }} />
            <span className={cn("h-full", DOMAIN_STYLES.TRAVEL.bar)} style={{ width: `${100 - ndaShare}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className={cn("h-2 w-2 rounded-full", DOMAIN_STYLES.NIGHT_DUTY.dot)} aria-hidden />
              {t("report.line.nda", { amount: money(nda), count: ndaCount })}
            </span>
            <span className="flex items-center gap-1.5">
              <span className={cn("h-2 w-2 rounded-full", DOMAIN_STYLES.TRAVEL.dot)} aria-hidden />
              {t("report.line.ta", { amount: money(ta), count: taCount })}
            </span>
          </div>
        </div>
      )}

      {total > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-3 text-xs text-muted-foreground">
          {bills.unbilled > 0 && (
            <span>
              <BoldAmount message={t("report.bills.unbilled", { amount: slotMarker("amount") })} amount={money(bills.unbilled)} />
            </span>
          )}
          {bills.billed && (
            <>
              <span>
                <BoldAmount message={t("report.bills.received", { amount: slotMarker("amount") })} amount={money(bills.paid)} />
              </span>
              {bills.outstanding > 0 && (
                <span>
                  <BoldAmount
                    message={t(bills.shortPaid ? "report.bills.shortBy" : "report.bills.due", {
                      amount: slotMarker("amount"),
                    })}
                    amount={money(bills.outstanding)}
                    className="text-amber-700 dark:text-amber-300"
                  />
                </span>
              )}
            </>
          )}
          {bills.allPaid && (
            <Badge variant="success" className="px-2 py-0 text-[11px]">
              {t("report.allPaid")}
            </Badge>
          )}
          {bills.shortPaid && (
            <Badge variant="warning" className="px-2 py-0 text-[11px]">
              {t("claim.shortPaid")}
            </Badge>
          )}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-xs">
        <p className="flex items-center gap-2">
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", DOMAIN_STYLES.CR.icon)}>
            <Award className="h-3.5 w-3.5" aria-hidden />
          </span>
          <span>
            <b className="block text-sm font-semibold tabular-nums">{t("cr.value", { amount: num(crEarned) })}</b>
            <span className="text-muted-foreground">{crUsed > 0 ? t("report.cr.usedFigure", { amount: num(crUsed) }) : t("report.cr.earnedFigure")}</span>
          </span>
        </p>
        <p className="flex items-center gap-2">
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", DOMAIN_STYLES.LEAVE.icon)}>
            <Palmtree className="h-3.5 w-3.5" aria-hidden />
          </span>
          <span>
            <b className="block text-sm font-semibold tabular-nums">{daysText(leaveDays, t)}</b>
            <span className="text-muted-foreground">
              {t("report.leave.figure", { count: leaveCount })}
            </span>
          </span>
        </p>
      </div>

      <div>
        <p className="mb-1 px-1 text-[11px] font-medium text-muted-foreground">{t("report.balancesToday")}</p>
        <dl className="grid grid-cols-4 gap-1 rounded-xl bg-muted/50 p-2 text-center">
          {(
            [
              [leaveTypeShortLabel("CL", t), balances.cl],
              [leaveTypeShortLabel("LAP", t), balances.lap],
              [leaveTypeShortLabel("LHAP", t), balances.lhap],
              [domainLabel("CR", t), balances.cr],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dd className="text-sm font-semibold tabular-nums">{num(value)}</dd>
              <dt className="text-[11px] text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

/** A message whose `{amount}` slot is the bold figure, so the language decides where the figure goes. */
function BoldAmount({ message, amount, className }: { message: string; amount: string; className?: string }) {
  return (
    <SlotText
      message={message}
      slots={{ amount: <b className={cn("font-semibold tabular-nums", className ?? "text-foreground")}>{amount}</b> }}
    />
  );
}

// ─── Sections ──────────────────────────────────────────────────

const SECTION_ICONS: Record<string, LucideIcon> = {
  NIGHT_DUTY: Moon,
  TRAVEL: Train,
  CR: Award,
  LEAVE: Palmtree,
};

async function SettlementFooter({ info }: { info: SettlementInfo }) {
  const { t, locale } = await getI18n();
  if (!info) {
    return (
      <p className="border-t border-border/60 px-4 py-2 text-xs text-muted-foreground">{t("report.footer.notYetBilled")}</p>
    );
  }
  // A draft bill has nothing received and nothing "due" yet.
  const draft = info.status === "DRAFT";
  const figures = [
    ...(!draft && info.paid > 0 ? [t("report.footer.received", { amount: formatCurrencyExact(info.paid, locale) })] : []),
    ...(!draft && info.outstanding > 0 ? [t("report.footer.due", { amount: formatCurrencyExact(info.outstanding, locale) })] : []),
  ];
  return (
    <div className="flex min-h-11 items-center gap-2 border-t border-border/60 px-4 text-xs text-muted-foreground">
      <Badge variant={claimStatusVariant(info.status)} className="shrink-0 px-2 py-0 text-[11px]">
        {claimStatusLabel(info.status, t)}
      </Badge>
      {figures.length > 0 && <span className="min-w-0 flex-1">{figures.join("\u00A0· ")}</span>}
      <Link
        href={`/claims/${info.id}`}
        className="-mr-2 ml-auto flex min-h-11 shrink-0 items-center px-2 font-medium text-primary hover:underline print:hidden"
      >
        {t("report.footer.open")}
      </Link>
    </div>
  );
}

async function Section({
  domain,
  title,
  count,
  countText,
  total,
  csvKind,
  monthKey,
  empty,
  footer,
  children,
}: {
  domain: Exclude<EventDomain, "META">;
  title: string;
  count: number;
  /** "3 nights": the count in words, in the user's language. */
  countText: string;
  total?: string;
  csvKind: string;
  monthKey: string;
  empty: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = await getI18n();
  const Icon = SECTION_ICONS[domain];
  const styles = DOMAIN_STYLES[domain];
  const tile = (
    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", styles.icon)}>
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );

  // An empty section costs one line instead of a card with a placeholder inside.
  if (count === 0) {
    return (
      <Card className="flex items-center gap-2.5 px-4 py-2.5 break-inside-avoid">
        {tile}
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-medium">{title}</span>
          <span className="text-muted-foreground"> · {empty}</span>
        </p>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden break-inside-avoid">
      <div className="flex items-center gap-2.5 px-4 py-3">
        {tile}
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold leading-tight">{title}</h2>
          <p className="text-xs text-muted-foreground">{countText}</p>
        </div>
        {total && <p className="text-base font-bold tabular-nums">{total}</p>}
        <a
          href={`/api/export/monthly?kind=${csvKind}&month=${monthKey}`}
          aria-label={t("report.downloadCsv", { title })}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground print:hidden"
        >
          <Download className="h-4 w-4" aria-hidden />
        </a>
      </div>
      <ul className="divide-y divide-border/60 border-t border-border/60">{children}</ul>
      {footer}
    </Card>
  );
}

function Row({
  title,
  meta,
  note,
  value,
  pill,
}: {
  title: ReactNode;
  meta: string[];
  note?: string | null;
  value?: string;
  pill?: { label: string; variant: Parameters<typeof Badge>[0]["variant"] };
}) {
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1 break-words">
        <p className="text-sm font-medium">{title}</p>
        {meta.length > 0 && (
          <p className="mt-0.5 text-xs text-muted-foreground">{meta.join(" · ")}</p>
        )}
        {note && <p className="mt-0.5 text-xs italic text-muted-foreground/80">{note}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {value && <p className="text-sm font-semibold tabular-nums">{value}</p>}
        {pill && (
          <Badge variant={pill.variant} className="px-2 py-0 text-[11px] leading-5">
            {pill.label}
          </Badge>
        )}
      </div>
    </li>
  );
}

export async function NdaSection({
  rows,
  total,
  settlement,
  monthKey,
}: {
  rows: NdaRow[];
  total: number;
  settlement: SettlementInfo;
  monthKey: string;
}) {
  const { t, locale } = await getI18n();
  return (
    <Section
      domain="NIGHT_DUTY"
      title={t("event.nightDuty")}
      count={rows.length}
      countText={t("claims.row.nightDuty", { count: rows.length })}
      total={formatCurrencyExact(total, locale)}
      csvKind="nda"
      monthKey={monthKey}
      empty={t("report.empty.none")}
      footer={<SettlementFooter info={settlement} />}
    >
      {rows.map((r) => (
        <Row
          key={r.date.toISOString()}
          title={formatDayWithWeekday(r.date, locale)}
          meta={[
            r.duty,
            t("report.nda.nightHours", { hours: num(r.nightHours) }),
            t("report.nda.paidHours", { hours: num(r.weightageHours) }),
            t("report.nda.rate", { rate: formatCurrencyExact(r.hourlyRate, locale) }),
            ...(r.daPercent != null ? [t("report.nda.da", { percent: num(r.daPercent) })] : []),
          ]}
          note={r.remarks}
          value={formatCurrencyExact(r.amount, locale)}
        />
      ))}
    </Section>
  );
}

export async function TaSection({
  rows,
  total,
  settlement,
  monthKey,
}: {
  rows: TaRow[];
  total: number;
  settlement: SettlementInfo;
  monthKey: string;
}) {
  const i18n = await getI18n();
  const { t, locale } = i18n;
  return (
    <Section
      domain="TRAVEL"
      title={t("report.section.ta")}
      count={rows.length}
      countText={t("claims.row.travel", { count: rows.length })}
      total={formatCurrencyExact(total, locale)}
      csvKind="ta"
      monthKey={monthKey}
      empty={t("report.empty.ta")}
      footer={<SettlementFooter info={settlement} />}
    >
      {rows.map((r, i) => (
        <Row
          key={`${r.date.toISOString()}-${i}`}
          title={r.route || t("report.journey")}
          meta={[
            formatDayWithWeekday(r.date, locale),
            ...(awayText(r, i18n) ? [awayText(r, i18n)] : []),
            t("report.ta.percentOf", { percent: num(r.claimPercent), rate: formatCurrency(r.dailyRate, locale) }),
            ...(r.purpose && r.purpose !== r.route.split(" → ").at(-1) ? [r.purpose] : []),
          ]}
          note={r.remarks}
          value={formatCurrencyExact(r.amount, locale)}
        />
      ))}
    </Section>
  );
}

const CR_STATUS_VARIANT = {
  Available: "success",
  "Partly used": "warning",
  Used: "muted",
  Expired: "critical",
} as const;

export async function CrSection({ rows, monthKey }: { rows: CrRow[]; monthKey: string }) {
  const i18n = await getI18n();
  const { t, locale } = i18n;
  const earned = rows.reduce((s, r) => s + r.earned, 0);
  return (
    <Section
      domain="CR"
      title={t("cr.headline.earned")}
      count={rows.length}
      countText={t("report.count.credits", { count: rows.length })}
      total={`+${num(earned)}`}
      csvKind="cr"
      monthKey={monthKey}
      empty={t("report.empty.cr")}
    >
      {rows.map((r) => (
        <Row
          key={r.workDate.toISOString()}
          title={crRowTitle(r, i18n)}
          meta={[
            t("report.cr.earned", { amount: num(r.earned) }),
            ...(r.used > 0 ? [t("report.cr.used", { amount: num(r.used) })] : []),
            ...(r.expiresAt ? [t("report.cr.validTill", { date: formatDate(r.expiresAt, locale) })] : []),
          ]}
          pill={{ label: t(CR_STATUS_KEYS[r.status]), variant: CR_STATUS_VARIANT[r.status] }}
        />
      ))}
    </Section>
  );
}

/** "CL leave", "Paternity leave", "Joining time": what a row calls this leave, in the active language. */
function leaveTitle(r: LeaveRow, t: Translator): string {
  if (r.usesCr) return domainLabel("CR_LEAVE", t);
  return r.leaveType ? leaveTypeHeadline(r.leaveType, t) : domainLabel("LEAVE", t);
}

function leaveRange(r: LeaveRow, locale: Locale): string {
  return r.endDate > r.startDate
    ? `${formatDayWithWeekday(r.startDate, locale)} – ${formatDayWithWeekday(r.endDate, locale)}`
    : formatDayWithWeekday(r.startDate, locale);
}

export async function LeaveSection({ rows, monthKey }: { rows: LeaveRow[]; monthKey: string }) {
  const { t, locale } = await getI18n();
  const totalDays = rows.reduce((s, r) => s + r.days, 0);
  return (
    <Section
      domain="LEAVE"
      title={t("report.section.leave")}
      count={rows.length}
      countText={t("report.count.entries", { count: rows.length })}
      total={daysText(totalDays, t)}
      csvKind="leave"
      monthKey={monthKey}
      empty={t("report.empty.none")}
    >
      {rows.map((r) => {
        const kind = r.type === "CR" ? "CR_LEAVE" : "LEAVE";
        const Icon = EVENT_ICONS[kind];
        return (
          <Row
            key={`${r.type}-${r.startDate.toISOString()}`}
            title={
              <span className={cn("inline-flex items-center gap-1.5", DOMAIN_STYLES[kind].label)}>
                <Icon className="size-3.5 shrink-0" aria-hidden />
                {leaveTitle(r, t)}
              </span>
            }
            meta={[leaveRange(r, locale)]}
            note={r.reason}
            value={daysText(r.days, t)}
          />
        );
      })}
    </Section>
  );
}

// ─── Financial year ────────────────────────────────────────────

export async function FinancialYearCard({
  fy,
  selected,
}: {
  fy: {
    startYear: number;
    label: string;
    nda: number;
    ta: number;
    nights: number;
    journeys: number;
    leaveDays: number;
    crEarned: number;
    months: { year: number; month: number; amount: number }[];
  };
  selected: ReportMonth;
}) {
  const { t, locale } = await getI18n();
  const money = (n: number) => formatCurrencyExact(n, locale);
  const heights = barPercents(fy.months.map((m) => m.amount));
  const bold = (text: string) => <b className="font-semibold text-foreground tabular-nums">{text}</b>;
  return (
    <Card className="space-y-3 p-4 break-inside-avoid">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">{t("report.fy.soFar", { label: financialYearLabel(fy.startYear, t) })}</h2>
        <p className="text-base font-bold tabular-nums">{money(fy.nda + fy.ta)}</p>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>
          <SlotText
            message={t("report.line.nda", { amount: slotMarker("amount"), count: fy.nights })}
            slots={{ amount: bold(money(fy.nda)) }}
          />
        </span>
        <span>
          <SlotText
            message={t("report.line.ta", { amount: slotMarker("amount"), count: fy.journeys })}
            slots={{ amount: bold(money(fy.ta)) }}
          />
        </span>
        <span>
          <SlotText
            message={t("report.fy.leave", { days: slotMarker("days") })}
            slots={{ days: bold(daysText(fy.leaveDays, t)) }}
          />
        </span>
        <span>
          <SlotText
            message={t("report.fy.crEarned", { amount: slotMarker("amount") })}
            slots={{ amount: bold(`+${num(fy.crEarned)}`) }}
          />
        </span>
      </div>

      <ol className="grid h-20 grid-cols-12 items-end gap-1 print:hidden" aria-label={t("report.chart")}>
        {fy.months.map((m, i) => {
          const key = `${m.year}-${String(m.month).padStart(2, "0")}`;
          const active = m.year === selected.year && m.month === selected.month;
          return (
            <li key={key} className="h-full">
            <Link
              href={`/reports?month=${key}`}
              aria-label={t("report.bar", { month: shortMonthLabel(m, locale), amount: money(m.amount) })}
              aria-current={active ? "true" : undefined}
              className="group flex h-full min-w-0 flex-col justify-end gap-1"
            >
              <span
                className={cn(
                  "w-full rounded-sm transition-colors",
                  active ? "bg-primary" : "bg-primary/25 group-hover:bg-primary/50",
                )}
                style={{ height: `${Math.max(6, Math.round(heights[i] * 0.62))}%` }}
              />
              <span
                className={cn(
                  "text-center text-[10px] leading-none",
                  active ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {monthInitial(m, locale)}
              </span>
            </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
