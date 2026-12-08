import { ClaimStatus, type EventDomain, WorkEventType } from "@/generated/prisma/client";
import type { EventKind } from "@/lib/design-tokens";
import { eventKind } from "@/lib/domain-styles";
import { prisma } from "@/lib/db";
import { ledgerService } from "@/lib/services/ledger-service";
import { monthlyClaimService } from "@/lib/services/monthly-claim-service";
import { APP_TIME_ZONE } from "@/lib/utils";
import { leaveAccrualService } from "@/lib/services/leave-accrual-service";
import { getPaySettings } from "@/lib/pay-settings";
import type { SummaryEvent } from "@/lib/event-summary";
import { billRefOf, daysUntil, type ReminderItem } from "@/lib/feed-text";
import { indiaMonthStart } from "@/lib/utils";
import { hrmsStatusOf, summarizeHrms } from "@/lib/leave-hrms";
import { eventService } from "@/lib/services/event-service";

export type FeedItem =
  | ReminderItem
  | {
      type: "UPCOMING";
      /** The holiday's own name, as the user entered it. */
      name: string;
      date: Date;
    }
  | {
      type: "ACTIVITY";
      id: string;
      domain: EventDomain;
      kind: EventKind;
      occurredAt: Date;
      /** The entry itself: the home screen words it in the user's language (D6), never from its stored title. */
      event: SummaryEvent;
    };

/**
 * What the user should look at, as facts. Wording lives in `src/lib/feed-text.ts`, so the same feed
 * reads in either language and nothing stored in English reaches the screen.
 */
