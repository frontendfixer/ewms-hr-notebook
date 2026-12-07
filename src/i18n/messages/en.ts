// Source of truth for every key. Add a key here, then `hi.ts` fails to compile until it has one too.
// Keys are `area.thing`; text with variables uses `{name}`; counted text is { one, other }.
// Hindi domain terms follow docs/I18N-GLOSSARY.md.

import type { Message } from "@/i18n/translate";

export const en = {
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.back": "Back",
  "common.edit": "Edit",
  "common.delete": "Delete",
  "common.search": "Search",
  "common.signOut": "Sign out",

  "nav.home": "Home",
  "nav.calendar": "Calendar",
  "nav.timeline": "Timeline",
  "nav.claims": "Claims",
  "nav.more": "More",
  "nav.leaves": "Leaves",
  "nav.reports": "Reports",
  "nav.settings": "Settings",

  "language.title": "Language",
  "language.description": "Choose the language the app is shown in.",
} satisfies Record<string, Message>;
