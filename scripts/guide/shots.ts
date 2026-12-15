// The guide's screenshot list: ONE table, `SHOTS`. To add a screenshot, add a row, run
//   bun run guide:screenshots -- --only=<name>
// and reference `public/guide/<lang>/<name>.webp` from docs/guide/en.md and docs/guide/hi.md.
//
// Every shot is taken in both languages (English UI for the English guide, Hindi UI for the Hindi one),
// signed in as the fictional demo user unless `user` says otherwise. `setup` runs once the page has
// loaded and before the capture; it finds things by their words in the catalog (ctx.t), never by
// hard-coded English, and it THROWS when a target is missing, so a changed screen fails loudly instead of
// being photographed in the wrong state.
import { en } from "../../src/i18n/messages/en";
import { hi } from "../../src/i18n/messages/hi";
import { createI18n, type PlainKey, type Translator } from "../../src/i18n/translate";
import { domainLabel } from "../../src/lib/design-tokens";
import { addDays } from "../../src/lib/utils";
import { Browser, sleep } from "../qa/cdp";
import type { GuideIds } from "./seed";

export type Lang = "en" | "hi";

export const translators: Record<Lang, Translator> = {
  en: createI18n("en", en).t,
  hi: createI18n("hi", hi).t,
};

export type ShotContext = {
  b: Browser;
  lang: Lang;
  ids: GuideIds;
  /** Plain catalog text in the shot's language. */
  t: Translator;
  /** Today in India's calendar, as a UTC-midnight date (the app's own way of holding a date). */
  today: Date;
};

export type ViewKind = "phone" | "desktop" | "print";

export const VIEWS: Record<ViewKind, { width: number; height: number; mobile: boolean; scale: number }> = {
  phone: { width: 390, height: 844, mobile: true, scale: 2 },
  desktop: { width: 1280, height: 800, mobile: false, scale: 1 },
  print: { width: 794, height: 1123, mobile: false, scale: 1 },
};

export type Shot = {
  /** File name without extension; the same in public/guide/en and public/guide/hi. */
  name: string;
  /** Route to open, with its query. */
  path: string | ((ctx: ShotContext) => string);
  /** Whose session to use. Default "demo". "fresh" is a not-yet-onboarded account; "none" is signed out. */
  user?: "demo" | "fresh" | "none";
  /** Default "phone" (390×844 at 2×). */
  view?: ViewKind;
  dark?: boolean;
  /** Text that must be on the page before anything else happens (the page has finished loading). */
  waitText?: (ctx: ShotContext) => string;
  setup?: (ctx: ShotContext) => Promise<void>;
};

// ── Small helpers for setups ─────────────────────────────────────────────────

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Throws unless `text` shows up on the page within `timeoutMs`. */
export async function waitForText(b: Browser, text: string, timeoutMs = 30_000): Promise<void> {
  const ok = await b.waitFor(`document.body.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())})`, timeoutMs);
  if (!ok) throw new Error(`the page never showed "${text}"`);
}

/** Retries a click for a few seconds: right after a navigation the page may not be hydrated yet. */
async function patiently(action: () => Promise<void>, what: string): Promise<void> {
  let last: unknown;
  for (let i = 0; i < 20; i++) {
    try {
      await action();
      return;
    } catch (error) {
      last = error;
      await sleep(300);
    }
  }
  throw new Error(`${what}: ${last instanceof Error ? last.message : String(last)}`);
}

const clickText = (ctx: ShotContext, key: PlainKey, selector?: string) =>
  patiently(() => ctx.b.clickText(ctx.t(key), selector), `click "${ctx.t(key)}"`);

/** Opens the date picker whose button is labelled by `labelId`. */
async function openPicker(ctx: ShotContext, labelId: string): Promise<void> {
  await patiently(() => ctx.b.click(`button[aria-labelledby="${labelId}"]`), `open the picker ${labelId}`);
  if (!(await ctx.b.waitFor(`document.querySelector(".rdp-root")`, 5000))) {
    throw new Error(`the calendar of ${labelId} did not open`);
  }
}

/** Picks a day in the open calendar, moving to its month first. */
async function pickDay(ctx: ShotContext, date: Date): Promise<void> {
  const { b } = ctx;
  await b.fill(".rdp-years_dropdown", String(date.getFullYear()));
  await b.fill(".rdp-months_dropdown", String(date.getMonth()));
  const key = await b.eval<string>(
    `new Date(${date.getFullYear()}, ${date.getMonth()}, ${date.getDate()}).toLocaleDateString()`,
  );
  await patiently(() => b.click(`button[data-day="${key}"]`), `pick ${iso(date)}`);
}

