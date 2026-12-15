import { requireUserId } from "@/lib/auth-server";
import { eventService } from "@/lib/services/event-service";
import { EventCard } from "@/components/timeline/event-card";
import { EventList } from "@/components/timeline/event-row";
import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { mergeSearchResults, SEARCH_SCAN_LIMIT } from "@/lib/search-text";

const RESULT_LIMIT = 30;

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const userId = await requireUserId();
  const i18n = await getI18n();
  const { t } = i18n;
  const { q: rawQ } = await searchParams;
  // `?q=a&q=b` arrives as a list: search for the first.
  const q = Array.isArray(rawQ) ? rawQ[0] : rawQ;

  if (!q || q.length < 2) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center text-muted-foreground">
        {t("search.minChars")}
      </div>
    );
  }

  // Two ways to match: the stored English title and the user's remarks (the database), and the words the
  // entries are shown with in this language, so "लीव" or "नाइट ड्यूटी" find entries too.
  const [stored, recent] = await Promise.all([
    eventService.getEvents(userId, { search: q, limit: RESULT_LIMIT, rootOnly: true }),
    eventService.getEvents(userId, { limit: SEARCH_SCAN_LIMIT, rootOnly: true }),
  ]);
  const events = mergeSearchResults(stored, recent, q, i18n, RESULT_LIMIT);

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
