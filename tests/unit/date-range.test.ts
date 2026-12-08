// The range picker (leave and night duty dates). react-day-picker 10 treats one tap as a complete single-day
// range and a second tap on that day as "clear", while the screen used to say "tap the same day twice":
// the second tap emptied the field and the save failed with "please enter the start date" (found in the
// Phase 6 end-to-end run, in English and Hindi alike).
import { addToRange } from "react-day-picker";
import { describe, expect, it } from "vitest";
import { nextRange } from "@/components/ui/date-range-picker";
import { EN, HI } from "./i18n-helpers";

const day = new Date(2026, 10, 28);

describe("choosing a range in two taps", () => {
  const d = (n: number) => new Date(2026, 10, n);

  it("starts with a one-day range and waits for the second tap", () => {
    const first = nextRange(null, d(10));
    expect(first.range).toEqual({ from: d(10), to: d(10) });
    expect(first.anchor).toEqual(d(10));
  });

  it("closes the range from the first tap, in either order", () => {
    expect(nextRange(d(10), d(12))).toEqual({ range: { from: d(10), to: d(12) }, anchor: null });
    expect(nextRange(d(12), d(10))).toEqual({ range: { from: d(10), to: d(12) }, anchor: null });
  });

  it("keeps a one-day range when the same day is tapped twice (the library would clear it)", () => {
    expect(addToRange(day, { from: day, to: day })).toBeUndefined();
    expect(nextRange(day, day)).toEqual({ range: { from: day, to: day }, anchor: null });
  });

  it("replaces dates the form opened with: 10 then 12 over 2-4 gives 10-12, not 2-12", () => {
    const opened = { from: d(2), to: d(4) };
    // The library would extend the opened range; this picker begins afresh because no anchor is set.
    expect(addToRange(d(10), opened)).toEqual({ from: d(2), to: d(10) });
    const first = nextRange(null, d(10));
    expect(nextRange(first.anchor, d(12)).range).toEqual({ from: d(10), to: d(12) });
  });

  it("is told how to pick one day or a range, without asking for a second tap", () => {
    for (const { t } of [EN, HI]) {
      const hint = t("leaveForm.rangeHint");
      expect(hint).not.toMatch(/twice|दो बार/);
    }
    expect(EN.t("leaveForm.rangeHint")).toContain("single day");
    expect(EN.t("leaveForm.rangeHint")).toContain("range");
  });
});
