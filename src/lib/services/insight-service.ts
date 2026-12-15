import { ClaimStatus, WorkEventType } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { indiaDate, indiaMonthStart, indiaYearStart, isSunday } from "@/lib/utils";
import { claimStatusService } from "@/lib/services/claim-status-service";
import { monthlyClaimService } from "@/lib/services/monthly-claim-service";

/**
 * Whether a CR entry was earned on a rest day: a weekly rest day, not a
 * holiday or an ordinary working day. Entries from before dayKind was stored
 * were all Sundays or holidays, so they fall back to the date.
 */
export function isRestDayWorked(kind: string | undefined, occurredAt: Date): boolean {
  return kind ? kind === "SUNDAY" || kind === "REST_DAY" : isSunday(occurredAt);
}

export type MonthStats = {
  cr: number;
  leave: number;
  nightDuty: number;
  travel: number;
  total: number;
  pendingAmount: number;
};

export type YearToDateStats = {
  nightDuty: number;
  travel: number;
  crCredits: number;
  leaveRecords: number;
};

export type InsightsData = {
  /** The current month by number, so a screen can name it in the user's language. */
  month: { year: number; month: number };
  thisMonth: MonthStats;
  /** CR earned on a weekly or rostered rest day (not a holiday) this year. */
  restDaysWorkedThisYear: number;
  mostVisited: string | null;
  mostVisitedCount: number;
  avgNightDutyPerMonth: number;
  yearToDate: YearToDateStats;
};

export const insightService = {
  /**
   * "This month" and "this year" are India's, whatever the server clock says: between midnight and
   * 05:30 IST on the 1st the UTC server still reads the previous month. The bounds are server-local
   * midnights, the way date-only values are stored.
   */
  async getInsights(userId: string, now: Date = new Date()): Promise<InsightsData> {
    const today = indiaDate(now);
    const yearStart = indiaYearStart(now);
    const monthStart = indiaMonthStart(now);
    const nextMonthStart = indiaMonthStart(now, 1);
    const nextYearStart = new Date(today.year + 1, 0, 1);

    const events = await prisma.workEvent.findMany({
      where: {
        userId,
        voidedAt: null,
        // Booked leave in a later month or year is not this month's or this year's.
        occurredAt: { gte: yearStart, lt: nextYearStart },
      },
    });

    let restDaysWorked = 0;
    const destinations: Record<string, number> = {};
    const thisMonth: MonthStats = {
      cr: 0,
      leave: 0,
      nightDuty: 0,
      travel: 0,
      total: 0,
      pendingAmount: 0,
    };
    const yearToDate: YearToDateStats = {
      nightDuty: 0,
      travel: 0,
      crCredits: 0,
      leaveRecords: 0,
    };

    for (const e of events) {
      const inMonth = e.occurredAt >= monthStart && e.occurredAt < nextMonthStart;

      if (e.eventType === WorkEventType.HOLIDAY_WORK_RECORDED) {
        const kind = (e.payload as { dayKind?: string } | null)?.dayKind;
        if (isRestDayWorked(kind, e.occurredAt)) restDaysWorked++;
      }

      if (e.eventType === WorkEventType.CR_CREDIT_ISSUED) {
        yearToDate.crCredits++;
        if (inMonth) thisMonth.cr++;
      }

      if (e.eventType === WorkEventType.LEAVE_RECORDED) {
        yearToDate.leaveRecords++;
        if (inMonth) thisMonth.leave++;
      }

      if (e.eventType === WorkEventType.NIGHT_DUTY_RECORDED) {
        yearToDate.nightDuty++;
        if (inMonth) thisMonth.nightDuty++;
      }

      if (e.eventType === WorkEventType.TRAVEL_RECORDED) {
        yearToDate.travel++;
        const p = e.payload as { to?: string };
        if (p.to) destinations[p.to] = (destinations[p.to] ?? 0) + 1;
        if (inMonth) thisMonth.travel++;
      }
    }

    const monthSettlements = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: WorkEventType.MONTHLY_CLAIM_SETTLEMENT,
        voidedAt: null,
        occurredAt: { gte: monthStart, lt: nextMonthStart },
      },
    });
    for (const settlement of monthSettlements) {
      const summary = await monthlyClaimService.getSettlementSummary(settlement.id);
      thisMonth.pendingAmount += summary.outstanding;
    }

    const orphanClaims = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: {
          in: [WorkEventType.NIGHT_DUTY_RECORDED, WorkEventType.TRAVEL_RECORDED],
        },
        parentEventId: null,
        voidedAt: null,
        occurredAt: { gte: monthStart, lt: nextMonthStart },
      },
    });
    for (const claim of orphanClaims) {
      const status = await claimStatusService.getStatus(claim.id);
      const payload = claim.payload as { amount?: number };
      if (status !== ClaimStatus.PAID && status !== ClaimStatus.VOIDED) {
        thisMonth.pendingAmount += payload.amount ?? 0;
      }
    }

    thisMonth.pendingAmount = Math.round(thisMonth.pendingAmount * 100) / 100;
    thisMonth.total =
      thisMonth.cr + thisMonth.leave + thisMonth.nightDuty + thisMonth.travel;

    const topDestination = Object.entries(destinations).sort(
      (a, b) => b[1] - a[1],
    )[0];

    const monthsElapsed = Math.max(1, today.month);
    const avgNightDutyPerMonth =
      Math.round((yearToDate.nightDuty / monthsElapsed) * 10) / 10;

    return {
      month: { year: today.year, month: today.month },
      thisMonth,
      restDaysWorkedThisYear: restDaysWorked,
      mostVisited: topDestination?.[0] ?? null,
      mostVisitedCount: topDestination?.[1] ?? 0,
      avgNightDutyPerMonth,
      yearToDate,
    };
  },
};
