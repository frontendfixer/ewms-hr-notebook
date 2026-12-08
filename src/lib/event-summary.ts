import type { TimelineType } from "@/lib/timeline-filters";
import type { EventDomain } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/config";
import type { I18n, Translator } from "@/i18n/translate";
import { isAppVoidRemark } from "@/lib/app-remarks";
import { claimPillLabel, claimStatusVariant, domainLabel } from "@/lib/design-tokens";
import type { STATUS_COLORS } from "@/lib/design-tokens";
import {
  crAmountOf,
  crDayLabel,
  crExpiryOf,
  formatEventCardDisplay,
  legacyTravelRoute,
  parseDate,
  type EventPayload,
} from "@/lib/event-card-display";
import { hrmsPillLabel, HRMS_PILL_TONES, hrmsStatusOf } from "@/lib/leave-hrms";
import { isLeaveType, leaveTypeFromTitle, leaveTypeHeadline } from "@/lib/leave-types";
import {
  APP_TIME_ZONE,
  cachedDateFormat,
  dayKey,
  formatCurrency,
  formatDate,
  formatDateRange,
  formatNumber,
  formatShortDate,
  trimNumber,
} from "@/lib/utils";

export type SummaryTone = keyof typeof STATUS_COLORS;

/** What a timeline row shows for one entry. Pure data, no markup. */
export type EventSummary = {
  headline: string;
  /** Short facts for the second line, joined with a separator when rendered. */
  meta: string[];
  /** Right-aligned figure: claim amount, leave days, CR earned. */
  value?: string;
  /** Status pill under the figure. */
  pill?: { label: string; tone: SummaryTone };
  /** The user's own remark, shown as a faint third line. */
  note?: string;
  /** Fades the row (a CR credit that has been spent). */
  muted?: boolean;
  /** Date tile on the left: day number, abbreviated month (e.g. "Dec") and full accessible date, in India time. */
  tile: { day: string; month: string; fullDate: string };
};

export type SummaryEvent = {
  domain: EventDomain;
  eventType: string;
  title: string;
  occurredAt: Date;
  remarks?: string | null;
  payload: unknown;
};

export type SummaryContext = {
  /** Claim status for night duty and travel entries. */
  claimStatus?: string | null;
  /** How much of this CR credit leave has used, and when the first leave started. */
  crUsage?: { appliedAt: Date; used: number } | null;
  /** Injected for tests; defaults to now. */
  now?: Date;
};

type Payload = EventPayload;

type TileFormats = { day: Intl.DateTimeFormat; month: Intl.DateTimeFormat; full: Intl.DateTimeFormat };
const tileFormats = new Map<Locale, TileFormats>();

function tileFormatsFor(locale: Locale): TileFormats {
  let formats = tileFormats.get(locale);
  if (!formats) {
    formats = {
      day: cachedDateFormat(locale, "day", { day: "numeric", timeZone: APP_TIME_ZONE }),
      month: cachedDateFormat(locale, "month", { month: "short", timeZone: APP_TIME_ZONE }),
      full: cachedDateFormat(locale, "full", { dateStyle: "full", timeZone: APP_TIME_ZONE }),
    };
    tileFormats.set(locale, formats);
  }
  return formats;
}

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(toKey) - Date.parse(fromKey)) / 86_400_000);
}

/** "2h 30m", "45m", "2h": hours and minutes, in the active language. */
export function durationLabel(minutes: number, t: Translator): string {
  // Round first, so a sum like 119.6 reads "2h", not "1h 60m".
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return t("duration.m", { minutes: rest });
  return rest ? t("duration.hm", { hours, minutes: rest }) : t("duration.h", { hours });
}

function tileFor(date: Date, locale: Locale): EventSummary["tile"] {
  const formats = tileFormatsFor(locale);
  return {
    day: formats.day.format(date),
    month: formats.month.format(date),
    fullDate: formats.full.format(date),
  };
}

function claimPill(status: string | null | undefined, t: Translator): EventSummary["pill"] {
  if (!status) return undefined;
  return { label: claimPillLabel(status, t), tone: claimStatusVariant(status) };
}

function remarkOf(event: SummaryEvent): string | undefined {
  const text = event.remarks?.trim();
  return text ? text : undefined;
}

function summarizeNightDuty(
  event: SummaryEvent,
  p: Payload,
  ctx: SummaryContext,
  { t, locale }: I18n,
): EventSummary {
  const meta: string[] = [];
  if (p.startTime && p.endTime) meta.push(`${p.startTime}–${p.endTime}`);
  if (p.nightMinutes != null) {
    meta.push(t("event.nightHours", { duration: durationLabel(p.nightMinutes, t) }));
  }
  return {
    headline: t("event.nightDuty"),
    meta,
    value: p.amount != null ? formatCurrency(p.amount, locale) : undefined,
    pill: claimPill(ctx.claimStatus, t),
    note: remarkOf(event),
    tile: tileFor(event.occurredAt, locale),
  };
}

