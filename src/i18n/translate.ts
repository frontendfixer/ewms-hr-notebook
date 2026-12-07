// The translator itself. Pure (no React, no Next) so `src/lib` modules and unit tests can use it.

import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import type { en } from "@/i18n/messages/en";

/** A message is a string, or one/other forms picked by the `count` param. */
export type Message = string | { one: string; other: string };

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, Message>;

/** Every `{name}` in a message type, e.g. "Hi {name}, {n} left" gives "name" | "n". */
type PlaceholderNames<S extends string> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | PlaceholderNames<Rest>
  : never;

/** The text of one message: both forms of a plural. */
type TextOf<K extends MessageKey> = (typeof en)[K] extends { readonly one: infer One; readonly other: infer Other }
  ? One & string | Other & string
  : (typeof en)[K] & string;

/** The parameter names key `K` needs. A counted message always needs `count`, even if no form shows it. */
export type ParamNames<K extends MessageKey> = K extends MessageKey // distribute: a union of keys needs the params of each
  ? PlaceholderNames<TextOf<K>> | ((typeof en)[K] extends { readonly one: string } ? "count" : never)
  : never;

/**
 * The params key `K` takes, derived from the English text, so a missing or misspelt `{name}` is a
 * compile error. `count` must be a number: it picks the plural form, and a formatted "1,250" would
 * not parse.
 */
export type ParamsOf<K extends MessageKey> = {
  [Name in ParamNames<K>]: Name extends "count" ? number : string | number;
};

export type Translator = <K extends MessageKey>(
  key: K,
  ...args: [ParamNames<K>] extends [never] ? [] : [params: ParamsOf<K>]
) => string;

/** Keys whose message takes no params: safe to store in a table and call as `t(key)`. */
export type PlainKey = { [K in MessageKey]: [ParamNames<K>] extends [never] ? K : never }[MessageKey];

/** What lib code needs to produce text: the translator, and the locale for dates and numbers. */
export type I18n = { locale: Locale; t: Translator };

const PLACEHOLDER = /\{(\w+)\}/g;

/** `{name}` placeholders in a message, for checking that every language uses the same ones. */
export function placeholdersOf(message: Message): string[] {
  const text = typeof message === "string" ? message : `${message.one} ${message.other}`;
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
}

export function createTranslator(locale: Locale, messages: Messages): Translator {
  const plurals = new Intl.PluralRules(intlLocale(locale));
  // The public type ties params to the key; inside, params are loose.
  const translate = (key: MessageKey, params?: Record<string, string | number>): string => {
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
  return translate as Translator;
}

export function createI18n(locale: Locale, messages: Messages): I18n {
  return { locale, t: createTranslator(locale, messages) };
}
