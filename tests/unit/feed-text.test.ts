// The home screen's text (Phase 4a): reminders, greeting, holiday and recent-activity lines, in both
// languages. Entries are described from what they hold, never from the English title stored with them.
import { describe, expect, it } from "vitest";
import {
  activityText,
  billName,
  billRefOf,
  daysUntil,
  firstNameOf,
  greetingText,
  holidayText,
  indiaHour,
  pendingLeaveText,
  reminderKey,
  reminderView,
  todayLabel,
  type BillRef,
  type ReminderItem,
  type ReminderSpec,
} from "@/lib/feed-text";
import { crDayLabel } from "@/lib/event-card-display";
import type { SummaryEvent } from "@/lib/event-summary";
import { serializeFeed } from "@/lib/feed-api";
import type { FeedItem } from "@/lib/services/feed-service";
import { EN, HI, I18N, LOCALES } from "./i18n-helpers";

const LATIN = /[A-Za-z]/;
// 7 Dec 2026, 11:30 IST. Dates stored as UTC midnights are "today" for people in India all day.
const NOW = new Date("2026-12-07T06:00:00.000Z");

const bill = (over: Partial<BillRef> = {}): BillRef => ({
  id: "bill1",
  title: "Night Duty — October 2026",
  domain: "NIGHT_DUTY",
  year: 2026,
  month: 10,
  ...over,
});

const leave = (over: Partial<SummaryEvent> = {}) => ({
  title: "Paternity leave leave — 5 Oct 2026",
  occurredAt: new Date("2026-10-05T00:00:00.000Z"),
  payload: { leaveType: "PATERNITY", startDate: "2026-10-05", endDate: "2026-10-07", days: 3 },
  ...over,
});

const reminder = (spec: ReminderSpec): ReminderItem => ({ type: "REMINDER", priority: "normal", ...spec });

