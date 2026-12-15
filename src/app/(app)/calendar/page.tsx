import { requireUserId } from "@/lib/auth-server";
import { eventService } from "@/lib/services/event-service";
import { CalendarView } from "@/components/calendar/calendar-view";
import { APP_TIME_ZONE, indiaDate } from "@/lib/utils";
import type { EventKind } from "@/lib/design-tokens";
import { eventKind } from "@/lib/domain-styles";
import { summarizeEvent } from "@/lib/event-summary";
import { getI18n } from "@/i18n/server";
import type { I18n } from "@/i18n/translate";

const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE });

function calendarTitle(e: Parameters<typeof summarizeEvent>[0], i18n: I18n): string {
  const { headline, meta } = summarizeEvent(e, i18n);
  return e.eventType === "LEAVE_RECORDED" ? [headline, ...meta.slice(1)].join(" · ") : headline;
}

export default async function CalendarPage() {
  const userId = await requireUserId();
  const i18n = await getI18n();
  const events = await eventService.getEvents(userId, { limit: 500, rootOnly: true });

  const eventsByDate: Record<
    string,
    { id: string; kind: EventKind; title: string }[]
  > = {};

  for (const e of events) {
    const key = dateKey.format(e.occurredAt);
    (eventsByDate[key] ??= []).push({
      id: e.id,
      kind: eventKind(e),
      // Built from the entry, not the English title stored with it (D6). The day is known from the
      // calendar, so a leave adds only its half-day and uncounted-day notes to the headline.
      title: calendarTitle(e, i18n),
    });
  }

  // The month it opens on is India's, from the server: the browser's own clock (and zone) would pick
  // a different month for a moment around midnight, and the page would hydrate differently.
  const { year, month } = indiaDate();
  return <CalendarView eventsByDate={eventsByDate} initialMonth={{ year, month }} />;
}
