// Phase 4b-4f: the pure helpers behind the add flows, records, claims, reports and account screens,
// run in both languages. Screens themselves are checked in the browser; these pin the text logic.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DayPicker } from "react-day-picker";
import { splitLinkText } from "@/lib/link-text";
import { SlotText, slotMarker } from "@/components/slot-text";
import { LinkedText } from "@/components/linked-text";
import { hindiCalendarLocale } from "@/components/localized-pickers";
import { awayText, crRowTitle, CR_STATUS_KEYS, leaveFieldsOf } from "@/lib/report-text";
import { billName, billRefOf } from "@/lib/feed-text";
import { holidayName } from "@/lib/holiday-names";
import { shortMonthName } from "@/lib/report-summary";
import { formatLocalDay, formatLocalDisplayDate, formatLocalShortDate } from "@/lib/date-values";
import { formatEventCardDisplay } from "@/lib/event-card-display";
import { CATALOGS, EN, HI, I18N, LOCALES } from "./i18n-helpers";

const DEVANAGARI = /[ऀ-ॿ]/;

describe("link text markup", () => {
  it("splits one marked link out of a whole message", () => {
    expect(splitLinkText("If it changed, [[update it in Settings]].")).toEqual([
      { text: "If it changed, ", link: false },
      { text: "update it in Settings", link: true },
      { text: ".", link: false },
    ]);
  });

  it("returns plain text when nothing is marked", () => {
    expect(splitLinkText("Nothing here")).toEqual([{ text: "Nothing here", link: false }]);
  });

  it("every message that marks a link marks exactly one, in both languages", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(CATALOGS[locale])) {
        const forms = typeof value === "string" ? [value] : Object.values(value);
        for (const form of forms) {
          const count = (form.match(/\[\[/g) ?? []).length;
          expect(count, `${locale}:${key}`).toBeLessThanOrEqual(1);
          expect((form.match(/\]\]/g) ?? []).length, `${locale}:${key}`).toBe(count);
        }
      }
    }
  });

  it("the Hindi message keeps its link in every language that has one in English", () => {
    for (const [key, value] of Object.entries(CATALOGS.en)) {
      const en = typeof value === "string" ? value : value.other;
      if (!en.includes("[[")) continue;
      const hi = (CATALOGS.hi as Record<string, string | { other: string }>)[key];
      expect(typeof hi === "string" ? hi : hi.other, key).toContain("[[");
    }
  });
});

describe("slot text", () => {
  it("lets the language place the element: Hindi reorders the same slots", () => {
    for (const { t } of Object.values(I18N)) {
      const message = t("claims.overview.yearReceived", {
        received: slotMarker("received"),
        claimed: slotMarker("claimed"),
      });
      const parts = message.split(slotMarker("received"));
      expect(parts.length).toBe(2);
      expect(message).toContain(slotMarker("claimed"));
    }
    // English: received first; Hindi: claimed first.
    const en = EN.t("claims.overview.yearReceived", { received: "R", claimed: "C" });
    const hi = HI.t("claims.overview.yearReceived", { received: "R", claimed: "C" });
    expect(en.indexOf("R")).toBeLessThan(en.indexOf("C"));
    expect(hi.indexOf("C")).toBeLessThan(hi.indexOf("R"));
  });
});

describe("statement text", () => {
  const date = new Date("2026-11-07T00:00:00.000Z");

  it("a same-day journey reads as its times in both languages", () => {
    const row = { date, departureTime: "09:00", returnTime: "18:00", returnDate: null };
    expect(awayText(row, EN)).toBe("09:00–18:00");
    expect(awayText(row, HI)).toBe("09:00–18:00");
  });

  it("a journey ending another day names both days in the language", () => {
    const row = { date, departureTime: "22:00", returnTime: "06:00", returnDate: "2026-11-08T00:00:00.000Z" };
    expect(awayText(row, EN)).toBe("7 Nov 22:00 – 8 Nov 06:00");
    const hi = awayText(row, HI);
    expect(hi).toMatch(DEVANAGARI);
    expect(hi).toContain("22:00");
  });

  it("no times, no text", () => {
    expect(awayText({ date, departureTime: null, returnTime: null, returnDate: null }, EN)).toBe("");
  });

  it("a Sunday credit pairs the weekday with the short date, in the language", () => {
    const row = { workDate: new Date("2026-11-01T00:00:00.000Z"), dayLabel: "Sunday", dayKind: "SUNDAY" };
    expect(crRowTitle(row, EN)).toBe("Sunday · 1 Nov");
    const hi = crRowTitle(row, HI);
    expect(hi).toMatch(DEVANAGARI);
    expect(hi).not.toMatch(/Sunday/);
  });

  it("a holiday keeps its own name (translated when it is a national one) with the weekday date", () => {
    const row = { workDate: new Date("2026-11-08T00:00:00.000Z"), dayLabel: "Republic Day", dayKind: "HOLIDAY" };
    expect(crRowTitle(row, EN)).toBe("Republic Day · Sun, 8 Nov");
    expect(crRowTitle(row, HI)).not.toContain("Republic Day");
    const custom = { workDate: row.workDate, dayLabel: "Depot day", dayKind: "HOLIDAY" };
    expect(crRowTitle(custom, HI)).toContain("Depot day");
  });

  it("a holiday called Saturday is still a holiday, not a weekday label", () => {
    const row = { workDate: new Date("2026-11-07T00:00:00.000Z"), dayLabel: "Saturday", dayKind: "HOLIDAY" };
    expect(crRowTitle(row, EN)).toBe("Saturday · Sat, 7 Nov");
  });

  it("every credit state has a Hindi and English label", () => {
    for (const key of Object.values(CR_STATUS_KEYS)) {
      expect(EN.t(key)).toBeTruthy();
      expect(HI.t(key)).toMatch(DEVANAGARI);
    }
  });

  it("names a short month alone for the previous-month comparison", () => {
    expect(shortMonthName({ year: 2026, month: 10 }, "en")).toBe("Oct");
    expect(shortMonthName({ year: 2026, month: 10 }, "hi")).toMatch(DEVANAGARI);
  });
});