describe("reminders", () => {
  it("read in English as they always did", () => {
    const v = (spec: ReminderSpec) => reminderView(reminder(spec), EN);
    expect(v({ kind: "PAY_SETUP" })).toEqual({
      title: "Add your pay level and basic pay",
      body: "Needed to work out night duty allowance and daily allowance.",
      action: { label: "Settings", href: "/settings" },
    });
    expect(v({ kind: "CR_EXPIRING", creditEventId: "c1", earnedAt: new Date("2026-11-22T00:00:00Z"), daysLeft: 5 })).toEqual({
      title: "CR from 22 Nov expires in 5 days",
      action: { label: "Use It", href: "/add/leave?mode=cr&cr=c1" },
    });
    expect(v({ kind: "CR_EXPIRING", creditEventId: "c1", earnedAt: null, daysLeft: 1 }).title).toBe(
      "CR from an earlier date expires in 1 day",
    );
    expect(v({ kind: "HRMS_NOT_APPLIED", count: 1, first: leave() })).toEqual({
      title: "1 leave isn't applied in HRMS yet",
      body: "Paternity leave · 5–7 Oct",
      action: { label: "Review", href: "/leaves" },
    });
    expect(v({ kind: "HRMS_NOT_APPLIED", count: 3, first: leave() }).title).toBe("3 leaves aren't applied in HRMS yet");
    expect(v({ kind: "HRMS_NOT_APPLIED", count: 3, first: leave() }).body).toBe("Paternity leave · 5–7 Oct and 2 more");
    expect(v({ kind: "HRMS_APPLIED", count: 1 }).title).toBe("1 leave is waiting to be passed in HRMS");
    expect(v({ kind: "HRMS_APPLIED", count: 2 }).title).toBe("2 leaves are waiting to be passed in HRMS");
    expect(v({ kind: "CLAIM_AWAITING_PAYMENT", bill: bill(), outstanding: 12500 })).toEqual({
      title: "Night Duty — October 2026 is awaiting payment",
      body: "₹12,500",
      action: { label: "Update Status", href: "/claims/bill1" },
    });
    expect(v({ kind: "CLAIM_UNBILLED", bill: bill({ domain: "TRAVEL" }), outstanding: 100000, partlyPaid: false })).toEqual({
      title: "Travel — October 2026 is not billed yet",
      body: "₹1,00,000 to claim",
      action: { label: "Open", href: "/claims/bill1" },
    });
    expect(v({ kind: "CLAIM_UNBILLED", bill: bill(), outstanding: 300, partlyPaid: true }).title).toBe(
      "Night Duty — October 2026 has new entries to bill",
    );
    expect(v({ kind: "CLAIM_SHORT_PAID", bill: bill(), shortPaid: 450 })).toEqual({
      title: "Night Duty — October 2026 was short-paid",
      body: "₹450 not received",
      action: { label: "Open", href: "/claims/bill1" },
    });
  });

  it("read in Hindi, from the entry rather than its stored English title", () => {
    const v = (spec: ReminderSpec) => reminderView(reminder(spec), HI);
    expect(v({ kind: "PAY_SETUP" }).title).toBe("अपना पे लेवल और बेसिक पे जोड़ें");
    expect(v({ kind: "PAY_SETUP" }).action.label).toBe("सेटिंग्स");
    expect(v({ kind: "CR_EXPIRING", creditEventId: "c1", earnedAt: new Date("2026-11-22T00:00:00Z"), daysLeft: 5 }).title).toBe(
      "22 नव॰ का सीआर 5 दिन में समाप्त हो रहा है",
    );
    // Regression: "Paternity leave leave — 5 Oct 2026" used to be printed as the stored title.
    const one = v({ kind: "HRMS_NOT_APPLIED", count: 1, first: leave() });
    expect(one.title).toBe("1 लीव अभी एचआरएमएस में अप्लाई नहीं हुई");
    expect(one.body).toBe("पैटरनिटी लीव · 5–7 अक्टू॰");
    const many = v({ kind: "HRMS_NOT_APPLIED", count: 3, first: leave() });
    expect(many.title).toBe("3 लीव अभी एचआरएमएस में अप्लाई नहीं हुईं");
    expect(many.body).toBe("पैटरनिटी लीव · 5–7 अक्टू॰ और 2 अन्य");
    expect(v({ kind: "HRMS_APPLIED", count: 2 }).title).toBe("2 लीव के एचआरएमएस में पास होने का इंतजार है");
    const awaiting = v({ kind: "CLAIM_AWAITING_PAYMENT", bill: bill(), outstanding: 125000 });
    expect(awaiting.title).toBe("नाइट ड्यूटी — अक्टूबर 2026 का भुगतान बाकी है");
    expect(awaiting.body).toBe("₹1,25,000");
    expect(awaiting.action.label).toBe("स्थिति अपडेट करें");
    expect(v({ kind: "CLAIM_UNBILLED", bill: bill({ domain: "TRAVEL" }), outstanding: 300, partlyPaid: false }).title).toBe(
      "ट्रैवल — अक्टूबर 2026 का बिल अभी नहीं बना",
    );
    expect(v({ kind: "CLAIM_SHORT_PAID", bill: bill(), shortPaid: 450 }).body).toBe("₹450 नहीं मिले");
  });

  it("show no Latin letters in Hindi and never the stored title, whatever the entry or bill holds", () => {
    const hostile = leave({ title: "ZZ stored English title — 5 Oct 2026", payload: {} });
    const specs: ReminderSpec[] = [
      { kind: "PAY_SETUP" },
      { kind: "CR_EXPIRING", creditEventId: "c", earnedAt: null, daysLeft: 3 },
      { kind: "HRMS_NOT_APPLIED", count: 4, first: hostile },
      { kind: "HRMS_APPLIED", count: 1 },
      { kind: "CLAIM_AWAITING_PAYMENT", bill: bill({ title: "ZZ stored" }), outstanding: 10 },
      { kind: "CLAIM_UNBILLED", bill: bill({ title: "ZZ stored" }), outstanding: 10, partlyPaid: true },
      { kind: "CLAIM_SHORT_PAID", bill: bill({ title: "ZZ stored" }), shortPaid: 10 },
    ];
    for (const spec of specs) {
      const view = reminderView(reminder(spec), HI);
      const text = [view.title, view.body, view.action.label].filter(Boolean).join(" | ");
      expect(text, spec.kind).not.toMatch(LATIN);
      expect(text, spec.kind).not.toContain("ZZ");
    }
  });

  it("falls back to the entry's kind of leave when an old leave has no type to read", () => {
    // Odd stored data: no payload, an unreadable title. The row still reads, in the active language.
    const odd = leave({ title: "Something odd", payload: null, occurredAt: new Date("2026-10-05T00:00:00Z") });
    expect(pendingLeaveText(odd, EN)).toBe("Leave · 5 Oct");
    expect(pendingLeaveText(odd, HI)).toBe("लीव · 5 अक्टू॰");
  });

  it("names a bill from its month, else by its kind; only a bill of unknown kind shows its stored title", () => {
    expect(billName(bill(), EN)).toBe("Night Duty — October 2026");
    expect(billName(bill(), HI)).toBe("नाइट ड्यूटी — अक्टूबर 2026");
    for (const broken of [{ year: null }, { month: null }, { month: 13 }, { month: 0 }, { year: 1e9 }, { year: 1899 }]) {
      // Regression: a year Date can't represent threw a RangeError and took the whole home page down.
      expect(billName(bill({ ...broken, title: "Stored title" }), EN), JSON.stringify(broken)).toBe("Night Duty");
      expect(billName(bill({ ...broken, domain: "TRAVEL", title: "Stored title" }), HI)).toBe("ट्रैवल");
    }
    expect(billName(bill({ domain: "OTHER", title: "Stored title" }), HI)).toBe("Stored title");
  });

  it("recovers a bill's month from its correlation id when the payload lacks it", () => {
    const base = { id: "b", title: "ZZ stored", domain: "TRAVEL" };
    const ok = billRefOf({ ...base, payload: { year: 2026, month: 9 }, correlationId: null });
    expect([ok.year, ok.month]).toEqual([2026, 9]);
    const legacy = billRefOf({ ...base, payload: { currentStatus: "DRAFT" }, correlationId: "claim-settlement:TRAVEL:2026-09" });
    expect([legacy.year, legacy.month]).toEqual([2026, 9]);
    expect(billName(legacy, HI)).toBe("ट्रैवल — सितंबर 2026");
    expect(billName(legacy, EN)).toBe("Travel — September 2026");
    // A payload that is out of range is not trusted; the id is.
    const wild = billRefOf({ ...base, payload: { year: 1e9, month: 99 }, correlationId: "claim-settlement:TRAVEL:2026-09" });
    expect([wild.year, wild.month]).toEqual([2026, 9]);
    // Nothing usable anywhere: unknown month, never a throw.
    for (const correlationId of [null, "", "garbage", "claim-settlement:TRAVEL:2026-13", "claim-settlement:TRAVEL:1-01"]) {
      const none = billRefOf({ ...base, payload: null, correlationId });
      expect([none.year, none.month], String(correlationId)).toEqual([null, null]);
      expect(billName(none, HI)).toBe("ट्रैवल");
    }
  });

  it("keys reminders by the entity they are about, not by their place in the list", () => {
    const a = reminder({ kind: "CLAIM_UNBILLED", bill: bill({ id: "a" }), outstanding: 1, partlyPaid: false });
    const b = reminder({ kind: "CLAIM_UNBILLED", bill: bill({ id: "b" }), outstanding: 1, partlyPaid: false });
    expect(reminderKey(a)).not.toBe(reminderKey(b));
    expect(reminderKey(reminder({ kind: "CR_EXPIRING", creditEventId: "c1", earnedAt: null, daysLeft: 2 }))).toBe("CR_EXPIRING:c1");
    expect(reminderKey(reminder({ kind: "PAY_SETUP" }))).toBe("PAY_SETUP");
  });
});

