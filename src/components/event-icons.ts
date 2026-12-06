import { Award, CalendarDays, CalendarMinus, Moon, Palmtree, Train } from "lucide-react";
import type { EventKind } from "@/lib/design-tokens";

export const EVENT_ICONS = {
  CR: Award,
  CR_LEAVE: CalendarMinus,
  LEAVE: Palmtree,
  NIGHT_DUTY: Moon,
  TRAVEL: Train,
  META: CalendarDays,
} satisfies Record<EventKind, typeof Award>;
