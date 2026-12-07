"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  parseTimelineFilters,
  timelineHref,
  type TimelinePeriod,
  type TimelineType,
} from "@/lib/timeline-filters";

const entryTypes: Array<{
  type: TimelineType;
  label: string;
}> = [
  { type: "all", label: "All types" },
  { type: "CR", label: "CR" },
  { type: "LEAVE", label: "Leave" },
  { type: "NIGHT_DUTY", label: "Night duty" },
  { type: "TRAVEL", label: "TA" },
  { type: "pending", label: "Pending" },
];

const periods: Array<{ period: TimelinePeriod; label: string }> = [
  { period: "all", label: "All" },
  { period: "month", label: "Month" },
  { period: "year", label: "Year" },
];

function useTimelineFilters() {
  const params = useSearchParams();
  return parseTimelineFilters(
    params.get("filter") ?? undefined,
    params.get("period") ?? undefined,
  );
}

/** Time range switch. Keeps the chosen entry type. */
export function TimelinePeriodFilters({
  basePath = "/timeline",
}: {
  basePath?: string;
}) {
  const filters = useTimelineFilters();

  return (
    <nav
      aria-label="Time range"
      className="flex shrink-0 rounded-lg bg-muted text-xs font-medium"
    >
      {periods.map(({ period, label }) => {
        const active = filters.period === period;
        return (
          <Link
            key={period}
            href={timelineHref({ ...filters, period }, undefined, basePath)}
            aria-current={active ? "true" : undefined}
            className={cn(
              "flex min-h-11 min-w-11 items-center justify-center rounded-md px-2.5 focus-visible:outline-2 focus-visible:outline-ring",
              active
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Native type picker keeps keyboard and mobile selection familiar. */
export function TimelineDomainChips({
  basePath = "/timeline",
}: {
  basePath?: string;
}) {
  const filters = useTimelineFilters();
  const router = useRouter();

  return (
    <div className="relative min-w-0">
      <select
        aria-label="Entry type"
        value={filters.type}
        onChange={(event) => router.push(timelineHref(
          { ...filters, type: event.target.value as TimelineType }, undefined, basePath,
        ), { scroll: false })}
        className="min-h-11 w-full appearance-none rounded-lg bg-transparent py-2 pl-2.5 pr-7 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring"
      >
        {entryTypes.map(({ type, label }) => (
          <option key={type} value={type}>{label}</option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