export const feedService = {
  /** `now` is the request's one clock: the page uses the same instant for its date and holiday text. */
  async getFeed(userId: string, now: Date = new Date()): Promise<FeedItem[]> {
    const items: FeedItem[] = [];

    const pay = await getPaySettings(userId);
    if (!pay.configured || pay.payLevel == null) {
      items.push({ type: "REMINDER", priority: "high", kind: "PAY_SETUP" });
    }

    const crCredits = await ledgerService.getAvailableCrCredits(userId);
    for (const cr of crCredits) {
      if (!cr.expiresAt) continue;
      // Calendar days in India, the way the timeline's CR pill counts them.
      const daysLeft = daysUntil(cr.expiresAt, now);
      if (daysLeft <= 14 && daysLeft > 0) {
        items.push({
          type: "REMINDER",
          priority: daysLeft <= 7 ? "high" : "normal",
          kind: "CR_EXPIRING",
          creditEventId: cr.creditEventId,
          earnedAt: cr.earnedAt ?? null,
          daysLeft,
        });
      }
    }

    // Leave is recorded here but only counts once applied and passed in HRMS.
    // Dates are stored as UTC midnights; compare with today's date in India.
    const todayInIndia = new Intl.DateTimeFormat("en-CA", {
      timeZone: APP_TIME_ZONE,
    }).format(now);
    const todayStart = new Date(`${todayInIndia}T00:00:00.000Z`);
    const awaitingHrms = (await eventService.getLeavesAwaitingHrms(userId)).map((l) => ({
      ...l,
      status: hrmsStatusOf(l.payload),
      start: l.occurredAt,
    }));
    const hrms = summarizeHrms(awaitingHrms, todayStart);
    if (hrms.notApplied > 0) {
      const [first] = awaitingHrms.filter((l) => l.status === "NOT_APPLIED");
      items.push({
        type: "REMINDER",
        // Leave that has already started and still isn't in HRMS is the urgent kind.
        priority: hrms.overdue > 0 ? "high" : "normal",
        kind: "HRMS_NOT_APPLIED",
        count: hrms.notApplied,
        first: { title: first.title, occurredAt: first.occurredAt, payload: first.payload },
      });
    }
    if (hrms.applied > 0) {
      items.push({ type: "REMINDER", priority: "normal", kind: "HRMS_APPLIED", count: hrms.applied });
    }

    const pendingSettlements = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: WorkEventType.MONTHLY_CLAIM_SETTLEMENT,
        voidedAt: null,
      },
      take: 10,
      orderBy: { occurredAt: "desc" },
    });

    // A bill is "unbilled" once its month is over, by the calendar in India.
    const currentMonthStart = indiaMonthStart(now);
    for (const settlement of pendingSettlements) {
      const summary = await monthlyClaimService.getSettlementSummary(settlement.id);
      if (summary.total <= 0) continue;
      const bill = billRefOf(settlement);
      if (
        summary.status === ClaimStatus.BILL_SUBMITTED ||
        summary.status === ClaimStatus.PASSED
      ) {
        items.push({
          type: "REMINDER",
          priority: "normal",
          kind: "CLAIM_AWAITING_PAYMENT",
          bill,
          outstanding: summary.outstanding,
        });
      } else if (
        summary.status === ClaimStatus.DRAFT &&
        summary.outstanding > 0 &&
        settlement.occurredAt < currentMonthStart
      ) {
        items.push({
          type: "REMINDER",
          priority: "normal",
          kind: "CLAIM_UNBILLED",
          bill,
          outstanding: summary.outstanding,
          partlyPaid: summary.paid > 0,
        });
      } else if (summary.shortPaid > 0) {
        items.push({
          type: "REMINDER",
          priority: "normal",
          kind: "CLAIM_SHORT_PAID",
          bill,
          shortPaid: summary.shortPaid,
        });
      }
    }

    // Holidays are date-only (UTC midnight). Compare with today's date in India,
    // not `now`, so a holiday falling today still shows.
    const nextHoliday = await prisma.publicHoliday.findFirst({
      where: { userId, date: { gte: new Date(`${todayInIndia}T00:00:00.000Z`) } },
      orderBy: { date: "asc" },
    });
    if (nextHoliday) {
      items.push({ type: "UPCOMING", name: nextHoliday.name, date: nextHoliday.date });
    }

    const recent = await prisma.workEvent.findMany({
      where: {
        userId,
        voidedAt: null,
        eventType: {
          in: [
            WorkEventType.LEAVE_RECORDED,
            WorkEventType.TRAVEL_RECORDED,
            WorkEventType.NIGHT_DUTY_RECORDED,
            WorkEventType.CR_CREDIT_ISSUED,
          ],
        },
      },
      orderBy: { occurredAt: "desc" },
      take: 5,
    });

    for (const e of recent) {
      items.push({
        type: "ACTIVITY",
        id: e.id,
        domain: e.domain,
        kind: eventKind(e),
        occurredAt: e.occurredAt,
        event: {
          domain: e.domain,
          eventType: e.eventType,
          title: e.title,
          occurredAt: e.occurredAt,
          remarks: e.remarks,
          payload: e.payload,
        },
      });
    }

    return items;
  },

  /** Leave and CR balances only; the home page's full summary also totals money owed. */
  async getLeaveBalances(userId: string) {
    await leaveAccrualService.ensureAccruals(userId);
    const [balances, crBalance] = await Promise.all([
      ledgerService.getBalances(userId),
      ledgerService.getCrBalance(userId),
    ]);
    return {
      crBalance,
      clBalance: balances.LEAVE_CL ?? 0,
      lapBalance: balances.LEAVE_LAP ?? 0,
      lhapBalance: balances.LEAVE_LHAP ?? 0,
    };
  },

  async getBalancesSummary(userId: string) {
    await leaveAccrualService.ensureAccruals(userId);
    const balances = await ledgerService.getBalances(userId);
    const crBalance = await ledgerService.getCrBalance(userId);
    const pendingMoney = await ledgerService.getPendingMoney(userId);
    const leaveBalance =
      (balances.LEAVE_CL ?? 0) +
      (balances.LEAVE_LAP ?? 0) +
      (balances.LEAVE_LHAP ?? 0);

    return {
      crBalance,
      leaveBalance,
      pendingMoney,
      clBalance: balances.LEAVE_CL ?? 0,
      lapBalance: balances.LEAVE_LAP ?? 0,
      lhapBalance: balances.LEAVE_LHAP ?? 0,
    };
  },
};
