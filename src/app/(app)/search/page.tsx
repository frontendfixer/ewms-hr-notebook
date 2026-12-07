import { requireUserId } from "@/lib/auth-server";
import { eventService } from "@/lib/services/event-service";
import { EventCard } from "@/components/timeline/event-card";
import { EventList } from "@/components/timeline/event-row";
import Link from "next/link";
import { getT } from "@/i18n/server";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const userId = await requireUserId();
  const t = await getT();
  const { q } = await searchParams;

  if (!q || q.length < 2) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center text-muted-foreground">
        {t("search.minChars")}
      </div>
    );
  }

  const events = await eventService.getEvents(userId, { search: q, limit: 30 });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">
        {t("search.results", { query: q })}
      </h1>
      {events.length === 0 ? (
        <p className="text-muted-foreground">{t("search.none")}</p>
      ) : (
        <EventList>
          {events.map((e) => (
            <EventCard
              key={e.id}
              id={e.id}
              title={e.title}
              domain={e.domain}
              occurredAt={e.occurredAt}
              payload={e.payload}
              eventType={e.eventType}
              remarks={e.remarks}
            />
          ))}
        </EventList>
      )}
      <Link href="/home" className="text-sm text-primary">
        {t("search.backHome")}
      </Link>
    </div>
  );
}