describe("local picker dates", () => {
  const d = new Date(2026, 11, 7); // the user's own calendar day, no time zone
  it("show Latin digits in both languages (D3)", () => {
    expect(formatLocalDisplayDate(d, "en")).toBe("7 Dec 2026");
    const hi = formatLocalDisplayDate(d, "hi");
    expect(hi).toMatch(DEVANAGARI);
    expect(hi).toContain("2026");
    expect(formatLocalDay(d, "hi")).toBe("7");
    expect(formatLocalShortDate(d, "en")).toBe("7 Dec");
  });
});

describe("entry names never fall back to the English stored title", () => {
  it("a night-duty entry reads from its date in Hindi", () => {
    const display = formatEventCardDisplay(
      { domain: "NIGHT_DUTY", eventType: "NIGHT_DUTY_RECORDED", title: "Night duty — 7 Dec", occurredAt: new Date("2026-12-07T00:00:00.000Z") },
      HI,
    );
    expect(display.headline).not.toMatch(/Night duty/);
  });

  it("a monthly bill is named from its month in Hindi, with no stored title", () => {
    const display = formatEventCardDisplay(
      {
        domain: "NIGHT_DUTY",
        eventType: "MONTHLY_CLAIM_SETTLEMENT",
        title: "Night Duty — December 2026",
        occurredAt: new Date("2026-12-01T00:00:00.000Z"),
        payload: { year: 2026, month: 12 },
      },
      HI,
    );
    expect(display.headline).toMatch(DEVANAGARI);
    expect(display.headline).not.toMatch(/Night Duty|December/);
  });

  it("a holiday on the holidays screen is named in Hindi when national, as typed when custom", () => {
    expect(holidayName("Republic Day", HI.t)).not.toBe("Republic Day");
    expect(holidayName("Durga Puja Eve", HI.t)).toBe("Durga Puja Eve");
  });
});

