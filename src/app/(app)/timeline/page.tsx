import Link from "next/link";
import { Suspense } from "react";
import { requireUserId } from "@/lib/auth-server";
import { eventService, type CrUsage } from "@/lib/services/event-service";
import { claimStatusService } from "@/lib/services/claim-status-service";
import { EventCard } from "@/components/timeline/event-card";
import { EventList } from "@/components/timeline/event-row";
import {
  TimelineDomainChips,
  TimelinePeriodFilters,
} from "@/components/filters/filter-chips";
import { timelineDomain } from "@/lib/event-filters";
import {
  getPeriodRange,
  parseTimelineFilters,
  parseTimelineLimit,
  timelineHref,
  TIMELINE_MAX_LIMIT,
  TIMELINE_PAGE_SIZE,
} from "@/lib/timeline-filters";
import { timelineStats, totalEvents } from "@/lib/event-summary";
import { hrmsStatusOf } from "@/lib/leave-hrms";
import { DOMAIN_STYLES } from "@/lib/design-tokens";
import { cn, formatMonthYear } from "@/lib/utils";
import { getI18n } from "@/i18n/server";

const CLAIM_TYPES = ["NIGHT_DUTY_RECORDED", "TRAVEL_RECORDED"] as const;

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; period?: string; limit?: string }>;
}) {
  const userId = await requireUserId();
  const i18n = await getI18n();
  const { t } = i18n;
  const params = await searchParams;
  const filters = parseTimelineFilters(params.filter, params.period);
  const limit = parseTimelineLimit(params.limit);
  const { from, to } = getPeriodRange(filters.period);

  const events = await eventService.getEvents(userId, {
    domain: timelineDomain(filters.type),
    from,
    to,
    limit: null,
    rootOnly: true,
    ...(filters.type === "pending"
      ? { eventTypes: [...CLAIM_TYPES, "LEAVE_RECORDED" as const] }
      : {}),
  });

  // Pending needs the settlement status of every candidate before pagination.
  // Other views only need statuses and CR usage for the cards on screen.
  const candidates = filters.type === "pending" ? events : events.slice(0, limit);
  const [claimStatuses, crUsage] = await Promise.all([
    claimStatusService.getStatuses(
      candidates.filter((e) => (CLAIM_TYPES as readonly string[]).includes(e.eventType)),
    ),
    candidates.some((e) => e.eventType === "CR_CREDIT_ISSUED")
      ? eventService.getCrUsage(userId)
      : new Map<string, CrUsage>(),
  ]);

  const matches = filters.type === "pending"
    ? events.filter((event) => {
        if (event.eventType === "LEAVE_RECORDED") return hrmsStatusOf(event.payload) !== "PASSED";
        const status = claimStatuses.get(event.id);
        return status != null && status !== "PAID";
      })
    : events;
  const stats = timelineStats(filters.type, totalEvents(matches), i18n);
  const rows = matches.slice(0, limit);
  const cutOff = rows.length < matches.length;
  const mayHaveMore = cutOff && limit < TIMELINE_MAX_LIMIT;
  const months: { label: string; rows: typeof rows }[] = [];
  for (const row of rows) {
    const label = formatMonthYear(row.occurredAt, i18n.locale);
    const last = months.at(-1);
    if (last?.label === label) last.rows.push(row);
    else months.push({ label, rows: [row] });
  }

  const hasFilters = filters.type !== "all" || filters.period !== "all";

  return (
    <div className="mx-auto min-w-0 max-w-2xl space-y-3">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{t("nav.timeline")}</h1>
          <div className="flex items-center gap-0.5 rounded-xl bg-muted p-0.5 max-[379px]:w-full max-[379px]:justify-between">
            <Suspense>
              <TimelineDomainChips />
              <TimelinePeriodFilters />
            </Suspense>
          </div>
        </div>
        {/* Cells sit on a 1px border-coloured gap, so a long figure wraps to a new row with dividers intact instead of breaking mid-number. */}
        <dl aria-label={t("timeline.totals")} className="flex flex-wrap gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60 text-card-foreground shadow-sm">
          {stats.map(({ label, value, domain }) => {
            const styles = DOMAIN_STYLES[domain ?? "META"];
            return (
              <div key={label} className="flex-auto bg-card px-2 py-1.5 text-center">
                <dt className={cn("flex items-center justify-center gap-1 text-[11px] font-semibold leading-4", styles.label)}>
                  <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", styles.dot)} />
                  {label}
                </dt>
                <dd className="text-lg font-bold leading-tight tracking-tight tabular-nums whitespace-nowrap">
                  {value}
                </dd>
              </div>
            );
          })}
        </dl>
      </header>

      {rows.length === 0 ? (
        <div className="px-2 py-12 text-center text-sm text-muted-foreground">
          {hasFilters ? (
            <>
              <p>{t("timeline.noMatch")}</p>
              <Link
                href="/timeline"
                className="mt-2 inline-block font-medium text-primary hover:underline"
              >
                {t("timeline.showAll")}
              </Link>
            </>
          ) : (
            <p>{t("timeline.empty")}</p>
          )}
        </div>
      ) : (
        months.map(({ label, rows: monthRows }) => (
          <section key={label} aria-label={label}>
            <h2 className="mb-1.5 flex items-center gap-3 px-1 text-xs font-semibold text-muted-foreground after:h-px after:flex-1 after:bg-border">
              {label}
            </h2>
            <EventList>
              {monthRows.map((event) => (
                <EventCard
                  key={event.id}
                  id={event.id}
                  title={event.title}
                  domain={event.domain}
                  occurredAt={event.occurredAt}
                  payload={event.payload}
                  eventType={event.eventType}
                  remarks={event.remarks}
                  claimStatus={claimStatuses.get(event.id) ?? null}
                  crUsage={crUsage.get(event.id) ?? null}
                />
              ))}
            </EventList>
          </section>
        ))
      )}

      {cutOff && (
        <p className="text-center text-xs text-muted-foreground">{t("timeline.showing", { shown: rows.length, total: matches.length })}</p>
      )}
      {mayHaveMore && (
        <Link
          href={timelineHref(filters, limit + TIMELINE_PAGE_SIZE)}
          scroll={false}
          className="flex min-h-11 items-center justify-center rounded-xl border border-border bg-card text-sm font-medium text-primary hover:bg-accent"
        >
          {t("timeline.older")}
        </Link>
      )}
    </div>
  );
}
