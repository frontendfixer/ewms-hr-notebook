// The shape `GET /api/feed` has always had (items with `title`, `body`, `action`), now worded in the
// signed-in user's language. The feed service itself returns facts; this turns them into display text.
import type { I18n } from "@/i18n/translate";
import { activityText, reminderView } from "@/lib/feed-text";
import { holidayName } from "@/lib/holiday-names";
import type { FeedItem } from "@/lib/services/feed-service";

export type ApiFeedItem =
  | { type: "REMINDER"; priority: "high" | "normal"; title: string; body?: string; action: { label: string; href: string } }
  | { type: "UPCOMING"; title: string; date: Date }
  | { type: "ACTIVITY"; id: string; title: string; domain: string; kind: string; occurredAt: Date };

export function serializeFeed(items: FeedItem[], i18n: I18n): ApiFeedItem[] {
  return items.map((item): ApiFeedItem => {
    switch (item.type) {
      case "REMINDER": {
        const { title, body, action } = reminderView(item, i18n);
        return { type: "REMINDER", priority: item.priority, title, ...(body ? { body } : {}), action };
      }
      case "UPCOMING":
        return { type: "UPCOMING", title: holidayName(item.name, i18n.t), date: item.date };
      case "ACTIVITY":
        return {
          type: "ACTIVITY",
          id: item.id,
          title: activityText(item.event, i18n),
          domain: item.domain,
          kind: item.kind,
          occurredAt: item.occurredAt,
        };
    }
  });
}
