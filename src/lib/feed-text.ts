// Text for the home screen, built from what the feed service found (D6): the service returns facts
// (a kind, counts, dates, entries), never sentences, and this module turns them into whole messages
// in the active language. Pure: no database, no React, so both languages can be unit tested.
import type { I18n } from "@/i18n/translate";
import { settlementLabel } from "@/lib/claim-summary";
import { domainLabel } from "@/lib/design-tokens";
import { holidayName } from "@/lib/holiday-names";
import { summarizeEvent, type SummaryEvent } from "@/lib/event-summary";
import { APP_TIME_ZONE, cachedDateFormat, formatCurrency, formatShortDate } from "@/lib/utils";

/** A leave the user has not finished in HRMS: what the entry holds, not how it was titled. */
export type PendingLeaveEntry = Pick<SummaryEvent, "title" | "occurredAt" | "payload">;

/** A monthly bill, by what it is. `title` is the English text stored with it, read only as a fallback. */
export type BillRef = {
  id: string;
  title: string;
  domain: string;
  year: number | null;
  month: number | null;
};

export type ReminderSpec =
  | { kind: "PAY_SETUP" }
  | { kind: "CR_EXPIRING"; creditEventId: string; earnedAt: Date | null; daysLeft: number }
  | { kind: "HRMS_NOT_APPLIED"; count: number; first: PendingLeaveEntry }
  | { kind: "HRMS_APPLIED"; count: number }
  | { kind: "CLAIM_AWAITING_PAYMENT"; bill: BillRef; outstanding: number }
  | { kind: "CLAIM_UNBILLED"; bill: BillRef; outstanding: number; partlyPaid: boolean }
  | { kind: "CLAIM_SHORT_PAID"; bill: BillRef; shortPaid: number };

export type ReminderItem = { type: "REMINDER"; priority: "high" | "normal" } & ReminderSpec;

export type ReminderView = {
  title: string;
  body?: string;
  action: { label: string; href: string };
};

const CORRELATION_MONTH = /^claim-settlement:[A-Z_]+:(\d{4})-(\d{2})$/;

function validMonth(year: unknown, month: unknown): year is number {
  return (
    typeof year === "number" && Number.isInteger(year) && year >= 1900 && year <= 2200 &&
    typeof month === "number" && Number.isInteger(month) && month >= 1 && month <= 12
  );
}

/**
 * A bill's reference. The month comes from its payload; if that is missing or out of range, from the
 * correlation id every bill is created with ("claim-settlement:TRAVEL:2026-09"), else it stays unknown.
 */
export function billRefOf(settlement: {
  id: string;
  title: string;
  domain: string;
  payload: unknown;
  correlationId?: string | null;
}): BillRef {
  const { year, month } = (settlement.payload ?? {}) as { year?: unknown; month?: unknown };
  if (validMonth(year, month)) {
    return { id: settlement.id, title: settlement.title, domain: settlement.domain, year, month: month as number };
  }
  const match = CORRELATION_MONTH.exec(settlement.correlationId ?? "");
  const fromId = match ? { year: Number(match[1]), month: Number(match[2]) } : null;
  return {
    id: settlement.id,
    title: settlement.title,
    domain: settlement.domain,
    year: fromId && validMonth(fromId.year, fromId.month) ? fromId.year : null,
    month: fromId && validMonth(fromId.year, fromId.month) ? fromId.month : null,
  };
}

/**
 * "Night Duty — December 2026". A bill whose month can't be recovered is named by its kind alone;
 * only a bill of an unknown kind shows its stored title.
 */
export function billName(bill: BillRef, i18n: I18n): string {
  const { domain, year, month } = bill;
  if (domain !== "NIGHT_DUTY" && domain !== "TRAVEL") return bill.title;
  if (validMonth(year, month)) return settlementLabel({ domain, year, month: month! }, i18n);
  return domainLabel(domain, i18n.t);
}

/** "CL leave · 1–3 Dec", the same words the leaves page uses for the same entry. */
export function pendingLeaveText(leave: PendingLeaveEntry, i18n: I18n): string {
  const { headline, meta } = summarizeEvent(
    { ...leave, domain: "LEAVE", eventType: "LEAVE_RECORDED", remarks: null },
    i18n,
  );
  return [headline, ...meta].join(" · ");
}

/** A key that follows the entity, not the row's position, so a list that shrinks keeps each row's state. */
export function reminderKey(item: ReminderItem): string {
  switch (item.kind) {
    case "CR_EXPIRING":
      return `${item.kind}:${item.creditEventId}`;
    case "CLAIM_AWAITING_PAYMENT":
    case "CLAIM_UNBILLED":
    case "CLAIM_SHORT_PAID":
      return `${item.kind}:${item.bill.id}`;
    default:
      return item.kind;
  }
}

