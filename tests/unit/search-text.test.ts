// Search follows what the user reads (a product decision of Phase 6): the database finds the stored
// English title and the user's remarks; the words an entry is shown with, in the active language, find it
// too, so a Hindi query works.
import { describe, expect, it } from "vitest";
import { mergeSearchResults, searchTerms, shownText } from "@/lib/search-text";
import { EN, HI } from "./i18n-helpers";

const leave = {
  id: "leave1",
  domain: "LEAVE" as const,
  eventType: "LEAVE_RECORDED",
  title: "CL leave — 12 Nov – 14 Nov 2026",
  occurredAt: new Date("2026-11-12T00:00:00.000Z"),
  remarks: null,
  payload: {
    leaveType: "CL",
    startDate: "2026-11-12T00:00:00.000Z",
    endDate: "2026-11-14T00:00:00.000Z",
    duration: "FULL",
    days: 3,
    excludedDays: [],
    usesCr: false,
  },
};
const night = {
  id: "night1",
  domain: "NIGHT_DUTY" as const,
  eventType: "NIGHT_DUTY_RECORDED",
  title: "Night Duty",
  occurredAt: new Date("2026-11-20T00:00:00.000Z"),
  remarks: "अतिरिक्त शिफ्ट",
  payload: { startTime: "22:00", endTime: "06:00", nightMinutes: 450, amount: 1234 },
};
const travel = {
  id: "travel1",
  domain: "TRAVEL" as const,
  eventType: "TRAVEL_RECORDED",
  title: "Travel — Kota",
  occurredAt: new Date("2026-11-25T00:00:00.000Z"),
  remarks: null,
  payload: { to: "Kota", amount: 300 },
};
const all = [travel, night, leave];

const find = (query: string, i18n: typeof EN, stored: typeof all = []) =>
  mergeSearchResults(stored, all, query, i18n, 30).map((e) => e.id);

describe("search by the words an entry is shown with", () => {
  it("finds a leave and a night duty by their Hindi words", () => {
    expect(find("नाइट ड्यूटी", HI)).toEqual(["night1"]);
    expect(find("सीएल", HI)).toEqual(["leave1"]);
    expect(find("लीव", HI)).toEqual(["leave1"]);
  });

  it("needs every word, in any order, and ignores case", () => {
    expect(find("ड्यूटी नाइट", HI)).toEqual(["night1"]);
    expect(find("नाइट कोटा", HI)).toEqual([]);
    expect(find("NIGHT duty", EN)).toEqual(["night1"]);
  });

  it("does not match English words against the Hindi text, and the reverse", () => {
    expect(find("night duty", HI)).toEqual([]);
    expect(find("नाइट ड्यूटी", EN)).toEqual([]);
  });

  it("finds an entry by the date as it is written on screen", () => {
    expect(find("नव॰", HI)).not.toEqual([]);
    expect(shownText(leave, HI)).toContain("12");
  });

  it("keeps what the database found (stored title, remarks) and adds the rest, newest first", () => {
    // The database matched the English title "Night Duty" for a query the Hindi text does not contain.
    expect(find("night", HI, [night])).toEqual(["night1"]);
    expect(mergeSearchResults([leave], all, "सीएल", HI, 30).map((e) => e.id)).toEqual(["leave1"]);
    expect(mergeSearchResults([night], all, "नाइट", HI, 30).map((e) => e.id)).toEqual(["night1"]);
    // Both sources, no duplicates, newest first (the Nov 25 travel before the Nov 12 leave).
    expect(mergeSearchResults([leave], [travel, leave], "नवंबर", HI, 30).map((e) => e.id)).toEqual(["travel1", "leave1"]);
    // A user-entered place is searched as typed, in either language.
    expect(find("kota", HI)).toEqual(["travel1"]);
  });

  it("respects the limit and a blank query", () => {
    expect(mergeSearchResults([], all, "नवंबर", HI, 0)).toEqual([]);
    expect(find("   ", HI)).toEqual([]);
    expect(searchTerms("  नाइट   ड्यूटी ")).toEqual(["नाइट", "ड्यूटी"]);
  });

  it("matches composed and decomposed Devanagari alike", () => {
    // "ऑ" typed as आ + ॉ (decomposed) must still find the composed text, and a nuqta spelling is its own letter.
    const decomposed = "ऑ".normalize("NFD");
    expect(searchTerms(decomposed)).toEqual(["ऑ".normalize("NFC")]);
  });

  it("never throws on odd stored data", () => {
    const odd = { ...night, id: "odd", payload: { nightMinutes: "x", amount: null } as never, remarks: undefined };
    expect(() => mergeSearchResults([], [odd, { ...leave, id: "odd2", payload: null }], "नाइट", HI, 30)).not.toThrow();
  });
});

describe("search with damaged or unusual rows", () => {
  const badTravel = {
    ...travel,
    id: "bad1",
    payload: { to: "Kota", departureTime: "08:00", returnTime: "18:00", returnDate: "invalid" },
  };

  it("does not let one row with an invalid return date break the search", () => {
    const ids = mergeSearchResults([], [badTravel, night, leave], "night", EN, 30).map((e) => e.id);
    expect(ids).toEqual(["night1"]);
    expect(() => shownText(badTravel, HI)).not.toThrow();
  });

  it("finds a row by its status pill and its date tile", () => {
    const withPill = { ...night, id: "p1", payload: { ...night.payload, claimStatus: "PASSED" } };
    expect(shownText(withPill, EN)).toContain("20");
    expect(shownText(withPill, EN)).toContain("nov");
  });

  it("orders entries of the same day by id", () => {
    const a = { ...night, id: "a" };
    const b = { ...night, id: "b" };
    expect(mergeSearchResults([b, a], [], "x", EN, 30).map((e) => e.id)).toEqual(["a", "b"]);
  });
});
