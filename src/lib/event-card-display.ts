import type { EventDomain, LeaveType } from "@/generated/prisma/client";
import type { I18n } from "@/i18n/translate";
import { claimStatusLabel, domainLabel, isClaimStatus } from "@/lib/design-tokens";
import { holidayName } from "@/lib/holiday-names";
import { isLeaveType, leaveTypeFromTitle, leaveTypeHeadline } from "@/lib/leave-types";
import { monthLabel } from "@/lib/report-summary";
import { weekdayFromName, weekdayName } from "@/lib/rest-day";
import { formatDate, formatDateRange, formatShortDate, trimNumber } from "@/lib/utils";

/** What the payload of any entry may carry. Older entries have fewer of these. */
export type EventPayload = {
  amount?: number;
  expiresAt?: string;
  dayLabel?: string;
  dayKind?: string;
  leaveType?: LeaveType;
  startDate?: string;
  endDate?: string;
  duration?: "FIRST_HALF" | "SECOND_HALF" | "FULL";
  days?: number;
  excludedDays?: string[];
  usesCr?: boolean;
  startTime?: string;
  endTime?: string;
  nightMinutes?: number;
  from?: string;
  to?: string;
  purpose?: string;
  departureTime?: string | null;
  returnTime?: string | null;
  returnDate?: string;
  claimPercent?: number;
  // Entries the app records by itself.
  year?: number;
  month?: number;
  type?: string;
  kind?: string;
  periodKey?: string;
  reason?: string;
  action?: string;
};

export type EventCardDisplay = {
  headline: string;
  subtitle?: string;
  details?: string[];
};

/**
 * The entry as the card reads it. `title` is the English text stored with the entry (D6): it is only
 * read, for older entries, to recover facts the payload lacks; it is never what the user sees when
 * the payload (or the entry type) says enough.
 */
export type EventCardInput = {
  domain: EventDomain;
  eventType?: string;
  title: string;
  occurredAt: Date;
  payload?: EventPayload;
};

type FormatEventCardOptions = {
  leaveAppliedAt?: Date | null;
};

/** Days a CR credit is worth: from the payload, or the "+1 CR earned" title of older entries. */
export function crAmountOf(title: string, p: EventPayload | undefined): number {
  return p?.amount ?? Number(title.match(/^\+(\d+(?:\.\d+)?)/)?.[1] ?? 1);
}

/** When a CR credit ends: from the payload, or the "(expires 17 Oct 2026)" title of older entries. */
export function crExpiryOf(title: string, p: EventPayload | undefined): string | null {
  return p?.expiresAt ?? title.match(/\(expires\s+([^)]+)\)/i)?.[1] ?? null;
}

