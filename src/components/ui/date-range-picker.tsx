"use client";

import * as React from "react";
import { CalendarIcon } from "lucide-react";
import { type DateRange } from "react-day-picker";
import { Calendar, type CalendarProps } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  formatDisplayDateRange,
  formatLocalDateValue,
  parseLocalDateValue,
} from "@/lib/date-values";
import { cn } from "@/lib/utils";

type DateRangePickerProps = {
  startName: string;
  endName: string;
  id?: string;
  "aria-labelledby"?: string;
  "aria-required"?: boolean;
  required?: boolean;
  defaultStart?: string;
  defaultEnd?: string;
  onRangeChange?: (start: string, end: string) => void;
  placeholder?: string;
  optionalEnd?: boolean;
  disabled?: boolean;
  className?: string;
  fromYear?: number;
  toYear?: number;
  /**
   * Close popover after selection. Default: true when range is complete
   * (both ends for required ranges; start only when optionalEnd).
   * Set false to keep open until Done is tapped.
   */
  closeOnSelect?: boolean;
  /** Text of the button that closes the popover when `closeOnSelect` is false. */
  doneLabel?: string;
  /** How the chosen range reads on the button. Defaults to English "3 Dec 2026 – 5 Dec 2026". */
  formatRange?: (from: Date, to: Date | undefined) => string;
  /** `react-day-picker` locale for month and weekday names and the calendar's accessible labels. */
  calendarLocale?: CalendarProps["locale"];
};

/**
 * Two taps make a range, whatever was chosen before. A tap starts a one-day range (a finished choice by
 * itself) and remembers it as the anchor; the next tap closes the range from the anchor to that day, in
 * either order, and the one after starts again. react-day-picker's own rule would extend or clear the dates
 * a form opens with (editing a leave), so the picker keeps this small state itself.
 */
export function nextRange(anchor: Date | null, day: Date): { range: DateRange; anchor: Date | null } {
  if (!anchor) return { range: { from: day, to: day }, anchor: day };
  const [from, to] = day.getTime() < anchor.getTime() ? [day, anchor] : [anchor, day];
  return { range: { from, to }, anchor: null };
}

function toRange(start: string, end: string): DateRange | undefined {
  const from = parseLocalDateValue(start);
  if (!from) return undefined;
  const to = parseLocalDateValue(end) ?? from;
  return { from, to };
}

export function DateRangePicker({
  startName,
  endName,
  id,
  "aria-labelledby": ariaLabelledBy,
  "aria-required": ariaRequired,
  required,
  defaultStart = "",
  defaultEnd = "",
  onRangeChange,
  placeholder = "Pick date range",
  optionalEnd = false,
  disabled,
  className,
  fromYear = 1990,
  toYear = new Date().getFullYear() + 2,
  closeOnSelect,
  doneLabel = "Done",
  formatRange = formatDisplayDateRange,
  calendarLocale,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [start, setStart] = React.useState(defaultStart);
  const [end, setEnd] = React.useState(defaultEnd);
  // The first day of a range that is still being chosen; null once it is complete (and for dates the form opened with).
  const [anchor, setAnchor] = React.useState<Date | null>(null);
  const range = toRange(start, end);
  const shouldAutoClose = closeOnSelect ?? true;

  const pickDay = (day: Date) => {
    const picked = nextRange(anchor, day);
    setAnchor(picked.anchor);
    applyRange(picked.range, picked.anchor === null);
  };

  const applyRange = (next: DateRange, finished: boolean) => {
    const nextStart = formatLocalDateValue(next.from);
    const nextEnd = next.to ? formatLocalDateValue(next.to) : formatLocalDateValue(next.from);
    setStart(nextStart);
    setEnd(nextEnd);
    onRangeChange?.(nextStart, nextEnd);

    if (!shouldAutoClose) return;

    if (optionalEnd || finished) setOpen(false);
  };

  const endRequired = required && !optionalEnd;

  return (
    <>
      <input type="hidden" name={startName} value={start} required={required} />
      <input type="hidden" name={endName} value={end} required={endRequired} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              aria-labelledby={ariaLabelledBy}
              aria-required={ariaRequired}
              type="button"
              variant="outline"
              disabled={disabled}
              // A default date is formatted on the server and again in the browser; an older browser's Intl
              // data can word a month differently, which is a harmless difference, not an error.
              suppressHydrationWarning
              className={cn(
                "h-10 w-full justify-start rounded-xl px-3 text-left font-normal",
                !range?.from && "text-muted-foreground",
                className,
              )}
            />
          }
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0 opacity-60" />
          {range?.from
            ? formatRange(range.from, range.to)
            : placeholder}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            selected={range}
            onDayClick={pickDay}
            defaultMonth={range?.from}
            numberOfMonths={1}
            locale={calendarLocale}
            numerals="latn"
            captionLayout="dropdown"
            startMonth={new Date(fromYear, 0)}
            endMonth={new Date(toYear, 11)}
            className="rounded-lg"
          />
          {!shouldAutoClose && (
            <div className="border-t border-border p-2">
              <Button
                type="button"
                size="sm"
                className="w-full"
                onClick={() => setOpen(false)}
              >
                {doneLabel}
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
