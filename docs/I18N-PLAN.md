# Hindi (and multi-language) support — strategy and roadmap

Status: implemented through Phase 6; the Hindi awaits a native-speaker review. Phases are tracked in the checklist at the bottom.

## 1. Goal

Let a signed-in or signed-out user switch the app between **English** and **Hindi (हिन्दी)**, with every
screen a normal user sees fully translated, and with a structure that makes a third language a
matter of adding one file.

Decisions already made:

| #   | Decision                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **Admin stays English only.** `src/app/(admin)`, `src/components/admin`, `src/lib/admin-usage.ts`, `src/actions/admin.ts`.                 |
| D2  | **Domain terminology is transliterated, not translated**: CR → सीआर, Night Duty → नाइट ड्यूटी, HRMS → एचआरएमएस. See `docs/I18N-GLOSSARY.md`. |

Proposed decisions (flag any you disagree with; defaults shown):

| #   | Proposal                                                                                                                                      | Why                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D3  | **Latin digits (0-9) in Hindi**, e.g. `₹1,25,000`, `7 दिस॰ 2026`. Month and weekday names are Devanagari.                                     | Amounts and dates are copied into HRMS and bills, which use Latin digits. Indian grouping (lakh/crore) is already used.                                 |
| D4  | **Language lives in a cookie** (`locale`), not in the URL (`/hi/...`).                                                                        | Signed-in PWA with a service worker and an offline page: prefixing every route would churn caching, auth redirects and bookmarks for no SEO benefit.    |
| D5  | **A small in-house translator**, no i18n library.                                                                                             | Two languages, one plural rule that matters. Pure functions in `src/lib` need a framework-free `t()` anyway. Typed keys give compile-time completeness. |
| D6  | **Stored data stays language-neutral (English).** Event `title`s in the DB are never translated; screens render from `eventType` + `payload`. | Translating at display time means changing language never needs a migration, and old rows work in both languages.                                       |
| D7  | **Exports (monthly CSV/PDF) and link previews (OG image, manifest, share text) stay English** for v1.                                         | They leave the app (office submission, WhatsApp crawlers that send no cookie). Revisit later. **Printing is not an export:** a Hindi screen prints Hindi (Phase 6 decision); tab titles, including the offline page's, stay English. |
| D8  | **Brand name "EWMS" stays in Latin** (logo, title).                                                                                           | It is a logo, not a term.                                                                                                                               |

## 2. Findings that shape the plan

From the code inventory:

- **No i18n exists.** About 9.7k lines of TSX; roughly 400–600 user-visible strings (heuristic count,
  expect more once plurals and templates are split out).
- **Strings are built in `src/lib`**, not just in components: `event-summary.ts`, `claim-summary.ts`,
  `report-summary.ts`, `event-card-display.ts`, `leave-types.ts`, `leave-hrms.ts`, `design-tokens.ts`
  (claim status labels), `rest-day.ts` (weekday names). These are pure and unit-tested
  (`tests/unit/*.test.ts`), so they must receive a `t` function rather than import a hook.
- **Validation messages** are English literals in `src/lib/validations/schemas.ts`, and server actions
  return English error strings (`src/actions/events.ts`) that the client toasts.
- **Stored English leaks into display.** `event.title` is persisted as English text, and some display
  code parses it for legacy rows (`event-summary.ts` `crAmount`, `legacy` route parsing); `dayLabel` is
  stored as `"Sunday"` in payloads. Display must stop depending on `title`; `dayLabel` needs mapping to a
  weekday key.
- **Search matches `title`** (`event-service.ts`, `contains`). Hindi users search their own remarks fine,
  but English-only title matches won't hit Hindi queries. Accepted for v1; decided in Phase 6: search also matches the words an entry
  is shown with (see "Phase 6 outcome").
- **Formatting** is concentrated in `src/lib/utils.ts` (`en-IN` `Intl` formatters) plus 15 files with
  `toLocaleString`/`date-fns`. `ui/calendar.tsx` (react-day-picker) needs a `locale` prop.
- **Font**: Geist has no Devanagari glyphs; without a font, Hindi falls back to a system font that varies
  by device.
- **Offline page** is precached by the service worker at install time, so it cannot follow the language
  setting afterwards. It will show both languages.
- **Layout impact**: Devanagari renders taller and wider than Latin. Bottom nav labels, badges and
  buttons are the likely overflow points.

## 3. Architecture

```
src/i18n/
  config.ts          LOCALES = ["en","hi"], DEFAULT_LOCALE, LOCALE_COOKIE, isLocale(), intlLocale(locale)
  translate.ts       createTranslator(locale, messages) -> t(key, params?), createI18n -> { locale, t };
                     types Message, Messages, MessageKey, ParamsOf<K>, PlainKey (keys without params)
                                                                               (pure, no React, no Next)
  english.ts         english / tEnglish: an English translator for text that is stored or exported
                     (event titles, service error strings, CSV). Never shown through the user's locale
  glossary.ts        GLOSSARY terms + ALLOWED_LATIN, checked by tests against the catalogs
  messages/
    en.ts            source of truth for the keys (`satisfies Record<string, Message>`)
    hi.ts            annotated `: Messages`, so a missing or extra key is a compile error
  server.ts          getLocale() (cookie -> Accept-Language -> "en"), getI18n() ({ locale, t }), getT(); uses next/headers,
                     so it cannot be imported from client code
  client.tsx         <I18nProvider locale messages>, useI18n(), useT(), useLocale()  ["use client"]
```

- **Keys** are flat and namespaced (`nav.home`, `claims.status.paid`, `leave.type.CL`), typed as
  `keyof Messages`, so `t("nav.hom")` fails `tsc`.
- **Typed params**: `en` is `as const`, so `t("cr.pill.left")` without `{left}`, a misspelt placeholder, a
  string `count`, or params on a message that has none are compile errors (also for a union of keys).
- **Lib modules** (`src/lib`) stay pure: they take an `I18n` (or a bare `t` when they need no locale) and
  return text. Callers pass `await getI18n()` or `useI18n()`. Dates and numbers take the locale too.
- **Stored vs shown text (D6)**: an event's stored `title` is English and is never shown when the payload is
  enough. `summarizeEvent`/`formatEventCardDisplay` build the text from `eventType` + payload. Rows written
  before a payload field existed fall back to parsing the title (`leaveTypeFromTitle`, `legacyTravelRoute`,
  CR amount/expiry, "Status → X"); an unknown system type shows the title. Stored `dayLabel` ("Sunday")
  maps to a weekday key unless `dayKind` says it is a holiday name. Anything written to the database or
  exported goes through `tEnglish`.
