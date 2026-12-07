import { cache } from "react";
import {
  ClaimStatus,
  EventDomain,
  LedgerAccount,
  LeaveType,
  Prisma,
  WorkEventType,
  type WorkEvent,
} from "@/generated/prisma/client";
import { INTERACTIVE_TX_OPTIONS, prisma } from "@/lib/db";
import { DEFAULT_CR_EXPIRY_DAYS, SETTING_KEYS } from "@/lib/design-tokens";
import { addDays, eachDayInclusive, formatDate, startOfDay } from "@/lib/utils";
import { isRestWeekday } from "@/lib/rest-day";
import {
  calculateNda,
  calculateTaAmount,
  daPercentOn,
  NDA_MAX_PAY_LEVEL,
  parseTimeToMinutes,
  tourClaimPercent,
  tourDaySlabs,
} from "@/lib/calculations/allowances";
import {
  allocateCrCredits,
  countLeaveDays,
  HOLIDAY_EXCLUDING_LEAVE,
  leaveDayKey,
  rangesOverlap,
} from "@/lib/calculations/leave";
import { getPaySettings, requirePaySettings, taRateOn } from "@/lib/pay-settings";
import { getRestWeekday, getUserSetting } from "@/lib/user-settings";
import type {
  HolidayWorkInput,
  LeaveBalanceAdjustInput,
  LeaveRecordInput,
  NightDutyInput,
  StatusTransitionInput,
  TravelInput,
} from "@/lib/validations/schemas";
import { claimStatusService } from "@/lib/services/claim-status-service";
import { ledgerService } from "@/lib/services/ledger-service";
import { leaveAccrualService } from "@/lib/services/leave-accrual-service";
import { monthlyClaimService, replacedClaimOf } from "@/lib/services/monthly-claim-service";
import { isBalanceDeductingLeaveType, leaveTypeShortLabel } from "@/lib/leave-types";
import { tEnglish } from "@/i18n/english";
import { claimStatusLabel } from "@/lib/design-tokens";
import { crEditConflict, editLockReason } from "@/lib/edit-rules";
import {
  carryHrmsOver,
  hrmsStatusOf,
  withHrmsStatus,
  type HrmsStatus,
} from "@/lib/leave-hrms";

const LEAVE_ACCOUNT_MAP: Partial<Record<LeaveType, LedgerAccount>> = {
  CL: LedgerAccount.LEAVE_CL,
  LAP: LedgerAccount.LEAVE_LAP,
  LHAP: LedgerAccount.LEAVE_LHAP,
};

const STATUS_EVENT_TYPES: WorkEventType[] = [
  WorkEventType.BILL_SUBMITTED,
  WorkEventType.CLAIM_PASSED,
  WorkEventType.PAYMENT_RECEIVED,
  WorkEventType.STATUS_CHANGED,
];

export { getUserSetting } from "@/lib/user-settings";

export type CrUsage = { appliedAt: Date; used: number };

// Cards on /search and the claim page look usage up one by one; this lets them share a query per request.
const crUsageForRequest = cache((userId: string) => eventService.getCrUsage(userId));

export async function getCrExpiryDays(userId: string): Promise<number> {
  const val = await getUserSetting(
    userId,
    SETTING_KEYS.CR_EXPIRY_DAYS,
    String(DEFAULT_CR_EXPIRY_DAYS),
  );
  return parseInt(val, 10) || DEFAULT_CR_EXPIRY_DAYS;
}

async function holidayKeysBetween(
  userId: string,
  start: Date,
  end: Date,
): Promise<Map<string, string>> {
  const holidays = await prisma.publicHoliday.findMany({
    where: { userId, date: { gte: startOfDay(start), lte: startOfDay(end) } },
  });
  return new Map(holidays.map((h) => [leaveDayKey(h.date), h.name]));
}

/**
 * What kind of day a CR was earned on: the user's weekly rest day (Sunday
 * unless changed in Settings), a saved holiday, a one-off rostered rest day
 * they declare, or otherwise an ordinary working day. Any past day can earn CR.
 */
async function crDayKind(
  userId: string,
  workDate: Date,
  restDayConfirmed: boolean,
): Promise<{ kind: "SUNDAY" | "HOLIDAY" | "REST_DAY" | "WORKING_DAY"; label: string }> {
  const d = startOfDay(workDate);
  const restWeekday = await getRestWeekday(userId);
  if (isRestWeekday(d, restWeekday)) {
    return restWeekday === 0
      ? { kind: "SUNDAY", label: "Sunday" }
      : { kind: "REST_DAY", label: "Rest day" };
  }
  const holidays = await holidayKeysBetween(userId, d, d);
  const holiday = holidays.get(leaveDayKey(d));
  if (holiday) return { kind: "HOLIDAY", label: holiday };
  if (restDayConfirmed) return { kind: "REST_DAY", label: "Rest day" };
  return { kind: "WORKING_DAY", label: "Working day" };
}

type Tx = Prisma.TransactionClient;

type VoidAction = "edited" | "deleted";
const VOID_TITLE_PREFIX: Record<VoidAction, string> = { edited: "Edited", deleted: "Deleted" };

/**
 * Void an event and its children, posting reversing ledger entries. Each void
 * is recorded as an EVENT_VOIDED event titled "<Edited|Deleted>: <title>" (English, stored), with the
 * neutral `action` in its payload so screens never need the title to say what happened.
 */
