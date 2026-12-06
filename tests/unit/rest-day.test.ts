import { describe, expect, it } from "vitest";
import { isRestWeekday, parseRestWeekday } from "@/lib/rest-day";

describe("parseRestWeekday", () => {
  it("defaults to Sunday for missing or invalid values", () => {
    expect(parseRestWeekday(undefined)).toBe(0);
    expect(parseRestWeekday(null)).toBe(0);
    expect(parseRestWeekday("")).toBe(0);
    expect(parseRestWeekday("7")).toBe(0);
    expect(parseRestWeekday("2.5")).toBe(0);
    expect(parseRestWeekday("abc")).toBe(0);
  });

  it("reads a stored weekday", () => {
    expect(parseRestWeekday("3")).toBe(3);
    expect(parseRestWeekday("6")).toBe(6);
  });
});

describe("isRestWeekday", () => {
  it("matches the configured weekday only", () => {
    const wed = new Date(2026, 10, 4);
    expect(isRestWeekday(wed, 3)).toBe(true);
    expect(isRestWeekday(wed, 0)).toBe(false);
  });
});