describe("greeting", () => {
  const at = (iso: string) => new Date(iso);

  it("follows the clock in India, not the server's", () => {
    // 06:29Z is 11:59 IST, 06:30Z is 12:00 IST; 11:29Z is 16:59 IST, 11:30Z is 17:00 IST.
    expect(greetingText("Asha Rao", at("2026-12-07T06:29:00Z"), EN)).toBe("Good morning, Asha");
    expect(greetingText("Asha Rao", at("2026-12-07T06:30:00Z"), EN)).toBe("Good afternoon, Asha");
    expect(greetingText("Asha Rao", at("2026-12-07T11:29:00Z"), EN)).toBe("Good afternoon, Asha");
    expect(greetingText("Asha Rao", at("2026-12-07T11:30:00Z"), EN)).toBe("Good evening, Asha");
    // Midnight in India is 18:30Z: still the small hours, never "24".
    expect(indiaHour(at("2026-12-07T18:30:00Z"))).toBe(0);
    expect(greetingText("Asha", at("2026-12-07T06:29:00Z"), HI)).toBe("सुप्रभात, Asha");
    expect(greetingText("Asha", at("2026-12-07T06:30:00Z"), HI)).toBe("नमस्कार, Asha");
    expect(greetingText("Asha", at("2026-12-07T11:30:00Z"), HI)).toBe("शुभ संध्या, Asha");
  });

  it("never greets a blank name with a dangling comma", () => {
    // Regression: "".split(" ")[0] is "", which `?? "there"` did not replace: "Good morning, ".
    for (const name of ["", "   ", null, undefined]) {
      expect(greetingText(name, at("2026-12-07T03:00:00Z"), EN), String(name)).toBe("Good morning");
      expect(greetingText(name, at("2026-12-07T03:00:00Z"), HI), String(name)).toBe("सुप्रभात");
    }
    expect(firstNameOf("  Asha   Rao ")).toBe("Asha");
  });
});

