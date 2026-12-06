import { requireUserId } from "@/lib/auth-server";
import { eventService } from "@/lib/services/event-service";
import { CalendarView } from "@/components/calendar/calendar-view";
import { APP_TIME_ZONE } from "@/lib/utils";
import type { EventKind } from "@/lib/design-tokens";
import { eventKind } from "@/lib/domain-styles";

const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE });

export default async function CalendarPage() {
  const userId = await requireUserId();
  const events = await eventService.getEvents(userId, { limit: 500 });

  const eventsByDate: Record<
    string,
    { id: string; kind: EventKind; title: string }[]
  > = {};

  for (const e of events) {
    const key = dateKey.format(e.occurredAt);
    (eventsByDate[key] ??= []).push({
      id: e.id,
      kind: eventKind(e),
      title: e.title,
    });
  }

  return <CalendarView eventsByDate={eventsByDate} />;
}
