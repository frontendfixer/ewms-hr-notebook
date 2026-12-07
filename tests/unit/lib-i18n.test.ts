// The pure `src/lib` modules produce text through an injected translator. These tests run them in both
// languages: exact text where the wording matters, structural checks (no stored English leaking, no
// stray Latin in Hindi) over every case.
import { describe, expect, it } from "vitest";
import { ClaimStatus, LeaveType, LedgerAccount } from "@/generated/prisma/client";
import { isLocale } from "@/i18n/config";
import { formatEventCardDisplay, crDayLabel } from "@/lib/event-card-display";
import { buildSettlementView, settlementLabel, stepDetails, waitingNote } from "@/lib/claim-summary";
import { claimPillLabel, claimStatusLabel, domainLabel, ledgerAccountLabel } from "@/lib/design-tokens";
import { durationLabel, summarizeEvent, timelineStats, totalEvents, type SummaryEvent } from "@/lib/event-summary";
import { hrmsPillLabel, hrmsStatusLabel, HRMS_STATUSES, nextHrmsStep } from "@/lib/leave-hrms";
import {
  leaveTypeFromTitle,
  leaveTypeHeadline,
  leaveTypeLabel,
  leaveTypeShortLabel,
} from "@/lib/leave-types";
import {
  financialYearLabel,
  monthInitial,
  monthLabel,
  shortMonthLabel,
} from "@/lib/report-summary";
import { weekdayFromName, weekdayName, weekdayNames } from "@/lib/rest-day";
import { formatCurrency, formatDate, formatDateRange, formatDayWithWeekday, formatNumber } from "@/lib/utils";
import { CATALOGS, EN, HI, I18N, LOCALES } from "./i18n-helpers";

const base = { remarks: null };
const NOW = new Date("2026-11-08T06:00:00.000Z");
const LATIN = /[A-Za-z]/;

describe("translator types", () => {
  it("make a missing or misspelt placeholder a compile error", () => {
    const { t } = EN;
    expect(t("cr.pill.left", { left: "0.5" })).toBe("0.5 left");
    // @ts-expect-error `left` is required
    t("cr.pill.left");
    // @ts-expect-error `lef` is not a placeholder of this message
    t("cr.pill.left", { lef: "1" });
    // @ts-expect-error a counted message needs `count`
    t("event.days");
    // @ts-expect-error `count` is a number, not formatted text
    t("event.days", { count: "3" });
    // Regression: a union of keys used to skip the check, because one param-free member hid the rest.
    const either = "common.save" as "common.save" | "event.days";
    // @ts-expect-error each key of a union needs its own params
    t(either);
    // @ts-expect-error a message with no placeholders takes no params
    t("common.save", { count: 1 });
    expect(t("event.days", { count: 3 })).toBe("3 days");
  });
});

describe("weekday names", () => {
  it("come from Intl in both languages, Sunday first", () => {
    expect(weekdayNames("en")).toEqual([
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ]);
    expect(weekdayNames("hi")).toEqual([
      "रविवार",
      "सोमवार",
      "मंगलवार",
      "बुधवार",
      "गुरुवार",
      "शुक्रवार",
      "शनिवार",
    ]);
  });

  it("wrap out-of-range and non-finite values instead of throwing", () => {
    expect(weekdayName(7, "en")).toBe("Sunday");
    expect(weekdayName(-1, "en")).toBe("Saturday");
    expect(weekdayName(Number.NaN, "hi")).toBe("रविवार");
  });

  it("read the English name an older entry stored back as a weekday", () => {
    expect(weekdayFromName("Sunday")).toBe(0);
    expect(weekdayFromName(" saturday ")).toBe(6);
    expect(weekdayFromName("Rest day")).toBeNull();
    expect(weekdayFromName("Diwali")).toBeNull();
    expect(weekdayFromName(undefined)).toBeNull();
  });
});

describe("dates and numbers per locale", () => {
  const day = new Date("2026-12-07T06:30:00Z");

  it("use Devanagari month and weekday names with Latin digits in Hindi (D3)", () => {
    expect(formatDate(day, "hi")).toBe("7 दिस॰ 2026");
    expect(formatDayWithWeekday(day, "hi")).toBe("सोम, 7 दिस॰");
    expect(monthLabel({ year: 2026, month: 12 }, "hi")).toBe("दिसंबर 2026");
    expect(shortMonthLabel({ year: 2026, month: 9 }, "hi")).toBe("सित॰ 2026");
    expect(formatNumber(1250.5, "hi")).toBe("1,250.5");
    expect(formatCurrency(1234567, "hi")).toBe("₹12,34,567");
  });

  it("keep English output as it was", () => {
    expect(monthLabel({ year: 2026, month: 11 })).toBe("November 2026");
    expect(shortMonthLabel({ year: 2026, month: 11 })).toBe("Nov 2026");
    expect(formatNumber(1250.5)).toBe("1,250.5");
  });

  it("never split a month's first letter in the middle of a character", () => {
    // Regression: charAt(0) on "फ़रवरी" (फ + nuqta) keeps only the base letter or breaks the cluster.
    expect(monthInitial({ year: 2026, month: 2 }, "hi")).toBe("फ़");
    expect(monthInitial({ year: 2026, month: 2 })).toBe("F");
  });

  it("format a range in the language asked", () => {
    const a = "2026-11-12T00:00:00.000Z";
    const b = "2026-11-14T00:00:00.000Z";
    expect(formatDateRange(a, b, "en")).toBe("12–14 Nov");
    expect(formatDateRange(a, b, "hi")).toBe("12–14 नव॰");
  });
});