describe("today and holidays", () => {
  it("shows today's date in the active language with Latin digits", () => {
    expect(todayLabel(NOW, "en")).toBe("Mon, 7 Dec");
    expect(todayLabel(NOW, "hi")).toBe("सोम, 7 दिस॰");
  });

  it("counts days by the calendar in India", () => {
    const holiday = new Date("2026-12-07T00:00:00.000Z");
    expect(daysUntil(holiday, NOW)).toBe(0);
    // 00:30 IST on the 7th is still the 6th in UTC: the holiday is today, not tomorrow.
    expect(daysUntil(holiday, new Date("2026-12-06T19:00:00.000Z"))).toBe(0);
    expect(daysUntil(new Date("2026-12-08T00:00:00.000Z"), NOW)).toBe(1);
    // 00:30 IST on 1 Jan: a credit expiring on 1 Jan has no whole day left, and 2 Jan has one. Crossing
    // the year changes nothing (the CR reminder uses this, like the timeline pill).
    const newYearIst = new Date("2026-12-31T19:00:00.000Z");
    expect(daysUntil(new Date("2027-01-01T00:00:00.000Z"), newYearIst)).toBe(0);
    expect(daysUntil(new Date("2027-01-02T00:00:00.000Z"), newYearIst)).toBe(1);
  });

  it("words when a holiday is, as whole messages", () => {
    const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
    expect(holidayText("Diwali", day("2026-12-07"), EN, NOW)).toBe("Diwali today");
    expect(holidayText("Diwali", day("2026-12-08"), EN, NOW)).toBe("Diwali tomorrow");
    expect(holidayText("Diwali", day("2026-12-12"), EN, NOW)).toBe("Diwali in 5 days");
    expect(holidayText("Diwali", day("2026-12-21"), EN, NOW)).toBe("Diwali in 14 days");
    expect(holidayText("Diwali", day("2026-12-22"), EN, NOW)).toBe("Diwali on 22 Dec");
    expect(holidayText("दिवाली", day("2026-12-07"), HI, NOW)).toBe("आज दिवाली");
    expect(holidayText("दिवाली", day("2026-12-08"), HI, NOW)).toBe("कल दिवाली");
    expect(holidayText("दिवाली", day("2026-12-12"), HI, NOW)).toBe("5 दिन में दिवाली");
    expect(holidayText("दिवाली", day("2026-12-22"), HI, NOW)).toBe("22 दिस॰ को दिवाली");
  });

  it("translates the national holidays the app adds, and leaves a custom name as the user wrote it", () => {
    // Regression: "कल Republic Day" in a Hindi sentence. The app inserts these three names itself.
    const tomorrow = new Date("2026-12-08T00:00:00Z");
    expect(holidayText("Republic Day", tomorrow, HI, NOW)).toBe("कल गणतंत्र दिवस");
    expect(holidayText("Independence Day", tomorrow, HI, NOW)).toBe("कल स्वतंत्रता दिवस");
    // Only the spelling the app stores: a name typed in another case is the user's own text.
    expect(holidayText("independence day", tomorrow, HI, NOW)).toBe("कल independence day");
    expect(holidayText("Gandhi Jayanti", tomorrow, HI, NOW)).toBe("कल गांधी जयंती");
    expect(holidayText("Republic Day", tomorrow, EN, NOW)).toBe("Republic Day tomorrow");
    // Custom names, in any script, are the user's own text.
    expect(holidayText("Founders Day", tomorrow, HI, NOW)).toBe("कल Founders Day");
    expect(holidayText("constructor", tomorrow, HI, NOW)).toBe("कल constructor");
    // A CR earned on a national holiday reads the same way.
    expect(crDayLabel("Republic Day", HI, "HOLIDAY")).toBe("गणतंत्र दिवस");
    expect(crDayLabel("Founders Day", HI, "HOLIDAY")).toBe("Founders Day");
  });
});