/** A date taken from older English text ("17 Oct 2026") or a payload; null when it is not a date. */
export function parseDate(value: string | Date | null | undefined): Date | null {
  if (value == null || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * The route of a travel entry written before the payload carried it: the destination after "Travel — ".
 * Matches the stored format only, so a title like "Travelogue" is not read as "Travel" + "ogue".
 */
export function legacyTravelRoute(title: string): string | null {
  const match = /^Travel(?:\s*[—-]\s*|\s+)(.+)$/i.exec(title.trim());
  return match?.[1].trim() || null;
}

/** Period keys: "2026" stays, "2026-H1" becomes a month span in the language. */
function periodLabel(key: string, { t }: I18n): string {
  const half = /^(\d{4})-H([12])$/.exec(key);
  return half ? t(`ledger.period.H${half[2] as "1" | "2"}`, { year: half[1] }) : key;
}

/** A bill's year and month are usable: whole numbers in a range `Intl` can format. */
export function validBillMonth(year: unknown, month: unknown): year is number {
  return (
    typeof year === "number" && Number.isInteger(year) && year >= 1900 && year <= 2200 &&
    typeof month === "number" && Number.isInteger(month) && month >= 1 && month <= 12
  );
}

/**
 * What kind of day a CR was earned on. The stored label is English: a weekday ("Sunday"), "Rest day",
 * "Working day", or a holiday's name (the national holidays are translated; a custom name stays as the user wrote it).
 */
export function crDayLabel(label: string, { t, locale }: I18n, dayKind?: string): string {
  // A holiday keeps its own name even if that name is "Saturday" (newer entries say which kind of day).
  if (dayKind === "HOLIDAY") return holidayName(label, t);
  const weekday = weekdayFromName(label);
  if (weekday != null) return weekdayName(weekday, locale);
  const key = label.trim().toLowerCase();
  if (key === "rest day") return t("cr.day.rest");
  if (key === "working day") return t("cr.day.working");
  return holidayName(label, t);
}

const VOID_ACTIONS = { edited: "edited", deleted: "deleted", undone: "undone" } as const;

/** What an EVENT_VOIDED entry records: from its payload, or (older entries) the prefix of its title. */
export function voidAction(
  p: EventPayload | undefined,
  title: string,
): keyof typeof VOID_ACTIONS | null {
  const raw = typeof p?.action === "string" ? p.action : title.split(":")[0];
  const word = raw.trim().toLowerCase();
  return Object.hasOwn(VOID_ACTIONS, word) ? VOID_ACTIONS[word as keyof typeof VOID_ACTIONS] : null;
}

/** How the app's own bookkeeping entries (status steps, balance changes ...) read, from type and payload. */
function systemHeadline(input: EventCardInput, i18n: I18n): string | null {
  const { t, locale } = i18n;
  const { eventType, title, occurredAt } = input;
  const p = input.payload ?? {};
  switch (eventType) {
    case "STATUS_CHANGED":
    case "BILL_SUBMITTED":
    case "CLAIM_PASSED":
    case "PAYMENT_RECEIVED": {
      // The step's own type says where it led, so a payload without `to` still reads right.
      const fromType = { BILL_SUBMITTED: "BILL_SUBMITTED", CLAIM_PASSED: "PASSED", PAYMENT_RECEIVED: "PAID" }[
        eventType as string
      ];
      const fromTitle = /^Status\s*→\s*(\w+)/.exec(title)?.[1];
      const to =
        typeof p.to === "string" && p.to
          ? p.to
          : (fromType ?? (fromTitle && isClaimStatus(fromTitle) ? fromTitle : undefined));
      if (!to) return null;
      const status = claimStatusLabel(to, t);
      return p.reason === "supplementary" ? t("event.statusReopened", { status }) : t("event.status", { status });
    }
    case "EVENT_VOIDED": {
      // Entries voided before the payload said what was done carry it in the title: "Edited: ...".
      const action = voidAction(p, title);
      return action ? t(`event.voided.${action}`) : null;
    }
    case "MONTHLY_CLAIM_SETTLEMENT": {
      if (input.domain !== "NIGHT_DUTY" && input.domain !== "TRAVEL") return null;
      // A bill saved without its month in the payload still sits on the first of that month.
      const bill = validBillMonth(p.year, p.month)
        ? { year: p.year as number, month: p.month as number }
        : { year: occurredAt.getFullYear(), month: occurredAt.getMonth() + 1 };
      const month = monthLabel(bill, locale);
      return t(`settlement.title.${input.domain}`, { month });
    }
    case "LEAVE_LEDGER_ADJUSTMENT": {
      if (p.type === "manual") return t("ledger.manual");
      if (p.type === "onboarding") return t("ledger.onboarding");
      if (p.type !== "accrual" || !p.periodKey) return null;
      const period = periodLabel(p.periodKey, i18n);
      if (p.kind === "CL_YEAR") {
        const days = p.amount ?? Number(title.match(/:\s*(\d+(?:\.\d+)?)\s+days?/i)?.[1]);
        return Number.isFinite(days) ? t("ledger.accrual.CL_YEAR", { period, count: days }) : null;
      }
      if (p.kind === "LAP_HALF" || p.kind === "LHAP_HALF") {
        const amount = p.amount ?? Number(title.match(/\+(\d+(?:\.\d+)?)/)?.[1]);
        return Number.isFinite(amount)
          ? t(`ledger.accrual.${p.kind}`, { period, amount: trimNumber(amount) })
          : null;
      }
      return null;
    }
    case "CR_CONSUMED":
      return t("cr.consumed", {
        amount: trimNumber(p.amount ?? Number(/^(\d+(?:\.\d+)?)\s*CR used/.exec(title)?.[1] ?? 1)),
        date: formatDate(occurredAt, locale),
      });
    default:
      return null;
  }
}

/** Entries the app writes itself: when their headline cannot be built they show their title, not a domain card. */
const SYSTEM_TYPES = new Set([
  "STATUS_CHANGED",
  "BILL_SUBMITTED",
  "CLAIM_PASSED",
  "PAYMENT_RECEIVED",
  "EVENT_VOIDED",
  "MONTHLY_CLAIM_SETTLEMENT",
  "LEAVE_LEDGER_ADJUSTMENT",
  "CR_CONSUMED",
]);

/** The headline of an entry the timeline has no dedicated row for (search results, claim steps). */
export function formatEventCardDisplay(
  input: EventCardInput,
  i18n: I18n,
  options?: FormatEventCardOptions,
): EventCardDisplay {
  const { t, locale } = i18n;
  const { domain, title, occurredAt, eventType } = input;
  const payload = input.payload;

  const system = systemHeadline(input, i18n);
  if (system) return { headline: system };
  if (eventType && SYSTEM_TYPES.has(eventType)) return { headline: title };

  switch (domain) {
    case "NIGHT_DUTY":
      return { headline: formatDate(occurredAt, locale) };
    case "TRAVEL": {
      const from = payload?.from?.trim() || undefined;
      const to = payload?.to?.trim() || undefined;
      let route = to ?? legacyTravelRoute(title) ?? t("event.travel");
      if (from && to) route = `${from} -> ${to}`;
      return { headline: `${formatShortDate(occurredAt, locale)} ${route}` };
    }
    case "LEAVE": {
      const subtitle =
        payload?.days != null ? t("leave.chargedDays", { count: payload.days }) : undefined;
      // Entries saved before the payload carried a leave type only have it in the title.
      const declared = payload?.leaveType;
      const fromTitle = isLeaveType(declared) ? null : leaveTypeFromTitle(title);
      const usesCr = payload?.usesCr === true || fromTitle === "CR";
      const type = isLeaveType(declared) ? declared : fromTitle && fromTitle !== "CR" ? fromTitle : null;
      const leave = usesCr
        ? domainLabel("CR_LEAVE", t)
        : type
          ? leaveTypeHeadline(type, t)
          : domainLabel("LEAVE", t);
      const start = parseDate(payload?.startDate) ?? occurredAt;
      const range = formatDateRange(start, parseDate(payload?.endDate) ?? start, locale);
      const half =
        payload?.duration === "FIRST_HALF"
          ? t("leave.half.first")
          : payload?.duration === "SECOND_HALF"
            ? t("leave.half.second")
            : null;
      return {
        headline: half
          ? t("leave.cardHeadlineHalf", { leave, range, half })
          : t("leave.cardHeadline", { leave, range }),
        subtitle,
      };
    }
    case "CR": {
      if (eventType === "CR_CREDIT_ISSUED" || /^\+(\d+(?:\.\d+)?)\s*CR earned/i.test(title)) {
        const expiry = parseDate(crExpiryOf(title, payload));
        const leaveAppliedAt = options?.leaveAppliedAt;
        return {
          headline: t("cr.card.earned", { amount: trimNumber(crAmountOf(title, payload)) }),
          details: [
            t("cr.card.date", { date: formatDate(occurredAt, locale) }),
            expiry ? t("cr.card.expires", { date: formatDate(expiry, locale) }) : t("cr.card.expiresNone"),
            leaveAppliedAt
              ? t("cr.card.leaveApplied", { date: formatDate(leaveAppliedAt, locale) })
              : t("cr.card.leaveNotApplied"),
          ],
        };
      }
      // The work that earned a CR: "CR work (Sunday) — 7 Dec 2026".
      const day = payload?.dayLabel ?? title.match(/^CR work \(([^)]+)\)/i)?.[1];
      if (day) {
        return {
          headline: t("cr.card.work", { day: crDayLabel(day, i18n, payload?.dayKind), date: formatDate(occurredAt, locale) }),
        };
      }
      return { headline: t("domain.CR") };
    }
    default:
      return { headline: title };
  }
}

/**
 * A leave's name in the user's language, built from its own facts and not from the stored English title
 * (D6; the title is only read to recover the leave type of legacy rows). For error messages that name the
 * leave that uses a CR or overlaps a new one; a missing row reads as "Leave". Other kinds of entry can fall
 * back to their stored title in `formatEventCardDisplay`, so pass leave rows only.
 */
export function eventHeadline(
  event: { domain: EventDomain; eventType?: string; title: string; occurredAt: Date; payload?: unknown } | null | undefined,
  i18n: I18n,
): string {
  if (!event) return domainLabel("LEAVE", i18n.t);
  return formatEventCardDisplay(
    { ...event, payload: (event.payload ?? undefined) as EventPayload | undefined },
    i18n,
  ).headline;
}