describe("labels in both languages", () => {
  it("name every leave type, long and short, in both languages", () => {
    for (const locale of LOCALES) {
      const { t } = I18N[locale];
      for (const type of Object.values(LeaveType)) {
        for (const text of [
          leaveTypeLabel(type, t),
          leaveTypeShortLabel(type, t),
          leaveTypeHeadline(type, t),
        ]) {
          expect(text, `${locale}:${type}`).not.toMatch(/^leave\./);
          expect(text.trim(), `${locale}:${type}`).not.toBe("");
        }
      }
    }
    expect(leaveTypeLabel("LAP", EN.t)).toBe("Leave on Average Pay (LAP)");
    expect(leaveTypeLabel("CL", HI.t)).toBe("कैजुअल लीव (सीएल)");
    expect(leaveTypeLabel("PATERNITY", HI.t)).toBe("पैटरनिटी लीव");
  });

  it("read as '<abbreviation> leave' only where the short name is an abbreviation", () => {
    expect(leaveTypeHeadline("CL", EN.t)).toBe("CL leave");
    expect(leaveTypeHeadline("SPECIAL_CL", EN.t)).toBe("Special CL leave");
    expect(leaveTypeHeadline("PATERNITY", EN.t)).toBe("Paternity leave");
    expect(leaveTypeHeadline("JOINING_TIME", EN.t)).toBe("Joining time");
    expect(leaveTypeHeadline("CL", HI.t)).toBe("सीएल लीव");
    expect(leaveTypeHeadline("PATERNITY", HI.t)).toBe("पैटरनिटी लीव");
  });

  it("label every claim status, long and as a pill, and every ledger account", () => {
    for (const locale of LOCALES) {
      const { t } = I18N[locale];
      for (const status of Object.values(ClaimStatus)) {
        expect(claimStatusLabel(status, t), `${locale}:${status}`).not.toBe(status);
        expect(claimPillLabel(status, t), `${locale}:${status}`).not.toBe(status);
      }
      for (const account of Object.values(LedgerAccount)) {
        expect(ledgerAccountLabel(account, t), `${locale}:${account}`).not.toBe(account);
      }
      for (const status of HRMS_STATUSES) {
        expect(hrmsStatusLabel(status, t)).not.toMatch(/^hrms\./);
        expect(hrmsPillLabel(status, t)).not.toMatch(/^hrms\./);
      }
    }
    expect(claimStatusLabel("PAID", HI.t)).toBe("भुगतान हुआ");
    expect(claimPillLabel("DRAFT", EN.t)).toBe("Unbilled");
    expect(claimPillLabel("DRAFT", HI.t)).toBe("बिल नहीं बना");
    expect(domainLabel("CR_LEAVE", HI.t)).toBe("सीआर लीव");
    expect(domainLabel("NIGHT_DUTY", EN.t)).toBe("Night Duty");
  });

  it("show an unknown status or account as it is rather than nothing", () => {
    for (const { t } of [EN, HI]) {
      expect(claimStatusLabel("SOMETHING_NEW", t)).toBe("SOMETHING_NEW");
      expect(claimPillLabel("SOMETHING_NEW", t)).toBe("SOMETHING_NEW");
      expect(ledgerAccountLabel("SOMETHING_NEW", t)).toBe("SOMETHING_NEW");
      // Names that exist on Object.prototype must not be mistaken for labels.
      expect(claimStatusLabel("constructor", t)).toBe("constructor");
    }
  });

  it("offer the next HRMS step with its button text", () => {
    expect(nextHrmsStep("NOT_APPLIED", HI.t)).toEqual({ to: "APPLIED", label: "‘अप्लाई किया’ दर्ज करें" });
    expect(nextHrmsStep("APPLIED", HI.t)).toEqual({ to: "PASSED", label: "‘पास’ दर्ज करें" });
  });

  it("write durations with units in the language", () => {
    expect(durationLabel(450, EN.t)).toBe("7h 30m");
    expect(durationLabel(450, HI.t)).toBe("7 घं. 30 मि.");
    expect(durationLabel(120, HI.t)).toBe("2 घं.");
    expect(durationLabel(45, HI.t)).toBe("45 मि.");
    // Regression: 119.6 minutes rounds to two hours, not "1h 60m".
    expect(durationLabel(119.6, EN.t)).toBe("2h");
  });
});