- **Params and plurals**: `{name}` interpolation; a message may be `{ one, other }`, chosen with
  `Intl.PluralRules(locale)` from a `count` param. (In Hindi 0 and 1 are both "one".)
- **Locale resolution order**: `locale` cookie → `Accept-Language` (ranked by q-value and header order,
  so `en-IN,hi;q=0.9` is English) → `en`. Reading never writes; only the language picker sets the
  cookie (1 year, `httpOnly`, `SameSite=Lax`, path `/`, `Secure` in production). Switching language also clears the service worker's runtime page caches (they hold pages in the old language), only when the language actually changes.
- **Server components** call `const t = await getT()`. **Client components** use `useT()` from a provider
  mounted in `Providers`, fed the active locale's messages by the root layout. Only the active
  language's messages are sent to the client.
- **Root layout**: `<html lang={locale}>`; metadata `description`/titles stay English (D7).
- **Font**: `Noto_Sans_Devanagari` via `next/font/google`, `subsets: ["devanagari"]`, `preload: false`,
  appended to the `--font-sans` stack. The browser only downloads it when Devanagari text is on screen,
  so English users never download it to render a page (until Phase 2, when the language picker shows
  "हिन्दी" to everyone, which does fetch it). (The service worker does precache it, about
  155 KiB once at install, so Hindi also renders correctly offline; that is deliberate for an
  offline-first app.)
- **Formatting**: `intlLocale()` in `src/i18n/config.ts` maps `hi` to `hi-IN-u-nu-latn` (D3). The existing
  formatters in `src/lib/utils.ts` gained an optional `locale` argument defaulting to English, so call sites migrate gradually and English output never changes.