/** The reminder as a title, an optional second line and the button that acts on it. */
export function reminderView(item: ReminderItem, i18n: I18n): ReminderView {
  const { t, locale } = i18n;
  switch (item.kind) {
    case "PAY_SETUP":
      return {
        title: t("reminder.paySetup.title"),
        body: t("reminder.paySetup.body"),
        action: { label: t("nav.settings"), href: "/settings" },
      };
    case "CR_EXPIRING": {
      const action = {
        label: t("reminder.action.useIt"),
        href: `/add/leave?mode=cr&cr=${item.creditEventId}`,
      };
      return {
        title: item.earnedAt
          ? t("reminder.cr.expires", { date: formatShortDate(item.earnedAt, locale), count: item.daysLeft })
          : t("reminder.cr.expiresEarlier", { count: item.daysLeft }),
        action,
      };
    }
    case "HRMS_NOT_APPLIED": {
      const first = pendingLeaveText(item.first, i18n);
      return {
        title: t("reminder.hrms.notApplied", { count: item.count }),
        body:
          item.count === 1 ? first : t("reminder.hrms.more", { leave: first, others: item.count - 1 }),
        action: { label: t("reminder.action.review"), href: "/leaves" },
      };
    }
    case "HRMS_APPLIED":
      return {
        title: t("reminder.hrms.applied", { count: item.count }),
        action: { label: t("reminder.action.review"), href: "/leaves" },
      };
    case "CLAIM_AWAITING_PAYMENT":
      return {
        title: t("reminder.claim.awaitingPayment", { bill: billName(item.bill, i18n) }),
        body: formatCurrency(item.outstanding, locale),
        action: { label: t("reminder.action.updateStatus"), href: `/claims/${item.bill.id}` },
      };
    case "CLAIM_UNBILLED": {
      const bill = billName(item.bill, i18n);
      return {
        title: item.partlyPaid
          ? t("reminder.claim.newEntries", { bill })
          : t("reminder.claim.notBilled", { bill }),
        body: t("reminder.claim.toClaim", { amount: formatCurrency(item.outstanding, locale) }),
        action: { label: t("reminder.action.open"), href: `/claims/${item.bill.id}` },
      };
    }
    case "CLAIM_SHORT_PAID":
      return {
        title: t("reminder.claim.shortPaid", { bill: billName(item.bill, i18n) }),
        body: t("reminder.claim.notReceived", { amount: formatCurrency(item.shortPaid, locale) }),
        action: { label: t("reminder.action.open"), href: `/claims/${item.bill.id}` },
      };
  }
}

/** The hour of day in India (0-23): the server runs in UTC, but people are greeted by their own clock. */
export function indiaHour(now: Date): number {
  return Number(
    cachedDateFormat("en", "indiaHour", { hour: "numeric", hourCycle: "h23", timeZone: APP_TIME_ZONE }).format(now),
  );
}

export function greetingPart(hour: number): "morning" | "afternoon" | "evening" {
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}

/** The first word of a name, or null when there is none (a blank name must not greet "Good morning, "). */
export function firstNameOf(fullName: string | null | undefined): string | null {
  return fullName?.trim().split(/\s+/)[0] || null;
}

/** "Good morning, Asha": a whole message per time of day, and one without a name when we have none. */
export function greetingText(fullName: string | null | undefined, now: Date, { t }: I18n): string {
  const part = greetingPart(indiaHour(now));
  const name = firstNameOf(fullName);
  return name ? t(`home.greeting.${part}`, { name }) : t(`home.greetingNoName.${part}`);
}

/** "Mon, 7 Dec" (or "सोम, 7 दिस॰"): today in India. */
export function todayLabel(now: Date, locale: I18n["locale"]): string {
  return cachedDateFormat(locale, "homeToday", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: APP_TIME_ZONE,
  }).format(now);
}

/** Whole calendar days from today (in India) to a date-only value stored as UTC midnight. */
export function daysUntil(date: Date, now: Date = new Date()): number {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE }).format(now);
  const target = date.toISOString().slice(0, 10);
  return Math.round((Date.parse(target) - Date.parse(today)) / 86_400_000);
}

/** "Diwali tomorrow", "Diwali in 5 days", "Diwali on 5 Nov". A custom name is the user's own text; the three national holidays the app adds are translated. */
export function holidayText(rawName: string, date: Date, { t, locale }: I18n, now: Date = new Date()): string {
  const name = holidayName(rawName, t);
  const days = daysUntil(date, now);
  if (days <= 0) return t("home.holiday.today", { name });
  if (days === 1) return t("home.holiday.tomorrow", { name });
  if (days <= 14) return t("home.holiday.inDays", { name, days });
  return t("home.holiday.onDate", { name, date: formatShortDate(date, locale) });
}

/** One line for a recent entry: what it is, and its first fact (route times, leave dates ...). */
export function activityText(event: SummaryEvent, i18n: I18n): string {
  const { headline, meta } = summarizeEvent(event, i18n);
  return [headline, ...meta.slice(0, 1)].join(" · ");
}