describe("timeline rows in Hindi", () => {
  const night: SummaryEvent = {
    ...base,
    domain: "NIGHT_DUTY",
    eventType: "NIGHT_DUTY_RECORDED",
    title: "Night Duty",
    occurredAt: new Date("2026-11-08T00:00:00.000Z"),
    payload: { startTime: "22:00", endTime: "06:00", nightMinutes: 450, amount: 1234.4 },
  };

  it("show night duty with Hindi units, status and date tile", () => {
    const s = summarizeEvent(night, HI, { claimStatus: "BILL_SUBMITTED" });
    expect(s.headline).toBe("नाइट ड्यूटी");
    expect(s.meta).toEqual(["22:00–06:00", "रात के 7 घं. 30 मि."]);
    expect(s.value).toBe("₹1,234");
    expect(s.pill).toEqual({ label: "बिल जमा", tone: "warning" });
    expect(s.tile).toEqual({ day: "8", month: "नव॰", fullDate: "रविवार, 8 नवंबर 2026" });
  });

  it("show travel facts in Hindi, keeping the user's own place names", () => {
    const travel: SummaryEvent = {
      ...base,
      domain: "TRAVEL",
      eventType: "TRAVEL_RECORDED",
      title: "Travel — Kota",
      occurredAt: new Date("2026-11-03T00:00:00.000Z"),
      payload: {
        from: "Jaipur",
        to: "Kota",
        departureTime: "08:30",
        returnTime: "06:10",
        returnDate: "2026-11-04T00:00:00.000Z",
        claimPercent: 70,
        amount: 560,
      },
    };
    const s = summarizeEvent(travel, HI, { claimStatus: "PAID" });
    expect(s.headline).toBe("Jaipur → Kota");
    expect(s.meta).toEqual(["08:30 → 4 नव॰ 06:10", "70% क्लेम"]);
    expect(s.pill).toEqual({ label: "भुगतान हुआ", tone: "success" });
    const left = summarizeEvent({ ...travel, payload: { to: "Kota", departureTime: "08:30" } }, HI);
    expect(left.meta).toEqual(["08:30 बजे रवाना"]);
  });

  it("show leave type, range, half day, uncounted days and HRMS pill in Hindi", () => {
    const s = summarizeEvent(
      {
        ...base,
        domain: "LEAVE",
        eventType: "LEAVE_RECORDED",
        title: "CL leave — 12 Nov",
        occurredAt: new Date("2026-11-12T00:00:00.000Z"),
        payload: {
          leaveType: "CL",
          startDate: "2026-11-12T00:00:00.000Z",
          endDate: "2026-11-14T00:00:00.000Z",
          duration: "FIRST_HALF",
          days: 3,
          excludedDays: ["2026-11-13T00:00:00.000Z"],
        },
      },
      HI,
    );
    expect(s.headline).toBe("सीएल लीव");
    expect(s.meta).toEqual(["12–14 नव॰", "फर्स्ट हाफ", "1 दिन नहीं गिना गया"]);
    expect(s.value).toBe("3 दिन");
    expect(s.pill).toEqual({ label: "अप्लाई नहीं", tone: "warning" });
  });

  it("show CR credit pills, usage and expiry in Hindi", () => {
    const credit = (over: object = {}): SummaryEvent => ({
      ...base,
      domain: "CR",
      eventType: "CR_CREDIT_ISSUED",
      title: "+1 CR earned",
      occurredAt: new Date("2026-08-02T00:00:00.000Z"),
      payload: { amount: 1, expiresAt: "2026-12-31T00:00:00.000Z", dayLabel: "Sunday", ...over },
    });
    const fresh = summarizeEvent(credit(), HI, { now: NOW });
    expect(fresh.headline).toBe("सीआर · रविवार");
    expect(fresh.value).toBe("+1 सीआर");
    expect(fresh.pill).toEqual({ label: "उपलब्ध", tone: "success" });
    expect(fresh.meta).toEqual(["31 दिस॰ 2026 को समाप्त होगा"]);

    const soon = summarizeEvent(credit({ expiresAt: "2026-11-20T00:00:00.000Z" }), HI, { now: NOW });
    expect(soon.pill).toEqual({ label: "12 दिन बचे", tone: "warning" });

    const partly = summarizeEvent(credit({ expiresAt: "2026-11-20T00:00:00.000Z" }), HI, {
      now: NOW,
      crUsage: { appliedAt: new Date("2026-09-15T00:00:00.000Z"), used: 0.5 },
    });
    expect(partly.pill).toEqual({ label: "0.5 बाकी · 12 दिन", tone: "warning" });
    expect(partly.meta[0]).toBe("15 सित॰ 2026 को 0.5 इस्तेमाल हुआ");

    const used = summarizeEvent(credit(), HI, {
      now: NOW,
      crUsage: { appliedAt: new Date("2026-09-15T00:00:00.000Z"), used: 1 },
    });
    expect(used.pill).toEqual({ label: "इस्तेमाल हुआ", tone: "muted" });
    expect(used.muted).toBe(true);

    const expired = summarizeEvent(credit({ expiresAt: "2026-11-08T00:00:00.000Z" }), HI, { now: NOW });
    expect(expired.pill).toEqual({ label: "समाप्त", tone: "critical" });
  });

  it("label the totals row in Hindi, with Latin digits", () => {
    const totals = totalEvents([
      { eventType: "NIGHT_DUTY_RECORDED", title: "", payload: { amount: 1000, nightMinutes: 95 } },
      { eventType: "LEAVE_RECORDED", title: "", payload: { days: 2.5 } },
      { eventType: "CR_CREDIT_ISSUED", title: "", payload: { amount: 1 } },
    ]);
    expect(timelineStats("all", totals, HI)).toEqual([
      { label: "एंट्री", value: "3" },
      { label: "क्लेम किया", value: "₹1,000", domain: undefined },
      { label: "लीव के दिन", value: "2.5", domain: "LEAVE" },
      { label: "सीआर मिला", value: "1", domain: "CR" },
    ]);
    expect(timelineStats("pending", totals, HI).map((s) => s.label)).toEqual([
      "बाकी एंट्री",
      "बिना भुगतान वाले क्लेम",
      "लीव के दिन",
    ]);
    expect(timelineStats("NIGHT_DUTY", totals, HI).map((s) => s.value)).toEqual(["3", "1 घं. 35 मि.", "₹1,000"]);
    expect(timelineStats("TRAVEL", totals, HI)[1].label).toBe("टीए क्लेम किया");
  });
});