describe("recent activity line", () => {
  const entry = (over: Partial<SummaryEvent>): SummaryEvent => ({
    domain: "LEAVE",
    eventType: "LEAVE_RECORDED",
    title: "ZZ stored title",
    occurredAt: new Date("2026-12-01T00:00:00.000Z"),
    remarks: null,
    payload: {},
    ...over,
  });

  it("is the headline and first fact of each kind of entry", () => {
    const night = entry({
      domain: "NIGHT_DUTY",
      eventType: "NIGHT_DUTY_RECORDED",
      payload: { startTime: "22:00", endTime: "06:00", nightMinutes: 480, amount: 640 },
    });
    expect(activityText(night, EN)).toBe("Night duty · 22:00–06:00");
    expect(activityText(night, HI)).toBe("नाइट ड्यूटी · 22:00–06:00");
    const travel = entry({
      domain: "TRAVEL",
      eventType: "TRAVEL_RECORDED",
      payload: { from: "Delhi", to: "Kota", departureTime: "08:00", returnTime: "18:00" },
    });
    expect(activityText(travel, EN)).toBe("Delhi → Kota · 08:00–18:00");
    expect(activityText(travel, HI)).toBe("Delhi → Kota · 08:00–18:00");
    const cl = entry({ payload: { leaveType: "CL", startDate: "2026-12-01", endDate: "2026-12-03" } });
    expect(activityText(cl, EN)).toBe("CL leave · 1–3 Dec");
    expect(activityText(cl, HI)).toBe("सीएल लीव · 1–3 दिस॰");
    const cr = entry({
      domain: "CR",
      eventType: "CR_CREDIT_ISSUED",
      payload: { amount: 1, dayLabel: "Sunday" },
    });
    expect(activityText(cr, EN)).toBe("CR · Sunday");
    expect(activityText(cr, HI)).toBe("सीआर · रविवार");
  });

  it("reads old rows without a payload from their title, and never prints the title otherwise", () => {
    // Regression: the feed showed `event.title` ("Paternity leave leave — ...") for every row.
    const old = entry({ title: "Paternity leave leave — 1 Dec 2026", payload: {} });
    expect(activityText(old, HI)).toBe("पैटरनिटी लीव · 1 दिस॰");
    const unknown = entry({ title: "ZZ stored title", payload: {} });
    for (const locale of LOCALES) {
      expect(activityText(unknown, I18N[locale]), locale).not.toContain("ZZ");
    }
    expect(activityText(entry({ domain: "TRAVEL", eventType: "TRAVEL_RECORDED", title: "Travel — Kota", payload: {} }), HI)).toBe(
      "Kota",
    );
  });

  it("keeps the user's own place names and shows no other Latin text in Hindi", () => {
    const hi = activityText(
      entry({ domain: "TRAVEL", eventType: "TRAVEL_RECORDED", payload: { from: "कोटा", to: "रतलाम", departureTime: "09:00" } }),
      HI,
    );
    expect(hi).toBe("कोटा → रतलाम · 09:00 बजे रवाना");
    expect(hi).not.toMatch(LATIN);
  });
});

