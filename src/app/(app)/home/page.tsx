import { requireUserId } from "@/lib/auth-server";
import { feedService } from "@/lib/services/feed-service";
import { insightService } from "@/lib/services/insight-service";
import {
  AttentionList,
  BalancePanel,
  HomeHeader,
  RecentActivity,
} from "@/components/home/feed-widgets";
import { SummaryCard } from "@/components/home/summary-card";
import { prisma } from "@/lib/db";
import { greetingText, holidayText, todayLabel } from "@/lib/feed-text";
import { getI18n } from "@/i18n/server";

export default async function HomePage() {
  const userId = await requireUserId();
  const i18n = await getI18n();

  // The server runs in UTC; one instant for the whole request, so the date, the holiday and the feed agree.
  const now = new Date();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const [balances, feed, insights] = await Promise.all([
    feedService.getBalancesSummary(userId),
    feedService.getFeed(userId, now),
    insightService.getInsights(userId),
  ]);

  // Greet by the time in India.
  const greeting = greetingText(user?.name, now, i18n);
  const today = todayLabel(now, i18n.locale);

  const reminders = feed.filter((i) => i.type === "REMINDER");
  const holiday = feed.find((i) => i.type === "UPCOMING");
  const activity = feed.filter((i) => i.type === "ACTIVITY");

  return (
    <div className="mx-auto min-w-0 max-w-2xl space-y-3">
      <HomeHeader
        greeting={greeting}
        today={today}
        holiday={holiday && holidayText(holiday.name, holiday.date, i18n, now)}
      />
      <BalancePanel {...balances} />
      {/* Reminders need action, so they come before the summaries. */}
      <AttentionList items={reminders} />
      <SummaryCard insights={insights} />
      <RecentActivity items={activity} />
    </div>
  );
}
