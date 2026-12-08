// An error the user is meant to read. Pure (no React, no Next), so services, `edit-rules` and the
// schemas can raise one without knowing the language. The action boundary turns it into text in
// the request's language (`src/lib/action-errors.ts`).

import { english } from "@/i18n/english";
import type { I18n, MessageKey, ParamNames } from "@/i18n/translate";
import { formatDate } from "@/lib/utils";

/**
 * A value that goes into a message. A `Date` is formatted with the active locale; a function words
 * something from its own facts in the active language (an entry's name, a status), so the service
 * never has to build text or read an entry's stored English title.
 */
export type ErrorParam = string | number | Date | ((i18n: I18n) => string);

export type ErrorParams<K extends MessageKey> = {
  [Name in ParamNames<K>]: Name extends "count" ? number : ErrorParam;
};

type ErrorArgs<K extends MessageKey> = [ParamNames<K>] extends [never] ? [] : [params: ErrorParams<K>];

/** Params as the translator takes them: dates formatted, deferred values worded. */
export function resolveErrorParams(
  params: Record<string, ErrorParam> | undefined,
  i18n: I18n,
): Record<string, string | number> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(params)) {
    out[name] =
      value instanceof Date
        ? formatDate(value, i18n.locale)
        : typeof value === "function"
          ? value(i18n)
          : value;
  }
  return out;
}

export class UserError<K extends MessageKey = MessageKey> extends Error {
  readonly key: K;
  readonly params: Record<string, ErrorParam> | undefined;

  constructor(key: K, ...args: ErrorArgs<K>) {
    const params = args[0] as Record<string, ErrorParam> | undefined;
    // English, so a log line or a caller that does not translate still reads sensibly.
    super((english.t as (key: MessageKey, params?: Record<string, string | number>) => string)(
      key,
      resolveErrorParams(params, english),
    ));
    this.name = "UserError";
    this.key = key;
    this.params = params;
  }

  /** The message in the given language. */
  text(i18n: I18n): string {
    return (i18n.t as (key: MessageKey, params?: Record<string, string | number>) => string)(
      this.key,
      resolveErrorParams(this.params, i18n),
    );
  }
}
