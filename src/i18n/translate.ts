// The translator itself. Pure (no React, no Next) so `src/lib` modules and unit tests can use it.

import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import type { en } from "@/i18n/messages/en";

/** A message is a string, or one/other forms picked by the `count` param. */
export type Message = string | { one: string; other: string };

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, Message>;
/** `count` must be a number: it picks the plural form, and a formatted "1,250" would not parse. */
export type Params = { count?: number } & Record<string, string | number>;
export type Translator = (key: MessageKey, params?: Params) => string;

const PLACEHOLDER = /\{(\w+)\}/g;

/** `{name}` placeholders in a message, for checking that every language uses the same ones. */
export function placeholdersOf(message: Message): string[] {
  const text = typeof message === "string" ? message : `${message.one} ${message.other}`;
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
}

export function createTranslator(locale: Locale, messages: Messages): Translator {
  const plurals = new Intl.PluralRules(intlLocale(locale));
  return (key, params) => {
    // A key typo is a compile error; this only guards a stale client bundle. Own properties only,
    // so a key like "constructor" can't reach Object.prototype.
    if (!Object.hasOwn(messages, key)) return key;
    const message = messages[key];
    const text =
      typeof message === "string"
        ? message
        : plurals.select(Number(params?.count ?? 0)) === "one"
          ? message.one
          : message.other;
    return params
      ? text.replace(PLACEHOLDER, (whole, name: string) =>
          Object.hasOwn(params, name) ? String(params[name]) : whole,
        )
      : text;
  };
}
