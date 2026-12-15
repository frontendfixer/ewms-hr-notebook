import {
  ClaimStatus,
  LedgerAccount,
  Prisma,
  WorkEventType,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

type LedgerDb = Prisma.TransactionClient | typeof prisma;
import { claimStatusService } from "@/lib/services/claim-status-service";
import { monthlyClaimService } from "@/lib/services/monthly-claim-service";
import { indiaDayStart } from "@/lib/utils";

export const ledgerService = {
  /** `excludeEventId` leaves out one entry's own postings, e.g. the leave being edited. */
  async getBalances(userId: string, excludeEventId?: string, db: LedgerDb = prisma) {
    const entries = await db.ledgerEntry.groupBy({
      by: ["account"],
      where: {
        userId,
        ...(excludeEventId ? { NOT: { eventId: excludeEventId } } : {}),
      },
      _sum: { amount: true },
    });
    const map: Record<string, number> = {};
    for (const e of entries) {
      map[e.account] = Number(e._sum.amount ?? 0);
    }

    // CL resets annually on 1 Jan (unavailed prior-year CL lapses). Anchoring on the latest
    // CL_YEAR reset ensures backdating, editing, or deleting a prior-year CL entry cannot
    // distort the current year's CL balance.
    const latestClReset = await db.workEvent.findFirst({
      where: {
        userId,
        eventType: WorkEventType.LEAVE_LEDGER_ADJUSTMENT,
        correlationId: { startsWith: "leave-accrual:CL_YEAR:" },
        voidedAt: null,
      },
      orderBy: { occurredAt: "desc" },
      select: { id: true, occurredAt: true, payload: true },
    });
    if (latestClReset) {
      const credited = Number((latestClReset.payload as { amount?: unknown } | null)?.amount);
      if (Number.isFinite(credited)) {
        const excludeIds = [latestClReset.id, ...(excludeEventId ? [excludeEventId] : [])];
        const sinceReset = await db.ledgerEntry.aggregate({
          where: {
            userId,
            account: LedgerAccount.LEAVE_CL,
            occurredAt: { gte: latestClReset.occurredAt },
            eventId: { notIn: excludeIds },
          },
          _sum: { amount: true },
        });
        map[LedgerAccount.LEAVE_CL] =
          Math.round((credited + Number(sinceReset._sum.amount ?? 0)) * 100) / 100;
      }
    }

    return map;
  },

  /** CR credits with a positive balance that are still valid on `validOn`. */
  async getAvailableCrCredits(
    userId: string,
    db: LedgerDb = prisma,
    validOn: Date = indiaDayStart(),
    excludeEventId?: string,
  ) {
    const credits = await db.ledgerEntry.groupBy({
      by: ["subAccountKey"],
      where: {
        userId,
        account: LedgerAccount.CR_CREDIT,
        subAccountKey: { not: null },
        OR: [{ expiresAt: null }, { expiresAt: { gt: validOn } }],
        ...(excludeEventId ? { NOT: { eventId: excludeEventId } } : {}),
      },
      _sum: { amount: true },
      _min: { expiresAt: true, occurredAt: true },
    });

    return credits
      .filter((c) => c.subAccountKey && Number(c._sum.amount ?? 0) > 0)
      .map((c) => ({
        creditEventId: c.subAccountKey!,
        balance: Number(c._sum.amount ?? 0),
        expiresAt: c._min.expiresAt,
        earnedAt: c._min.occurredAt,
      }))
      .sort((a, b) => {
        if (!a.expiresAt) return 1;
        if (!b.expiresAt) return -1;
        return a.expiresAt.getTime() - b.expiresAt.getTime();
      });
  },

  async getCrBalance(userId: string): Promise<number> {
    const credits = await this.getAvailableCrCredits(userId);
    return credits.reduce((sum, c) => sum + c.balance, 0);
  },

  async getPendingMoney(userId: string): Promise<number> {
    const views = await monthlyClaimService.listSettlementViews(userId);
    let total = views.reduce((sum, v) => sum + v.outstanding, 0);

    const orphanClaims = await prisma.workEvent.findMany({
      where: {
        userId,
        eventType: {
          in: [WorkEventType.NIGHT_DUTY_RECORDED, WorkEventType.TRAVEL_RECORDED],
        },
        parentEventId: null,
        voidedAt: null,
      },
    });

    for (const claim of orphanClaims) {
      const status = await claimStatusService.getStatus(claim.id);
      if (status !== ClaimStatus.PAID && status !== ClaimStatus.VOIDED) {
        const payload = claim.payload as { amount?: number };
        total += payload.amount ?? 0;
      }
    }

    return Math.round(total * 100) / 100;
  },
};