describe("home plurals", () => {
  it("pick the right English form for 0, 1 and 2, and the same Hindi text for all", () => {
    const cases: [number, string][] = [[0, "0 records"], [1, "1 record"], [2, "2 records"]];
    for (const [count, text] of cases) expect(EN.t("summary.records", { count })).toBe(text);
    expect(EN.t("summary.monthRecords", { month: "December 2026", count: 1 })).toBe("December 2026 · 1 record");
    expect(EN.t("summary.restDaysWorked", { count: 1 })).toBe("1 rest day worked");
    expect(EN.t("summary.restDaysWorked", { count: 0 })).toBe("0 rest days worked");
    expect(EN.t("summary.restDaysWorked", { count: 3 })).toBe("3 rest days worked");
    expect(HI.t("summary.records", { count: 1 })).toBe("1 एंट्री");
    expect(HI.t("summary.records", { count: 0 })).toBe("0 एंट्री");
    expect(HI.t("summary.restDaysWorked", { count: 2 })).toBe("2 रेस्ट डे पर काम");
  });

  it("read a balance of one day as 'day' for screen readers", () => {
    expect(EN.t("home.balance.aria", { label: "CL", value: "1", count: 1 })).toBe("CL balance: 1 day");
    expect(EN.t("home.balance.aria", { label: "CL", value: "2.5", count: 2.5 })).toBe("CL balance: 2.5 days");
    expect(EN.t("home.balance.aria", { label: "CL", value: "0.5", count: 0.5 })).toBe("CL balance: 0.5 days");
    expect(HI.t("home.balance.aria", { label: "सीएल", value: "1", count: 1 })).toBe("सीएल बैलेंस: 1 दिन");
  });
});

describe("GET /api/feed items", () => {
  const feed: FeedItem[] = [
    reminder({ kind: "HRMS_APPLIED", count: 2 }),
    { type: "UPCOMING", name: "Republic Day", date: new Date("2026-12-08T00:00:00Z") },
    {
      type: "ACTIVITY",
      id: "e1",
      domain: "LEAVE",
      kind: "LEAVE",
      occurredAt: new Date("2026-12-01T00:00:00Z"),
      event: {
        domain: "LEAVE",
        eventType: "LEAVE_RECORDED",
        title: "ZZ stored title",
        occurredAt: new Date("2026-12-01T00:00:00Z"),
        remarks: "private remark",
        payload: { leaveType: "CL", startDate: "2026-12-01", endDate: "2026-12-03" },
      },
    },
  ];

  it("keeps the title/body/action shape, in the user's language, without payloads or remarks", () => {
    const en = serializeFeed(feed, EN);
    expect(en[0]).toEqual({
      type: "REMINDER",
      priority: "normal",
      title: "2 leaves are waiting to be passed in HRMS",
      action: { label: "Review", href: "/leaves" },
    });
    expect(en[1]).toEqual({ type: "UPCOMING", title: "Republic Day", date: new Date("2026-12-08T00:00:00Z") });
    expect(en[2]).toMatchObject({ type: "ACTIVITY", id: "e1", title: "CL leave · 1–3 Dec", domain: "LEAVE", kind: "LEAVE" });
    const hi = serializeFeed(feed, HI);
    expect(hi[0]).toMatchObject({ title: "2 लीव के एचआरएमएस में पास होने का इंतजार है", action: { label: "देखें" } });
    expect(hi[1]).toMatchObject({ title: "गणतंत्र दिवस" });
    expect(hi[2]).toMatchObject({ title: "सीएल लीव · 1–3 दिस॰" });
    for (const out of [en, hi]) {
      const json = JSON.stringify(out);
      expect(json).not.toContain("private remark");
      expect(json).not.toContain("ZZ");
      expect(json).not.toContain("payload");
    }
  });
});
