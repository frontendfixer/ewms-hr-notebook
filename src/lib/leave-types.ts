import type { LeaveType } from "@/generated/prisma/client";
import type { Translator } from "@/i18n/translate";

/**
 * Indian Railways leave types (Indian Railway Establishment Code Vol. I, Chapter V).
 * Names live in the message catalogs (`leave.type.*`, `leave.typeShort.*`); these helpers pick them.
 */
export function leaveTypeLabel(type: LeaveType, t: Translator): string {
  return t(`leave.type.${type}`);
}

export function leaveTypeShortLabel(type: LeaveType, t: Translator): string {
  return t(`leave.typeShort.${type}`);
}

/** Types whose short name is an abbreviation ("CL"), so a row reads "CL leave" rather than just "CL". */
const ABBREVIATED_SHORT_NAMES: ReadonlySet<LeaveType> = new Set<LeaveType>([
  "LAP",
  "LHAP",
  "LND",
  "EOL",
  "WRIIL",
  "CCL",
  "CL",
  "SPECIAL_CL",
]);

/** "CL leave", "Paternity leave", "Joining time": what a row calls this type of leave. */
export function leaveTypeHeadline(type: LeaveType, t: Translator): string {
  const short = leaveTypeShortLabel(type, t);
  return ABBREVIATED_SHORT_NAMES.has(type) ? t("leave.headlineAbbreviated", { type: short }) : short;
}

/** What older entries' English titles call each type, lower case and without "leave". */
const LEGACY_TITLE_NAMES: Record<LeaveType, string> = {
  LAP: "lap",
  LHAP: "lhap",
  COMMUTED: "commuted",
  LND: "lnd",
  EOL: "eol",
  STUDY: "study",
  WRIIL: "wriil",
  PATERNITY: "paternity",
  MATERNITY: "maternity",
  CCL: "ccl",
  CHILD_ADOPTION: "child adoption",
  CL: "cl",
  SPECIAL_CL: "special cl",
  JOINING_TIME: "joining time",
};

export function isLeaveType(value: unknown): value is LeaveType {
  return typeof value === "string" && Object.hasOwn(LEGACY_TITLE_NAMES, value);
}

/**
 * The leave an older entry's English title starts with ("CL leave — ...", "Paternity leave leave — ..."),
 * for rows saved before the payload carried `leaveType`. "CR" means a leave taken against CR credit.
 * The title is only read to find the type; it is never shown.
 */
export function leaveTypeFromTitle(title: string): LeaveType | "CR" | null {
  const head = (title.split(/\s+[—-]\s+/)[0] ?? "").trim().toLowerCase().replace(/_/g, " ").replace(/(\s+leave)+$/, "");
  if (head === "cr") return "CR";
  const match = (Object.entries(LEGACY_TITLE_NAMES) as [LeaveType, string][]).find(([, name]) => name === head);
  return match?.[0] ?? null;
}

/** Leave types shown on the take-leave form (excludes removed / admin-only types). */
export const LEAVE_TYPES_FORM: LeaveType[] = [
  "CL",
  "LAP",
  "LHAP",
  "SPECIAL_CL",
  "PATERNITY",
  "MATERNITY",
  "CCL",
];

/** Only these leave types deduct from the user's leave balance ledger. */
export const BALANCE_DEDUCTING_LEAVE_TYPES: LeaveType[] = ["CL", "LAP", "LHAP"];

export function isBalanceDeductingLeaveType(type: LeaveType): boolean {
  return BALANCE_DEDUCTING_LEAVE_TYPES.includes(type);
}

/** @deprecated Use LEAVE_TYPES_FORM */
export const LEAVE_TYPES_ORDERED = LEAVE_TYPES_FORM;