function summarizeTravel(
  event: SummaryEvent,
  p: Payload,
  ctx: SummaryContext,
  { t, locale }: I18n,
): EventSummary {
  const from = p.from?.trim() || undefined;
  const to = p.to?.trim() || undefined;
  // Entries saved before the route was in the payload only have it in the title: "Travel — Kota".
  const route =
    from && to ? `${from} → ${to}` : (to ?? legacyTravelRoute(event.title) ?? t("event.travel"));

  const meta: string[] = [];
  if (p.departureTime && p.returnTime) {
    // A return date that is not a date (a damaged row) reads as the same day instead of breaking the page.
    const returnDate = parseDate(p.returnDate);
    const sameDay = !returnDate || dayKey(returnDate) === dayKey(event.occurredAt);
    meta.push(
      sameDay
        ? `${p.departureTime}–${p.returnTime}`
        : `${p.departureTime} → ${formatShortDate(returnDate, locale)} ${p.returnTime}`,
    );
  } else if (p.departureTime) {
    meta.push(t("event.travel.left", { time: p.departureTime }));
  }
  if (p.claimPercent != null) {
    meta.push(t("event.travel.claimPercent", { percent: trimNumber(p.claimPercent) }));
  }
  if (p.purpose && p.purpose.trim() !== to) meta.push(p.purpose.trim());

  return {
    headline: route,
    meta,
    value: p.amount != null ? formatCurrency(p.amount, locale) : undefined,
    pill: claimPill(ctx.claimStatus, t),
    note: remarkOf(event),
    tile: tileFor(event.occurredAt, locale),
  };
}

function summarizeLeave(event: SummaryEvent, p: Payload, { t, locale }: I18n): EventSummary {
  const tile = tileFor(event.occurredAt, locale);
  const days = p.days;
  const value = days != null ? t("event.days", { count: days }) : undefined;
  // Where the leave stands in HRMS; a leave nobody has marked is "not applied".
  const hrms = hrmsStatusOf(p);
  const pill: EventSummary["pill"] = {
    label: hrmsPillLabel(hrms, t),
    tone: HRMS_PILL_TONES[hrms],
  };

  // Entries saved before the payload carried a leave type only have it in their (English) title.
  const fromTitle = isLeaveType(p.leaveType) ? null : leaveTypeFromTitle(event.title);
  const usesCr = p.usesCr === true || fromTitle === "CR";
  const type = isLeaveType(p.leaveType) ? p.leaveType : fromTitle && fromTitle !== "CR" ? fromTitle : null;
  const headline = usesCr
    ? domainLabel("CR_LEAVE", t)
    : type
      ? leaveTypeHeadline(type, t)
      : domainLabel("LEAVE", t);

  const meta: string[] = [];
  const start = parseDate(p.startDate) ?? event.occurredAt;
  meta.push(formatDateRange(start, parseDate(p.endDate) ?? start, locale));
  if (p.duration === "FIRST_HALF") meta.push(t("leave.half.first"));
  if (p.duration === "SECOND_HALF") meta.push(t("leave.half.second"));
  const skipped = p.excludedDays?.length ?? 0;
  if (skipped > 0) meta.push(t("leave.notCounted", { count: skipped }));

  return { headline, meta, value, pill, note: remarkOf(event), tile };
}

function summarizeCrCredit(
  event: SummaryEvent,
  p: Payload,
  ctx: SummaryContext,
  i18n: I18n,
): EventSummary {
  const { t, locale } = i18n;
  const amount = crAmountOf(event.title, p);
  const expiresAt = parseDate(crExpiryOf(event.title, p));
  const usage = ctx.crUsage ?? null;
  const fullyUsed = usage != null && usage.used >= amount;
  const left = usage ? Math.max(0, amount - usage.used) : amount;

  const meta: string[] = [];
  let pill: EventSummary["pill"];
  if (usage && fullyUsed) {
    meta.push(t("cr.usedOn", { date: formatDate(usage.appliedAt, locale) }));
    pill = { label: t("cr.pill.used"), tone: "muted" };
  } else {
    if (usage) {
      meta.push(
        t("cr.partlyUsedOn", { used: trimNumber(usage.used), date: formatDate(usage.appliedAt, locale) }),
      );
    }
    // A credit is valid on dates before its expiry date.
    const daysLeft = expiresAt ? daysBetween(dayKey(ctx.now ?? new Date()), dayKey(expiresAt)) : null;
    const availableLabel = usage
      ? t("cr.pill.left", { left: trimNumber(left) })
      : t("cr.pill.available");
    if (daysLeft == null) {
      pill = { label: availableLabel, tone: "success" };
    } else if (daysLeft <= 0) {
      meta.push(t("cr.expired", { date: formatDate(expiresAt!, locale) }));
      pill = { label: t("cr.pill.expired"), tone: "critical" };
    } else {
      meta.push(t("cr.expires", { date: formatDate(expiresAt!, locale) }));
      pill =
        daysLeft <= 14
          ? {
              label: usage
                ? t("cr.pill.leftWithDays", { left: trimNumber(left), days: daysLeft })
                : t("cr.pill.daysLeft", { days: daysLeft }),
              tone: "warning",
            }
          : { label: availableLabel, tone: "success" };
    }
  }

  return {
    headline: p.dayLabel
      ? t("cr.headline.day", { day: crDayLabel(p.dayLabel, i18n, p.dayKind) })
      : t("cr.headline.earned"),
    meta,
    value: t("cr.value", { amount: trimNumber(amount) }),
    pill,
    muted: fullyUsed,
    tile: tileFor(event.occurredAt, locale),
  };
}