async function voidTree(
  tx: Tx,
  userId: string,
  eventId: string,
  action: VoidAction,
  reason?: string,
): Promise<void> {
  const event = await tx.workEvent.findFirst({
    where: { id: eventId, userId, voidedAt: null },
    include: { ledgerEntries: true },
  });
  if (!event) return;

  const children = await tx.workEvent.findMany({
    where: { parentEventId: event.id, userId, voidedAt: null },
    select: { id: true },
  });

  for (const child of children) {
    await voidTree(tx, userId, child.id, action, reason);
  }

  const voidEv = await tx.workEvent.create({
    data: {
      userId,
      eventType: WorkEventType.EVENT_VOIDED,
      domain: EventDomain.META,
      occurredAt: new Date(),
      title: `${VOID_TITLE_PREFIX[action]}: ${event.title}`,
      parentEventId: event.id,
      remarks: reason,
      payload: { voidedEventId: event.id, action },
    },
  });

  await tx.workEvent.update({
    where: { id: event.id },
    data: { voidedAt: new Date(), voidingEventId: voidEv.id },
  });

  for (const entry of event.ledgerEntries) {
    await tx.ledgerEntry.create({
      data: {
        userId,
        eventId: voidEv.id,
        account: entry.account,
        subAccountKey: entry.subAccountKey,
        amount: Number(entry.amount) * -1,
        occurredAt: entry.occurredAt,
        expiresAt: entry.expiresAt,
        metadata: { reverses: entry.id },
      },
    });
  }
}

/** The CR_CONSUMED events (each with its leave) that use any of these credits. */
async function findCrConsumptions(userId: string, creditIds: string[]) {
  if (creditIds.length === 0) return [];
  const used = await prisma.workEvent.findMany({
    where: { userId, eventType: WorkEventType.CR_CONSUMED, voidedAt: null },
    include: { parentEvent: true },
  });
  return used.filter((u) =>
    creditIds.includes((u.payload as { crCreditEventId?: string }).crCreditEventId ?? ""),
  );
}

async function findCrUsage(userId: string, creditIds: string[]) {
  return (await findCrConsumptions(userId, creditIds))[0] ?? null;
}

const EDIT_REASON = "Edited by user";

type LeavePayload = {
  leaveType?: LeaveType;
  startDate?: string;
  endDate?: string;
  duration?: string;
  usesCr?: boolean;
};

