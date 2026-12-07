import { requireUserId } from "@/lib/auth-server";
import { feedService } from "@/lib/services/feed-service";
import { ledgerService } from "@/lib/services/ledger-service";
import { eventService } from "@/lib/services/event-service";
import { hrmsStatusOf } from "@/lib/leave-hrms";
import { summarizeEvent } from "@/lib/event-summary";
import { getI18n } from "@/i18n/server";
import { ManageLeavesView } from "@/components/flows/manage-leaves-view";

export default async function ManageLeavesPage() {
  const userId = await requireUserId();
  const i18n = await getI18n();
  const [balances, credits, awaiting] = await Promise.all([
    feedService.getBalancesSummary(userId),
    ledgerService.getAvailableCrCredits(userId),
    eventService.getLeavesAwaitingHrms(userId),
  ]);

  return (
    <ManageLeavesView
      balances={balances}
      crCredits={credits}
      hrmsLeaves={awaiting.map((l) => {
        // "CL leave · 1–3 Dec · First half", built from the entry rather than its stored English title (D6).
        const { headline, meta } = summarizeEvent({ ...l, domain: "LEAVE", eventType: "LEAVE_RECORDED" }, i18n);
        return {
          id: l.id,
          title: [headline, ...meta].join(" · "),
          status: hrmsStatusOf(l.payload),
        };
      })}
    />
  );
}