- **Admin English-only (D1) is enforced, not just intended**:
  - an ESLint rule forbids importing `i18n` (aliased, relative or `import()`) in the admin files **and in
    the shared pieces admin builds on** (`components/ui/**`, `user-avatar`, `brand/**`,
    `session-keep-alive`, `action-toast`, `admin-paging`, `admin-user-service`). Shared primitives take
    their labels from the caller instead of calling `useT()`, so translating them can never leak Hindi
    into admin;
  - the admin layout wraps its content in `lang="en"`, and the admin dialog (portalled to `<body>`, outside
    that wrapper) sets `lang="en"` itself;
  - D1 covers admin-owned screens. Global app chrome that is not part of the admin screens (the "update
    available" prompt in `Providers`, once Phase 4f translates it) follows the user's language.
- **Guardrail tests** (`tests/unit/i18n.test.ts`):
  1. `hi` and `en` have identical keys, the same shape (string vs one/other) and the same `{param}` set
     per key, checked plural form by plural form;
  2. no blank strings;
  3. Hindi text is Devanagari only (Unicode script check: no Latin or other scripts, no Devanagari digits;
     digits, punctuation, `₹` and `।` are neutral; `EWMS` and `{params}` are exempt);
  4. glossary terms: wherever an English message uses a term from `src/i18n/glossary.ts`, the Hindi
     message must contain the glossary's spelling (so `क्लेम्स` cannot be quietly replaced by `दावे`);
  5. translator behaviour: plurals (Hindi 0 = singular), placeholders inserted verbatim, own-property
     lookups only, and strict `Accept-Language` parsing (malformed entries skipped, order preserved).

`docs/I18N-GLOSSARY.md` is the readable copy of the glossary; `src/i18n/glossary.ts` is the checked copy.
Change them together.

### Messages from the server (Phase 5 design)

Two ways to translate what an action sends back were weighed: (a) schemas and services return stable keys and
the client translates them with `useT()`; (b) the action reads the cookie (`getI18n()`) and returns finished text.
**Chosen: keys travel through the pure code, the action boundary turns them into text (b).**

- Pure code never knows a language. Services, `edit-rules` and the Zod schemas carry a typed `MessageKey`
  (plus params): services throw `UserError(key, params)` (`src/lib/user-error.ts`), schemas use
  `message: m("err.…")` (a `PlainKey` helper, so a typo is a compile error), `crEditConflict` returns a
  `UserError`. A `UserError`'s own `message` is the English text (`tEnglish`), so logs and any caller that
  does not translate still read sensibly.
- `run()` in `src/actions/events.ts` is the one place that translates (`errorMessage(error, i18n)` in
  `src/lib/action-errors.ts`, pure and unit-tested): `UserError` → its key; `ZodError` → the first issue's key,
  or "Please enter <field>" for a missing value, or "Please check the form"; anything else is logged and shown
  as a generic message, so an unexpected English `Error.message` can never reach a Hindi screen.
- Params that name something are held as values and worded where the message is built: a `Date` is formatted with
  the locale of whoever reads it (Latin digits, D3), and a function `(i18n) => string` words an entry from its own
  facts (`eventHeadline`), never from its stored English title (D6). A `UserError` builds its English `message`
  at construction (so the function runs once in English there) and the reader's text at the action boundary
  (`error.text(i18n)`, a second call in the reader's language). The functions must be side-effect free.
- Why not (a): `toastResult` is a shared piece (admin builds on it, so it may not import i18n) and would need a
  `t` threaded through every call site and every `ActionResult` consumer; `ActionResult.error` stays a plain
  string and the 17 `toastResult` call sites do not change. Both the server and the client read the same cookie, so the
  language of the error is the language of the page. Success toasts were already translated on the client in
  Phase 4 (they are not data from the server).
- `src/actions/admin.ts` is untouched (English, D1); it has its own local `run()`, not the one in `events.ts`.
- Stored text is unchanged and English (D6, D7): event titles, the CSV, and the app's own remarks on history
  entries ("Edited by user", "Deleted by user", constants in `src/lib/app-remarks.ts`). Titles are English literals
  or `tEnglish` text (checked: a CR recorded in Hindi was stored as "CR work (Sunday) — 6 Dec 2026"). Screens
  never show those two remarks as the user's words (`isAppVoidRemark`).
- A missing required field is rejected before coercion (`requiredDate`, a blank basic pay): `z.coerce.date()`
  alone turned a field that was not sent into 1970-01-01 and `z.coerce.number()` turned it into 0.
- A test fails if a `new Error("…")` with a literal message comes back in the services or the user actions, so a
  new English error cannot slip in.

### Search, "now" and the app's own error pages (Phase 6)

- **Search** (`src/lib/search-text.ts`): the database matches the stored English title and the remarks; the page also scans the latest
  1,500 entries and keeps those whose *shown* text (`summarizeEvent`, in the active language) contains every query word, then merges
  the two newest first. Pure, tested in both locales.
- **India's calendar** (`indiaDate`, `indiaDayStart`, `indiaMonthStart`, `indiaYearStart` in `src/lib/utils.ts`): every "this month",
  "this year" and "today" cutoff starts from India's date, then builds bounds as server-local midnights, the way dates are stored.
- **`src/app/not-found.tsx` and `src/app/error.tsx`** replace Next's English defaults; they sit under the root layout, so the
  translations are available. A failure of the root layout itself still shows Next's page.
- **QA tooling** (`scripts/qa/`): a dependency-free DevTools-protocol driver and the offline-language check (`bun run qa:offline`).

### Why not `[lang]` routes or `next-intl`?

- `[lang]` routing (the pattern in the Next docs) is aimed at public, SEO-driven sites. Here it would
  touch every route, the service worker's cached start URL (`/home`), auth redirects and the PWA
  manifest, and give nothing back.
- `next-intl` is a good library and the right call at 5+ languages or heavy ICU needs. For two
  languages it adds a dependency whose compatibility with this Next version we would have to
  validate, and we would still need our own `t()` for the pure lib modules. If the app grows, our key
  structure maps 1:1 onto it.

## 4. Translation rules

See `docs/I18N-GLOSSARY.md` for the term list. In short:

1. **Domain terms** (leave types, pay terms, claim terms, railway jargon) → Devanagari transliteration of
   the English term, always the same spelling (glossary is the single source).
2. **Ordinary UI words** (Save, Cancel, Back, "Something went wrong") → plain, short Hindi in a polite
   (आप) register; where Indian workplaces say the English word anyway (मोबाइल, ऐप), use that.
3. **Numbers, ₹, dates** stay Latin-digit (D3).
4. **User-entered text** (remarks, destinations) is never touched.
5. Keep strings short; Hindi runs ~20–30% longer.
6. Never concatenate sentence fragments in code; use whole messages with params, because Hindi word
   order differs (verb last).
7. **Every Hindi string gets a native-speaker review before release**; the PR description lists the
   files to review.

## 5. Roadmap

Each phase is one PR, kept small enough to review and to verify end to end. Types follow `CLAUDE.md`:
phases with no visible change are `chore`/`refactor`; phases a user can see are `feat`.

| Phase                                | Outcome                                                                                                                                                                                                                                                                                | PR type       |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| **0. Plan**                          | This document and the glossary.                                                                                                                                                                                                                                                        | `docs(i18n)`  |
| **1. Foundation**                    | `src/i18n/*`, typed `en`/`hi` message files (seeded with nav and common strings), `getT`/`useT`, provider in `Providers`, `<html lang>`, Devanagari font, locale-aware formatters, admin lint rule, guardrail tests. English output is visually identical (same text and layout; only a font class and font CSS are added).                                 | `chore(i18n)` |
| **2. Language switch + first slice** | Language picker in Settings and on the login page (a server action sets the cookie, then the page refreshes). Hindi for the shell (sidebar, bottom nav, quick-add button, search, theme toggle, More page, sign-out dialogs) **and the login screen**, since it carries the picker. Brand pieces take their text from the caller. **Checkpoint: native-speaker review of the Hindi before continuing.** | `feat(i18n)`  |
| **3. Lib-level strings**             | Inject `t` into `leave-types`, `leave-hrms`, `design-tokens` labels, `rest-day`, `event-summary`, `event-card-display`, `claim-summary`, `report-summary`. Stop reading `event.title` for display (D6); map `dayLabel` to a weekday key. Update the unit tests to run in both locales. | `feat(i18n)`  |
| **4a. Home**                         | Home page, summary card, feed widgets.                                                                                                                                                                                                                                                 | `feat(i18n)`  |
| **4b. Add flows**                    | CR, leave wizard, night duty, travel forms and allowance previews.                                                                                                                                                                                                                     | `feat(i18n)`  |
| **4c. Records**                      | Timeline, records, event detail/edit, calendar, filters, search.                                                                                                                                                                                                                       | `feat(i18n)`  |
| **4d. Claims**                       | Claims overview, settlement rows, status timeline.                                                                                                                                                                                                                                     | `feat(i18n)`  |
| **4e. Reports**                      | Reports, insights, report blocks.                                                                                                                                                                                                                                                      | `feat(i18n)`  |
| **4f. Account screens**              | Leaves, settings, holidays, profile, onboarding, offline (bilingual), update prompt. (The login screen moved into Phase 2.)                                                                                                                                                                                            | `feat(i18n)`  |
| **5. Messages from the server**      | Toasts, `ActionResult` errors, Zod schema messages (schemas become `makeSchemas(t)` or return message keys translated by the client).                                                                                                                                                  | `feat(i18n)`  |
| **6. QA and hardening**              | Visual pass at 360px width in Hindi (truncation, line height), dark mode, print, offline page; real-DB end-to-end run (throwaway MySQL, signed session) switching language and walking each flow; update `README` and `docs/UX-SPEC.md`; final glossary audit; automate the offline-language check (production build, service worker active, switch language, stop the server, reload: no page may come back in the old language; verified by hand in Phase 2).                         | `docs`/`fix`  |

Phase 3 delivered the planned typing improvement: placeholders are derived per key from `en`, so a
missing `{count}` is a compile error instead of showing up on screen.

Every phase ends with the council check (section 6) before its PR is opened.

Optional later: sync the language to a `UserSetting` so it follows the account across devices; localised
exports and link previews (D7); a third language.

## 6. Verification, per phase

Every phase must pass before its PR is opened:

- `bun run lint`, `bun run test`, `bun run build` (what CI runs).
- Phase 1: a diff of rendered English pages shows no change.
- Phases 2+: run the app, switch to Hindi, walk the screens in the phase on a phone-width viewport and on
  desktop, in light and dark; confirm no English strings remain on those screens (except admin and
  user-entered text) and no layout breakage.
- Phases touching services, actions or exports: run against a real database, not only unit tests.
- **Council check** (below) on the phase's diff, with every finding fixed or explicitly declined.

### Council check

Every phase gets a two-model review before its PR is opened. The two models come from different
providers so they do not share blind spots:

| Reviewer | Provider / model         | Effort |
| -------- | ------------------------ | ------ |
| Opus     | Claude `claude-opus-5-5` | high   |
| Sol      | Codex `gpt-6.2-sol`      | medium |

How it runs:

1. Finish the phase and get lint, `tsc`, tests and build green first; do not spend reviewers on red code.
2. Start both reviewers in parallel as read-only review tasks on the shared checkout (so they see the
   uncommitted diff). They must not edit, commit or start servers; the author applies the fixes.
3. Brief each one with: this plan and the glossary, the phase being reviewed (`git diff` plus new files),
   and the review areas below. Ask for findings ordered by severity, each with file and line, evidence
   (a command output where possible) and a concrete fix.
4. Triage. Fix every finding that holds up, verify each claim before acting on it (a reviewer can be
   wrong), and write down any finding that is declined and why. Where the two disagree, decide on the
   evidence, not on a vote.
5. Re-run lint, `tsc`, tests and build, and add a regression test for each real bug.
6. Record the outcome (findings fixed / declined) in the PR description.

Review areas, by phase:

- **Always:** correctness and edge cases; Next.js behaviour (static vs dynamic rendering, caching,
  service worker, hydration); admin stays English (no `@/i18n` reachable from admin, including shared
  components); typing and test quality; docs match the code; security (cookies, anything user-controlled
  reaching HTML or headers).
- **Every phase that adds Hindi text:** Hindi quality against the glossary (terms transliterated,
  register, naturalness for railway staff, no sentence built by concatenation), plus a scan for English
  left on the screens in scope.
- **Phases 3 and 5:** the pure `lib` code and the server actions; legacy rows that depend on English
  `title`s; both locales covered by tests.
- **Phase 6:** a final council pass over the whole branch, not just the last diff.

The council does not replace the native-speaker Hindi review (a release gate); it catches mistakes
before that person's time is spent.

## 7. Risks

| Risk                                                   | Mitigation                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Hindi wording is wrong or unnatural for railway staff. | Glossary is the single source for terms; native-speaker review is a release gate per phase.                |
| Missed English strings.                                | Phase checklist per screen; typed keys; QA pass looking for Latin text in Hindi mode.                      |
| Layout overflow from longer, taller Devanagari.        | Explicit mobile QA in Phase 6; fix with `min-w-0`/wrapping, not by shortening meaning.                     |
| Legacy rows that rely on English `title` parsing.      | Phase 3 keeps the legacy fallbacks but never shows `title` to the user when `eventType`/`payload` suffice. |
| Pure `lib` tests lock in English.                      | Tests build a translator for `en` and `hi` and assert both.                                                |
| Service-worker caching of the offline page / fonts.    | `/offline` is `force-static` (request-independent: the precached copy must not depend on the cookie of whoever triggered the install) and bilingual, with explicit `lang` tags on each language (Phase 4f). The font is precached (~155 KiB) for offline Hindi.                               |
| Cookie-only preference is lost on a new device.        | Accept-Language fallback gives Hindi phones Hindi by default; account sync is a listed follow-up.          |

## 8. Progress

- [x] Phase 0: plan and glossary
- [x] Phase 1: foundation (on branch `feat/hindi-i18n`)
  - [x] Phase 1 council check: Opus 5.5 high + GPT Sol 6.2 high reviewed; findings triaged and fixed (see PR notes below)
- [x] Phase 2: language switch + shell + login screen (on branch `feat/hindi-i18n`)
  - [x] Phase 2 council check: Opus 5.5 high + GPT Sol 6.2 high reviewed; findings fixed (see below)
- [x] Phase 3: lib-level strings (on branch `feat/hindi-i18n`)
  - [x] Phase 3 council check: Opus 5.5 high + GPT Sol 6.2 high reviewed; findings triaged (see below)
- [x] Phase 4: screens, one PR each (+ council check)
  - [x] 4a Home: page, summary card, feed widgets (on branch `feat/hindi-i18n`)
    - [x] 4a council check: Opus 5.5 high + GPT Sol 6.2 high reviewed; findings triaged (see below)
  - [x] 4b Add flows (on branch `feat/hindi-i18n`, uncommitted)
  - [x] 4c Records
  - [x] 4d Claims
  - [x] 4e Reports
  - [x] 4f Account screens
  - [x] 4b–4f council check: Opus 5.5 high + GPT Sol 6.2 high reviewed the uncommitted diff; findings triaged (see "Phase 4b–4f council outcome")
- [x] Phase 5: server messages
  - [x] Phase 5 council check: Opus 5.5 high + GPT Sol 6.2 high reviewed the uncommitted diff; findings triaged (see "Phase 5 council outcome")
- [x] Phase 6: QA and hardening
  - [x] Phase 6 council check: Opus 5.5 high + GPT Sol 6.2 high on the whole branch (see "Phase 6 council outcome")
- [x] Later: bilingual user guide (`/guide`, `docs/guide/en.md` + `hi.md`). The only page where `?lang=` sets the language (a shared link keeps its language; no cookie is written). Its Hindi follows the glossary and needs the same native-speaker review.

### Phase 1 council outcome

Fixed: strict `Accept-Language` parsing (spacing, `Q`, malformed q-values, bad subtags); own-property
lookups in the translator; `count` typed as a number; `/offline` made `force-static`; admin dialog `lang`;
admin lint widened (shared pieces, relative and `import()`), plus an `EnglishOnly` provider boundary in the
admin layout; catalog tests check shape and placeholders per plural form, Devanagari-only script, and
glossary spellings (`src/i18n/glossary.ts`); Hindi consistency (plural rule, UI-verb rule, मासिक बिल, अधिक);
docs aligned with the code.

Declined, with reason: underscore locale tags (`hi_IN` is not valid HTTP; browsers send `hi-IN`); excluding
the font from the service-worker precache (offline-first app, ~155 KiB once, so it is documented
instead); making global app chrome (update prompt, toasts) English inside admin (D1 covers admin-owned
screens); adding the `server-only` package (`next/headers` already blocks client imports).

Left for the native-speaker review: the Hindi choices recorded in `docs/I18N-GLOSSARY.md`.

### Phase 2 council outcome

Fixed: a failed language switch no longer reaches an error boundary (inline, translated error and retry);
the switcher records an explicit choice of the language already shown, drops `router.refresh()` (Next
re-renders when an action writes a cookie) and uses `aria-disabled` so focus stays put; switching language
clears the service worker's runtime page caches (checked on a production build: stale English page copies
were in the cache before the switch and gone after, and with the server stopped nothing came back in the old
language), and only when the language really changes; logo link and build tooltip are translated;
glossary matcher ignores case, allows plurals, matches Hindi as whole words and ignores `{placeholder}`
names, with new terms (Pay, Allowance, Credit, Balance, Export, Admin, Light, Dark, System, Account,
Device); `setLocale` has tests; Hindi wording tightened (consistent निजी, "फिर से कोशिश करें", plain Hindi for
Manage/Insights/holidays, no nuqta rule); the Settings heading, theme and account cards are translated now
so the page does not mix languages next to the Language card; sidebar headings keep Devanagari letter-spacing
normal.

Declined: none of the findings. One wording choice kept: `login.subtitle` stays close to the English
("आपकी निजी भारतीय रेल एचआर नोटबुक") rather than a rewrite that changed its meaning.

Left for the native-speaker review: the Hindi strings added in Phase 2 (see the glossary's review notes).

### Phase 3 council outcome

Fixed:
- Typing: a union of keys (some with params, some without) skipped the param check; `ParamNames` is now
  distributive and a mixed union needs params (`@ts-expect-error` test).
- Odd stored data never throws: a non-string `action`, an unparseable payload date or CR expiry (shown as
  "समाप्ति —"), a blank `to` (treated as missing).
- Legacy titles: "Travelogue" no longer loses its first letters; a decimal CR title ("+0.5 CR earned") is
  detected; `CR_CONSUMED` reads its amount from the title; `PAYMENT_RECEIVED` without `to` reads as Paid;
  a system type with no headline shows the title instead of a domain card; `SPECIAL_CL` underscore titles.
- A holiday keeps its own name even when it equals a weekday's name (`dayKind` is now stored on new CR
  credits and respected on read).
- Half-year ledger periods read "जनवरी–जून 2026" in Hindi instead of "2026-H1".
- Whole messages instead of fragments: HRMS buttons, claim mark/marked, "{n} day(s) not counted"
  (plural), "{count} days of {type}", CR card expiry and "leave applied" lines.
- Performance: Intl formatters are cached per locale/options.
- The app's own English "Edited by user" remark no longer leaks under an edited entry.
- Calendar tile and HRMS list titles are built from the entry, not its stored title.

Declined, with reason:
- Making `english.ts` server-only with a runtime guard: it is pure and harmless on the client; the rule is
  documented instead.
- Translating stored event titles in the database (D6 says stored data stays English).
- Translating user-entered text (holiday names, remarks, places).

Flagged, left for Phase 4 (done in 4b–4f): English page chrome on the screens that now show Hindi rows: claims overview and
detail text, forms, report blocks, the event detail heading and "Related" titles, "Billed monthly in …",
calendar grid, month title and aria labels (date-fns, Phase 4c), the `/leaves` headings and CR-credit list,
home ("Needs attention" lists stored titles such as "Paternity leave leave — …": done in Phase 4a), `LeaveRow.type` in report rows.

### Phase 4b–4f outcome (implemented; council outcome below)

What changed:
- **Add flows (4b):** the CR, leave, night-duty and travel forms and their previews use whole-message keys.
  `components/ui` stays free of `@/i18n`, so `components/localized-pickers.tsx` wraps `DatePicker`,
  `DateRangePicker` and `Label` with the active language (Hindi calendar labels from
  `react-day-picker/locale/hi`, Latin digits). A message may mark one link as `[[text]]` (`link-text.ts`,
  `LinkedText`); `SlotText` places elements (bold amounts) inside a whole message so Hindi can reorder them.
- **Records (4c):** timeline, filters, row menu, delete, search, entry detail and edit pages, and the calendar.
  The detail heading, "Related" list and "Billed monthly in …" are built from the entry (`formatEventCardDisplay`),
  never the stored English title. `getEditTarget().crUsedBy` now returns the leave entry, not its title; the edit
  page words the note. The service's lock `reason` stays English (Phase 5); screens show `edit.locked`. The
  calendar grid uses `Intl` for month, weekday initials and aria labels (no date-fns `format` for text).
- **Claims (4d):** overview, rows, bill detail and the status steps. Amounts take the active locale.
- **Reports (4e):** statement, summary card, financial year card, month picker, print button, insights. The service
  keeps English fields for the CSV (D7) and adds structured ones (`departureTime`, `returnTime`, `returnDate`,
  `dayKind`, `leaveType`, `usesCr`); `src/lib/report-text.ts` words them. `InsightsData.monthLabel` was removed.
- **Account screens (4f):** leaves, settings, holidays (national holiday names via `holidayName`), profile,
  onboarding, update prompt. `/offline` stays `force-static` and shows English and Hindi, each with its own `lang`.

How it was verified: `bunx tsc --noEmit`, `bun run lint`, `bun run test` (335 tests at that point; 344 after the council fixes), `bun run build` all pass;
a headless Chrome walk of 23 screens (add forms, timeline and filters, search, entry detail, CR/night-duty edit,
calendar, claims list and detail, reports, insights, leaves, settings, holidays, profile, offline) at 360 px and
1280 px, light and dark, in Hindi and English, against a local MySQL with seeded legacy rows: no horizontal
overflow, and the only Latin text left in Hindi is user-entered (places, remarks, custom holiday names) and the
language switcher's own "English" label. Not walked in the browser: the onboarding wizard, the update prompt
toast (production-only service worker), and the date-picker popovers' Hindi labels.

Flagged, left for later phases (not blocking):
- Server-action and service error strings, zod messages and `crEditConflict` text are still English (Phase 5).
- Search matches the stored English `title` and the user's `remarks`: a Hindi query will not find an entry by
  its Hindi-rendered words (D6). Needs a decision in Phase 6. (Decided and done in Phase 6: it matches the shown words too.)
- Tab titles (`metadata`) such as the login page's "Sign in" are static English.
- Month boundaries in the insights and statement queries still use the server calendar (see 4a outcome). (Fixed in Phase 6.)
- The dev-only login buttons ("Dev user", "Development only: skip Google") stay English.

### Phase 4a council outcome

What changed: the feed service returns facts (reminder kind, counts, dates, the entry), and the pure
`src/lib/feed-text.ts` words them as whole messages. Home never shows a stored `title`: reminders, the
"and N more" line, bill names and recent activity are built from the entries (`summarizeEvent`,
`settlementLabel`). The three national holidays the app adds are translated by `src/lib/holiday-names.ts`.

Fixed:
- `/api/feed` had silently changed shape (and now carried payloads and remarks). It has an explicit
  serializer (`src/lib/feed-api.ts`) that keeps `title`/`body`/`action`, worded in the user's language, and
  leaves payloads and remarks out; README updated; contract test.
- National holidays the app inserts ("Republic Day", ...) showed in English on Hindi Home and in CR day
  labels. They now read गणतंत्र दिवस / स्वतंत्रता दिवस / गांधी जयंती. Custom names are untouched.
- A bill whose payload month was missing showed its stored English title, and an out-of-range year
  (`year: 1e9`) threw a `RangeError` that would take Home down. The month is now validated (1900-2200,
  1-12), recovered from the bill's correlation id if the payload lacks it, and a bill with no month at all is
  named by its kind ("ट्रैवल"); only an unknown kind shows the stored title.
- One request clock: Home passes the same `now` to the feed (holiday selection and CR days) and to the
  greeting and date. The CR reminder counts calendar days in India, like the timeline's CR pill, so the two
  screens no longer disagree by a day.
- Reminder React keys follow the entity (credit or bill id) instead of the row's position.
- A balance of 1 reads "1 day" for screen readers; the first-run "Night duty" tile matches the summary card
  (it had become "Night Duty"); the summary card's "CR earned" has its own key; a blank user name greets
  without a dangling comma (own regression test).
- Hindi: "अभी {amount} का क्लेम बाकी है" instead of "{amount} क्लेम करने बाकी"; the glossary's nuqta rule is
  stated precisely (ज़/फ़ become ज/फ; ड़ and ढ़ are ordinary letters).
- Tests: plural forms of the summary messages for 0/1/2 in both languages, IST year-end day maths, the
  bill/holiday/key cases above, and wording of the test names and comments.

Declined, with reason:
- Moving "this month" (the summary card, `insights.month`, the unbilled-bill cutoff) to the India calendar: the
  services compare against dates created with the server's calendar (`new Date(year, month - 1, 1)`), so
  changing one side would make the label disagree with the numbers beside it. Left for the Reports
  phase (4e) and the QA pass (6), which should fix the whole chain at once.
- Changing "जोड़ें" (also used in Phase 2's "जल्दी जोड़ें"): ड़ is an ordinary Hindi letter, so the rule was
  clarified instead.
- Changing the tab labels to "यह महीना / यह साल" and "समाप्त" to "खत्म": judgement calls, listed for the
  native-speaker review rather than changed on a reviewer's preference.
- Computing the summary card's month name on the server to avoid any hydration doubt: `Intl` month names are
  identical in Node and browsers, and the page was walked in a real browser without a mismatch warning.

Flagged for later phases: holiday names on the holidays screen should use `holidayName` (4f); the Insights
page still shows the English `monthLabel` (4e); a holiday typed by the user with exactly a national holiday's
English name also reads in Hindi (documented in `holiday-names.ts`).

### Phase 4b–4f council outcome

Reviewed on the uncommitted diff by Opus 5.5 (high) and GPT Sol 6.2 (high). Neither found a blocking problem in the
architecture; the findings were edge cases in stored data, one D3 slip and some test and wording gaps.

Fixed (each with a regression test in `tests/unit/phase4-pages.test.ts`):
- The entry detail page named its monthly bill with the generic card builder, so a bill with a missing month showed the
  stored English title and `year: 1e9` threw. It now uses `billRefOf`/`billName` like Home; `validBillMonth` lives in
  `event-card-display.ts` and the card builder gives up quietly on an unusable month.
- A statement CR row with a non-string stored `dayLabel` (`42`) threw on `.trim()`; it now reads as "no label".
- A statement leave row with no `leaveType`/`usesCr` in its payload showed a generic "Leave"; `leaveFieldsOf` falls back
  to the legacy title (never displayed) for पैटरनिटी लीव, सीआर लीव and the like. A row with neither now says "Leave" in the CSV
  instead of `"undefined"`.
- A malformed `returnDate` threw `RangeError` in the statement text and the CSV; both read it as the same day.
- The Hindi date picker's spoken labels came from date-fns and wrote day numbers in Devanagari digits ("१ दिसंबर"),
  against D3. `localized-pickers.tsx` overrides the day and grid-cell labels with `hi-IN-u-nu-latn`; a test renders the
  real `DayPicker` and checks every accessible name.
- Holiday names: only the exact stored spelling ("Republic Day") is translated, so a user's own "republic day" stays as
  typed. (This tightened the Phase 4a rule, which also ignored case and padding; its test was updated.)
- `SlotText` read inherited properties (`__proto__` threw) and mistook an unclosed marker for a slot name; it now uses
  own-property lookup and shows an unclosed message as text. Tests now render `SlotText` and `LinkedText` instead of
  only checking `typeof`.
- The claim step button showed "Saving…" in English while submitting; it passes `common.saving`.
- Hindi: 18 nuqta spellings removed (the glossary rule), "Insights" is आँकड़े and "Manage Leaves" is लीव प्रबंधन (glossary),
  "ड्यूटी की रात(ें)" is "ड्यूटी की रातें", the singular of "night duty recorded" agrees ("दर्ज हुई"); a test
  forbids nuqta forms from coming back. The glossary document's quoted add-CR link matches the catalog.
- `formatLocalDay` and `formatLocalShortDate` reuse cached `Intl` formatters; an orphaned doc comment was removed; a
  catalog test that only checked a key exists (already covered by the parity test) was deleted.

Declined, with reason:
- **Printing follows the UI language (Sol, D7).** The printed statement is the same blocks as the screen (`print:`
  classes), so an English printout needs a second render of every section. There is no separate PDF export; the CSV
  (`/api/export/monthly`) is English. Left as a product decision: should a Hindi user's printed statement be
  Hindi (as built) or English for the office?
- **Month boundaries differ between the calendar, statement and insights queries (Sol, pre-existing).** Same chain as the
  Phase 4a decision: fix it as one change in Phase 6.
- **The update toast keeps its language if the language is switched while an update is waiting (Sol).** It needs a waiting
  worker at the moment of a switch, and accepting the toast reloads the page anyway.
- **Store a preset id for national holidays (Sol).** Needs a schema change for a cosmetic edge; the exact-spelling rule
  removes the case-insensitive surprise.

Flagged for Phase 6 (done): Intl-formatted default dates in pickers could warn about hydration in a browser with older ICU data
than Node's (not seen; Node and Bun agree on "8 दिस॰ 2026"); add it to the QA list. Hindi strings for the native-speaker
review are in `docs/I18N-GLOSSARY.md` under Phase 4b–4f.

### Phase 5 council outcome

What changed: see "Messages from the server (Phase 5 design)" in section 3. Verified for real: `next dev` against a local MySQL
with seeded legacy-shaped rows, headless Chrome at 360 px dark and 1280 px light, Hindi and English: about 45 server
errors and successes (validation on the CR, night duty, travel, leave, settings, profile, holiday and onboarding forms;
duplicates; leave overlap and short balance; three CR edit conflicts; a locked entry, a wrong-kind entry and a missing
one; a wrong claim step; deleting a CR a leave uses; missing pay settings; delete and save toasts). No leftover English,
no overflow. Not walked: the date-picker popovers' Hindi labels, the HRMS "updated elsewhere" conflict (unit-tested).

Reviewed on the uncommitted diff by Opus 5.5 (high) and GPT Sol 6.2 (high). Neither found a correctness or security problem in
the design; the findings were data-integrity edges, wording and test strength.

Fixed (each with a regression test in `tests/unit/server-messages.test.ts` or `tests/unit/event-service-errors.test.ts`):
- A field that was not sent was saved as a value: `z.coerce.date()` turned `null` into 1970-01-01 (CR, night duty, travel,
  holiday, leave) and a blank basic pay became 0. Required dates and basic pay are now rejected before coercion
  ("Please enter the work date"); a real 0 is still allowed (Sol, pre-existing).
- The app's own stored remarks "Edited by user" / "Deleted by user" showed on the entry detail page of a history row (found
  through search) and, for deletes, in the timeline note. `isAppVoidRemark` (`src/lib/app-remarks.ts`) hides exactly those
  two on history entries; a user's own words are kept (Sol).
- A blank or non-numeric rest day said "Please check the form" and a fractional CR validity ("1.5") said "between 1 and 365":
  now "Please choose your weekly rest day" and "must be a whole number of days" (Sol).
- A negative claim % said "Amount must be zero or more": own message (Opus).
- A schema message that names a catalog key needing params would have shown its raw `{date}`: only plain keys count
  (found while writing the tests), and the no-English-literal guard now catches `.refine(fn, "…")`, `.regex(re, "…")` and
  `{ message: "…" }` shapes (Opus).
- Test strength: exact legacy label (`पैटरनिटी लीव — 8 दिस॰`) instead of "no Latin letters", and the real service now
  raises its CR-in-use and CR-edit-conflict errors in a test with mocked Prisma and a legacy leave (Sol).
- Hindi: `err.cr.expiresBefore` no longer reads as if the leave were the credit's name; "राशि" like the rest of the app; one
  verb ("दर्ज करें") across `err.*`; `err.travel.needTimes` is a full sentence.
- Docs: the design notes now say deferred params run twice (English for the error's own message, the reader's language at
  the boundary), that stored text is English literals or `tEnglish`, the 17 call sites, admin's own `run()`, and the
  `english.ts` header; `eventHeadline`'s comment says to pass leave rows only.

Declined, with reason:
- `err.nd.duplicate` rewording (Sol): the current text already reads right for one or several dates.
- `err.leave.notEnough` word order (Opus, optional): judgement call, listed for the native-speaker review instead.
- A test that runs a full successful save with mocked Prisma to assert the stored title (Sol): too much of the service has
  to be mocked to mean anything; instead a CR recorded under a Hindi cookie in the real database was checked and stored
  as "CR work (Sunday) — 6 Dec 2026" (English), and a guard test keeps the service on the shared `EDIT_REASON` constant.
- Narrowing `eventHeadline` to a leave type (Opus nit): its callers pass Prisma rows, so the comment now says leave rows only.
- Catching `throw Error("…")` without `new` in the guard (Opus): not a pattern this codebase uses.

Flagged for later (the error page was done in Phase 6): Next's own default error page (no `error.tsx`) is English; `Deleted by user` stays the stored delete reason.

### Phase 6 outcome

**Product decisions (asked, not assumed).**
1. *Printed statement language:* options were English print (matches D7, needs a per-request language override for the print
   render), follow the screen (as built), or ask at print time. **Decided: follow the screen.** A Hindi screen prints Hindi; the
   CSV stays English (D7). Documented in the README and `docs/UX-SPEC.md`.
2. *Search and Hindi words:* options were leave as is, match the shown words too, or store a Hindi search column (schema change,
   breaks D6). **Decided: match the shown words too.** `src/lib/search-text.ts` builds each entry's text as the user sees it
   (`summarizeEvent`: headline, facts, figure, remark, full date) and every query word must appear (case and Unicode normalised);
   the database match on the stored English title and the remarks is kept, the two are merged newest first. The latest 1,500
   entries are scanned (`SEARCH_SCAN_LIMIT`); older entries still match by stored title and remarks.

**Month boundaries: one change.** The statement (`currentReportMonth`) and the timeline period already read India's calendar;
insights (summary card "this month", year start, average per month), the unbilled-bill cutoff in the feed, the calendar's opening
month, the holidays page's year and the CR "future date" check read the UTC server clock (or the browser's), so between
00:00 and 05:30 IST on the 1st they disagreed. Decision: dates stay stored as server-local midnights (UTC), so the *bounds* are
built the same way, but *which month/day it is now* always comes from India: `indiaDate`, `indiaDayStart`, `indiaMonthStart`,
`indiaYearStart` in `src/lib/utils.ts`, used by `insight-service`, `feed-service`, `report-summary`, `timeline-filters`,
`event-service` (a CR for today in India was refused as "future" until 05:30 IST), the edit page, holidays and the calendar (the server
now passes `initialMonth`, which also removes a hydration mismatch between a UTC render and an IST browser). Found on the way: the
insights counted entries booked for a later month or year as "this month"/"this year" (no upper bound); fixed. Tests:
`tests/unit/india-calendar.test.tsx` (each fails on the old code).

