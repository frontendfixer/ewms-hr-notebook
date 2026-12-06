import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

import { isRestDayWorked } from "@/lib/services/insight-service";

describe("isRestDayWorked", () => {
  const tuesday = new Date(2026, 10, 3);
  const sunday = new Date(2026, 10, 1);

  it("counts weekly and rostered rest days", () => {
    expect(isRestDayWorked("SUNDAY", tuesday)).toBe(true);
    expect(isRestDayWorked("REST_DAY", tuesday)).toBe(true);
  });

  it("does not count holidays or ordinary working days", () => {
    expect(isRestDayWorked("HOLIDAY", sunday)).toBe(false);
    expect(isRestDayWorked("WORKING_DAY", sunday)).toBe(false);
  });

  it("falls back to the date for entries without a day kind", () => {
    expect(isRestDayWorked(undefined, sunday)).toBe(true);
    expect(isRestDayWorked(undefined, tuesday)).toBe(false);
  });
});
