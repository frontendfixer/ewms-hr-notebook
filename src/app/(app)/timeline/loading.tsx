import { Card } from "@/components/ui/card";
import { EventRowSkeleton } from "@/components/timeline/event-row";
import { getT } from "@/i18n/server";

/** Same shape as the list, so the page doesn't jump when data arrives. */
export default async function TimelineLoading() {
  const t = await getT();
  return (
    <div
      className="mx-auto min-w-0 max-w-2xl space-y-3"
      role="status"
      aria-label={t("timeline.loading")}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="h-7 w-24 rounded bg-muted motion-safe:animate-pulse" />
        <div className="h-12 w-60 rounded-xl max-[379px]:w-full bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="h-[53px] rounded-xl bg-muted motion-safe:animate-pulse" />
      <Card className="divide-y divide-border/60 overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <EventRowSkeleton key={i} />
        ))}
      </Card>
    </div>
  );
}
