import { requireUserId } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { ledgerService } from "@/lib/services/ledger-service";
import { leaveAccrualService } from "@/lib/services/leave-accrual-service";
import { leaveDayKey } from "@/lib/calculations/leave";
import { getRestWeekday } from "@/lib/user-settings";
import { LeaveWizard } from "@/components/flows/leave-wizard";
import { Suspense } from "react";
import { getT } from "@/i18n/server";

async function LeaveForm() {
  const userId = await requireUserId();
  const t = await getT();
  await leaveAccrualService.ensureAccruals(userId);
  const [credits, balances, holidays, restWeekday] = await Promise.all([
    // Include credits that may still be valid for a leave dated later.
    ledgerService.getAvailableCrCredits(userId),
    ledgerService.getBalances(userId),
    prisma.publicHoliday.findMany({ where: { userId }, select: { date: true } }),
    getRestWeekday(userId),
  ]);
  return (
    <Suspense fallback={<p className="p-4">{t("common.loading")}</p>}>
      <LeaveWizard
        credits={credits.map((c) => ({
          ...c,
          expiresAt: c.expiresAt?.toISOString() ?? null,
          earnedAt: c.earnedAt?.toISOString() ?? null,
        }))}
        balances={{
          CL: balances.LEAVE_CL ?? 0,
          LAP: balances.LEAVE_LAP ?? 0,
          LHAP: balances.LEAVE_LHAP ?? 0,
        }}
        holidays={holidays.map((h) => leaveDayKey(h.date))}
        restWeekday={restWeekday}
      />
    </Suspense>
  );
}

export default function AddLeavePage() {
  return <LeaveForm />;
}