describe("the stored dayLabel", () => {
  // `dayLabel` is English text kept with CR entries: "Sunday" (rest day is Sunday), "Rest day",
  // "Working day", or a holiday's own name. Only the first is a weekday.
  it("maps weekdays, rest day and working day, and leaves holiday names alone", () => {
    expect(crDayLabel("Sunday", EN)).toBe("Sunday");
    expect(crDayLabel("Sunday", HI)).toBe("रविवार");
    expect(crDayLabel("Rest day", EN)).toBe("Rest day");
    expect(crDayLabel("Rest day", HI)).toBe("रेस्ट डे");
    expect(crDayLabel("Working day", HI)).toBe("कार्य दिवस");
    expect(crDayLabel("Diwali", HI)).toBe("Diwali");
  });

  it("reads right on the timeline row, not only in the helper", () => {
    const row = (dayLabel: string) =>
      summarizeEvent(
        {
          ...base,
          domain: "CR",
          eventType: "CR_CREDIT_ISSUED",
          title: "+1 CR earned",
          occurredAt: new Date("2026-08-02T00:00:00.000Z"),
          payload: { amount: 1, expiresAt: "2026-12-31T00:00:00.000Z", dayLabel },
        },
        HI,
        { now: NOW },
      ).headline;
    expect(row("Sunday")).toBe("सीआर · रविवार");
    expect(row("Rest day")).toBe("सीआर · रेस्ट डे");
    // The three national holidays the app adds are translated (Phase 4a); a custom holiday keeps its name.
    expect(row("Republic Day")).toBe("सीआर · गणतंत्र दिवस");
    expect(row("Diwali")).toBe("सीआर · Diwali");
  });
});