export const eventService = {
  /**
   * The event an edit of `eventId` replaces, and why it can't be edited (null
   * when it can). A CR credit resolves to its holiday-work event, which owns
   * the credit. `claimStatus` and `crUsedBy` don't block the edit; the edit
   * page tells the user what it will touch.
   */
  async getEditTarget(userId: string, eventId: string) {
    const event = await prisma.workEvent.findFirst({
      where: { id: eventId, userId, voidedAt: null },
    });
    if (!event) throw new Error("Entry not found");

    const none = { claimStatus: null, crUsedBy: null } as {
      claimStatus: ClaimStatus | null;
      /** The leave using this CR (the entry, not its English title, so the page can word it per language). */
      crUsedBy: { leave: WorkEvent | null } | null;
    };

    if (
      event.eventType === WorkEventType.CR_CREDIT_ISSUED ||
      event.eventType === WorkEventType.HOLIDAY_WORK_RECORDED
    ) {
      const workId =
        event.eventType === WorkEventType.HOLIDAY_WORK_RECORDED
          ? event.id
          : event.parentEventId;
      const work = workId
        ? await prisma.workEvent.findFirst({
            where: {
              id: workId,
              userId,
              eventType: WorkEventType.HOLIDAY_WORK_RECORDED,
              voidedAt: null,
            },
          })
        : null;
      if (!work) {
        return { event, credit: null, reason: "This entry can't be edited", ...none };
      }
      const credit = await prisma.workEvent.findFirst({
        where: {
          parentEventId: work.id,
          userId,
          eventType: WorkEventType.CR_CREDIT_ISSUED,
          voidedAt: null,
        },
      });
      const usage = await findCrUsage(userId, credit ? [credit.id] : []);
      return {
        event: work,
        credit,
        reason: editLockReason(work.eventType),
        ...none,
        crUsedBy: usage ? { leave: usage.parentEvent } : null,
      };
    }

    const claimStatus =
      event.eventType === WorkEventType.NIGHT_DUTY_RECORDED ||
      event.eventType === WorkEventType.TRAVEL_RECORDED
        ? await claimStatusService.getStatus(event.id)
        : null;
    return {
      event,
      credit: null,
      reason: editLockReason(event.eventType),
      ...none,
      claimStatus,
    };
  },

  /** The event to replace, after checking it can be edited as `eventType`. */
  async requireEditable(userId: string, eventId: string, eventType: WorkEventType) {
    const target = await this.getEditTarget(userId, eventId);
    if (target.reason) throw new Error(target.reason);
    if (target.event.eventType !== eventType) {
      throw new Error("This entry is a different kind of record");
    }
    return target.event;
  },

  async recordHolidayWork(
    userId: string,
    input: HolidayWorkInput,
    replacesEventId?: string,
  ) {
    const replaced = replacesEventId
      ? await this.requireEditable(
          userId,
          replacesEventId,
          WorkEventType.HOLIDAY_WORK_RECORDED,
        )
      : null;
    const expiryDays = await getCrExpiryDays(userId);
    const workDate = startOfDay(input.workDate);
    if (workDate > startOfDay(new Date())) {
      throw new Error("CR can only be recorded after the work is done");
    }
    const day = await crDayKind(userId, workDate, input.restDayConfirmed);
    const amount = input.amount;
    const correlationId = crypto.randomUUID();
    const expiresAt = addDays(workDate, expiryDays);

    const existing = await prisma.workEvent.findFirst({
      where: {
        userId,
        eventType: WorkEventType.HOLIDAY_WORK_RECORDED,
        occurredAt: workDate,
        voidedAt: null,
        ...(replaced ? { NOT: { id: replaced.id } } : {}),
      },
    });
    if (existing) throw new Error(`CR already recorded for ${formatDate(workDate)}`);

    // Leaves that already use the credit being replaced move over to the new
    // one, so the new date and amount have to still cover them.
    const oldCredit = replaced
      ? await prisma.workEvent.findFirst({
          where: {
            parentEventId: replaced.id,
            userId,
            eventType: WorkEventType.CR_CREDIT_ISSUED,
            voidedAt: null,
          },
        })
      : null;
    const consumptions = oldCredit ? await findCrConsumptions(userId, [oldCredit.id]) : [];
    const conflict = crEditConflict(
      { earnedOn: workDate, expiresOn: expiresAt, amount },
      consumptions.map((c) => ({
        leaveTitle: c.parentEvent?.title ?? "a leave",
        leaveStart: startOfDay(c.occurredAt),
        used: (c.payload as { amount?: number }).amount ?? 1,
      })),
    );
    if (conflict) throw new Error(conflict);

    return prisma.$transaction(async (tx) => {
      if (replaced) {
        await voidTree(tx, userId, replaced.id, "edited", EDIT_REASON);
      }
      const hw = await tx.workEvent.create({
        data: {
          userId,
          eventType: WorkEventType.HOLIDAY_WORK_RECORDED,
          domain: EventDomain.CR,
          occurredAt: workDate,
          title: `CR work (${day.label}) — ${formatDate(workDate)}`,
          remarks: input.remarks,
          correlationId,
          payload: {
            workDate: workDate.toISOString(),
            dayLabel: day.label,
            dayKind: day.kind,
            ...(replaced ? { replacesEventId: replaced.id } : {}),
          },
        },
      });

      const cr = await tx.workEvent.create({
        data: {
          userId,
          eventType: WorkEventType.CR_CREDIT_ISSUED,
          domain: EventDomain.CR,
          occurredAt: workDate,
          title: `+${amount} CR earned (expires ${formatDate(expiresAt)})`,
          correlationId,
          parentEventId: hw.id,
          payload: { amount, expiresAt: expiresAt.toISOString(), dayLabel: day.label, dayKind: day.kind },
        },
      });

      await tx.ledgerEntry.create({
        data: {
          userId,
          eventId: cr.id,
          account: LedgerAccount.CR_CREDIT,
          subAccountKey: cr.id,
          amount,
          occurredAt: workDate,
          expiresAt,
          metadata: { workEventId: hw.id },
        },
      });

      // Each leave's use of the old credit is handed to the new one: the
      // leave posts the days back to the old credit and takes them from the new.
      for (const use of consumptions) {
        const used = (use.payload as { amount?: number }).amount ?? 1;
        const leaveId = use.parentEventId;
        if (!oldCredit || !leaveId) continue;
        await tx.workEvent.update({
          where: { id: use.id },
          data: {
            payload: { ...(use.payload as Prisma.JsonObject), crCreditEventId: cr.id },
          },
        });
        await tx.ledgerEntry.createMany({
          data: [
            {
              userId,
              eventId: leaveId,
              account: LedgerAccount.CR_CREDIT,
              subAccountKey: oldCredit.id,
              amount: used,
              occurredAt: use.occurredAt,
              metadata: { movedTo: cr.id },
            },
            {
              userId,
              eventId: leaveId,
              account: LedgerAccount.CR_CREDIT,
              subAccountKey: cr.id,
              amount: -used,
              occurredAt: use.occurredAt,
              metadata: { movedFrom: oldCredit.id },
            },
          ],
        });
      }

      return { hw, cr };
    }, INTERACTIVE_TX_OPTIONS);
  },

  /** Chargeable days for a leave request, skipping rest days/holidays for CL and CR. */
  async previewLeaveDays(
    userId: string,
    input: Pick<LeaveRecordInput, "leaveType" | "startDate" | "endDate" | "duration" | "usesCr">,
  ) {
    const kindKey = input.usesCr ? "CR" : input.leaveType;
    const excludeHolidays = HOLIDAY_EXCLUDING_LEAVE.has(kindKey);
    const [holidays, restWeekday] = await Promise.all([
      excludeHolidays
        ? holidayKeysBetween(userId, input.startDate, input.endDate)
        : new Map<string, string>(),
      getRestWeekday(userId),
    ]);
    return countLeaveDays(input.startDate, input.endDate, input.duration, {
      excludeHolidays,
      holidayKeys: new Set(holidays.keys()),
      restWeekday,
    });
  },

  async findOverlappingLeave(
    userId: string,
    start: Date,
    end: Date,
    duration: string,
    excludeEventId?: string,
  ) {
    const candidates = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: WorkEventType.LEAVE_RECORDED,
        voidedAt: null,
        occurredAt: { lte: end, gte: addDays(start, -400) },
        ...(excludeEventId ? { NOT: { id: excludeEventId } } : {}),
      },
    });
    return candidates.find((e) => {
      const p = e.payload as LeavePayload;
      const s = startOfDay(new Date(p.startDate ?? e.occurredAt));
      const en = startOfDay(new Date(p.endDate ?? e.occurredAt));
      if (!rangesOverlap(s, en, start, end)) return false;
      // Morning and afternoon halves of the same day can both be taken.
      const otherHalf =
        duration !== "FULL" &&
        p.duration != null &&
        p.duration !== "FULL" &&
        p.duration !== duration;
      return !otherHalf;
    });
  },

  async recordLeave(
    userId: string,
    input: LeaveRecordInput,
    replacesEventId?: string,
  ) {
    if (input.usesCr && input.leaveType !== LeaveType.SPECIAL_CL) {
      throw new Error("CR can only be used with compensatory rest leave");
    }
    const replaced = replacesEventId
      ? await this.requireEditable(userId, replacesEventId, WorkEventType.LEAVE_RECORDED)
      : null;
    await leaveAccrualService.ensureAccruals(userId);

    const start = startOfDay(input.startDate);
    const end = startOfDay(input.endDate);
    const count = await this.previewLeaveDays(userId, input);
    const days = count.days;
    if (days <= 0) {
      throw new Error("All selected dates are rest days or holidays — no leave needed");
    }

    const overlap = await this.findOverlappingLeave(
      userId,
      start,
      end,
      input.duration,
      replaced?.id,
    );
    if (overlap) {
      throw new Error(`These dates overlap an existing leave: ${overlap.title}`);
    }

    const account = !input.usesCr ? LEAVE_ACCOUNT_MAP[input.leaveType] : undefined;
    if (account && isBalanceDeductingLeaveType(input.leaveType)) {
      // An edit gives back what the old leave took before checking.
      const balances = await ledgerService.getBalances(userId, replaced?.id);
      const available = balances[account] ?? 0;
      if (available < days) {
        throw new Error(
          `Not enough ${leaveTypeShortLabel(input.leaveType, tEnglish)}: ${available} day(s) available, ${days} needed`,
        );
      }
    }

    // Still the same leave after an edit: what was done in HRMS still holds.
    const hrms = replaced
      ? carryHrmsOver(replaced.payload, {
          leaveType: input.leaveType,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          duration: input.duration,
          usesCr: input.usesCr,
        })
      : null;

    const correlationId = crypto.randomUUID();
    const rangeLabel = `${formatDate(start)}${end > start ? ` to ${formatDate(end)}` : ""}`;
    const halfLabel =
      input.duration === "FIRST_HALF"
        ? " (first half)"
        : input.duration === "SECOND_HALF"
          ? " (second half)"
          : "";
    const leaveTitle = input.usesCr
      ? `CR leave — ${rangeLabel}${halfLabel}`
      : `${leaveTypeShortLabel(input.leaveType, tEnglish)} leave — ${rangeLabel}${halfLabel}`;

    return prisma.$transaction(async (tx) => {
      // Void first so CR the old leave used is free again for the allocation.
      if (replaced) {
        await voidTree(tx, userId, replaced.id, "edited", EDIT_REASON);
      }
      let allocations: { creditEventId: string; amount: number }[] = [];
      if (input.usesCr) {
        const credits = await ledgerService.getAvailableCrCredits(userId, tx, start);
        const result = allocateCrCredits(
          credits,
          days,
          start,
          input.crCreditEventIds ?? [],
        );
        if (result.shortfall > 0) {
          const have = days - result.shortfall;
          throw new Error(
            `Not enough CR valid on ${formatDate(start)}: ${have} day(s) available, ${days} needed`,
          );
        }
        allocations = result.allocations;
      }

      const leave = await tx.workEvent.create({
        data: {
          userId,
          eventType: WorkEventType.LEAVE_RECORDED,
          domain: EventDomain.LEAVE,
          occurredAt: start,
          title: leaveTitle,
          remarks: input.reason,
          correlationId,
          payload: {
            leaveType: input.leaveType,
            startDate: start.toISOString(),
            endDate: end.toISOString(),
            duration: input.duration,
            days,
            calendarDays: count.calendarDays,
            excludedDays: count.excludedDays,
            usesCr: input.usesCr,
            ...(hrms ? { hrms } : {}),
            ...(replaced ? { replacesEventId: replaced.id } : {}),
          },
        },
      });

      if (account) {
        await tx.ledgerEntry.create({
          data: {
            userId,
            eventId: leave.id,
            account,
            amount: -days,
            occurredAt: start,
            metadata: { leaveType: input.leaveType },
          },
        });
      }

      for (const { creditEventId, amount } of allocations) {
        await tx.workEvent.create({
          data: {
            userId,
            eventType: WorkEventType.CR_CONSUMED,
            domain: EventDomain.CR,
            occurredAt: start,
            title: `${amount} CR used for leave on ${formatDate(start)}`,
            correlationId,
            parentEventId: leave.id,
            payload: { crCreditEventId: creditEventId, leaveEventId: leave.id, amount },
          },
        });

        await tx.ledgerEntry.create({
          data: {
            userId,
            eventId: leave.id,
            account: LedgerAccount.CR_CREDIT,
            subAccountKey: creditEventId,
            amount: -amount,
            occurredAt: start,
          },
        });
      }

      return leave;
    }, INTERACTIVE_TX_OPTIONS);
  },

  /**
   * Records how far a leave has got in the HRMS portal. It only moves the
   * leave's own marker: balances and everything else on it stay as they are.
   * `expectedFrom` is the status the user saw when they tapped; if the leave
   * has moved on since (another tab), nothing changes.
   */
  async setLeaveHrmsStatus(
    userId: string,
    eventId: string,
    status: HrmsStatus,
    expectedFrom?: HrmsStatus,
  ) {
    const leave = await prisma.workEvent.findFirst({
      where: {
        id: eventId,
        userId,
        eventType: WorkEventType.LEAVE_RECORDED,
        voidedAt: null,
      },
    });
    if (!leave) throw new Error("Leave not found");
    if (expectedFrom && hrmsStatusOf(leave.payload) !== expectedFrom) {
      throw new Error("This leave was updated elsewhere. Refresh and try again.");
    }
    const written = await prisma.workEvent.updateMany({
      where: { id: leave.id, userId, voidedAt: null },
      data: { payload: withHrmsStatus(leave.payload, status) as Prisma.InputJsonObject },
    });
    if (written.count === 0) throw new Error("Leave not found");
    return status;
  },

  /**
   * Leaves recorded before HRMS tracking existed all read as "not applied".
   * This marks the given ones applied in one go. Only leaves still unapplied
   * are touched, so one recorded since the list was shown is left alone.
   */
  async markLeavesApplied(userId: string, eventIds: string[]) {
    const wanted = new Set(eventIds);
    const leaves = await this.getLeavesAwaitingHrms(userId);
    const open = leaves.filter(
      (l) => wanted.has(l.id) && hrmsStatusOf(l.payload) === "NOT_APPLIED",
    );
    await prisma.$transaction(
      open.map((l) =>
        prisma.workEvent.updateMany({
          where: { id: l.id, userId, voidedAt: null },
          data: { payload: withHrmsStatus(l.payload, "APPLIED") as Prisma.InputJsonObject },
        }),
      ),
    );
    return open.length;
  },

  /** Leaves not yet passed in HRMS, soonest first. */
  async getLeavesAwaitingHrms(userId: string) {
    const leaves = await prisma.workEvent.findMany({
      where: { userId, eventType: WorkEventType.LEAVE_RECORDED, voidedAt: null },
      select: { id: true, title: true, occurredAt: true, payload: true },
      orderBy: { occurredAt: "asc" },
    });
    return leaves.filter((l) => hrmsStatusOf(l.payload) !== "PASSED");
  },

  async adjustLeaveBalances(userId: string, input: LeaveBalanceAdjustInput) {
    const current = await ledgerService.getBalances(userId);
    const targets = [
      {
        account: LedgerAccount.LEAVE_CL,
        current: current.LEAVE_CL ?? 0,
        target: input.clBalance,
        label: "CL",
      },
      {
        account: LedgerAccount.LEAVE_LAP,
        current: current.LEAVE_LAP ?? 0,
        target: input.lapBalance,
        label: "LAP",
      },
      {
        account: LedgerAccount.LEAVE_LHAP,
        current: current.LEAVE_LHAP ?? 0,
        target: input.lhapBalance,
        label: "LHAP",
      },
    ];

    const deltas = targets
      .map((t) => ({ ...t, delta: t.target - t.current }))
      .filter((t) => t.delta !== 0);

    if (deltas.length === 0) return null;

    return prisma.$transaction(async (tx) => {
      const adjustment = await tx.workEvent.create({
        data: {
          userId,
          eventType: WorkEventType.LEAVE_LEDGER_ADJUSTMENT,
          domain: EventDomain.LEAVE,
          occurredAt: new Date(),
          title: "Leave balance updated",
          remarks: input.reason,
          payload: {
            type: "manual",
            clBalance: input.clBalance,
            lapBalance: input.lapBalance,
            lhapBalance: input.lhapBalance,
          },
        },
      });

      for (const { account, delta, label } of deltas) {
        await tx.ledgerEntry.create({
          data: {
            userId,
            eventId: adjustment.id,
            account,
            amount: delta,
            occurredAt: new Date(),
            metadata: { leaveType: label, reason: input.reason },
          },
        });
      }

      return adjustment;
    }, INTERACTIVE_TX_OPTIONS);
  },

  async recordNightDuty(
    userId: string,
    input: NightDutyInput,
    replacesEventId?: string,
  ) {
    const replaced = replacesEventId
      ? await this.requireEditable(
          userId,
          replacesEventId,
          WorkEventType.NIGHT_DUTY_RECORDED,
        )
      : null;
    const pay = await requirePaySettings(userId);
    if (pay.payLevel != null && pay.payLevel > NDA_MAX_PAY_LEVEL + 1) {
      throw new Error(
        `NDA is admissible up to Pay Level ${NDA_MAX_PAY_LEVEL} (Level 8 only through MACP). Your profile says Level ${pay.payLevel}.`,
      );
    }
    const endDate = input.endDate ?? input.startDate;
    const dates = eachDayInclusive(input.startDate, endDate);
    if (dates.length === 0) throw new Error("Select at least one date");
    if (replaced && dates.length > 1) throw new Error("Edit one night at a time");

    const probe = calculateNda(pay.basicPay, 0, input.startTime, input.endTime);
    if (probe.nightMinutes === 0) {
      throw new Error(
        `No part of ${input.startTime}–${input.endTime} falls between 22:00 and 06:00, so no NDA is due`,
      );
    }

    const existing = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: WorkEventType.NIGHT_DUTY_RECORDED,
        voidedAt: null,
        occurredAt: { in: dates },
        ...(replaced ? { NOT: { id: replaced.id } } : {}),
      },
      select: { occurredAt: true },
    });

    if (existing.length > 0) {
      const taken = existing
        .map((e) => formatDate(e.occurredAt))
        .join(", ");
      throw new Error(`Night duty already recorded for: ${taken}`);
    }

    return prisma.$transaction(async (tx) => {
      if (replaced) {
        await voidTree(tx, userId, replaced.id, "edited", EDIT_REASON);
      }
      const created = [];
      for (const dutyDate of dates) {
        const daPercent = daPercentOn(dutyDate, pay.daPercentOverride);
        const nda = calculateNda(pay.basicPay, daPercent, input.startTime, input.endTime);
        const event = await tx.workEvent.create({
          data: {
            userId,
            eventType: WorkEventType.NIGHT_DUTY_RECORDED,
            domain: EventDomain.NIGHT_DUTY,
            occurredAt: dutyDate,
            title:
              dates.length > 1
                ? `Night Duty — ${formatDate(dutyDate)}`
                : "Night Duty",
            remarks: input.remarks,
            payload: {
              dutyDate: dutyDate.toISOString(),
              startDate: startOfDay(input.startDate).toISOString(),
              endDate: startOfDay(endDate).toISOString(),
              startTime: input.startTime,
              endTime: input.endTime,
              nightMinutes: nda.nightMinutes,
              weightageHours: nda.weightageHours,
              hourlyRate: nda.hourlyRate,
              ndaBasicPay: nda.ndaBasicPay,
              amount: nda.amount,
              basicPay: pay.basicPay,
              payLevel: pay.payLevel,
              daPercent,
              ...(replaced ? { replacesEventId: replaced.id } : {}),
            },
          },
        });
        await monthlyClaimService.attachClaimToSettlement(
          userId,
          event.id,
          tx,
          replaced ? replacedClaimOf(replaced) : undefined,
        );
        created.push(event);
      }
      return created;
    }, INTERACTIVE_TX_OPTIONS);
  },

  async recordTravel(
    userId: string,
    input: TravelInput,
    replacesEventId?: string,
  ) {
    const replaced = replacesEventId
      ? await this.requireEditable(userId, replacesEventId, WorkEventType.TRAVEL_RECORDED)
      : null;
    const pay = await getPaySettings(userId);
    if (pay.payLevel == null && pay.taRateOverride == null) {
      throw new Error(
        "Set your Pay Level in Settings so the daily allowance rate can be worked out",
      );
    }
    const journeyDate = startOfDay(input.journeyDate);
    const returnDate = startOfDay(input.returnDate ?? input.journeyDate);

    let computedPercent: number | null = null;
    let slabs: ReturnType<typeof tourDaySlabs> = [];
    const depMinutes = parseTimeToMinutes(input.departureTime);
    const retMinutes = parseTimeToMinutes(input.returnTime);
    if (depMinutes != null && retMinutes != null) {
      const departure = new Date(journeyDate.getTime() + depMinutes * 60_000);
      const arrival = new Date(returnDate.getTime() + retMinutes * 60_000);
      if (!(arrival > departure)) {
        throw new Error("Return must be after departure");
      }
      slabs = tourDaySlabs(departure, arrival);
      computedPercent = input.beyond8Km ? tourClaimPercent(departure, arrival) : 0;
    }

    const claimPercent = input.claimPercent ?? computedPercent;
    if (claimPercent == null) {
      throw new Error("Enter departure and return times, or a claim %");
    }

    const duplicate = await prisma.workEvent.findFirst({
      where: {
        userId,
        eventType: WorkEventType.TRAVEL_RECORDED,
        voidedAt: null,
        occurredAt: journeyDate,
        ...(replaced ? { NOT: { id: replaced.id } } : {}),
      },
    });
    if (duplicate) {
      const p = duplicate.payload as { to?: string; departureTime?: string };
      if (
        p.to?.trim().toLowerCase() === input.to.trim().toLowerCase() &&
        (p.departureTime ?? null) === (input.departureTime ?? null)
      ) {
        throw new Error(
          `A journey to ${input.to} on ${formatDate(journeyDate)} is already recorded`,
        );
      }
    }

    const dailyRate = taRateOn(pay, journeyDate);
    const amount = calculateTaAmount(dailyRate, claimPercent);

    return prisma.$transaction(async (tx) => {
      if (replaced) {
        await voidTree(tx, userId, replaced.id, "edited", EDIT_REASON);
      }
      const event = await tx.workEvent.create({
        data: {
          userId,
          eventType: WorkEventType.TRAVEL_RECORDED,
          domain: EventDomain.TRAVEL,
          occurredAt: journeyDate,
          title: `Travel — ${input.to}`,
          remarks: input.remarks,
          payload: {
            journeyDate: journeyDate.toISOString(),
            returnDate: returnDate.toISOString(),
            departureTime: input.departureTime ?? null,
            returnTime: input.returnTime ?? null,
            from: input.from,
            to: input.to,
            purpose: input.purpose,
            beyond8Km: input.beyond8Km,
            slabs,
            computedPercent,
            claimPercent,
            amount,
            dailyRate,
            // Kept for entries displayed by older code paths.
            taBaseAmount: dailyRate,
            payLevel: pay.payLevel,
            ...(replaced ? { replacesEventId: replaced.id } : {}),
          },
        },
      });
      await monthlyClaimService.attachClaimToSettlement(
        userId,
        event.id,
        tx,
        replaced ? replacedClaimOf(replaced) : undefined,
      );
      return event;
    }, INTERACTIVE_TX_OPTIONS);
  },

  async transitionClaimStatus(userId: string, input: StatusTransitionInput) {
    const claim = await prisma.workEvent.findFirst({
      where: { id: input.claimEventId, userId, voidedAt: null },
    });
    if (!claim) throw new Error("Claim not found");

    if (claim.eventType !== WorkEventType.MONTHLY_CLAIM_SETTLEMENT) {
      throw new Error(
        "Status transitions must be performed on monthly settlements",
      );
    }

    const summary = await monthlyClaimService.getSettlementSummary(claim.id);
    const current = summary.status;
    const next = claimStatusService.getNextStatus(current);
    if (next !== input.toStatus) {
      throw new Error(
        `Can't move from "${claimStatusLabel(current, tEnglish)}" to "${claimStatusLabel(input.toStatus, tEnglish)}"`,
      );
    }

    const eventTypeMap: Partial<Record<ClaimStatus, WorkEventType>> = {
      BILL_SUBMITTED: WorkEventType.BILL_SUBMITTED,
      PASSED: WorkEventType.CLAIM_PASSED,
      PAID: WorkEventType.PAYMENT_RECEIVED,
    };

    const eventType =
      eventTypeMap[input.toStatus] ?? WorkEventType.STATUS_CHANGED;
    const amount =
      input.toStatus === ClaimStatus.PAID
        ? (input.amount ?? summary.outstanding)
        : input.amount;
    const paymentDate =
      input.toStatus === ClaimStatus.PAID
        ? (input.paymentDate ?? new Date())
        : input.paymentDate;

    return prisma.$transaction(async (tx) => {
      const statusEvent = await tx.workEvent.create({
        data: {
          userId,
          eventType,
          domain: EventDomain.META,
          occurredAt: paymentDate ?? new Date(),
          title: `Status → ${input.toStatus}`,
          parentEventId: claim.id,
          remarks: input.remarks,
          payload: {
            from: current,
            to: input.toStatus,
            claimEventId: claim.id,
            billNumber: input.billNumber,
            amount,
            claimedTotal: summary.total,
            paymentDate: paymentDate?.toISOString(),
            paymentReference: input.paymentReference,
          },
        },
      });

      const existingPayload = claim.payload as Prisma.JsonObject;
      await tx.workEvent.update({
        where: { id: claim.id },
        data: {
          payload: {
            ...existingPayload,
            currentStatus: input.toStatus,
            ...(input.billNumber ? { billNumber: input.billNumber } : {}),
            ...(paymentDate
              ? { paymentDate: paymentDate.toISOString() }
              : {}),
            ...(input.paymentReference
              ? { paymentReference: input.paymentReference }
              : {}),
          },
        },
      });

      return statusEvent;
    }, INTERACTIVE_TX_OPTIONS);
  },

  /** Undo the latest status step on a monthly settlement. */
  async revertClaimStatus(userId: string, settlementId: string) {
    const settlement = await prisma.workEvent.findFirst({
      where: {
        id: settlementId,
        userId,
        eventType: WorkEventType.MONTHLY_CLAIM_SETTLEMENT,
        voidedAt: null,
      },
    });
    if (!settlement) throw new Error("Claim not found");

    const last = await prisma.workEvent.findFirst({
      where: {
        parentEventId: settlementId,
        userId,
        voidedAt: null,
        eventType: { in: STATUS_EVENT_TYPES },
      },
      orderBy: { recordedAt: "desc" },
    });
    if (!last) throw new Error("Nothing to undo");
    const previous = (last.payload as { from?: ClaimStatus }).from ?? ClaimStatus.DRAFT;

    return prisma.$transaction(async (tx) => {
      const voidEv = await tx.workEvent.create({
        data: {
          userId,
          eventType: WorkEventType.EVENT_VOIDED,
          domain: EventDomain.META,
          occurredAt: new Date(),
          title: `Undone: ${last.title}`,
          parentEventId: last.id,
          payload: { voidedEventId: last.id, action: "undone" },
        },
      });
      await tx.workEvent.update({
        where: { id: last.id },
        data: { voidedAt: new Date(), voidingEventId: voidEv.id },
      });
      const existingPayload = settlement.payload as Prisma.JsonObject;
      await tx.workEvent.update({
        where: { id: settlementId },
        data: { payload: { ...existingPayload, currentStatus: previous } },
      });
      return previous;
    }, INTERACTIVE_TX_OPTIONS);
  },

  async voidEvent(userId: string, eventId: string, reason?: string) {
    const root = await prisma.workEvent.findFirst({
      where: { id: eventId, userId, voidedAt: null },
    });
    if (!root) throw new Error("Event not found");

    if (root.eventType === WorkEventType.MONTHLY_CLAIM_SETTLEMENT) {
      throw new Error("Delete the individual entries instead of the whole month");
    }
    if (STATUS_EVENT_TYPES.includes(root.eventType)) {
      throw new Error("Use “Undo last step” on the claim to reverse a status change");
    }
    // Voiding a void would reverse the reversal and bring the old balance back.
    if (root.eventType === WorkEventType.EVENT_VOIDED) {
      throw new Error("This is a history record and can't be deleted");
    }
    if (root.eventType === WorkEventType.CR_CONSUMED) {
      throw new Error("Edit or delete the leave that used this CR instead");
    }

    let targetId = eventId;
    if (
      root.eventType === WorkEventType.CR_CREDIT_ISSUED &&
      root.parentEventId
    ) {
      targetId = root.parentEventId;
    }

    // A CR credit already used for leave can't disappear under that leave.
    const creditIds =
      root.eventType === WorkEventType.CR_CREDIT_ISSUED
        ? [root.id]
        : root.eventType === WorkEventType.HOLIDAY_WORK_RECORDED
          ? (
              await prisma.workEvent.findMany({
                where: { parentEventId: root.id, voidedAt: null },
                select: { id: true },
              })
            ).map((c) => c.id)
          : [];
    const usage = await findCrUsage(userId, creditIds);
    if (usage) {
      throw new Error(
        `This CR is used by “${usage.parentEvent?.title ?? "a leave"}”. Delete that leave first.`,
      );
    }

    return prisma.$transaction(
      (tx) => voidTree(tx, userId, targetId, "deleted", reason),
      INTERACTIVE_TX_OPTIONS,
    );
  },

  async getEvents(
    userId: string,
    options: {
      domain?: EventDomain;
      from?: Date;
      to?: Date;
      search?: string;
      /** null includes every match for full-period totals. */
      limit?: number | null;
      cursor?: string;
      rootOnly?: boolean;
      /** Restrict to these event types (wins over `rootOnly`). */
      eventTypes?: WorkEventType[];
    } = {},
  ) {
    const where: Prisma.WorkEventWhereInput = {
      userId,
      voidedAt: null,
      NOT: { eventType: WorkEventType.HOLIDAY_WORK_RECORDED },
      ...(options.domain ? { domain: options.domain } : {}),
      ...(options.from || options.to
        ? {
            occurredAt: {
              ...(options.from ? { gte: options.from } : {}),
              ...(options.to ? { lte: options.to } : {}),
            },
          }
        : {}),
      ...(options.search
        ? {
            OR: [
              { title: { contains: options.search } },
              { remarks: { contains: options.search } },
            ],
          }
        : {}),
      ...(options.eventTypes
        ? { eventType: { in: options.eventTypes } }
        : options.rootOnly
          ? {
            eventType: {
              in: [
                WorkEventType.CR_CREDIT_ISSUED,
                WorkEventType.LEAVE_RECORDED,
                WorkEventType.NIGHT_DUTY_RECORDED,
                WorkEventType.TRAVEL_RECORDED,
              ],
            },
          }
          : {}),
    };

    return prisma.workEvent.findMany({
      where,
      orderBy: { occurredAt: "desc" },
      take: options.limit === null ? undefined : options.limit ?? 50,
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    });
  },

  /**
   * For every CR credit that has been spent: the start of the first leave that
   * used it and the total used (a half-day leave takes 0.5 of a 1-day credit).
   * One query for the whole list, instead of one per credit card.
   */
  async getCrUsage(userId: string): Promise<Map<string, CrUsage>> {
    const consumedEvents = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: WorkEventType.CR_CONSUMED,
        voidedAt: null,
      },
      include: { parentEvent: true },
      orderBy: { occurredAt: "asc" },
    });

    const usage = new Map<string, CrUsage>();
    for (const event of consumedEvents) {
      const { crCreditEventId, amount } = event.payload as {
        crCreditEventId?: string;
        amount?: number;
      };
      const leave = event.parentEvent;
      if (!crCreditEventId || !leave || leave.voidedAt) continue;
      const { startDate } = leave.payload as { startDate?: string };
      const existing = usage.get(crCreditEventId);
      usage.set(crCreditEventId, {
        appliedAt:
          existing?.appliedAt ?? (startDate ? new Date(startDate) : leave.occurredAt),
        used: Math.round(((existing?.used ?? 0) + (amount ?? 1)) * 100) / 100,
      });
    }
    return usage;
  },

  /** Same as `getCrUsage`, shared by every row rendered in one request. */
  getCrUsageForRequest(userId: string): Promise<Map<string, CrUsage>> {
    return crUsageForRequest(userId);
  },
};