async function pickDate(ctx: ShotContext, labelId: string, date: Date): Promise<void> {
  await openPicker(ctx, labelId);
  await pickDay(ctx, date);
  await sleep(300);
}

async function pickRange(ctx: ShotContext, labelId: string, from: Date, to: Date, done = false): Promise<void> {
  await openPicker(ctx, labelId);
  await pickDay(ctx, from);
  await pickDay(ctx, to);
  if (done) await clickText(ctx, "common.done");
  await sleep(300);
}

const lastSundayBefore = (today: Date) => addDays(today, -(today.getDay() === 0 ? 7 : today.getDay()));
const nextThursdayFrom = (from: Date) => {
  let d = from;
  while (d.getDay() !== 4) d = addDays(d, 1);
  return d;
};

async function fillProfileStep(ctx: ShotContext) {
  const { b } = ctx;
  await patiently(() => b.fill("#designation", "Senior Section Engineer"), "fill the designation");
  await b.fill("#department", "Electrical (TRD)");
  await b.fill("#joinDate", "2012-07-02");
}

async function fillPayStep(ctx: ShotContext) {
  const { b } = ctx;
  await clickText(ctx, "onboarding.next");
  await patiently(async () => {
    if (!(await b.eval<boolean>(`!document.querySelector("#payLevel")?.closest("fieldset")?.hidden`))) {
      throw new Error("the pay step is not showing");
    }
  }, "reach step 2");
  await b.fill("#payLevel", "6");
  await b.fill("#basicPay", "44900");
  await b.fill("#restWeekday", "0");
}

async function fillBalancesStep(ctx: ShotContext) {
  const { b } = ctx;
  await clickText(ctx, "onboarding.next");
  await patiently(async () => {
    if (!(await b.eval<boolean>(`!document.querySelector("#clBalance")?.closest("fieldset")?.hidden`))) {
      throw new Error("the balances step is not showing");
    }
  }, "reach step 3");
  await b.fill("#clBalance", "8");
  await b.fill("#lapBalance", "186");
  await b.fill("#lhapBalance", "92");
}

/** Dates for a leave that reaches over a weekend, so the form shows its "not counted" note. */
function leaveDates(today: Date) {
  const from = nextThursdayFrom(addDays(today, 2));
  return { from, to: addDays(from, 4) };
}

/** `days` is how many days after the first one the leave runs on (4 reaches over a weekend; 2 stays inside the CR on hand). */
async function fillLeaveForm(ctx: ShotContext, days = 4) {
  const { from } = leaveDates(ctx.today);
  await pickRange(ctx, "leave-dates-label", from, addDays(from, days), true);
  await ctx.b.fill("#leave-reason", "Family function");
}

/** English finds a place name; Hindi finds the words the entries are shown with. */
// A place name: places are typed by the user, so the same words find the same entries in either language.
const SEARCH_TERM = "Itarsi";

// ── The shots ────────────────────────────────────────────────────────────────