describe("stored English titles (D6)", () => {
  const STALE = "ZZZ stale English title";
  const when = new Date("2026-11-12T00:00:00.000Z");
  const cases: { name: string; event: SummaryEvent }[] = [
    {
      name: "night duty",
      event: { ...base, domain: "NIGHT_DUTY", eventType: "NIGHT_DUTY_RECORDED", title: STALE, occurredAt: when, payload: { amount: 1 } },
    },
    {
      name: "travel with a route",
      event: { ...base, domain: "TRAVEL", eventType: "TRAVEL_RECORDED", title: STALE, occurredAt: when, payload: { from: "A", to: "B" } },
    },
    {
      name: "leave with a type",
      event: { ...base, domain: "LEAVE", eventType: "LEAVE_RECORDED", title: STALE, occurredAt: when, payload: { leaveType: "LAP", days: 1 } },
    },
    {
      name: "CR credit",
      event: { ...base, domain: "CR", eventType: "CR_CREDIT_ISSUED", title: STALE, occurredAt: when, payload: { amount: 1, dayLabel: "Sunday", expiresAt: "2027-01-01T00:00:00.000Z" } },
    },
    {
      name: "CR used for leave",
      event: { ...base, domain: "CR", eventType: "CR_CONSUMED", title: STALE, occurredAt: when, payload: { amount: 0.5 } },
    },
    {
      name: "status change",
      event: { ...base, domain: "META", eventType: "STATUS_CHANGED", title: STALE, occurredAt: when, payload: { to: "PAID" } },
    },
    {
      name: "bill submitted",
      event: { ...base, domain: "META", eventType: "BILL_SUBMITTED", title: STALE, occurredAt: when, payload: { to: "BILL_SUBMITTED" } },
    },
    {
      name: "reopened month",
      event: { ...base, domain: "META", eventType: "STATUS_CHANGED", title: STALE, occurredAt: when, payload: { to: "DRAFT", reason: "supplementary" } },
    },
    {
      name: "edited entry",
      event: { ...base, domain: "META", eventType: "EVENT_VOIDED", title: STALE, occurredAt: when, payload: { action: "edited" } },
    },
    {
      name: "monthly bill",
      event: { ...base, domain: "TRAVEL", eventType: "MONTHLY_CLAIM_SETTLEMENT", title: STALE, occurredAt: when, payload: { year: 2026, month: 11 } },
    },
    {
      name: "manual balance change",
      event: { ...base, domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", title: STALE, occurredAt: when, payload: { type: "manual" } },
    },
    {
      name: "opening balances",
      event: { ...base, domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", title: STALE, occurredAt: when, payload: { type: "onboarding" } },
    },
    {
      name: "CL accrual",
      event: { ...base, domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", title: STALE, occurredAt: when, payload: { type: "accrual", kind: "CL_YEAR", periodKey: "2026", amount: 8 } },
    },
    {
      name: "LAP accrual",
      event: { ...base, domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", title: STALE, occurredAt: when, payload: { type: "accrual", kind: "LAP_HALF", periodKey: "2026-H2", amount: 15 } },
    },
  ];

  for (const locale of LOCALES) {
    for (const { name, event } of cases) {
      it(`${locale}: ${name} never shows the stored title`, () => {
        const s = summarizeEvent(event, I18N[locale], { now: NOW });
        expect(s.headline).not.toContain("ZZZ");
        expect(s.headline.trim()).not.toBe("");
        expect(s.meta.join(" ")).not.toContain("ZZZ");
        if (locale === "hi") {
          // Hindi rows carry no English words (route letters and holiday names are the user's own).
          const text = [s.headline, ...s.meta, s.pill?.label ?? "", s.value ?? ""].join(" ");
          expect(text.replace(/\b[AB]\b/g, ""), `${name}: ${text}`).not.toMatch(LATIN);
        }
      });
    }
  }

  it("builds the system headlines in Hindi", () => {
    const head = (e: Partial<SummaryEvent> & Pick<SummaryEvent, "eventType" | "domain">) =>
      summarizeEvent({ ...base, title: STALE, occurredAt: when, payload: {}, ...e }, HI).headline;
    expect(head({ domain: "META", eventType: "STATUS_CHANGED", payload: { to: "PAID" } })).toBe("स्थिति → भुगतान हुआ");
    expect(
      head({ domain: "META", eventType: "STATUS_CHANGED", payload: { to: "DRAFT", reason: "supplementary" } }),
    ).toBe("स्थिति → अभी बिल नहीं बना (भुगतान के बाद नई एंट्री)");
    expect(head({ domain: "META", eventType: "EVENT_VOIDED", payload: { action: "deleted" } })).toBe("एंट्री डिलीट की गई");
    expect(head({ domain: "CR", eventType: "CR_CONSUMED", payload: { amount: 0.5 } })).toBe(
      "12 नव॰ 2026 की लीव में 0.5 सीआर इस्तेमाल हुआ",
    );
    expect(head({ domain: "NIGHT_DUTY", eventType: "MONTHLY_CLAIM_SETTLEMENT", payload: { year: 2026, month: 11 } })).toBe(
      "नाइट ड्यूटी — नवंबर 2026",
    );
    expect(head({ domain: "TRAVEL", eventType: "MONTHLY_CLAIM_SETTLEMENT", payload: { year: 2026, month: 11 } })).toBe(
      "ट्रैवल — नवंबर 2026",
    );
    expect(head({ domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", payload: { type: "manual" } })).toBe(
      "लीव बैलेंस अपडेट किया गया",
    );
    expect(
      head({ domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", payload: { type: "accrual", kind: "LHAP_HALF", periodKey: "2026-H1", amount: 10 } }),
    ).toBe("एलएचएपी क्रेडिट +10 (जनवरी–जून 2026)");
  });

  it("builds the same headlines in English", () => {
    const head = (e: Partial<SummaryEvent> & Pick<SummaryEvent, "eventType" | "domain">) =>
      summarizeEvent({ ...base, title: STALE, occurredAt: when, payload: {}, ...e }, EN).headline;
    expect(head({ domain: "META", eventType: "STATUS_CHANGED", payload: { to: "PAID" } })).toBe("Status → Paid");
    expect(head({ domain: "CR", eventType: "CR_CONSUMED", payload: { amount: 1 } })).toBe(
      "1 CR used for leave on 12 Nov 2026",
    );
    expect(
      head({ domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", payload: { type: "accrual", kind: "CL_YEAR", periodKey: "2026", amount: 8 } }),
    ).toBe("CL for 2026: 8 days");
    expect(
      head({ domain: "LEAVE", eventType: "LEAVE_LEDGER_ADJUSTMENT", payload: { type: "accrual", kind: "CL_YEAR", periodKey: "2026", amount: 1 } }),
    ).toBe("CL for 2026: 1 day");
  });

  it("falls back to the stored title only for entries with nothing else to go on", () => {
    // An unknown entry type, and system entries missing the facts that make their headline.
    const head = (e: Partial<SummaryEvent> & Pick<SummaryEvent, "eventType" | "domain">) =>
      summarizeEvent({ ...base, title: "Kept title", occurredAt: when, payload: {}, ...e }, HI).headline;
    expect(head({ domain: "META", eventType: "NOTE_AMENDED" })).toBe("Kept title");
    expect(head({ domain: "META", eventType: "STATUS_CHANGED" })).toBe("Kept title");
    expect(head({ domain: "META", eventType: "EVENT_VOIDED" })).toBe("Kept title");
  });
});

describe("older entries that only have an English title", () => {
  const legacyLeave = (title: string): SummaryEvent => ({
    ...base,
    domain: "LEAVE",
    eventType: "LEAVE_RECORDED",
    title,
    occurredAt: new Date("2026-11-12T00:00:00.000Z"),
    payload: { days: 2 },
  });

  it("find the leave type in the title, in both languages", () => {
    expect(summarizeEvent(legacyLeave("CL leave — 12 Nov 2026"), EN).headline).toBe("CL leave");
    expect(summarizeEvent(legacyLeave("CL leave — 12 Nov 2026"), HI).headline).toBe("सीएल लीव");
    // Regression: the old title builder wrote "Paternity leave leave — ...".
    expect(summarizeEvent(legacyLeave("Paternity leave leave — 12 Nov 2026"), HI).headline).toBe("पैटरनिटी लीव");
    expect(summarizeEvent(legacyLeave("CR leave — 12 Nov 2026"), HI).headline).toBe("सीआर लीव");
    expect(summarizeEvent(legacyLeave("Special CL leave — 12 Nov 2026"), HI).headline).toBe("स्पेशल सीएल लीव");
  });

  it("show the start date and days, and say plain 'Leave' for a title it cannot read", () => {
    const s = summarizeEvent(legacyLeave("Something odd"), HI);
    expect(s.headline).toBe("लीव");
    expect(s.meta).toEqual(["12 नव॰"]);
    expect(s.value).toBe("2 दिन");
    expect(summarizeEvent(legacyLeave("whatever"), EN).headline).toBe("Leave");
  });

  it("recognise titles only by their leading leave name", () => {
    expect(leaveTypeFromTitle("CL leave — 1 Dec")).toBe("CL");
    expect(leaveTypeFromTitle("Commuted leave leave — 1 Dec")).toBe("COMMUTED");
    expect(leaveTypeFromTitle("Child adoption leave leave — x")).toBe("CHILD_ADOPTION");
    expect(leaveTypeFromTitle("CR leave — 1 Dec")).toBe("CR");
    expect(leaveTypeFromTitle("Casual — 1 Dec")).toBeNull();
    expect(leaveTypeFromTitle("")).toBeNull();
    // Inherited property names are not leave types.
    expect(leaveTypeFromTitle("constructor — x")).toBeNull();
  });

  it("read a travel route from 'Travel — Kota', or say Travel when there is none", () => {
    const travel = (title: string): SummaryEvent => ({
      ...base,
      domain: "TRAVEL",
      eventType: "TRAVEL_RECORDED",
      title,
      occurredAt: new Date("2026-11-03T00:00:00.000Z"),
      payload: {},
    });
    expect(summarizeEvent(travel("Travel — Kota"), HI).headline).toBe("Kota");
    // Regression: the bare title "Travel" used to be shown verbatim, in English, in Hindi.
    expect(summarizeEvent(travel("Travel"), HI).headline).toBe("ट्रैवल");
    expect(summarizeEvent(travel("Travel"), EN).headline).toBe("Travel");
  });

  it("read the amount and expiry of a CR credit from its title, showing the date in the language", () => {
    const old: SummaryEvent = {
      ...base,
      domain: "CR",
      eventType: "CR_CREDIT_ISSUED",
      title: "+0.5 CR earned (expires 31 Dec 2026)",
      occurredAt: new Date("2026-08-02T00:00:00.000Z"),
      payload: {},
    };
    const hi = summarizeEvent(old, HI, { now: NOW });
    expect(hi.value).toBe("+0.5 सीआर");
    expect(hi.meta).toEqual(["31 दिस॰ 2026 को समाप्त होगा"]);
    expect(hi.headline).toBe("सीआर मिला");
    const en = summarizeEvent(old, EN, { now: NOW });
    expect(en.meta).toEqual(["Expires 31 Dec 2026"]);
  });

  it("show the older accrual amounts that only the title has", () => {
    const old = (title: string, kind: string): SummaryEvent => ({
      ...base,
      domain: "LEAVE",
      eventType: "LEAVE_LEDGER_ADJUSTMENT",
      title,
      occurredAt: new Date("2026-01-01T00:00:00.000Z"),
      payload: { type: "accrual", kind, periodKey: "2026" },
    });
    expect(summarizeEvent(old("CL for 2026: 8 days", "CL_YEAR"), HI).headline).toBe("2026 के लिए सीएल: 8 दिन");
    expect(summarizeEvent(old("LAP credit +15 (2026-H1)", "LAP_HALF"), EN).headline).toBe("LAP credit +15 (2026)");
  });

  it("tell what an older edit or delete record was from its title prefix", () => {
    const voided = (title: string): SummaryEvent => ({
      ...base,
      domain: "META",
      eventType: "EVENT_VOIDED",
      title,
      occurredAt: NOW,
      payload: { voidedEventId: "x" },
    });
    expect(summarizeEvent(voided("Edited: Night Duty"), HI).headline).toBe("एंट्री एडिट की गई");
    expect(summarizeEvent(voided("Deleted: CL leave — 12 Nov"), EN).headline).toBe("Deleted entry");
    expect(summarizeEvent(voided("Undone: Status → PAID"), EN).headline).toBe("Undid a status step");
    // Regression: the app's own reason for an edit ("Edited by user") showed under the row in English.
    const edited = { ...voided("Edited: Night Duty"), remarks: "Edited by user" };
    expect(summarizeEvent(edited, HI).note).toBeUndefined();
    expect(summarizeEvent({ ...voided("Deleted: x"), remarks: "Wrong date" }, HI).note).toBe("Wrong date");
    // A holiday whose name starts like an action must not be mistaken for one.
    expect(summarizeEvent(voided("Editedx: foo"), EN).headline).toBe("Editedx: foo");
  });
});

describe("formatEventCardDisplay in both languages", () => {
  const occurredAt = new Date("2026-07-17T00:00:00.000Z");
  const credit = {
    domain: "CR",
    eventType: "CR_CREDIT_ISSUED",
    title: "stale",
    occurredAt,
    payload: { amount: 1, expiresAt: "2026-10-17T00:00:00.000Z" },
  } as const;

  it("describes a CR credit in Hindi", () => {
    const withLeave = formatEventCardDisplay(credit, HI, { leaveAppliedAt: new Date("2026-08-20T00:00:00.000Z") });
    expect(withLeave.headline).toBe("+1 सीआर मिला");
    expect(withLeave.details).toEqual([
      "सीआर की तारीख 17 जुल॰ 2026",
      "समाप्ति: 17 अक्टू॰ 2026",
      "20 अग॰ 2026 को लीव अप्लाई की",
    ]);
    expect(formatEventCardDisplay(credit, HI).details?.[2]).toBe("लीव अप्लाई नहीं की");
    expect(formatEventCardDisplay({ ...credit, payload: { amount: 1 }, title: "stale" }, HI).details?.[1]).toBe(
      "समाप्ति —",
    );
  });

  it("builds a leave headline from the payload, with half days", () => {
    const leave = (payload: object) =>
      formatEventCardDisplay(
        { domain: "LEAVE", eventType: "LEAVE_RECORDED", title: "ZZZ", occurredAt, payload },
        EN,
      );
    expect(leave({ leaveType: "CL", startDate: "2026-07-17T00:00:00.000Z", endDate: "2026-07-19T00:00:00.000Z", days: 3 })).toEqual({
      headline: "CL leave — 17–19 Jul",
      subtitle: "3 days charged",
    });
    expect(leave({ leaveType: "LAP", duration: "SECOND_HALF", days: 0.5 }).headline).toBe(
      "LAP leave — 17 Jul (Second half)",
    );
    expect(leave({ usesCr: true, days: 1 })).toEqual({ headline: "CR leave — 17 Jul", subtitle: "1 day charged" });
    const hi = formatEventCardDisplay(
      { domain: "LEAVE", eventType: "LEAVE_RECORDED", title: "ZZZ", occurredAt, payload: { leaveType: "CL", days: 1 } },
      HI,
    );
    expect(hi).toEqual({ headline: "सीएल लीव — 17 जुल॰", subtitle: "1 दिन गिना गया" });
  });

  it("builds night duty and travel headlines without the stored title", () => {
    expect(formatEventCardDisplay({ domain: "NIGHT_DUTY", title: "Night Duty — 17 Jul 2026", occurredAt }, EN).headline).toBe(
      "17 Jul 2026",
    );
    expect(formatEventCardDisplay({ domain: "NIGHT_DUTY", title: "Night Duty", occurredAt }, HI).headline).toBe(
      "17 जुल॰ 2026",
    );
    expect(
      formatEventCardDisplay({ domain: "TRAVEL", title: "ZZZ", occurredAt, payload: { from: "A", to: "B" } }, HI).headline,
    ).toBe("17 जुल॰ A -> B");
  });

  it("describes the work that earned a CR", () => {
    const work = (payload?: object, title = "ZZZ") =>
      formatEventCardDisplay(
        { domain: "CR", eventType: "HOLIDAY_WORK_RECORDED", title, occurredAt, payload },
        HI,
      ).headline;
    expect(work({ dayLabel: "Sunday" })).toBe("रविवार — 17 जुल॰ 2026");
    expect(work({ dayLabel: "Rest day" })).toBe("रेस्ट डे — 17 जुल॰ 2026");
    // An older entry has the day only in its title.
    expect(work(undefined, "CR work (Sunday) — 17 Jul 2026")).toBe("रविवार — 17 जुल॰ 2026");
  });
});

describe("claim summaries in both languages", () => {
  const settlement = {
    id: "s1",
    title: "Night Duty — November 2026",
    domain: "NIGHT_DUTY",
    eventType: "MONTHLY_CLAIM_SETTLEMENT",
    payload: { year: 2026, month: 11 },
    recordedAt: new Date("2026-11-01T00:00:00.000Z"),
    occurredAt: new Date("2026-11-01T00:00:00.000Z"),
  };
  const ev = (id: string, eventType: string, at: string, payload: object) => ({
    id,
    eventType,
    payload,
    recordedAt: new Date(at),
    occurredAt: new Date(at),
  });
  const claims = [{ occurredAt: new Date("2026-11-05T00:00:00.000Z"), payload: { amount: 900 } }];
  const now = new Date("2026-11-20T06:00:00.000Z");

  const billed = buildSettlementView({
    settlement,
    steps: [ev("b", "BILL_SUBMITTED", "2026-11-08", { to: "BILL_SUBMITTED", billNumber: "B7" })],
    claims,
  });

  it("says how long a bill has waited", () => {
    expect(waitingNote(billed, EN, now)).toBe("Billed 12 days ago");
    expect(waitingNote(billed, HI, now)).toBe("12 दिन पहले बिल जमा किया");
    const passed = (at: string) =>
      buildSettlementView({
        settlement,
        steps: [ev("b", "BILL_SUBMITTED", "2026-11-08", {}), ev("c", "CLAIM_PASSED", at, { to: "PASSED" })],
        claims,
      });
    expect(waitingNote(passed("2026-11-20"), HI, now)).toBe("आज पास हुआ");
    expect(waitingNote(passed("2026-11-19"), HI, now)).toBe("कल पास हुआ");
    expect(waitingNote(passed("2026-11-19"), EN, now)).toBe("Passed yesterday");
    const oneDay = buildSettlementView({
      settlement,
      steps: [ev("b", "BILL_SUBMITTED", "2026-11-19", {})],
      claims,
    });
    // Yesterday, not "1 day ago".
    expect(waitingNote(oneDay, EN, now)).toBe("Billed yesterday");
    expect(waitingNote(buildSettlementView({ settlement, steps: [], claims }), HI, now)).toBeNull();
  });

  it("describes the stepper's steps", () => {
    const paid = buildSettlementView({
      settlement,
      steps: [
        ev("b", "BILL_SUBMITTED", "2026-11-10", { to: "BILL_SUBMITTED", billNumber: "B7" }),
        ev("p", "PAYMENT_RECEIVED", "2026-11-20", { to: "PAID", amount: 901.06, paymentReference: "UTR9" }),
      ],
      claims,
    });
    expect(stepDetails(paid, EN).PAID).toEqual({ date: "20 Nov 2026", note: "₹901.06 received · UTR9" });
    expect(stepDetails(paid, HI).BILL_SUBMITTED).toEqual({ date: "10 नव॰ 2026", note: "बिल B7" });
    expect(stepDetails(paid, HI).PAID).toEqual({ date: "20 नव॰ 2026", note: "₹901.06 मिले · UTR9" });
  });

  it("names a bill from what it is, not from the stored English title", () => {
    expect(settlementLabel(billed, EN)).toBe("Night Duty — November 2026");
    expect(settlementLabel(billed, HI)).toBe("नाइट ड्यूटी — नवंबर 2026");
    expect(settlementLabel({ domain: "TRAVEL", year: 2027, month: 1 }, HI)).toBe("ट्रैवल — जनवरी 2027");
    // The month comes from year and month alone: no server time zone can move it to the month before.
    const zone = process.env.TZ;
    try {
      process.env.TZ = "Pacific/Kiritimati";
      expect(settlementLabel({ domain: "TRAVEL", year: 2027, month: 1 }, EN)).toBe("Travel — January 2027");
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
});

describe("council regressions", () => {
  const when = new Date("2026-11-12T00:00:00.000Z");
  const row = (over: Partial<SummaryEvent>, locale: "en" | "hi" = "hi") =>
    summarizeEvent({ ...base, title: "T", occurredAt: when, payload: {}, domain: "META", eventType: "X", ...over }, I18N[locale]);
  const card = (input: Parameters<typeof formatEventCardDisplay>[0], locale: "en" | "hi" = "hi") =>
    formatEventCardDisplay(input, I18N[locale]);

  it("never throws on odd payload values", () => {
    expect(() => row({ eventType: "EVENT_VOIDED", payload: { action: 5 } })).not.toThrow();
    expect(() =>
      row({ domain: "LEAVE", eventType: "LEAVE_RECORDED", payload: { leaveType: "CL", startDate: "nope", endDate: "nope" } }),
    ).not.toThrow();
    expect(() =>
      card({ domain: "CR", eventType: "CR_CREDIT_ISSUED", title: "x", occurredAt: when, payload: { amount: 1, expiresAt: "nope" } }),
    ).not.toThrow();
  });

  it("shows an unparseable card expiry as a dash", () => {
    const c = card({ domain: "CR", eventType: "CR_CREDIT_ISSUED", title: "x", occurredAt: when, payload: { amount: 1, expiresAt: "nope" } });
    expect(c.details?.[1]).toBe("समाप्ति —");
  });

  it("treats a blank destination as missing and does not strip 'Travel' from a longer word", () => {
    const travel = (title: string, payload: object, locale: "en" | "hi" = "hi") =>
      row({ domain: "TRAVEL", eventType: "TRAVEL_RECORDED", title, payload }, locale).headline;
    expect(travel("Travel — Kota", { to: "  " })).toBe("Kota");
    // "Travelogue" used to lose its first six letters.
    expect(travel("Travelogue", {})).toBe("ट्रैवल");
    expect(travel("Travelogue", {}, "en")).toBe("Travel");
  });

  it("recovers a payment step's status from its type when the payload lacks it", () => {
    expect(row({ eventType: "PAYMENT_RECEIVED", title: "Status → PAID" }, "en").headline).toBe("Status → Paid");
    expect(row({ eventType: "PAYMENT_RECEIVED", title: "Status → PAID" }).headline).toBe("स्थिति → भुगतान हुआ");
  });

  it("reads the amount of an older CR-used entry from its title", () => {
    const e = row({ domain: "CR", eventType: "CR_CONSUMED", title: "0.5 CR used for leave on 1 Nov 2026" }, "en");
    expect(e.headline).toBe("0.5 CR used for leave on 12 Nov 2026");
  });

  it("shows the stored title for a system entry type it cannot build a headline for", () => {
    expect(row({ domain: "LEAVE", eventType: "STATUS_CHANGED", title: "Kept as is" }, "en").headline).toBe("Kept as is");
  });

  it("keeps a holiday's own name even when it equals a weekday's name", () => {
    expect(crDayLabel("Sunday", HI, "HOLIDAY")).toBe("Sunday");
    expect(crDayLabel("Sunday", HI, "REST_DAY")).toBe("रविवार");
    expect(crDayLabel("Sunday", HI)).toBe("रविवार");
  });

  it("detects a decimal CR credit by its title when the type is missing", () => {
    const c = card({ domain: "CR", title: "+0.5 CR earned (expires 31 Dec 2026)", occurredAt: when }, "en");
    expect(c.headline).toBe("+0.5 CR earned");
  });

  it("reads underscore leave titles and writes the half-year period in words", () => {
    expect(leaveTypeFromTitle("SPECIAL_CL leave — x")).toBe("SPECIAL_CL");
    const h1 = row({
      domain: "LEAVE",
      eventType: "LEAVE_LEDGER_ADJUSTMENT",
      payload: { type: "accrual", kind: "LHAP_HALF", periodKey: "2026-H2", amount: 10 },
    });
    expect(h1.headline).toContain("जुलाई–दिसंबर 2026");
  });

  it("writes whole messages for the changed buttons and rows", () => {
    expect(EN.t("claim.action.marked.BILL_SUBMITTED")).toBeTruthy();
    expect(HI.t("leave.notCounted", { count: 2 })).toBe("2 दिन नहीं गिने गए");
    expect(HI.t("leave.notCounted", { count: 1 })).toBe("1 दिन नहीं गिना गया");
  });

  it("builds the calendar and HRMS-list titles from messages in both languages", () => {
    for (const l of LOCALES) {
      const { t } = I18N[l];
      expect(t("leave.daysOf", { count: 2, type: "CL" })).toContain("2");
    }
  });
});

describe("financial year label", () => {
  it("is written in the language, with the two-digit end year", () => {
    expect(financialYearLabel(2026, EN.t)).toBe("FY 2026-27");
    expect(financialYearLabel(2026, HI.t)).toBe("वित्त वर्ष 2026-27");
    expect(financialYearLabel(2099, EN.t)).toBe("FY 2099-00");
  });
});

describe("catalog coverage of the lib's dynamic keys", () => {
  it("has a message in every language for each enum value the lib builds a key from", () => {
    const keys = [
      ...Object.values(LeaveType).flatMap((v) => [`leave.type.${v}`, `leave.typeShort.${v}`]),
      ...Object.values(ClaimStatus).flatMap((v) => [`claim.status.${v}`, `claim.pill.${v}`]),
      ...Object.values(LedgerAccount).map((v) => `ledger.account.${v}`),
      ...HRMS_STATUSES.flatMap((v) => [`hrms.status.${v}`, `hrms.pill.${v}`]),
      ...["CR", "LEAVE", "CR_LEAVE", "NIGHT_DUTY", "TRAVEL", "META"].map((v) => `domain.${v}`),
    ];
    for (const locale of LOCALES) {
      for (const key of keys) {
        expect(Object.hasOwn(CATALOGS[locale], key), `${locale}:${key}`).toBe(true);
      }
    }
    expect(isLocale("hi")).toBe(true);
  });
});
