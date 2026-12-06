import type { EventDomain } from "@/generated/prisma/client";

export const STATUS_COLORS = {
  success: "text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950 dark:border-emerald-800",
  warning: "text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950 dark:border-amber-800",
  info: "text-blue-600 bg-blue-50 border-blue-200 dark:text-blue-400 dark:bg-blue-950 dark:border-blue-800",
  critical: "text-red-600 bg-red-50 border-red-200 dark:text-red-400 dark:bg-red-950 dark:border-red-800",
  muted: "text-muted-foreground bg-muted border-border",
} as const;

export type EventKind = EventDomain | "CR_LEAVE";

export const DOMAIN_LABELS: Record<EventKind, string> = {
  CR: "CR",
  LEAVE: "Leave",
  CR_LEAVE: "CR leave",
  NIGHT_DUTY: "Night Duty",
  TRAVEL: "Travel",
  META: "Other",
};

/** Shared domain palette — card, icon, chips, calendar dots, report bars. */
export const DOMAIN_STYLES: Record<
  EventKind,
  {
    card: string;
    border: string;
    icon: string;
    label: string;
    ring: string;
    dot: string;
    bar: string;
    chipActive: string;
  }
> = {
  CR: {
    card: "bg-emerald-500/10",
    border: "border-emerald-500/20",
    icon: "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300",
    label: "text-emerald-800 dark:text-emerald-300",
    ring: "ring-emerald-500/20",
    dot: "bg-emerald-600 dark:bg-emerald-400",
    bar: "bg-emerald-500",
    chipActive: "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  },
  LEAVE: {
    card: "bg-rose-500/10",
    border: "border-rose-500/20",
    icon: "bg-rose-500/20 text-rose-700 dark:text-rose-300",
    label: "text-rose-700 dark:text-rose-300",
    ring: "ring-rose-500/20",
    dot: "bg-rose-600 dark:bg-rose-400",
    bar: "bg-rose-500",
    chipActive: "border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-200",
  },
  CR_LEAVE: {
    card: "bg-cyan-500/10",
    border: "border-cyan-500/20",
    icon: "bg-cyan-500/20 text-cyan-800 dark:text-cyan-300",
    label: "text-cyan-800 dark:text-cyan-300",
    ring: "ring-cyan-500/20",
    dot: "bg-cyan-600 dark:bg-cyan-400",
    bar: "bg-cyan-500",
    chipActive: "border-cyan-500/40 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200",
  },
  NIGHT_DUTY: {
    card: "bg-blue-500/10",
    border: "border-blue-500/20",
    icon: "bg-blue-500/20 text-blue-700 dark:text-blue-300",
    label: "text-blue-700 dark:text-blue-300",
    ring: "ring-blue-500/20",
    dot: "bg-blue-600 dark:bg-blue-400",
    bar: "bg-blue-500",
    chipActive: "border-blue-500/40 bg-blue-500/15 text-blue-800 dark:text-blue-200",
  },
  TRAVEL: {
    card: "bg-amber-500/10",
    border: "border-amber-500/20",
    icon: "bg-amber-500/20 text-amber-800 dark:text-amber-300",
    label: "text-amber-800 dark:text-amber-300",
    ring: "ring-amber-500/20",
    dot: "bg-amber-600 dark:bg-amber-400",
    bar: "bg-amber-500",
    chipActive: "border-amber-500/40 bg-amber-500/15 text-amber-900 dark:text-amber-200",
  },
  META: {
    card: "bg-muted/40",
    border: "border-border",
    icon: "bg-muted text-zinc-600 dark:text-zinc-300",
    label: "text-muted-foreground",
    ring: "ring-border",
    dot: "bg-muted-foreground",
    bar: "bg-muted-foreground",
    chipActive: "border-border bg-muted text-foreground",
  },
};

/** Muted palette for CR credits that have been consumed with leave. */
export const USED_CR_STYLES = {
  card: "bg-slate-500/8",
  border: "border-slate-400/25",
  icon: "bg-slate-500/15 text-slate-600 dark:text-slate-400",
  label: "text-slate-600 dark:text-slate-400",
} as const;

/** @deprecated Use DOMAIN_STYLES[domain].dot */
export const DOMAIN_DOT_COLORS: Record<EventDomain, string> = {
  CR: DOMAIN_STYLES.CR.dot,
  LEAVE: DOMAIN_STYLES.LEAVE.dot,
  NIGHT_DUTY: DOMAIN_STYLES.NIGHT_DUTY.dot,
  TRAVEL: DOMAIN_STYLES.TRAVEL.dot,
  META: DOMAIN_STYLES.META.dot,
};

/**
 * Validity of a CR credit. No single Railway Board limit was found; set this to
 * what your office allows (Hours of Work rules require compensatory rest for
 * exempted staff within 14 days).
 */
export const DEFAULT_CR_EXPIRY_DAYS = 90;
export const SETTING_KEYS = {
  CR_EXPIRY_DAYS: "crExpiryDays",
  CL_ENTITLEMENT: "clEntitlement",
  BASIC_PAY: "basicPay",
  PAY_LEVEL: "payLevel",
  /** Blank = use the official DA rate for each date. */
  DA_PERCENT_OVERRIDE: "daPercentOverride",
  /** Blank = derive the daily allowance from pay level and DA. */
  TA_RATE_OVERRIDE: "taRateOverride",
  AUTO_LEAVE_CREDITS: "autoLeaveCredits",
  /** Weekly rest day as `Date.getDay()`; absent = Sunday. */
  REST_WEEKDAY: "restWeekday",
} as const;

export const LEDGER_ACCOUNT_LABELS: Record<string, string> = {
  CR_CREDIT: "CR",
  LEAVE_CL: "Casual leave",
  LEAVE_LAP: "LAP",
  LEAVE_LHAP: "LHAP",
  LEAVE_COMMUTED: "Commuted leave",
  LEAVE_SPECIAL_CL: "Special CL",
};

/** Pill text is shorter than the full label: lists have little room beside the amount. */
export const CLAIM_PILL_LABELS: Record<string, string> = {
  DRAFT: "Unbilled",
  BILL_SUBMITTED: "Billed",
  PASSED: "Passed",
  PAID: "Paid",
  VOIDED: "Voided",
};

export const CLAIM_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Not yet billed",
  BILL_SUBMITTED: "Bill Submitted",
  PASSED: "Passed",
  PAID: "Paid",
  VOIDED: "Voided",
};

/** Badge colour for a claim status; shared by the badge and timeline rows. */
export function claimStatusVariant(status: string): keyof typeof STATUS_COLORS {
  switch (status) {
    case "PAID":
      return "success";
    case "PASSED":
      return "info";
    case "BILL_SUBMITTED":
      return "warning";
    default:
      return "muted";
  }
}
