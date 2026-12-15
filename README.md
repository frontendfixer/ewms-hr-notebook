<p align="center">
  <img src="public/logo.png" alt="EWMS logo: a train on a blue tile" width="96" height="96" />
</p>

# EWMS — Personal HR Notebook

Personal Indian Railways HR notebook with an event-first, ledger-first architecture. The UI speaks in actions ("Take Leave", "Add CR") rather than database terms.

## Brand assets

The logo is the train glyph in `src/components/brand/logo.tsx`. Favicons, the Apple touch icon, the PWA icons (including the maskable one) and `public/logo.*` are generated from it:

```bash
bash scripts/generate-brand-assets.sh   # needs rsvg-convert and ImageMagick
```

## Stack

- **Runtime:** Bun 1.3, Node.js ≥24
- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS v4
- **Data:** Prisma 7 + MySQL (MariaDB adapter)
- **Auth:** Better Auth (Google OAuth)
- **Forms & state:** React Hook Form, Zod, TanStack Query
- **User guide:** Markdown files rendered on the server (`marked`, lexer only; no raw HTML reaches the page)
- **PWA:** Serwist (`@serwist/next`, enabled in production builds)

## Quick start

```bash
cp .env.example .env
# Fill in GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET

docker compose up -d
bun install
bun run db:push      # or: bun run db:migrate
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). Sign in with Google, complete onboarding, then land on the Home feed.

### Skipping Google in development

For local testing there is a dev sign-in that needs no Google setup: the login page shows a
**Development only** box with **Dev user** and **Dev admin** buttons. They create (or reuse) a fixed
account in your local database and start a real session, so everything after it behaves as for a real user.

It is on only when all of these are true, and a production build can never satisfy the first:

1. `NODE_ENV` is `development` (`bun run dev`; `build` and `start` are `production`);
2. `DATABASE_URL` points at this machine (`localhost`, `127.0.0.1` or `::1`). A remote database never
   gets throwaway accounts, so the Railway URL in `.env` will not enable it;
3. `DEV_LOGIN` is not `0` (set `DEV_LOGIN=0` to turn it off).

Put the local settings in `.env.local` (git-ignored; Next.js loads it over `.env`, and `db:push` /
`db:migrate` follow the same order), so the deployed values in `.env` stay untouched:

```bash
DATABASE_URL="mysql://ewms:ewms@localhost:3306/ewms"   # the docker-compose database
BETTER_AUTH_URL="http://localhost:3000"
```

Then `docker compose up -d`, `bun run db:push`, `bun run dev`. Don't expose a dev server to a network you
don't trust: anyone who can reach it can use the buttons. The code is `src/lib/dev-login.ts` (the guard),
`src/actions/dev-login.ts` and `src/lib/dev-auth.ts`.

### Environment variables

The server must run in UTC (`TZ=UTC`, set by the `dev`/`start`/`test` scripts):
date-only values are stored as UTC midnight and shown in IST.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | MySQL connection string |
| `BETTER_AUTH_SECRET` | Session signing secret (≥32 chars) |
| `BETTER_AUTH_URL` | App base URL (e.g. `http://localhost:3000`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |

## Architecture

- **WorkEvent** — append-only event stream (source of truth)
- **LedgerEntry** — balance mutations linked to events; balances are always derived, never manually edited
- **Correlation** — related events share a `correlationId` (e.g. leave + CR consumed)
- **Corrections** — append `EVENT_VOIDED` with compensating ledger entries; never edit event bodies in place

Business logic lives in `src/lib/services/`. Server actions are in `src/actions/events.ts`.

## Languages (English and Hindi)

Everyone can switch the app between **English** and **Hindi (हिन्दी)** from **Settings** or the sign-in screen. Every
screen a normal user sees is translated, except the admin screens (`/admin`), which stay English on purpose.

- **How it is chosen:** the `locale` cookie, set only by the language picker (1 year). Without one, the browser's
  `Accept-Language` decides (Hindi phones start in Hindi), else English. The URL never changes (no `/hi/...`).
- **Wording:** railway and pay terms are transliterated, not translated (CR → सीआर, Night Duty → नाइट ड्यूटी, HRMS →
  एचआरएमएस); the term list is [`docs/I18N-GLOSSARY.md`](docs/I18N-GLOSSARY.md). Numbers, ₹ and dates use Latin digits
  in both languages, because they are copied into HRMS and bills. Month and weekday names are Devanagari.
- **What stays English:** your own text (remarks, places, custom holiday names); stored entry titles; the monthly CSV
  export; link previews, the manifest and tab titles; admin; the dev-only sign-in buttons.