export const SHOTS: Shot[] = [
  // Sign-in and setup
  { name: "login", path: "/login", user: "none", waitText: (c) => c.t("login.subtitle") },
  {
    name: "onboarding-1-profile",
    path: "/onboarding",
    user: "fresh",
    waitText: (c) => c.t("onboarding.step.profile"),
    setup: fillProfileStep,
  },
  {
    name: "onboarding-2-pay",
    path: "/onboarding",
    user: "fresh",
    waitText: (c) => c.t("onboarding.step.profile"),
    setup: async (ctx) => {
      await fillProfileStep(ctx);
      await fillPayStep(ctx);
    },
  },
  {
    name: "onboarding-3-balances",
    path: "/onboarding",
    user: "fresh",
    waitText: (c) => c.t("onboarding.step.profile"),
    setup: async (ctx) => {
      await fillProfileStep(ctx);
      await fillPayStep(ctx);
      await fillBalancesStep(ctx); // never submitted: the account stays "new"
    },
  },

  // Home and the shell
  { name: "home", path: "/home", waitText: (c) => c.t("home.recent") },
  {
    name: "home-attention",
    path: "/home",
    waitText: (c) => c.t("home.recent"),
    // The list expanded, so the shot shows more than Home's first screen does.
    setup: async (ctx) => {
      // The "Show N more" toggle is a <summary> that holds both its open and closed labels.
      await patiently(() => ctx.b.click("details > summary"), "expand the attention list");
      await ctx.b.scrollTo("h2,h3,p,span", ctx.t("home.attention"), 100);
    },
  },
  {
    // The summary tiles and the recent-activity list, below the balances and the attention list.
    name: "home-recent",
    path: "/home",
    waitText: (c) => c.t("home.recent"),
    setup: (ctx) => ctx.b.scrollTo("h2,h3,p,span", ctx.t("home.recent"), 90),
  },
  { name: "home-desktop", path: "/home", view: "desktop", waitText: (c) => c.t("home.recent") },
  { name: "home-dark", path: "/home", dark: true, waitText: (c) => c.t("home.recent") },
  {
    name: "quick-add",
    path: "/home",
    waitText: (c) => c.t("home.recent"),
    setup: (ctx) =>
      patiently(() => ctx.b.click(`button[aria-label="${ctx.t("quick.add")}"]`), "open the quick-add button"),
  },
  {
    name: "search-palette",
    path: "/home",
    waitText: (c) => c.t("home.recent"),
    setup: async (ctx) => {
      await patiently(() => ctx.b.click("header button"), "open the search box");
      if (!(await ctx.b.waitFor(`document.querySelector("input[placeholder]")`, 5000))) {
        throw new Error("the search box did not open");
      }
    },
  },

  // Recording
  {
    name: "add-cr",
    path: "/add/cr",
    waitText: (c) => c.t("crForm.addTitle"),
    setup: async (ctx) => {
      await pickDate(ctx, "cr-work-date-label", lastSundayBefore(ctx.today));
      await ctx.b.fill("#cr-remarks", "Emergency OHE breakdown");
    },
  },
  {
    name: "take-leave",
    path: "/add/leave",
    waitText: (c) => c.t("leaveForm.type"),
    setup: (ctx) => fillLeaveForm(ctx),
  },
  {
    name: "take-leave-cr",
    path: "/add/leave?mode=cr",
    waitText: (c) => c.t("leaveForm.type"),
    // Three days: the demo user has 3.5 CR, so the form shows the credits that would be used, with no error.
    setup: (ctx) => fillLeaveForm(ctx, 2),
  },
  {
    name: "night-duty",
    path: "/add/night-duty",
    waitText: (c) => c.t("nd.nights"),
    setup: async (ctx) => {
      await pickRange(ctx, "nd-date-label", addDays(ctx.today, -9), addDays(ctx.today, -8), true);
      await ctx.b.fill("#nd-remarks", "Relieving SSE on leave");
      await ctx.b.eval("window.scrollTo(0, 0)"); // filling the form scrolls it; the shot starts at the title
    },
  },
  {
    name: "travel",
    path: "/add/travel",
    waitText: (c) => c.t("travel.leftOn"),
    setup: async (ctx) => {
      const { b } = ctx;
      await patiently(() => b.fill("#ta-from", "Bhopal"), "fill the journey's start");
      await b.fill("#ta-to", "Itarsi");
      await pickDate(ctx, "ta-journey-label", addDays(ctx.today, -2));
      await b.fill("#ta-dep", "07:30");
      await b.fill("#ta-ret", "19:45");
      await b.fill("#ta-purpose", "OHE inspection");
    },
  },

  // Looking things up
  { name: "calendar", path: "/calendar", waitText: (c) => c.t("nav.calendar") },
  {
    name: "calendar-day",
    path: "/calendar",
    waitText: (c) => c.t("nav.calendar"),
    setup: async (ctx) => {
      const label = domainLabel("NIGHT_DUTY", ctx.t);
      // The 1st of each month also carries the monthly settlement markers (named like the entry type), so
      // take the last matching day: the most recent real night.
      const tagged = await ctx.b.eval<boolean>(`(() => {
        const days = [...document.querySelectorAll('button[aria-label*=${JSON.stringify(label)}]')];
        const day = days[days.length - 1];
        if (!day) return false;
        day.setAttribute("data-guide-shot", "1");
        return true;
      })()`);
      if (!tagged) throw new Error("no night-duty day on the calendar");
      await ctx.b.click('button[data-guide-shot="1"]');
      // The day's card lists its entries as links to them.
      if (!(await ctx.b.waitFor(`document.querySelector('a[href^="/timeline/"]')`, 5000))) {
        throw new Error("the tapped day shows no entries");
      }
    },
  },
  { name: "timeline", path: "/timeline", waitText: (c) => c.t("nav.timeline") },
  {
    name: "timeline-filtered",
    path: "/timeline?filter=NIGHT_DUTY",
    waitText: (c) => c.t("nav.timeline"),
  },
  {
    name: "timeline-menu",
    path: "/timeline",
    waitText: (c) => c.t("nav.timeline"),
    setup: async (ctx) => {
      // "Actions for {headline}, {date}" (Hindi: "{headline}, {date} के विकल्प"): the words around the two
      // placeholders are the same on every row, so match on the longest of them.
      const around = ctx
        .t("event.actionsFor", { headline: "@@", date: "@@" })
        .split("@@")
        .map((part) => part.trim())
        .sort((a, b) => b.length - a.length)[0];
      await patiently(() => ctx.b.click(`button[aria-label*="${around}"]`), "open an entry's menu");
      await waitForText(ctx.b, ctx.t("common.edit"), 5000);
    },
  },
  { name: "entry-detail", path: (c) => `/timeline/${c.ids.ndEventIdM1}`, waitText: (c) => c.t("event.deleteEntry") },
  {
    name: "entry-leave",
    path: (c) => `/timeline/${c.ids.leaveEventIdM1}`,
    waitText: (c) => c.t("event.deleteEntry"),
  },
  {
    name: "entry-edit",
    path: (c) => `/timeline/${c.ids.travelEventIdM1}/edit`,
    waitText: (c) => c.t("travel.leftOn"),
  },

  // Claims
  { name: "claims", path: "/claims", waitText: (c) => c.t("claims.filter.open") },
  {
    name: "claim-detail",
    path: (c) => `/claims/${c.ids.ndSettlementM1}`,
    waitText: (c) => c.t("claim.status.PASSED"),
  },
  {
    name: "claim-paid",
    path: (c) => `/claims/${c.ids.taSettlementM2}`,
    waitText: (c) => c.t("claim.status.PAID"),
  },

  // Leaves
  { name: "leaves", path: "/leaves", waitText: (c) => c.t("nav.leaves") },

  // Reports
  { name: "reports", path: (c) => `/reports?month=${c.ids.months.m1}`, waitText: (c) => c.t("report.print") },
  {
    name: "reports-sections",
    path: (c) => `/reports?month=${c.ids.months.m1}`,
    waitText: (c) => c.t("report.print"),
    setup: (ctx) => ctx.b.scrollTo("h2,h3,p,span,div", ctx.t("report.section.ta"), 100),
  },
  {
    name: "reports-print",
    path: (c) => `/reports?month=${c.ids.months.m1}`,
    view: "print",
    waitText: (c) => c.t("report.print"),
    setup: async (ctx) => {
      await ctx.b.media("print");
    },
  },
  { name: "insights", path: "/reports/insights", waitText: (c) => c.t("report.insights") },

  // Search
  {
    name: "search",
    path: () => `/search?q=${encodeURIComponent(SEARCH_TERM)}`,
    waitText: (c) => c.t("search.results", { query: SEARCH_TERM }),
  },

  // Settings and profile
  { name: "settings", path: "/settings", waitText: (c) => c.t("nav.settings") },
  {
    name: "settings-language",
    path: "/settings",
    waitText: (c) => c.t("language.title"),
    setup: (ctx) => ctx.b.scrollTo("p", ctx.t("language.description"), 150),
  },
  { name: "holidays", path: "/settings/holidays", waitText: (c) => c.t("holidays.title") },
  { name: "profile", path: "/profile", waitText: (c) => c.t("nav.profile") },
  { name: "more", path: "/more", waitText: (c) => c.t("nav.more") },
  {
    // Opens the confirmation; it is never confirmed.
    name: "sign-out",
    path: "/more",
    waitText: (c) => c.t("nav.more"),
    setup: async (ctx) => {
      await clickText(ctx, "common.signOut");
      await waitForText(ctx.b, ctx.t("signOut.title"), 5000);
    },
  },
  { name: "offline", path: "/offline", user: "none" },
];

// Sanity: names are unique and file-name safe.
const seen = new Set<string>();
for (const shot of SHOTS) {
  if (!/^[a-z0-9-]+$/.test(shot.name) || seen.has(shot.name)) {
    throw new Error(`shots.ts: bad or duplicate shot name "${shot.name}"`);
  }
  seen.add(shot.name);
}
