// English text for things that are stored or leave the app, never shown in the user's language:
// event titles in the database (D6), the English copy of a `UserError`'s message (for logs), CSV/PDF exports (D7).
// Server-only in spirit: do not import it from client components, it pulls the whole English catalog.

import { createI18n } from "@/i18n/translate";
import { en } from "@/i18n/messages/en";

export const english = createI18n("en", en);
export const tEnglish = english.t;
