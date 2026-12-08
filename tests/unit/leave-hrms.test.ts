import { describe, expect, it } from "vitest";
import {
  buildHrmsState,
  carryHrmsOver,
  hrmsStatusOf,
  nextHrmsStep,
  previousHrmsStatus,
  summarizeHrms,
  withHrmsStatus,
} from "@/lib/leave-hrms";
import { summarizeEvent } from "@/lib/event-summary";
import { I18N, LOCALES } from "./i18n-helpers";

const NOW = new Date("2026-12-06T10:00:00.000Z");

describe("hrmsStatusOf", () => {
  it("reads a leave with no HRMS marker as not applied", () => {
    expect(hrmsStatusOf({ leaveType: "CL", days: 1 })).toBe("NOT_APPLIED");
    expect(hrmsStatusOf(null)).toBe("NOT_APPLIED");
    expect(hrmsStatusOf({ hrms: { status: "nonsense" } })).toBe("NOT_APPLIED");
  });

  it("reads applied and passed", () => {
    expect(hrmsStatusOf({ hrms: { status: "APPLIED" } })).toBe("APPLIED");
    expect(hrmsStatusOf({ hrms: { status: "PASSED" } })).toBe("PASSED");
  });
});

describe("steps", () => {
  it("offers the next step and the undo", () => {
    const { t } = I18N.en;
    expect(nextHrmsStep("NOT_APPLIED", t)).toEqual({ to: "APPLIED", label: "Mark applied" });
    expect(nextHrmsStep("APPLIED", t)).toEqual({ to: "PASSED", label: "Mark passed" });
    expect(nextHrmsStep("PASSED", t)).toBeNull();
    expect(previousHrmsStatus("NOT_APPLIED")).toBeNull();
    expect(previousHrmsStatus("APPLIED")).toBe("NOT_APPLIED");
    expect(previousHrmsStatus("PASSED")).toBe("APPLIED");
  });
});

describe("withHrmsStatus", () => {
  const leave = { leaveType: "CL", days: 2, usesCr: false };

  it("adds the marker without touching the rest of the payload", () => {
    const applied = withHrmsStatus(leave, "APPLIED", NOW);
    expect(applied).toMatchObject(leave);
    expect(hrmsStatusOf(applied)).toBe("APPLIED");
    expect((applied.hrms as { appliedAt: string }).appliedAt).toBe(NOW.toISOString());
  });

  it("keeps when it was applied once it is passed", () => {
    const applied = withHrmsStatus(leave, "APPLIED", new Date("2026-12-01T00:00:00Z"));
    const passed = withHrmsStatus(applied, "PASSED", NOW);
    expect(passed.hrms).toEqual({
      status: "PASSED",
      appliedAt: "2026-12-01T00:00:00.000Z",
      passedAt: NOW.toISOString(),
    });
  });

  it("drops the passed date when stepping back to applied", () => {
    const passed = withHrmsStatus(withHrmsStatus(leave, "APPLIED", NOW), "PASSED", NOW);
    const back = withHrmsStatus(passed, "APPLIED", NOW);
    expect(back.hrms).toEqual({ status: "APPLIED", appliedAt: NOW.toISOString() });
  });

  it("removes the marker when stepping back to not applied", () => {
    const back = withHrmsStatus(withHrmsStatus(leave, "APPLIED", NOW), "NOT_APPLIED", NOW);
    expect(back).toEqual(leave);
    expect("hrms" in back).toBe(false);
  });

  it("builds nothing for not applied", () => {
    expect(buildHrmsState("NOT_APPLIED", {}, NOW)).toBeNull();
  });
});

describe("carryHrmsOver", () => {
  const before = {
    leaveType: "CL",
    startDate: "2026-12-10T00:00:00.000Z",
    endDate: "2026-12-11T00:00:00.000Z",
    duration: "FULL",
    usesCr: false,
    hrms: { status: "APPLIED", appliedAt: "2026-12-05T00:00:00.000Z" },
  };
  const same = {
    leaveType: "CL",
    startDate: "2026-12-10T00:00:00.000Z",
    endDate: "2026-12-11T00:00:00.000Z",
    duration: "FULL",
    usesCr: false,
  };

  it("keeps the status when the leave itself is unchanged", () => {
    expect(carryHrmsOver(before, same)).toEqual(before.hrms);
  });

  it("starts over when the dates, type or half-day change", () => {
    expect(carryHrmsOver(before, { ...same, endDate: "2026-12-12T00:00:00.000Z" })).toBeNull();
    expect(carryHrmsOver(before, { ...same, leaveType: "LAP" })).toBeNull();
    expect(carryHrmsOver(before, { ...same, duration: "FIRST_HALF" })).toBeNull();
  });

  it("has nothing to carry for a leave never applied", () => {
    expect(carryHrmsOver({ ...before, hrms: undefined }, same)).toBeNull();
  });
});

describe("summarizeHrms", () => {
  const today = new Date("2026-12-06T00:00:00.000Z");
  const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

  it("counts what still needs a step, and flags leave already begun", () => {
    expect(
      summarizeHrms(
        [
          { status: "NOT_APPLIED", start: day("2026-12-01") },
          { status: "NOT_APPLIED", start: day("2026-12-06") },
          { status: "NOT_APPLIED", start: day("2026-12-20") },
          { status: "APPLIED", start: day("2026-12-02") },
          { status: "PASSED", start: day("2026-11-02") },
        ],
        today,
      ),
    ).toEqual({ notApplied: 3, applied: 1, overdue: 2 });
  });
});

describe.each(LOCALES)("leave rows on the timeline (%s)", (locale) => {
  const event = (payload: object) =>
    summarizeEvent(
      {
        domain: "LEAVE",
        eventType: "LEAVE_RECORDED",
        title: "CL leave — 12 Nov",
        occurredAt: new Date("2026-11-12T00:00:00.000Z"),
        payload: { leaveType: "CL", startDate: "2026-11-12T00:00:00.000Z", days: 1, ...payload },
      },
      I18N[locale],
    );
  const labels = {
    en: ["Not applied", "Applied", "Passed"],
    hi: ["अप्लाई नहीं", "अप्लाई किया", "पास"],
  }[locale];

  it("shows the HRMS status as the pill", () => {
    expect(event({}).pill).toEqual({ label: labels[0], tone: "warning" });
    expect(event({ hrms: { status: "APPLIED" } }).pill).toEqual({ label: labels[1], tone: "info" });
    expect(event({ hrms: { status: "PASSED" } }).pill).toEqual({ label: labels[2], tone: "success" });
  });
});