export function summarizeEvent(
  event: SummaryEvent,
  i18n: I18n,
  ctx: SummaryContext = {},
): EventSummary {
  const p = (event.payload ?? {}) as Payload;
  switch (event.eventType) {
    case "NIGHT_DUTY_RECORDED":
      return summarizeNightDuty(event, p, ctx, i18n);
    case "TRAVEL_RECORDED":
      return summarizeTravel(event, p, ctx, i18n);
    case "LEAVE_RECORDED":
      return summarizeLeave(event, p, i18n);
    case "CR_CREDIT_ISSUED":
      return summarizeCrCredit(event, p, ctx, i18n);
    default:
      return {
        headline: formatEventCardDisplay(
          {
            domain: event.domain,
            eventType: event.eventType,
            title: event.title,
            occurredAt: event.occurredAt,
            payload: p,
          },
          i18n,
        ).headline,
        meta: [],
        // The reason stored with an edit or delete is the app's own English, not the user's words.
        note: isAppVoidRemark(event.eventType, event.remarks) ? undefined : remarkOf(event),
        tile: tileFor(event.occurredAt, i18n.locale),
      };
  }
}

export type EventTotals = {
  count: number;
  /** Night duty + travel money in the group. */
  claimAmount: number;
  nightMinutes: number;
  leaveDays: number;
  crEarned: number;
};

export function totalEvents(
  events: { eventType: string; title: string; payload: unknown }[],
): EventTotals {
  const totals: EventTotals = { count: events.length, claimAmount: 0, nightMinutes: 0, leaveDays: 0, crEarned: 0 };
  for (const e of events) {
    const p = (e.payload ?? {}) as Payload;
    if (e.eventType === "NIGHT_DUTY_RECORDED" || e.eventType === "TRAVEL_RECORDED") {
      totals.claimAmount += p.amount ?? 0;
      if (e.eventType === "NIGHT_DUTY_RECORDED") totals.nightMinutes += p.nightMinutes ?? 0;
    } else if (e.eventType === "LEAVE_RECORDED") {
      totals.leaveDays += p.days ?? 0;
    } else if (e.eventType === "CR_CREDIT_ISSUED") {
      totals.crEarned += crAmountOf(e.title, p);
    }
  }
  return totals;
}

type TimelineStat = { label: string; value: string; domain?: EventDomain };

/** Big-number row above the timeline: totals of every entry the filter matches. */
export function timelineStats(
  type: TimelineType,
  totals: EventTotals,
  { t, locale }: I18n,
): TimelineStat[] {
  const stats: TimelineStat[] = [{
    label: type === "pending" ? t("stats.pendingEntries") : t("stats.entries"),
    value: formatNumber(totals.count, locale),
  }];
  if (type === "NIGHT_DUTY") {
    stats.push({ label: t("event.nightDuty"), value: durationLabel(totals.nightMinutes, t), domain: type });
  }
  if (type !== "CR" && type !== "LEAVE") {
    stats.push({
      label: type === "TRAVEL"
        ? t("stats.taClaimed")
        : type === "NIGHT_DUTY"
          ? t("stats.ndaClaimed")
          : type === "pending"
            ? t("stats.unpaidClaims")
            : t("stats.claimed"),
      value: formatCurrency(totals.claimAmount, locale),
      domain: type === "TRAVEL" || type === "NIGHT_DUTY" ? type : undefined,
    });
  }
  if (type === "all" || type === "LEAVE" || type === "pending") {
    stats.push({ label: t("stats.leaveDays"), value: trimNumber(totals.leaveDays), domain: "LEAVE" });
  }
  if (type === "all" || type === "CR") {
    stats.push({ label: t("cr.headline.earned"), value: trimNumber(totals.crEarned), domain: "CR" });
  }
  return stats;
}