- **Printing** a monthly statement follows the screen language (a Hindi screen prints Hindi); the printout is always
  light, whatever the theme.
- **Search** matches the words an entry is shown with in your language (e.g. `लीव`, `नाइट ड्यूटी`) as well as the stored
  English title and your remarks; the latest 1,500 entries are scanned for the former.
- **Offline:** the offline page shows both languages. Switching language clears the service worker's stored page copies, so
  no page comes back in the old language.
- **Code:** `src/i18n/` (config, translator, typed catalogs `messages/en.ts` and `messages/hi.ts`, glossary). A key missing
  from either catalog is a compile error; tests check parity, Devanagari-only Hindi, and glossary spellings. To add a
  string: add the key to `en.ts`, then `hi.ts`; new domain terms go in the glossary doc and `src/i18n/glossary.ts` first.
  Plan, decisions and review history: [`docs/I18N-PLAN.md`](docs/I18N-PLAN.md).
- **Dates and "today":** "this month", "this year" and "today" are India's calendar (`indiaDate` in `src/lib/utils.ts`),
  not the UTC server's, so the summary card, insights, calendar, statement and timeline agree around midnight IST.

## User guide

A step-by-step guide to the whole app, in English and Hindi, with screenshots, to share with new users. People open it at **`/guide`** (no sign-in needed): from the sidebar (Manage → User guide), the More page, Settings → Help, the sign-in screen and the setup screen. Add `?lang=hi` or `?lang=en` to a link to share it in a language; the page's own button switches language and keeps the section being read.

- **Text:** [`docs/guide/en.md`](docs/guide/en.md) and [`docs/guide/hi.md`](docs/guide/hi.md): plain Markdown, edit them like any file. The page reads them at run time (edits show on refresh in `bun run dev`). Rules for editing, the Hindi style and the screenshot list: [`docs/guide/README.md`](docs/guide/README.md).
- **Screenshots:** `public/guide/en/*.webp` and `public/guide/hi/*.webp`, taken of the real app with made-up data. After a change that alters how a screen looks, regenerate them: `bun run build && bun run guide:screenshots` (needs Docker and Chrome; it starts a throwaway database, seeds the demo user, captures every screen in both languages and removes everything it started).
- **Tests:** `tests/unit/guide-*.test.ts` keep both languages in step (same sections, anchors and screenshots), check that every image exists and is within the size budget, that links are safe, and that the Hindi follows the glossary.

## Routes

### Public

| Route | Purpose |
|-------|---------|
| `/` | Auth router → `/login`, `/onboarding`, or `/home` |
| `/login` | Google OAuth sign-in |
| `/onboarding` | 3-step wizard (profile, pay and rest day, opening leave balances) |
| `/guide` | Bilingual user guide with screenshots (public; `?lang=en` or `?lang=hi`) |

### App (authenticated)

| Route | Purpose |
|-------|---------|
| `/home` | Command center: balances, reminders, insights, recent activity |
| `/calendar` | Month view with domain-colored event dots |
| `/timeline` | Chronological event cards with domain/period filters |
| `/timeline/[eventId]` | Event detail, claim stepper, ledger impact, void |
| `/claims` | Monthly night-duty and travel bills: due-to-you overview, Open / Paid / All, bill status and payments |
| `/claims/[settlementId]` | One monthly bill: claimed / received / due, payment history, status stepper, entries |
| `/records/[type]` | Redirects to `/timeline` with the matching filter (old links) |
| `/reports` | Monthly statement: summary with last-month comparison, NDA / TA / CR / leave rows, FY totals and chart, print, CSV |
| `/reports/insights` | Personal insights (Sundays worked, avg night duty, top destination) |
| `/search` | Search entries (`?q=`) by the words they are shown with in your language, the stored title and your remarks |
| `/settings` | Theme, pay & allowance settings |
| `/settings/holidays` | User-defined public holidays |
| `/profile` | Name, personnel no., designation, department |
| `/more` | Mobile hub: profile, leaves, reports, settings, sign out |

### Admin (admins only)

| Route | Purpose |
|-------|---------|
| `/admin` | Users overview (name, email, role, suspension, active sessions, last session activity) with search (`?q=`), All / Admins / Suspended / No items filters (`?status=`), a Month / Year / All switch for the item counts (`?period=`, calendar month and year in India time) and 25 per page. "No items" lists accounts that added nothing in the selected period, to spot people who signed up and went quiet. Tap an account to make or remove an admin, suspend (with an optional reason for admins) or lift a suspension, or sign them out of all devices; each change is confirmed first, and blocked actions say why. |

