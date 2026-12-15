import type { LeaveType } from "@/generated/prisma/client";
import type { I18n } from "@/i18n/translate";
import { crDayLabel } from "@/lib/event-card-display";
import { isLeaveType, leaveTypeFromTitle } from "@/lib/leave-types";
import { weekdayFromName } from "@/lib/rest-day";
import { dayKey, formatDayWithWeekday, formatShortDate } from "@/lib/utils";
import type { CrRow, TaRow } from "@/lib/services/report-service";

/**
 * How long a journey lasted, from its times: "09:00–18:00", or the two dates when it ended on another day.
 * Empty when either time is missing. The statement's CSV keeps its own English text (D7).
 */
export function awayText(
  row: Pick<TaRow, "date" | "departureTime" | "returnTime" | "returnDate">,
  { t, locale }: I18n,
): string {
  const { departureTime: dep, returnTime: ret } = row;
  if (!dep || !ret) return "";
  const parsed = row.returnDate ? new Date(row.returnDate) : null;
  const back = parsed && !Number.isNaN(parsed.getTime()) ? parsed : row.date;
  if (dayKey(back) === dayKey(row.date)) return `${dep}–${ret}`;
  return t("report.away.span", {
    fromDate: formatShortDate(row.date, locale),
    dep,
    toDate: formatShortDate(back, locale),
    ret,
  });
}

/**
 * A CR row's title: what kind of day it was earned on, then the date. A weekday label already says the
 * weekday, so it pairs with the short date; a holiday's name or "Rest day" pairs with the date and weekday.
 */
export function crRowTitle(row: Pick<CrRow, "workDate" | "dayLabel" | "dayKind">, i18n: I18n): string {
  const { locale } = i18n;
  if (typeof row.dayLabel !== "string" || !row.dayLabel.trim()) return formatDayWithWeekday(row.workDate, locale);
  const day = crDayLabel(row.dayLabel, i18n, row.dayKind);
  const date =
    row.dayKind !== "HOLIDAY" && weekdayFromName(row.dayLabel) != null
      ? formatShortDate(row.workDate, locale)
      : formatDayWithWeekday(row.workDate, locale);
  return `${day} · ${date}`;
}

/**
 * What a statement's leave row took: the payload's `leaveType`/`usesCr`, or for rows saved before the
 * payload carried them, what the English title starts with ("Paternity leave leave — ...", "CR leave — ...").
 * The title is only read to find the type; it is never shown.
 */
export function leaveFieldsOf(
  payload: { leaveType?: unknown; usesCr?: unknown },
  title: string,
): { leaveType: LeaveType | null; usesCr: boolean } {
  const fromTitle = isLeaveType(payload.leaveType) ? null : leaveTypeFromTitle(title);
  return {
    leaveType: isLeaveType(payload.leaveType) ? payload.leaveType : fromTitle && fromTitle !== "CR" ? fromTitle : null,
    usesCr: payload.usesCr === true || fromTitle === "CR",
  };
}

/**
 * What the edit form preselects for a leave: "USE_CR", its leave type, or CL when nothing records one.
 * Older rows keep their type in the title only, so a remarks-only save must not turn them into CL.
 */
export function leaveEditSelection(payload: { leaveType?: unknown; usesCr?: unknown }, title: string): LeaveType | "USE_CR" {
  const { leaveType, usesCr } = leaveFieldsOf(payload, title);
  return usesCr ? "USE_CR" : (leaveType ?? "CL");
}

/** The CR row's state, as the message key the statement shows it under. */
export const CR_STATUS_KEYS = {
  Available: "cr.pill.available",
  "Partly used": "report.cr.status.partlyUsed",
  Used: "cr.pill.used",
  Expired: "cr.pill.expired",
} as const;
