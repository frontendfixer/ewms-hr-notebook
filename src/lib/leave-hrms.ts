// Pure rules for tracking a leave in the HRMS portal. No database imports, so
// client components and unit tests can use it.
//
// Leave is recorded here, but it only counts once it is applied in the HRMS
// portal and then passed by the sanctioning officer. This remembers how far
// each leave has got, so a leave recorded here but never applied is noticed.
//
// The state lives in the leave's payload as `hrms`; a leave with none (every
// leave recorded before this existed) is "not applied".

import type { Translator } from "@/i18n/translate";

export const HRMS_STATUSES = ["NOT_APPLIED", "APPLIED", "PASSED"] as const;
export type HrmsStatus = (typeof HRMS_STATUSES)[number];

export type HrmsState = {
  status: Exclude<HrmsStatus, "NOT_APPLIED">;
  appliedAt: string;
  passedAt?: string;
};

type WithHrms = { hrms?: Partial<HrmsState> | null } | null | undefined;

export function isHrmsStatus(value: unknown): value is HrmsStatus {
  return (HRMS_STATUSES as readonly unknown[]).includes(value);
}

/** Where a leave stands in HRMS, read from its payload. */
export function hrmsStatusOf(payload: unknown): HrmsStatus {
  const status = (payload as WithHrms)?.hrms?.status;
  return status === "APPLIED" || status === "PASSED" ? status : "NOT_APPLIED";
}

export function hrmsStatusLabel(status: HrmsStatus, t: Translator): string {
  return t(`hrms.status.${status}`);
}

/** Short labels for pills on a timeline row. */
export function hrmsPillLabel(status: HrmsStatus, t: Translator): string {
  return t(`hrms.pill.${status}`);
}

export const HRMS_PILL_TONES: Record<HrmsStatus, "warning" | "info" | "success"> = {
  NOT_APPLIED: "warning",
  APPLIED: "info",
  PASSED: "success",
};

/** The step after this one, with the wording of the button that takes it. */
export function nextHrmsStep(
  status: HrmsStatus,
  t: Translator,
): { to: HrmsStatus; label: string } | null {
  if (status === "NOT_APPLIED") return { to: "APPLIED", label: t("hrms.next.APPLIED") };
  if (status === "APPLIED") return { to: "PASSED", label: t("hrms.next.PASSED") };
  return null;
}

/** The step before this one, to undo a tap made by mistake. */
export function previousHrmsStatus(status: HrmsStatus): HrmsStatus | null {
  if (status === "PASSED") return "APPLIED";
  if (status === "APPLIED") return "NOT_APPLIED";
  return null;
}

/** The `hrms` value to store for a status (null clears it: back to not applied). */
export function buildHrmsState(
  status: HrmsStatus,
  previous: unknown,
  now: Date = new Date(),
): HrmsState | null {
  if (status === "NOT_APPLIED") return null;
  const before = (previous as WithHrms)?.hrms;
  const appliedAt = before?.appliedAt ?? now.toISOString();
  if (status === "APPLIED") return { status, appliedAt };
  return { status, appliedAt, passedAt: now.toISOString() };
}

/** A new payload with the HRMS state set, leaving every other field alone. */
export function withHrmsStatus(
  payload: unknown,
  status: HrmsStatus,
  now: Date = new Date(),
): Record<string, unknown> {
  const rest = { ...((payload ?? {}) as Record<string, unknown>) };
  delete rest.hrms;
  const next = buildHrmsState(status, payload, now);
  return next ? { ...rest, hrms: next } : rest;
}

/** The fields that make a leave a different application in HRMS if they change. */
const IDENTITY_KEYS = ["leaveType", "startDate", "endDate", "duration", "usesCr"] as const;

/**
 * Editing a leave replaces it with a new entry. If it is still the same leave
 * (same type, dates and half-day), what was done in HRMS still holds; if not,
 * the portal has the old version and the user has to apply the new one.
 */
export function carryHrmsOver(
  previous: unknown,
  next: Partial<Record<(typeof IDENTITY_KEYS)[number], unknown>>,
): HrmsState | null {
  const before = previous as Record<string, unknown> | null | undefined;
  const state = (before as WithHrms)?.hrms;
  if (!state || hrmsStatusOf(before) === "NOT_APPLIED") return null;
  const same = IDENTITY_KEYS.every((k) => {
    const a = before?.[k];
    const b = next[k];
    return k === "usesCr" ? Boolean(a) === Boolean(b) : String(a ?? "") === String(b ?? "");
  });
  return same ? (state as HrmsState) : null;
}

export type PendingLeave = {
  status: HrmsStatus;
  /** Date the leave starts. */
  start: Date;
};

export type HrmsSummary = {
  notApplied: number;
  /** Applied, waiting for the sanction. */
  applied: number;
  /** Not applied and starting today or earlier: the leave is already being taken. */
  overdue: number;
};

/** How many leaves still need a step in HRMS. `today` is the start of today. */
export function summarizeHrms(leaves: PendingLeave[], today: Date): HrmsSummary {
  const summary: HrmsSummary = { notApplied: 0, applied: 0, overdue: 0 };
  for (const leave of leaves) {
    if (leave.status === "NOT_APPLIED") {
      summary.notApplied++;
      if (leave.start.getTime() <= today.getTime()) summary.overdue++;
    } else if (leave.status === "APPLIED") {
      summary.applied++;
    }
  }
  return summary;
}