**Bugs found by the browser pass, with regression tests.**
- *Range picker (leave, night duty):* tapping a day twice, which the screen said to do for one day, cleared the dates (react-day-picker
  10 treats one tap as a finished one-day range and the second tap as "clear"); saving then said "please enter the start date", in
  English and Hindi. The picker now keeps its own two-tap state (`nextRange`): a tap starts a one-day range and the next tap closes it from that day, in either order, even over dates the edit form opened with (the library would have extended them: 10 then 12 over 2-4 gave 2-12). The hint reads "Tap a day for a single day, or the first and last day
  for a range" (`leaveForm.rangeHint`). `tests/unit/date-range.test.ts`.
- *Printing in the dark theme:* browsers print without background colours, so a dark-theme statement came out as pale text on white
  paper. The dark theme (variables and `dark:` variants) is now `@media not print`. `tests/unit/print-theme.test.ts`.
- *Truncated Hindi:* the insights tiles, the claim detail's "also this month" link and the timeline headline cut meaningful text with
  an ellipsis at 360 px; they wrap now (headline up to two lines).
- *Next's default 404 and error pages* were English on a Hindi screen (a deleted entry's link, a stale URL). `src/app/not-found.tsx`
  and `src/app/error.tsx` speak the user's language. `tests/unit/phase6-pages.test.tsx`.
