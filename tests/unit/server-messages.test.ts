// Phase 5: what the server sends back (action errors, service errors, schema messages) in both languages.
// The translating happens in `run()` / `errorMessage`; the text it chooses from is checked here and in the
// catalog tests (placeholders, Devanagari-only, glossary).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

// --- the action boundary, with the request's language switchable per test -----------------------------
const state = vi.hoisted(() => ({ locale: "en" as string | undefined, acceptLanguage: null as string | null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.locale ? { value: state.locale } : undefined) }),
  headers: async () => new Headers(state.acceptLanguage ? { "accept-language": state.acceptLanguage } : {}),
}));
const service = vi.hoisted(() => ({
  revertClaimStatus: vi.fn(),
  voidEvent: vi.fn(),
  recordHolidayWork: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: { $transaction: (work: (client: object) => unknown) => work({}) },
  INTERACTIVE_TX_OPTIONS: {},
}));
vi.mock("@/lib/auth-server", () => ({ requireUserId: () => "staff", ensureProfile: () => ({}) }));
vi.mock("@/lib/services/event-service", () => ({ eventService: service }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  addNationalHolidays,
  markLeavesApplied,
  recordHolidayWork,
  recordNightDuty,
  recordTravel,
  revertClaimStatus,
  setLeaveHrmsStatus,
  updateProfile,
  updateRestDay,
  voidEvent,
} from "@/actions/events";
import { errorMessage, englishMessage } from "@/lib/action-errors";
import { crEditConflict } from "@/lib/edit-rules";
import { eventHeadline } from "@/lib/event-card-display";
import { summarizeEvent } from "@/lib/event-summary";
import { DELETE_REASON, EDIT_REASON, isAppVoidRemark } from "@/lib/app-remarks";
import { UserError } from "@/lib/user-error";
import {
  holidayWorkSchema,
  holidaySchema,
  leaveRecordSchema,
  nightDutySchema,
  onboardingSchema,
  paySettingsSchema,
  profileSchema,
  restWeekdaySchema,
  travelSchema,
} from "@/lib/validations/schemas";
import { en } from "@/i18n/messages/en";
import { CATALOGS, EN, HI, I18N, LOCALES } from "./i18n-helpers";

const DEVANAGARI = /[ऀ-ॿ]/;
const LATIN = /[A-Za-z]/;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

/** The message a schema gives for `input`, as the action would word it. */
function schemaMessage(schema: { parse: (input: unknown) => unknown }, input: unknown, locale: "en" | "hi") {
  try {
    schema.parse(input);
  } catch (error) {
    return errorMessage(error, I18N[locale]).message;
  }
  throw new Error("expected the input to be rejected");
}

describe("errorMessage", () => {
  it("words a UserError in the reader's language, with params", () => {
    const error = new UserError("err.travel.duplicate", { place: "Kota", date: new Date(2026, 11, 8) });
    expect(errorMessage(error, EN)).toEqual({
      message: "A journey to Kota on 8 Dec 2026 is already recorded",
      unexpected: false,
    });
    // Latin digits in Hindi (D3), Devanagari month, the user's own place untouched.
    expect(errorMessage(error, HI).message).toBe("8 दिस॰ 2026 को Kota की यात्रा पहले से दर्ज है");
  });

  it("keeps an English message on the error itself, for logs", () => {
    const error = new UserError("err.nd.oneNight");
    expect(error.message).toBe("Edit one night at a time");
    expect(englishMessage(error)).toBe("Edit one night at a time");
  });

  it("resolves a deferred param in the language asked for", () => {
    const error = new UserError("err.leave.notEnough", {
      type: ({ t }) => t("leave.typeShort.CL"),
      count: 1,
      days: 3,
    });
    expect(errorMessage(error, EN).message).toBe("Not enough CL: 1 day available, 3 needed");
    expect(errorMessage(error, HI).message).toBe("सीएल पर्याप्त नहीं: 1 दिन उपलब्ध, 3 चाहिए");
  });

  it("never shows an unexpected error's own text, whatever its language", () => {
    for (const locale of LOCALES) {
      const plain = errorMessage(new Error("connect ECONNREFUSED 127.0.0.1:3306"), I18N[locale]);
      expect(plain).toEqual({ message: I18N[locale].t("err.saveFailed"), unexpected: true });
      expect(errorMessage("a string", I18N[locale]).unexpected).toBe(true);
      expect(errorMessage(undefined, I18N[locale]).unexpected).toBe(true);
    }
  });

  it("falls back to a general message for Zod's own English defaults", () => {
    // `.min(1)` on an unlabelled field has Zod's default text, which must not reach the user.
    const error = new ZodError([
      { code: "too_small", minimum: 1, origin: "string", inclusive: true, path: ["designation"], message: "Too small: expected string to have >=1 characters" },
    ]);
    expect(errorMessage(error, EN).message).toBe("Please check the form");
    expect(errorMessage(error, HI).message).toBe("कृपया फॉर्म जाँच लें");
  });

  it("only trusts a schema message that is one of our own plain keys", () => {
    // A key that exists but needs params, or one that doesn't exist, is not a message to show.
    for (const message of ["err.cr.duplicate", "err.nope", "constructor", "__proto__"]) {
      const error = new ZodError([{ code: "custom", path: ["x"], message }]);
      expect(errorMessage(error, EN).message).toBe("Please check the form");
    }
  });
});

describe("schema messages", () => {
  const cases: [string, { parse: (input: unknown) => unknown }, unknown, string, string][] = [
    ["half day over several dates", leaveRecordSchema, { leaveType: "CL", startDate: "2026-12-07", endDate: "2026-12-09", duration: "FIRST_HALF" }, "Half-day leave can only be taken for a single date", "आधे दिन की लीव सिर्फ एक तारीख के लिए ली जा सकती है"],
    ["leave ending before it starts", leaveRecordSchema, { leaveType: "CL", startDate: "2026-12-09", endDate: "2026-12-07" }, "End date must be on or after the start date", "अंतिम तारीख शुरू की तारीख या उसके बाद की होनी चाहिए"],
    ["more than 62 nights", nightDutySchema, { startDate: "2026-01-01", endDate: "2026-06-01" }, "Record at most 62 nights at a time", "एक बार में ज्यादा से ज्यादा 62 रातें दर्ज करें"],
    ["a bad time", nightDutySchema, { startDate: "2026-01-01", startTime: "25:99" }, "Enter time as HH:MM (24-hour)", "समय 24 घंटे वाले रूप में लिखें, जैसे 22:30"],
    ["a blank destination", travelSchema, { journeyDate: "2026-12-07", to: "  " }, "Destination is required", "गंतव्य जरूरी है"],
    ["return before the journey", travelSchema, { journeyDate: "2026-12-07", returnDate: "2026-12-01", to: "Kota" }, "Return date must be on or after the journey date", "वापसी की तारीख यात्रा की तारीख या उसके बाद की होनी चाहिए"],
    ["a negative claim %", travelSchema, { journeyDate: "2026-12-07", to: "Kota", claimPercent: "-5" }, "Claim % can't be negative", "क्लेम % शून्य से कम नहीं हो सकता"],
    ["a CR that is neither full nor half", holidayWorkSchema, { workDate: "2026-12-06", amount: "2" }, "CR can be a full day or half day", "सीआर पूरा दिन या आधा दिन हो सकता है"],
    ["a pay level above 18", paySettingsSchema, { basicPay: "35400", payLevel: "19" }, "Pay level is between 1 and 18", "पे लेवल 1 से 18 के बीच होना चाहिए"],
    ["a decimal pay level", paySettingsSchema, { basicPay: "35400", payLevel: "6.5" }, "Pay level is a whole number", "पे लेवल पूर्ण संख्या होना चाहिए"],
    ["a negative basic pay", paySettingsSchema, { basicPay: "-1", payLevel: "6" }, "Basic pay must be zero or more", "बेसिक पे शून्य या उससे ज्यादा होना चाहिए"],
    ["a CR validity of 0 days", paySettingsSchema, { basicPay: "35400", payLevel: "6", crExpiryDays: "0" }, "CR validity is between 1 and 365 days", "सीआर की वैधता 1 से 365 दिन के बीच होनी चाहिए"],
    ["an empty name on the profile", profileSchema, { name: "" }, "Please enter a name", "कृपया नाम दर्ज करें"],
    ["a profile pay level of 0", profileSchema, { name: "Asha", payLevel: "0" }, "Pay level is between 1 and 18", "पे लेवल 1 से 18 के बीच होना चाहिए"],
    ["a weekday of 9", restWeekdaySchema, "9", "Choose a valid day", "सही दिन चुनें"],
    ["a missing work date", holidayWorkSchema, { workDate: "", amount: "1" }, "Please enter the work date", "कृपया कार्य की तारीख दर्ज करें"],
    ["a missing basic pay (NaN)", paySettingsSchema, { basicPay: "abc", payLevel: "6" }, "Please enter your basic pay", "कृपया अपना बेसिक पे दर्ज करें"],
    ["a blank onboarding field", onboardingSchema, { name: "" }, "Fill in all required fields", "सभी जरूरी जानकारी भरें"],
    ["an unknown leave type", leaveRecordSchema, { leaveType: "ZZ", startDate: "2026-12-07", endDate: "2026-12-07" }, "Please check the form", "कृपया फॉर्म जाँच लें"],
  ];

  it.each(cases)("%s reads right in both languages", (_name, schema, input, english, hindi) => {
    expect(schemaMessage(schema, input, "en")).toBe(english);
    expect(schemaMessage(schema, input, "hi")).toBe(hindi);
  });

  it("onboarding balances are worded in both languages", () => {
    const base = { name: "Asha", payLevel: "6", basicPay: "35400", restWeekday: "0", clBalance: "8", lapBalance: "0", lhapBalance: "0" };
    expect(schemaMessage(onboardingSchema, { ...base, lapBalance: "316" }, "en")).toBe("LAP cannot exceed 315 days");
    expect(schemaMessage(onboardingSchema, { ...base, lapBalance: "316" }, "hi")).toBe("एलएपी 315 दिन से ज्यादा नहीं हो सकता");
    expect(schemaMessage(onboardingSchema, { ...base, clBalance: "-1" }, "hi")).toBe("बैलेंस शून्य या उससे ज्यादा होने चाहिए");
    expect(schemaMessage(onboardingSchema, { ...base, clBalance: "1.3" }, "hi")).toBe("बैलेंस पूरे या आधे दिनों में दर्ज करें");
    expect(schemaMessage(onboardingSchema, { ...base, clEntitlement: "9" }, "hi")).toBe("साल में कैजुअल लीव के 8 या 10 दिन चुनें");
    expect(schemaMessage(onboardingSchema, { ...base, basicPay: "0" }, "hi")).toBe("बेसिक पे शून्य से ज्यादा दर्ज करें");
  });

  it("no schema message is left as English text", () => {
    const source = readFileSync(path.join(process.cwd(), "src/lib/validations/schemas.ts"), "utf8");
    // Every message goes through `m("err.…")`; after removing those, no quoted sentence may remain
    // (whatever the call shape: `.refine(fn, "…")`, `.regex(re, "…")`, `{ message: "…" }`).
    const bare = source.replace(/m\("[^"]+"\)/g, "");
    expect(bare).not.toMatch(/"[A-Z][^"\s]*\s[^"]*"/);
    // The check itself catches the shapes it is for.
    for (const bad of ['.refine((v) => v === 1, "CR can be a full day")', '.regex(/^a$/, "Enter time")', '{ message: "End date" }']) {
      expect(bad).toMatch(/"[A-Z][^"\s]*\s[^"]*"/);
    }
  });
});

describe("crEditConflict wording", () => {
  const d = (month: number, day: number, year = 2026) => new Date(year, month - 1, day);
  const leave = (name: string) => ({ leave: name, leaveStart: d(11, 3), used: 1 });

  it("names the leave in each language and lists several", () => {
    const early = crEditConflict({ earnedOn: d(11, 10), expiresOn: d(2, 8, 2027), amount: 1 }, [leave("Casual Leave")]);
    expect(early?.text(EN)).toBe("“Casual Leave” starts before this date. Edit or delete that leave first.");
    expect(early?.text(HI)).toContain("“Casual Leave”");
    expect(early?.text(HI)).not.toMatch(/starts before/);

    const few = crEditConflict({ earnedOn: d(10, 5), expiresOn: d(1, 3, 2027), amount: 1 }, [
      { ...leave("A"), used: 1 },
      { ...leave("B"), used: 0.5 },
    ]);
    expect(few?.text(EN)).toBe("This credit is already used by “A”, “B” for 1.5 days, so it can't be less than that.");
    expect(few?.text(HI)).toBe("यह क्रेडिट “A”, “B” में 1.5 दिन के लिए पहले से इस्तेमाल हो चुका है, इसलिए इससे कम नहीं हो सकता।");
  });

  it("words one day in the singular", () => {
    const one = crEditConflict({ earnedOn: d(10, 5), expiresOn: d(1, 3, 2027), amount: 0.5 }, [leave("X")]);
    expect(one?.text(EN)).toBe("This credit is already used by “X” for 1 day, so it can't be less than that.");
  });

  it("names a leave from its own facts, in the user's language (D6)", () => {
    const row = {
      domain: "LEAVE" as const,
      eventType: "LEAVE_RECORDED",
      // An English stored title that must never be shown.
      title: "Casual leave — 8 Dec 2026",
      occurredAt: new Date(2026, 11, 8),
      payload: { leaveType: "CL", startDate: "2026-12-08", endDate: "2026-12-08", days: 1 },
    };
    expect(eventHeadline(row, HI)).toBe("सीएल लीव — 8 दिस॰");
    expect(eventHeadline(row, HI)).not.toMatch(LATIN);
    expect(eventHeadline(row, EN)).toBe("CL leave — 8 Dec");
    // A leave row that is missing reads as its kind, not as English.
    expect(eventHeadline(null, HI)).toBe("लीव");
    expect(eventHeadline(undefined, EN)).toBe("Leave");
    // A legacy row with no payload facts: the title is only read to recover the type, never shown.
    const legacy = { ...row, payload: undefined, title: "Paternity Leave leave — 8 Dec 2026" };
    expect(eventHeadline(legacy, HI)).toBe("पैटरनिटी लीव — 8 दिस॰");
    expect(eventHeadline(legacy, EN)).toBe("Paternity leave — 8 Dec");
  });
});

describe("catalog of server messages", () => {
  const errKeys = Object.keys(en).filter((key) => key.startsWith("err."));

  it("has a Hindi text for every message, with no English left in it", () => {
    for (const key of errKeys) {
      const message = CATALOGS.hi[key as keyof typeof en];
      const forms = typeof message === "string" ? [message] : Object.values(message);
      for (const form of forms) {
        expect(form, key).toMatch(DEVANAGARI);
        // `{params}` and digits aside, nothing Latin (HH:MM was the one English-only notation).
        expect(form.replace(/\{\w+\}/g, ""), key).not.toMatch(LATIN);
      }
    }
  });

  it("is all used: a key nothing raises is dead text for translators", () => {
    const files = sourceFiles(path.join(process.cwd(), "src")).filter((file) => !file.includes("/i18n/messages/"));
    const text = files.map((file) => readFileSync(file, "utf8")).join("\n");
    for (const key of errKeys) {
      expect(text.includes(`"${key}"`), `${key} is never used`).toBe(true);
    }
  });

  it("points at the real button for undoing a claim step (the wording can't drift)", () => {
    for (const locale of LOCALES) {
      const i18n = I18N[locale];
      expect(i18n.t("err.void.status"), locale).toContain(`“${i18n.t("claim.undoStep")}”`);
    }
  });

  it("keeps the English a user sees in step with the text the form already shows", () => {
    // The same sentence lives in a form's client-side check and in the server's; they must agree.
    expect(EN.t("err.cr.future")).toBe(EN.t("crForm.future").replace(/\.$/, ""));
    expect(EN.t("err.travel.returnBefore")).toBe(EN.t("travel.returnAfter"));
  });

  it("a stored English title is never built from these messages", () => {
    // Anything the database keeps goes through tEnglish with its own keys, not through `err.*`.
    const service = readFileSync(path.join(process.cwd(), "src/lib/services/event-service.ts"), "utf8");
    const titles = [...service.matchAll(/title:\s*(?:truncateTitle\()?(`[^`]*`|"[^"]*")/g)].map((m) => m[1]);
    expect(titles.length).toBeGreaterThan(5);
    for (const title of titles) expect(title).not.toContain("err.");
  });
});

describe("no English error literals in the services and user actions", () => {
  const roots = ["src/lib/services", "src/actions", "src/lib/pay-settings.ts", "src/lib/edit-rules.ts"];
  // Admin stays English (D1); the dev-only sign-in is not a screen users see.
  const exempt = ["admin-user-service.ts", "admin.ts", "dev-login.ts"];

  it("throws UserError, not Error with a sentence", () => {
    const files = roots
      .flatMap((root) => sourceFiles(path.join(process.cwd(), root)))
      .filter((file) => !exempt.some((name) => file.endsWith(`/${name}`)));
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, path.relative(process.cwd(), file)).not.toMatch(/new Error\(\s*[`"']/);
    }
  });
});

describe("server actions answer in the request's language", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.locale = "en";
    state.acceptLanguage = null;
  });

  it("validation: a rest day out of range", async () => {
    state.locale = "en";
    expect(await updateRestDay(form({ restWeekday: "9" }))).toEqual({ ok: false, error: "Choose a valid day" });
    state.locale = "hi";
    expect(await updateRestDay(form({ restWeekday: "9" }))).toEqual({ ok: false, error: "सही दिन चुनें" });
  });

  it("validation: a missing field names the field", async () => {
    state.locale = "hi";
    expect(await updateProfile(form({ name: "" }))).toMatchObject({ ok: false, error: "कृपया नाम दर्ज करें" });
    expect(await recordTravel(form({ journeyDate: "2026-12-07", to: "" }))).toEqual({ ok: false, error: "गंतव्य जरूरी है" });
    state.locale = "en";
    expect(await recordNightDuty(form({ startDate: "" }))).toEqual({ ok: false, error: "Please enter the start date" });
  });

  it("service errors carry their params: names, dates and counts", async () => {
    service.recordHolidayWork.mockRejectedValue(new UserError("err.cr.duplicate", { date: new Date(2026, 11, 6) }));
    state.locale = "en";
    expect(await recordHolidayWork(form({ workDate: "2026-12-06", amount: "1" }))).toEqual({
      ok: false,
      error: "CR already recorded for 6 Dec 2026",
    });
    state.locale = "hi";
    expect(await recordHolidayWork(form({ workDate: "2026-12-06", amount: "1" }))).toEqual({
      ok: false,
      error: "6 दिस॰ 2026 के लिए सीआर पहले से दर्ज है",
    });
  });

  it("a CR edit conflict names the leave from its facts, in Hindi", async () => {
    const leave = {
      domain: "LEAVE" as const,
      eventType: "LEAVE_RECORDED",
      title: "Casual leave — 10 Dec 2026",
      occurredAt: new Date(2026, 11, 10),
      payload: { leaveType: "CL", startDate: "2026-12-10", endDate: "2026-12-10", days: 1 },
    };
    service.recordHolidayWork.mockRejectedValue(
      crEditConflict(
        { earnedOn: new Date(2026, 11, 20), expiresOn: new Date(2027, 2, 1), amount: 1 },
        [{ leave: (i18n) => eventHeadline(leave, i18n), leaveStart: new Date(2026, 11, 10), used: 1 }],
      ),
    );
    state.locale = "hi";
    const result = await recordHolidayWork(form({ workDate: "2026-12-20", amount: "1" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("“सीएल लीव — 10 दिस॰” इस तारीख से पहले शुरू होती है। पहले उस लीव को एडिट या डिलीट करें।");
      expect(result.error).not.toMatch(LATIN);
    }
  });

  it("a locked entry, an HRMS conflict and 'nothing to undo' are worded", async () => {
    service.voidEvent.mockRejectedValue(new UserError("err.void.history"));
    service.revertClaimStatus.mockRejectedValue(new UserError("err.claim.nothingToUndo"));
    state.locale = "hi";
    expect(await voidEvent("e1")).toEqual({ ok: false, error: "यह इतिहास का रिकॉर्ड है और डिलीट नहीं हो सकता" });
    expect(await revertClaimStatus("s1")).toEqual({ ok: false, error: "पलटने के लिए कुछ नहीं है" });
    expect(await setLeaveHrmsStatus("l1", "bogus")).toEqual({ ok: false, error: "एचआरएमएस की स्थिति पहचानी नहीं गई" });
    expect(await markLeavesApplied("nope" as never)).toEqual({ ok: false, error: "मार्क करने के लिए लीव चुनें" });
    expect(await addNationalHolidays(1999)).toEqual({ ok: false, error: "सही साल चुनें" });
    state.locale = "en";
    expect(await addNationalHolidays(1999)).toEqual({ ok: false, error: "Choose a valid year" });
  });

  it("an unexpected failure is logged and shown as the generic line, never its own text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    service.voidEvent.mockRejectedValue(new Error("ER_LOCK_DEADLOCK: Deadlock found"));
    state.locale = "hi";
    expect(await voidEvent("e1")).toEqual({ ok: false, error: "अभी सेव नहीं हो पाया — कृपया फिर से कोशिश करें" });
    expect(log).toHaveBeenCalledTimes(1);
    state.locale = "en";
    expect(await voidEvent("e1")).toEqual({ ok: false, error: "Couldn't save right now — please try again" });
    log.mockRestore();
  });

  it("follows the same language order as the page: cookie, then Accept-Language, then English", async () => {
    service.voidEvent.mockRejectedValue(new UserError("err.nd.noDates"));
    state.locale = undefined;
    state.acceptLanguage = "hi-IN,hi;q=0.9,en;q=0.5";
    expect(await voidEvent("e1")).toEqual({ ok: false, error: "कम से कम एक तारीख चुनें" });
    state.acceptLanguage = null;
    expect(await voidEvent("e1")).toEqual({ ok: false, error: "Select at least one date" });
    // A cookie wins over the browser's language.
    state.locale = "en";
    state.acceptLanguage = "hi";
    expect(await voidEvent("e1")).toEqual({ ok: false, error: "Select at least one date" });
  });

  it("success keeps its data: only failures are worded here", async () => {
    service.revertClaimStatus.mockResolvedValue("DRAFT");
    expect(await revertClaimStatus("s1")).toEqual({ ok: true, data: { status: "DRAFT" } });
  });
});

describe("a missing field is rejected, never saved as a value", () => {
  // `FormData.get` gives null for a field that was not sent; `z.coerce` alone would turn that into
  // 1970-01-01 (dates) or 0 (basic pay) and the action would save it.
  const dates: [string, { parse: (input: unknown) => unknown }, Record<string, unknown>, string, string][] = [
    ["CR work date", holidayWorkSchema, { amount: 1 }, "Please enter the work date", "कृपया कार्य की तारीख दर्ज करें"],
    ["night duty start", nightDutySchema, {}, "Please enter the start date", "कृपया शुरू की तारीख दर्ज करें"],
    ["travel journey date", travelSchema, { to: "Kota" }, "Please enter the journey date", "कृपया यात्रा की तारीख दर्ज करें"],
    ["holiday date", holidaySchema, { name: "Day" }, "Please enter the date", "कृपया तारीख दर्ज करें"],
    ["leave start", leaveRecordSchema, { leaveType: "CL", endDate: "2026-12-07" }, "Please enter the start date", "कृपया शुरू की तारीख दर्ज करें"],
  ];
  const field = (schemaName: string) =>
    ({ "CR work date": "workDate", "night duty start": "startDate", "travel journey date": "journeyDate", "holiday date": "date", "leave start": "startDate" })[schemaName]!;

  it.each(dates)("%s: null and blank are both rejected", (name, schema, rest, english, hindi) => {
    for (const missing of [null, undefined, ""]) {
      const input = { ...rest, [field(name)]: missing };
      expect(schemaMessage(schema, input, "en"), `${name} ${String(missing)}`).toBe(english);
      expect(schemaMessage(schema, input, "hi"), `${name} ${String(missing)}`).toBe(hindi);
    }
  });

  it("a blank or missing basic pay is not saved as 0, but a real 0 is still allowed", () => {
    for (const missing of [null, undefined, "", "  "]) {
      expect(schemaMessage(paySettingsSchema, { basicPay: missing, payLevel: "6" }, "hi")).toBe("कृपया अपना बेसिक पे दर्ज करें");
    }
    expect(paySettingsSchema.parse({ basicPay: "0", payLevel: "6" }).basicPay).toBe(0);
  });

  it("a blank or non-numeric rest day asks for the rest day, not for the whole form", () => {
    for (const bad of ["", "abc", null]) {
      expect(schemaMessage(restWeekdaySchema, bad, "en")).toBe("Please choose your weekly rest day");
      expect(schemaMessage(restWeekdaySchema, bad, "hi")).toBe("कृपया हफ्ते का अपना रेस्ट डे चुनें");
    }
  });

  it("a fractional CR validity asks for whole days; an out-of-range one keeps the range message", () => {
    const base = { basicPay: "35400", payLevel: "6" };
    expect(schemaMessage(paySettingsSchema, { ...base, crExpiryDays: "1.5" }, "en")).toBe("CR validity must be a whole number of days");
    expect(schemaMessage(paySettingsSchema, { ...base, crExpiryDays: "1.5" }, "hi")).toBe("सीआर की वैधता पूरे दिनों में होनी चाहिए");
    expect(schemaMessage(paySettingsSchema, { ...base, crExpiryDays: "400" }, "en")).toBe("CR validity is between 1 and 365 days");
  });
});

describe("the app's own history remarks are not shown as the user's words", () => {
  const voided = (remarks: string | null, action = "deleted") => ({
    domain: "META" as const,
    eventType: "EVENT_VOIDED",
    title: "Deleted: +1 CR earned (expires 20 Jan 2027)",
    occurredAt: new Date(2026, 11, 8),
    remarks,
    payload: { action, voidedEventId: "x" },
  });

  it("recognises exactly the two stored reasons, on history entries only", () => {
    expect(isAppVoidRemark("EVENT_VOIDED", EDIT_REASON)).toBe(true);
    expect(isAppVoidRemark("EVENT_VOIDED", DELETE_REASON)).toBe(true);
    expect(isAppVoidRemark("EVENT_VOIDED", "Deleted by user, wrong date")).toBe(false);
    expect(isAppVoidRemark("EVENT_VOIDED", "edited by user")).toBe(false);
    expect(isAppVoidRemark("LEAVE_RECORDED", DELETE_REASON)).toBe(false);
    expect(isAppVoidRemark("EVENT_VOIDED", null)).toBe(false);
  });

  it("the row note drops the English reason of a delete as well as of an edit, in both languages", () => {
    for (const locale of LOCALES) {
      expect(summarizeEvent(voided(DELETE_REASON), I18N[locale]).note, locale).toBeUndefined();
      expect(summarizeEvent(voided(EDIT_REASON, "edited"), I18N[locale]).note, locale).toBeUndefined();
      // Anything else on the entry is the user's and stays.
      expect(summarizeEvent(voided("wrong month"), I18N[locale]).note, locale).toBe("wrong month");
    }
  });

  it("the delete button and the service store the constants, so the check can't drift from them", () => {
    const button = readFileSync(path.join(process.cwd(), "src/components/timeline/delete-event-button.tsx"), "utf8");
    const service = readFileSync(path.join(process.cwd(), "src/lib/services/event-service.ts"), "utf8");
    expect(button).toContain("voidEvent(eventId, DELETE_REASON)");
    expect(service).toContain("EDIT_REASON");
    expect(service).not.toMatch(/"Edited by user"|"Deleted by user"/);
  });
});

function sourceFiles(target: string): string[] {
  if (statSync(target).isFile()) return [target];
  return readdirSync(target).flatMap((name) => {
    const full = path.join(target, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}
