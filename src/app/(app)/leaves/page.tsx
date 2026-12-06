import { requireUserId } from "@/lib/auth-server";
import { feedService } from "@/lib/services/feed-service";
import { ledgerService } from "@/lib/services/ledger-service";
import { eventService } from "@/lib/services/event-service";
import { hrmsStatusOf } from "@/lib/leave-hrms";
import { ManageLeavesView } from "@/components/flows/manage-leaves-view";

export default async function ManageLeavesPage() {
  const userId = await requireUserId();
  const [balances, credits, awaiting] = await Promise.all([
    feedService.getBalancesSummary(userId),
    ledgerService.getAvailableCrCredits(userId),
    eventService.getLeavesAwaitingHrms(userId),
  ]);

  return (
    <ManageLeavesView
      balances={balances}
      crCredits={credits}
      hrmsLeaves={awaiting.map((l) => ({
        id: l.id,
        title: l.title,
        status: hrmsStatusOf(l.payload),
      }))}
    />
  );
}