Admins moderate accounts only. Besides account details they see usage counts: how many items each person added (holiday work, leave, night duty and travel entries still on record, by when they were recorded) this month, this year and all time, and the date of the latest one. They never see what the items are, or anyone's balances, claims or profile, and cannot impersonate or delete users. Everyone else gets a 404 on `/admin`. The admin link appears in the sidebar (and on the More page) only for admins.

### Add flows (FAB)

| Route | Action |
|-------|--------|
| `/add/leave` | Leave wizard with FIFO CR recommendation |
| `/add/cr` | Record holiday/Sunday work → CR credit |
| `/add/night-duty` | Night duty with NDA preview |
| `/add/travel` | Travel allowance with TA preview |
| `/add/payment` | Redirects to `/claims` |
| `/add/sunday-work` | Redirects to `/add/cr` (legacy alias) |

## API

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/health` | No | Health check (includes DB ping); also returns the app `version` and build `commit` |
| `GET` | `/api/feed` | Yes | Home feed JSON (`feed`, `balances`); item text (`title`, `body`, `action.label`) is in the signed-in user's language |
| `GET` | `/api/export/monthly?kind=nda\|ta\|cr\|leave&month=YYYY-MM` | Yes | CSV statement for a month |
| `*` | `/api/auth/[...all]` | — | Better Auth (sessions, OAuth) |

## Server actions

`recordHolidayWork`, `recordLeave`, `adjustLeaveBalances`, `recordNightDuty`, `recordTravel`, `transitionClaimStatus`, `revertClaimStatus`, `voidEvent`, `updateProfile`, `completeOnboarding`, `addHoliday`, `deleteHoliday`, `addNationalHolidays`, `updatePaySettings`

Admin actions (`src/actions/admin.ts`): `setUserAdmin`, `banUser`, `unbanUser`, `revokeUserSessions`. Each change writes one `admin_action` JSON line (who, what, whom, when) to the server log. You can't change your own role or suspend yourself, an admin must be demoted before being suspended, and the last admin can't be removed. Better Auth's own `/api/auth/admin/*` routes are switched off over HTTP so these guards can't be skipped.

### Making the first admin

Signup stays open to any Google account; nobody is an admin by default. Sign in once so your row exists, then:

```sql
UPDATE `user` SET role = 'admin' WHERE email = 'you@example.com';
```

After that, admins can promote and demote others from `/admin`. The role is read from the database on every request, so a change applies immediately.

### Deploying schema changes

The schema is applied with `prisma db push`, not migrations (`prisma/migrations` is a stale leftover). On Railway, `preDeployCommand` in `railway.toml` runs `bunx prisma db push` before each new version starts (a plain push refuses destructive changes, so a risky change fails the deploy and the old version keeps running). Elsewhere, **push the schema to the database before deploying code that needs it**, or every sign-in and page fails with "Unknown column" while `/api/health` still reports ok. The admin feature adds `user.role`, `user.banned`, `user.banReason`, `user.banExpires` and `session.impersonatedBy`, all nullable or defaulted, so the push is non-destructive and older code keeps working against it. Rolling the code back also lifts suspensions (old code ignores them); they apply again on roll-forward.

Actions return `{ ok: true } | { ok: false, error }` instead of throwing: Next.js
hides thrown messages in production builds.

### Versioning and commit messages

The app version is [semver](https://semver.org) and is derived from [Conventional Commits](https://www.conventionalcommits.org). Every change lands on `main` as a squash merge, and **the PR title is the commit message**, so write the title like a commit: `type(scope): summary`.

| Title | Version bump |
| --- | --- |
| `feat: ...` | minor (0.**2**.0) |
| `fix: ...`, `perf: ...`, `revert: ...` | patch (0.2.**1**) |
| any type with `!` (`feat!: ...`) or a `BREAKING CHANGE:` footer | minor too (see "Major releases") |
| `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` | no release |

Breaking changes are still called out in the changelog; they just don't bump the major on their own.

- **Checked in three places.** A `commit-msg` hook (husky + commitlint, installed by `bun install`) checks local commits, the `PR title` workflow checks PR titles, and the repo only allows squash merges whose commit title is the PR title. Rules live in `commitlint.config.mjs`.
- **Releasing is automatic.** When a change lands on `main` and passes lint, tests and the build, the `release` job in `.github/workflows/ci.yml` runs [semantic-release](https://semantic-release.gitbook.io) (config in `.releaserc.json`). It reads the commits since the last tag, picks the version, updates `package.json` and `CHANGELOG.md`, commits `chore(release): vX.Y.Z` straight to `main`, tags it and creates a GitHub Release. If nothing releasable landed (only `docs`/`chore`/...), no version is cut. This needs `main` to accept pushes from GitHub Actions. Railway deploys the merge and then the release commit, so the final deploy carries the new number.
- **Where it shows.** The version is inlined at build time by `next.config.ts` and shown on **More**, the sign-in/setup footer and `GET /api/health`.

#### Major releases

A major is a deliberate product decision, so it is cut by hand rather than inferred from a commit. On an up-to-date `main`:

```bash
npm version major -m "chore(release): v%s [skip ci]"   # bumps package.json, commits and tags vN.0.0
git push --follow-tags
gh release create "$(git describe --tags --abbrev=0)" --generate-notes
```

semantic-release carries on from the new tag, so later `feat`/`fix` commits bump from there.

## Allowance and leave rules

Pure rule code lives in `src/lib/calculations/` (unit-tested). Sources are cited in
the file headers; re-check them when Railway Board issues new orders.

- **DA:** official 7th CPC rate by date (`DA_RATE_HISTORY`, 60% from 1 Jan 2026);
  a per-user override covers orders not yet in the table.
- **NDA** (RBE 36/2018, 83/2020, 85/2022): hourly rate `(Basic + DA) / 200`, basic
  capped at ₹43,600; paid for 10 minutes of weightage per hour worked between
  22:00 and 06:00 (a full night = 1 h 20 min × hourly rate). Pay Level 7 and below.
- **TA (daily allowance):** 7th CPC rate by pay level (₹500/800/900/1000/1200),
  +25% each time DA crosses a multiple of 50% (RBE 51/2024). Each calendar day away
  from HQ is charged by hours absent: up to 6 h 30%, 6–12 h 70%, over 12 h 100%;
  nothing within 8 km of HQ.
- **CR:** earned for work on a Sunday, saved holiday or declared rostered rest day
  (full or half day); valid for a configurable number of days (default 90).
  CR leave consumes credits oldest-expiry first, valid on the leave date.
- **Leave:** CL and CR leave skip Sundays and holidays inside the spell. CL resets
  each 1 Jan (8 days by default); LAP +15 and LHAP +10 on 1 Jan and 1 Jul, LAP
  capped at 300. Balances cannot go negative and spells cannot overlap.
- **Claims:** night duty and travel are grouped into one claim per month:
  Not yet billed → Bill submitted → Passed → Paid. The amount received is recorded,
  so short payments and entries added after payment stay visible.

## Project structure

```
src/
├── app/                  # Next.js App Router (pages, API routes, manifest)
├── actions/events.ts     # Server actions
├── components/           # UI (shell, flows, calendar, timeline, …)
├── generated/prisma/     # Prisma client (generated)
├── i18n/                 # English/Hindi: translator, typed catalogs, glossary
└── lib/
    ├── services/         # event, ledger, feed, insight, claim-status
    ├── calculations/     # allowance formulas
    └── design-tokens.ts  # Domain palette, status colors, defaults
prisma/schema.prisma
tests/unit/               # Vitest (allowances, utils)
docs/                     # PRD, UX spec, event taxonomy, design tokens
```

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Development server |
| `bun run build` | Production build (webpack) |
| `bun run start` | Production server |
| `bun run lint` | ESLint |
| `bun run test` | Vitest unit tests |
| `bun run qa:offline` | After `bun run build`: checks in headless Chrome that no page comes back from the service worker in the old language after switching language (needs Chrome and the local database; it creates and removes a throwaway user) |
| `bun run db:migrate` | `prisma migrate dev` |
| `bun run db:push` | `prisma db push` |

## PWA

Standalone installable app with portrait orientation. The service worker (`src/app/sw.ts`, built to `public/sw.js` by Serwist) is disabled in development and generated at build time. It precaches the build assets and an `/offline` fallback page (bilingual, because one copy is stored for everyone); `/admin` and `/api` always go to the network. The manifest is `src/app/manifest.ts`.

## Documentation

- [`docs/PRD.md`](docs/PRD.md) — product requirements and implementation status
- [`docs/UX-SPEC.md`](docs/UX-SPEC.md) — navigation, flows, design principles
- [`docs/EVENT-TAXONOMY.md`](docs/EVENT-TAXONOMY.md) — event types, ledger accounts, correlation
- [`docs/DESIGN-TOKENS.md`](docs/DESIGN-TOKENS.md) — colors, domain palette, spacing
