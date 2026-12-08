// "This month", "this year" and "today" are India's calendar, not the UTC server's: between midnight and
// 05:30 IST the server still reads the day before. One helper (`indiaDate`...) feeds every cutoff, and
// these tests pin the moments where UTC and IST disagree.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  workEvent: { findMany: vi.fn() },
  userSetting: { findUnique: vi.fn(), findMany: vi.fn() },
  publicHoliday: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db, INTERACTIVE_TX_OPTIONS: {} }));
vi.mock("@/lib/services/monthly-claim-service", () => ({
  monthlyClaimService: { getSettlementSummary: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/lib/services/claim-status-service", () => ({ claimStatusService: { getStatus: vi.fn() } }));

import { CalendarView } from "@/components/calendar/calendar-view";
import { I18nProvider } from "@/i18n/client";
import { eventService } from "@/lib/services/event-service";
import { insightService } from "@/lib/services/insight-service";
import { currentReportMonth } from "@/lib/report-summary";
import { getPeriodRange } from "@/lib/timeline-filters";
import { indiaDate, indiaDayStart, indiaMonthStart, indiaYearStart } from "@/lib/utils";
import { CATALOGS } from "./i18n-helpers";

// 20:00Z on 30 Nov is 01:30 IST on 1 Dec: UTC says November, India says December.
const NEW_MONTH_IN_INDIA = new Date("2026-11-30T20:00:00.000Z");
// 20:00Z on 31 Dec is 01:30 IST on 1 Jan.
const NEW_YEAR_IN_INDIA = new Date("2026-12-31T20:00:00.000Z");
// 18:00Z on 30 Nov is 23:30 IST on 30 Nov: still November in both.
const LAST_EVENING = new Date("2026-11-30T18:00:00.000Z");

describe("India's calendar", () => {
  it("reads the date in India, not on the server", () => {
    expect(indiaDate(NEW_MONTH_IN_INDIA)).toEqual({ year: 2026, month: 12, day: 1 });
    expect(indiaDate(LAST_EVENING)).toEqual({ year: 2026, month: 11, day: 30 });
    expect(indiaDate(NEW_YEAR_IN_INDIA)).toEqual({ year: 2027, month: 1, day: 1 });
  });

  it("builds the cutoffs as server-local midnights, the way dates are stored", () => {
    expect(indiaDayStart(NEW_MONTH_IN_INDIA)).toEqual(new Date(2026, 11, 1));
    expect(indiaMonthStart(NEW_MONTH_IN_INDIA)).toEqual(new Date(2026, 11, 1));
    expect(indiaMonthStart(NEW_MONTH_IN_INDIA, 1)).toEqual(new Date(2027, 0, 1));
    expect(indiaYearStart(NEW_YEAR_IN_INDIA)).toEqual(new Date(2027, 0, 1));
    expect(indiaMonthStart(LAST_EVENING)).toEqual(new Date(2026, 10, 1));
  });

  it("gives the statement, the timeline and the insights the same month", () => {
    expect(currentReportMonth(NEW_MONTH_IN_INDIA)).toEqual({ year: 2026, month: 12 });
    expect(getPeriodRange("month", NEW_MONTH_IN_INDIA).from).toEqual(new Date(2026, 11, 1));
  });
});

describe("insights follow India's month and year", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.workEvent.findMany.mockResolvedValue([]);
  });

  const credit = (occurredAt: Date) => ({
    eventType: "CR_CREDIT_ISSUED",
    occurredAt,
    payload: {},
  });

  it("counts a 1 December entry as this month at 01:30 IST on 1 December", async () => {
    db.workEvent.findMany.mockResolvedValueOnce([
      credit(new Date(2026, 10, 29)),
      credit(new Date(2026, 11, 1)),
    ]);
    const data = await insightService.getInsights("u1", NEW_MONTH_IN_INDIA);
    expect(data.month).toEqual({ year: 2026, month: 12 });
    expect(data.thisMonth.cr).toBe(1);
    expect(data.yearToDate.crCredits).toBe(2);
    // The first query is the year's events; the later ones bound the month, in India's calendar.
    expect(db.workEvent.findMany.mock.calls[0][0].where.occurredAt).toEqual({
      gte: new Date(2026, 0, 1),
      lt: new Date(2027, 0, 1),
    });
    expect(db.workEvent.findMany.mock.calls[1][0].where.occurredAt).toEqual({
      gte: new Date(2026, 11, 1),
      lt: new Date(2027, 0, 1),
    });
  });

  it("averages night duty over the months elapsed in India, and rolls the year over at 01:30 IST on 1 January", async () => {
    db.workEvent.findMany.mockResolvedValueOnce([
      { eventType: "NIGHT_DUTY_RECORDED", occurredAt: new Date(2027, 0, 1), payload: {} },
    ]);
    const data = await insightService.getInsights("u1", NEW_YEAR_IN_INDIA);
    expect(data.month).toEqual({ year: 2027, month: 1 });
    expect(data.yearToDate.nightDuty).toBe(1);
    expect(data.avgNightDutyPerMonth).toBe(1);
    expect(db.workEvent.findMany.mock.calls[0][0].where.occurredAt.gte).toEqual(new Date(2027, 0, 1));
  });

  it("does not count leave booked for a later month in this month", async () => {
    db.workEvent.findMany.mockResolvedValueOnce([
      { eventType: "LEAVE_RECORDED", occurredAt: new Date(2026, 11, 10), payload: {} },
      { eventType: "LEAVE_RECORDED", occurredAt: new Date(2027, 0, 5), payload: {} },
    ]);
    const data = await insightService.getInsights("u1", new Date(2026, 10, 8));
    // Neither is in November; the one in January also leaves the year (and its query bound says so).
    expect(data.thisMonth.leave).toBe(0);
    expect(db.workEvent.findMany.mock.calls[0][0].where.occurredAt.lt).toEqual(new Date(2027, 0, 1));
  });
});

describe("recording CR work for today", () => {
  afterEach(() => vi.useRealTimers());

  // The client picker already lets the user pick today's date in India; the server must agree with it.
  it("accepts today's date in India at 01:30 IST, when the UTC server is still on yesterday", async () => {
    vi.useFakeTimers({ now: NEW_MONTH_IN_INDIA });
    db.userSetting.findUnique.mockResolvedValue(null);
    // It gets past the future-date check and fails later on the unmocked database, not with err.cr.future.
    const result = await eventService
      .recordHolidayWork("u1", { workDate: new Date(2026, 11, 1), restDayConfirmed: false, amount: 1 })
      .catch((error: unknown) => error);
    expect(result).not.toMatchObject({ key: "err.cr.future" });
  });

  it("still refuses tomorrow in India", async () => {
    vi.useFakeTimers({ now: NEW_MONTH_IN_INDIA });
    db.userSetting.findUnique.mockResolvedValue(null);
    await expect(
      eventService.recordHolidayWork("u1", { workDate: new Date(2026, 11, 2), restDayConfirmed: false, amount: 1 }),
    ).rejects.toMatchObject({ key: "err.cr.future" });
  });
});

describe("the calendar opens on the month the server chose", () => {
  const render = (initialMonth: { year: number; month: number }, locale: "en" | "hi") =>
    renderToStaticMarkup(
      <I18nProvider locale={locale} messages={CATALOGS[locale]}>
        <CalendarView eventsByDate={{}} initialMonth={initialMonth} />
      </I18nProvider>,
    );

  it("shows December at 01:30 IST on 1 December whatever the render clock says", () => {
    const { year, month } = indiaDate(NEW_MONTH_IN_INDIA);
    expect(render({ year, month }, "en")).toContain("December 2026");
    expect(render({ year, month }, "hi")).toContain("दिसंबर 2026");
  });
});

describe("editing an older leave or credit", () => {
  it("keeps CR and Paternity from the title instead of turning them into CL", async () => {
    const { leaveEditSelection } = await import("@/lib/report-text");
    expect(leaveEditSelection({}, "CR leave — 12 May")).toBe("USE_CR");
    expect(leaveEditSelection({}, "Paternity leave leave — 12 May")).toBe("PATERNITY");
    expect(leaveEditSelection({ leaveType: "LAP" }, "CL leave")).toBe("LAP");
    expect(leaveEditSelection({}, "Something else")).toBe("CL");
  });

  it("reads a half-day credit's amount from its title", async () => {
    const { crAmountOf } = await import("@/lib/event-card-display");
    expect(crAmountOf("+0.5 CR earned", undefined)).toBe(0.5);
    expect(crAmountOf("+0.5 CR earned", { amount: 1 })).toBe(1);
  });
});

describe("other 'today' defaults follow India", () => {
  afterEach(() => vi.useRealTimers());

  it("lists the CR credits valid on India's today, not the UTC server's", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NEW_MONTH_IN_INDIA);
    const groupBy = vi.fn().mockResolvedValue([]);
    const { ledgerService } = await import("@/lib/services/ledger-service");
    await ledgerService.getAvailableCrCredits("u1", { ledgerEntry: { groupBy } } as never);
    const where = groupBy.mock.calls[0][0].where;
    // A credit that ended on 30 Nov is over in India at 01:30 on 1 Dec.
    expect(where.OR[1].expiresAt.gt).toEqual(new Date(2026, 11, 1));
  });

  it("opens the CR form on India's yesterday", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NEW_MONTH_IN_INDIA);
    const { AddCrForm } = await import("@/components/flows/add-cr-form");
    const html = renderToStaticMarkup(
      <I18nProvider locale="en" messages={CATALOGS.en}>
        <AddCrForm holidays={{}} expiryDays={60} restWeekday={0} />
      </I18nProvider>,
    );
    expect(html).toContain('value="2026-11-30"');
  });
});
