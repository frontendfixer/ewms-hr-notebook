import { describe, expect, it } from "vitest";
import { ITEM_EVENT_TYPES, parsePeriod, periodStart } from "@/lib/admin-usage";

describe("parsePeriod", () => {
  it("accepts the known periods and defaults to the month", () => {
    expect(parsePeriod("month")).toBe("month");
    expect(parsePeriod("year")).toBe("year");
    expect(parsePeriod("all")).toBe("all");
    expect(parsePeriod(undefined)).toBe("month");
    expect(parsePeriod("Year")).toBe("month");
    expect(parsePeriod(["year", "all"])).toBe("year");
    expect(parsePeriod(7)).toBe("month");
  });
});

describe("periodStart", () => {
  const iso = (d: Date | null) => d?.toISOString() ?? null;

  it("starts the month at midnight on the 1st in India (18:30 UTC the evening before)", () => {
    expect(iso(periodStart("month", new Date("2026-11-30T06:00:00Z")))).toBe("2026-10-31T18:30:00.000Z");
    expect(iso(periodStart("year", new Date("2026-11-30T06:00:00Z")))).toBe("2025-12-31T18:30:00.000Z");
  });

  it("uses the Indian calendar month, not the UTC one, around midnight", () => {
    // 20:00 UTC on 30 Nov is already 1:30 on 1 Dec in India.
    expect(iso(periodStart("month", new Date("2026-11-30T20:00:00Z")))).toBe("2026-11-30T18:30:00.000Z");
    // 18:29 UTC on 30 Nov is still 30 Nov 23:59 in India.
    expect(iso(periodStart("month", new Date("2026-11-30T18:29:00Z")))).toBe("2026-10-31T18:30:00.000Z");
  });

  it("rolls the year over in India time too", () => {
    expect(iso(periodStart("year", new Date("2026-12-31T19:00:00Z")))).toBe("2026-12-31T18:30:00.000Z");
    expect(iso(periodStart("month", new Date("2027-01-15T00:00:00Z")))).toBe("2026-12-31T18:30:00.000Z");
  });

  it("has no start for all time", () => {
    expect(periodStart("all")).toBeNull();
  });
});

describe("ITEM_EVENT_TYPES", () => {
  it("counts only what people record by hand, not events derived from it", () => {
    expect([...ITEM_EVENT_TYPES].sort()).toEqual(
      ["HOLIDAY_WORK_RECORDED", "LEAVE_RECORDED", "NIGHT_DUTY_RECORDED", "TRAVEL_RECORDED"].sort(),
    );
    for (const derived of ["CR_CREDIT_ISSUED", "CR_CONSUMED", "LEAVE_LEDGER_ADJUSTMENT", "EVENT_VOIDED", "MONTHLY_CLAIM_SETTLEMENT"]) {
      expect(ITEM_EVENT_TYPES as readonly string[]).not.toContain(derived);
    }
  });
});