- *Hindi consistency (glossary audit):* "हिस्ट्री" and "इतिहास" both appeared (now इतिहास), "स्टेप" and "चरण" both appeared (now चरण).
  The doc, `src/i18n/glossary.ts` and the catalog agree; `tests/unit/glossary-audit.test.ts` parses the doc's tables and compares
  them with the checked copy, and forbids the drifting spellings.
- *Hydration:* the date pickers' trigger text (a default date formatted by `Intl` on the server and again in the browser) has
  `suppressHydrationWarning`; a browser with older ICU data could word a month differently, which is harmless. No warning was seen
  in Chrome (console empty on every screen).

**Verified in a real browser** (headless Chrome over the DevTools protocol; local MySQL with seeded legacy-shaped rows; `next dev`
with the dev-only "Dev user" button; cookie `locale=hi`):
- Visual pass: 26 screens (home, all four add forms, timeline and a filter, calendar, claims and two bills, statement for two
  months, insights, leaves, settings, holidays, profile, more, two searches, entry detail) at 360 px and 1280 px, light and dark, in
  Hindi (104 loads), plus English at 360 px (26 loads), plus the signed-out screens (login, offline, 404) in both. Checked per load:
  no horizontal scroll, no element past the viewport, clipped text, `<html lang>`, console errors and warnings (none), Latin words left
  in Hindi (only user-entered text, the dev-only login box, "Google", the switcher's own "English", and the version number).
- Flows in Hindi against the database: language switch from Settings; record a CR, night duty, travel and leave through the real
  date-picker popovers (labels checked: Hindi months, weekdays, "पिछले महीने पर जाएं", Latin digits); the claim stepper end to end
  (bill, passed, paid, three undos with the native confirm dialog); HRMS applied, then the "updated elsewhere" conflict (the entry
  was moved on in the database while the page was open); edit and delete a CR (native confirm); pay settings (saved, blank basic
  pay, fractional CR validity), rest day, add holiday; profile (blank name, save); onboarding for a new account through to
  "Setup complete"; search in Hindi and English.
- Print: `Page.printToPDF` of the statement in Hindi, light and dark, with and without background graphics.
- Update prompt (production build): after the service worker was active, its script was changed on disk and `update()` called;
  the toast "नया वर्जन उपलब्ध है ... रीलोड करें / बाद में" appeared in Hindi.
- Offline language check, automated: `bun run build && bun run qa:offline` (`scripts/qa/offline-language.ts`, driver
  `scripts/qa/cdp.ts`): throwaway user and session in the local database, production server, service worker active; English pages
  stored, switch to Hindi, server stopped for real, reload (a page visited before the switch comes back as the bilingual offline page,
  never in English; a page visited after it comes back in Hindi), then the same back to English. 21 checks. As a negative control, the
  `clearPrivateCaches()` call in the language switcher was removed: 4 checks failed (stale English copies stored, and served offline).
  It refuses any database that is not local and removes what it creates.
- The local database was restored from a dump taken before the run.

**Not changed, by decision.** Dev-only login buttons, tab titles and metadata stay English (D7); admin stays English (D1, enforced
by ESLint).

**Flagged, not blocking.**
- The Hindi month initials under the financial-year chart repeat "अ" three times (अप्रैल, अगस्त, अक्टूबर); the same kind of
  collision as English "J J J": the position in the financial year says which month, and each bar has a full accessible name.
- `Deleted by user` stays the stored English delete reason, and "Edited by user" the edit reason (hidden from screens).
- The native `confirm()` dialogs show the app's translated text but the browser's own button labels.
- Hindi wording for the native-speaker review: see `docs/I18N-GLOSSARY.md`, "Phase 6".

### Phase 6 council outcome

Two read-only reviews of the whole branch (`git diff main...HEAD` plus the uncommitted work): Opus 5.5 (high) and GPT Sol 6.2 (high).
Every finding was checked against the code first.

**Fixed (each with a regression test)**
- *Editing an older leave or credit changed what it was (Sol, high).* The edit form defaulted a leave without `leaveType` to CL and a
  title-only half-day CR to 1, so a remarks-only save could re-charge the wrong balance. `leaveEditSelection` (from `leaveFieldsOf`,
  which reads the type from the legacy title) and `crAmountOf` feed the form. `tests/unit/india-calendar.test.tsx`.
- *One damaged row broke pages and search (Sol).* A `returnDate: "invalid"` threw `RangeError` in the travel summary, the entry detail
  and the edit page; all three use `parseDate` now, and `matchesShownText` skips a row that still cannot be summarised.
  `tests/unit/search-text.test.ts`.
- *Range picker over existing dates (Sol).* Covered above: the picker's own two-tap state (`nextRange`), checked again in Chrome
  (one tap, two taps, fresh start over a finished range, same day twice, reverse order). `tests/unit/date-range.test.ts`.
- *Leftover "today" on the UTC clock (Sol and Opus).* `ensureAccruals` (the CL reset and LAP/LHAP credits appeared 05:30 IST late on
  1 Jan and 1 Jul), the CR validity check (`ledger-service`, the CR report's "expired"), the DA/TA rate date, the CR form's default
  day and "future" check, the claim stepper's default payment date, onboarding's date and the travel form's fallback now use
  `indiaDayStart()`. Tests: the ledger default and the CR form's default day at 01:30 IST on 1 Dec.
- *Error page "Try again" used `reset` (Sol and Opus).* Next 16.5.1 passes `retry`, which fetches the segment again; `reset` only
  re-renders what already failed. `src/app/error.tsx` calls `retry`.
- *Admin error page (Sol and Opus).* The root error page followed the member's language inside the English-only admin (D1);
  `src/app/(admin)/admin/error.tsx` is English with no translations import. The root 404 routing concern raised by Sol did not hold
  (Next's docs: the root `not-found` handles both `notFound()` and unmatched URLs, inside the root layout).
- *Search (Sol).* `?q=a&q=b` arrives as a list and crashed the page (now the first value); the pill and the date tile are part of the
  searchable text; entries on the same day have a fixed order (by id); a monthly bill saved without its month shows its month from
  its own date instead of the stored English title. `tests/unit/search-text.test.ts`, `tests/unit/event-card-display.test.ts`.
- *QA script (Sol and Opus).* The throwaway user is created inside the `try`; a user left behind is a failed check; stale and
  unvisited pages must be the bilingual offline page (not just "not English"); the visited paths are asserted to be stored first.
  Re-run: 24 checks pass.
- *Hindi (Sol and Opus).* "भुगतान मार्क हुआ" is now "भुगतान दर्ज हुआ"; "आखिरी चरण पलटें" is now "आखिरी चरण वापस लें" (button and
  messages); the range hint no longer says "उस तारीख" with nothing before it. D7's row now says printing follows the screen and
  tab titles (the offline page's too) stay English.

**Declined**
- *Search loads whole rows (Opus, Sol).* The scan needs almost every column (payload, title, remarks, type) and the page only runs
  on submit, not per keystroke; a field-level `select` would duplicate `getEvents` for little gain. The 1,500-row cap bounds it.
- *The print test only reads the CSS source (Opus).* The real print render (`Page.printToPDF`, light and dark) was checked in
  Chrome; the unit test guards the `@media not print` wrapper from being removed.
- *"CR-today" test could pass for another rejection (Opus).* The sibling test (tomorrow is refused with `err.cr.future`) proves the
  check is reached.
- *Library text "जाएं" against the catalog's "जाएँ" (Opus).* It is react-day-picker's own label; listed for the native-speaker review.
