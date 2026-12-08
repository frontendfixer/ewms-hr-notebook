"use client";

import { useMemo, useState } from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { domainLabel, type EventKind } from "@/lib/design-tokens";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";
import { domainCardClass, domainDotClass, domainLabelClass } from "@/lib/domain-styles";
import { EVENT_ICONS } from "@/components/event-icons";
import Link from "next/link";
import { cn } from "@/lib/utils";

type DayEvent = {
  id: string;
  kind: EventKind;
  title: string;
};

export function CalendarView({
  eventsByDate,
  initialMonth,
}: {
  eventsByDate: Record<string, DayEvent[]>;
  /** The month to open on (1-12), chosen by the server in India time. */
  initialMonth: { year: number; month: number };
}) {
  const { t, locale } = useI18n();
  const [month, setMonth] = useState(() => new Date(initialMonth.year, initialMonth.month - 1, 1));
  const [selected, setSelected] = useState<Date | null>(null);

  const days = useMemo(() => {
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    return eachDayOfInterval({ start, end });
  }, [month]);

  const startPad = startOfMonth(month).getDay();

  // The grid is the browser's own calendar days, so no time zone is applied; Latin digits in both languages (D3).
  const formats = useMemo(() => {
    const tag = intlLocale(locale);
    return {
      month: new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }),
      weekday: new Intl.DateTimeFormat(tag, { weekday: "narrow" }),
      day: new Intl.DateTimeFormat(tag, { day: "numeric" }),
      full: new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric" }),
    };
  }, [locale]);
  // 2023-01-01 was a Sunday: seven consecutive days give the week header in the language's own letters.
  const weekdays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => formats.weekday.format(new Date(2023, 0, 1 + i))),
    [formats],
  );

  const selectedKey = selected ? format(selected, "yyyy-MM-dd") : null;
  const selectedEvents = selectedKey ? eventsByDate[selectedKey] ?? [] : [];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("nav.calendar")}</h1>
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label={t("calendar.prevMonth")}
            onClick={() => setMonth(subMonths(month, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[120px] text-center font-medium">
            {formats.month.format(month)}
          </span>
          <Button
            size="icon"
            variant="outline"
            aria-label={t("calendar.nextMonth")}
            onClick={() => setMonth(addMonths(month, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {weekdays.map((d, i) => (
          <div key={i}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startPad }).map((_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayEvents = eventsByDate[key] ?? [];
          const kinds = [...new Set(dayEvents.map((e) => e.kind))];
          return (
            <button
              key={key}
              type="button"
              aria-label={[formats.full.format(day), ...kinds.map((kind) => domainLabel(kind, t))].join(", ")}
              onClick={() => setSelected(day)}
              className={`flex min-h-[48px] flex-col items-center rounded-xl border p-1 text-sm transition-colors ${
                selected && isSameDay(day, selected)
                  ? "border-primary bg-primary/10"
                  : "border-transparent hover:bg-accent"
              } ${!isSameMonth(day, month) ? "opacity-40" : ""}`}
            >
              <span>{formats.day.format(day)}</span>
              <div className="flex max-w-full flex-wrap justify-center gap-0.5">
                {kinds.map((d) => (
                  <span
                    key={d}
                    className={cn("h-1.5 w-1.5 rounded-full", domainDotClass(d))}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <Card>
          <CardContent className="p-4">
            <p className="mb-3 font-medium">{formats.full.format(selected)}</p>
            {selectedEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("calendar.noEvents")}</p>
            ) : (
              <ul className="space-y-2">
                {selectedEvents.map((e) => {
                  const Icon = EVENT_ICONS[e.kind];
                  return (
                    <li key={e.id}>
                      <Link
                        href={`/timeline/${e.id}`}
                        className={cn(
                          "block rounded-lg px-3 py-2 text-sm transition-opacity hover:opacity-90",
                          domainCardClass(e.kind),
                        )}
                      >
                        <span className={cn("inline-flex items-center gap-1 text-xs font-medium", domainLabelClass(e.kind))}>
                          <Icon className="size-3.5" aria-hidden />
                          {domainLabel(e.kind, t)}
                        </span>
                        <p className="font-medium">{e.title}</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
