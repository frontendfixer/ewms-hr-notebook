// Turns whatever an action caught into text for the user, in their language. Pure (no React, no Next),
// so it is unit-tested in both languages. The only place where service and schema message keys become
// text; `src/actions/events.ts` calls it from `run()`.

import { ZodError } from "zod";
import { english } from "@/i18n/english";
import { en } from "@/i18n/messages/en";
import { placeholdersOf, type I18n, type MessageKey, type PlainKey } from "@/i18n/translate";
import { UserError } from "@/lib/user-error";

/** Form fields whose missing value reads "Please enter …". */
const ENTER_KEYS: Record<string, PlainKey> = {
  workDate: "err.enter.workDate",
  startDate: "err.enter.startDate",
  endDate: "err.enter.endDate",
  journeyDate: "err.enter.journeyDate",
  returnDate: "err.enter.returnDate",
  basicPay: "err.enter.basicPay",
  payLevel: "err.enter.payLevel",
  to: "err.enter.to",
  date: "err.enter.date",
  name: "err.enter.name",
  restWeekday: "err.enter.restWeekday",
};

/**
 * A message a schema attached to its check: only our own keys that need no params count, never Zod's
 * English defaults (and never a key whose `{placeholder}` nothing here could fill).
 */
function isPlainKey(value: unknown): value is PlainKey {
  return (
    typeof value === "string" &&
    Object.hasOwn(en, value) &&
    placeholdersOf(en[value as MessageKey]).length === 0 &&
    typeof en[value as MessageKey] === "string"
  );
}

function zodKey(error: ZodError): PlainKey {
  const issue = error.issues[0];
  if (isPlainKey(issue?.message)) return issue.message;
  const field = String(issue?.path[0] ?? "");
  if (issue?.code === "invalid_type" && Object.hasOwn(ENTER_KEYS, field)) return ENTER_KEYS[field];
  return "err.check";
}

export type ActionFailure = {
  /** In the user's language. */
  message: string;
  /** Something unexpected: worth a log line, and the user sees only a generic message. */
  unexpected: boolean;
};

export function errorMessage(error: unknown, i18n: I18n): ActionFailure {
  if (error instanceof UserError) return { message: error.text(i18n), unexpected: false };
  if (error instanceof ZodError) return { message: i18n.t(zodKey(error)), unexpected: false };
  // A database or driver error, or a bug: never shown, whatever its English text says.
  return { message: i18n.t("err.saveFailed"), unexpected: true };
}

/** The same error in English, for logs and tests. */
export function englishMessage(error: unknown): string {
  return errorMessage(error, english).message;
}