describe("council fixes (4b-4f)", () => {
  it("the Hindi date picker's accessible labels use Latin digits (D3)", () => {
    const html = renderToStaticMarkup(
      createElement(DayPicker, {
        locale: hindiCalendarLocale,
        numerals: "latn",
        mode: "single",
        selected: new Date(2026, 11, 7),
        defaultMonth: new Date(2026, 11, 1),
      }),
    );
    const labels = [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(labels.length).toBeGreaterThan(30);
    for (const label of labels) expect(label, label).not.toMatch(/[०-९]/);
    expect(labels.some((l) => l.includes("7") && l.includes("चयनित"))).toBe(true);
  });

  it("a statement's leave row falls back to the legacy title for its type, never showing it", () => {
    expect(leaveFieldsOf({}, "Paternity leave leave — 7 Dec")).toEqual({ leaveType: "PATERNITY", usesCr: false });
    expect(leaveFieldsOf({}, "CR leave — 7 Dec")).toEqual({ leaveType: null, usesCr: true });
    expect(leaveFieldsOf({ leaveType: "CL" }, "Paternity leave leave — 7 Dec")).toEqual({ leaveType: "CL", usesCr: false });
    expect(leaveFieldsOf({ usesCr: true, leaveType: "CL" }, "x")).toEqual({ leaveType: "CL", usesCr: true });
    expect(leaveFieldsOf({ leaveType: 7 }, "something odd")).toEqual({ leaveType: null, usesCr: false });
  });

  it("a stored non-string dayLabel reads as no label instead of throwing", () => {
    const row = { workDate: new Date("2026-11-01T00:00:00.000Z"), dayLabel: 42 as unknown as string, dayKind: undefined };
    for (const i18n of [EN, HI]) expect(() => crRowTitle(row, i18n)).not.toThrow();
    expect(crRowTitle(row, EN)).toBe("Sun, 1 Nov");
  });

  it("a malformed journey end date reads as the same day", () => {
    const row = { date: new Date("2026-11-07T00:00:00.000Z"), departureTime: "09:00", returnTime: "18:00", returnDate: "bad" };
    for (const i18n of [EN, HI]) expect(awayText(row, i18n)).toBe("09:00–18:00");
  });

  it("a bill with an unusable month is named like on Home and never throws on the entry page", () => {
    const base = { id: "b1", title: "Night duty — bad", domain: "NIGHT_DUTY" as const, correlationId: "claim-settlement:NIGHT_DUTY:2026-09" };
    for (const i18n of [EN, HI]) {
      expect(() => billName(billRefOf({ ...base, payload: { year: 1e9, month: 9 } }), i18n)).not.toThrow();
      expect(billName(billRefOf({ ...base, payload: { year: 1e9, month: 9 } }), i18n)).toContain("2026");
      expect(billName(billRefOf({ ...base, payload: {}, correlationId: null }), i18n)).not.toContain("bad");
      // the generic entry card gives up quietly instead of throwing
      expect(() =>
        formatEventCardDisplay(
          { domain: "NIGHT_DUTY", eventType: "MONTHLY_CLAIM_SETTLEMENT", title: "Night duty — bad", occurredAt: new Date(), payload: { year: 1e9, month: 9 } },
          i18n,
        ),
      ).not.toThrow();
    }
  });

  it("only the exact preset spelling of a national holiday is translated", () => {
    expect(HI.t("holiday.preset.republicDay")).toMatch(DEVANAGARI);
    expect(holidayName("Republic Day", HI.t)).toBe(HI.t("holiday.preset.republicDay"));
    expect(holidayName("republic day", HI.t)).toBe("republic day");
    expect(holidayName("Republic Day ", HI.t)).toBe("Republic Day ");
  });

  it("slot text survives an unclosed marker and a slot named like an object property", () => {
    const render = (message: string) => renderToStaticMarkup(createElement(SlotText, { message, slots: { a: "A" } }));
    expect(render(`x ${slotMarker("a")} y`)).toBe("x A y");
    expect(render(`x ${slotMarker("__proto__")} y`)).toBe("x  y");
    expect(render(`x ${slotMarker("a")} y \u2063\u2063 z`)).not.toContain("\u2063");
  });

  it("Hindi text follows the glossary's no-nuqta rule (ड़ and ढ़ stay)", () => {
    const nuqta = /[जफगखक]\u093c|[\u0958\u0959\u095a\u095b\u095e\u095f]/u;
    for (const [key, value] of Object.entries(CATALOGS.hi)) {
      const text = typeof value === "string" ? value : `${value.one} ${value.other}`;
      expect(text, key).not.toMatch(nuqta);
    }
  });

  it("renders the claims line in each language's own order, with the slots as elements", () => {
    const render = (i18n: typeof EN) =>
      renderToStaticMarkup(
        createElement(SlotText, {
          message: i18n.t("claims.overview.yearReceived", {
            received: slotMarker("received"),
            claimed: slotMarker("claimed"),
          }),
          slots: { received: createElement("b", null, "R"), claimed: createElement("b", null, "C") },
        }),
      );
    const en = render(EN);
    const hi = render(HI);
    expect(en).toContain("<b>R</b>");
    expect(en.indexOf("<b>R</b>")).toBeLessThan(en.indexOf("<b>C</b>"));
    expect(hi.indexOf("<b>C</b>")).toBeLessThan(hi.indexOf("<b>R</b>"));
    // Side by side, and a slot the caller did not pass renders nothing.
    expect(renderToStaticMarkup(createElement(SlotText, { message: `${slotMarker("a")}${slotMarker("b")}`, slots: { a: "A", b: "B" } }))).toBe("AB");
    expect(renderToStaticMarkup(createElement(SlotText, { message: `x${slotMarker("zz")}y`, slots: {} }))).toBe("xy");
  });

  it("links the marked words only, and leaves an unmarked message as plain text", () => {
    const linked = renderToStaticMarkup(createElement(LinkedText, { message: "If it changed, [[update it]].", href: "/settings" }));
    expect(linked).toContain('<a class="text-primary underline" href="/settings">update it</a>');
    expect(renderToStaticMarkup(createElement(LinkedText, { message: "Nothing marked", href: "/settings" }))).toBe("Nothing marked");
  });
});
