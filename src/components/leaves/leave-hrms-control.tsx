"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCheck, FileCheck2, Undo2 } from "lucide-react";
import { markLeavesApplied, setLeaveHrmsStatus } from "@/actions/events";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toastResult } from "@/lib/action-toast";
import {
  hrmsStatusLabel,
  nextHrmsStep,
  previousHrmsStatus,
  type HrmsStatus,
} from "@/lib/leave-hrms";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Moves a leave one step along in HRMS (or back, to undo a slip) and refreshes the page. */
function useHrmsStep(eventId: string, from: HrmsStatus) {
  const router = useRouter();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const move = (to: HrmsStatus) =>
    startTransition(async () => {
      const result = await setLeaveHrmsStatus(eventId, to, from);
      if (toastResult(result, hrmsStatusLabel(to, t))) router.refresh();
    });
  return { pending, move };
}

/** Row-menu items: the next step, and undo when there is a step to undo. */
export function LeaveHrmsMenuItems({
  eventId,
  status,
}: {
  eventId: string;
  status: HrmsStatus;
}) {
  const t = useT();
  const { pending, move } = useHrmsStep(eventId, status);
  const next = nextHrmsStep(status, t);
  const previous = previousHrmsStatus(status);
  const item =
    "flex min-h-11 w-full items-center gap-2.5 px-3.5 text-sm transition-colors hover:bg-accent disabled:opacity-50";
  return (
    <>
      {next && (
        <button type="button" disabled={pending} onClick={() => move(next.to)} className={item}>
          <FileCheck2 className="h-4 w-4" aria-hidden />
          {pending ? t("common.saving") : next.label}
        </button>
      )}
      {previous && (
        <button
          type="button"
          disabled={pending}
          onClick={() => move(previous)}
          className={cn(item, "text-muted-foreground")}
        >
          <Undo2 className="h-4 w-4" aria-hidden />
          {pending ? t("common.saving") : t("common.undo")}
        </button>
      )}
    </>
  );
}

/** Buttons for a leave's detail page and the "to apply" list. */
export function LeaveHrmsButtons({
  eventId,
  status,
  size = "default",
}: {
  eventId: string;
  status: HrmsStatus;
  size?: "default" | "sm";
}) {
  const t = useT();
  const { pending, move } = useHrmsStep(eventId, status);
  const next = nextHrmsStep(status, t);
  const previous = previousHrmsStatus(status);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {next && (
        <Button
          type="button"
          size={size}
          variant={status === "NOT_APPLIED" ? "default" : "outline"}
          disabled={pending}
          onClick={() => move(next.to)}
        >
          <FileCheck2 className="h-4 w-4" aria-hidden />
          {pending ? t("common.saving") : next.label}
        </Button>
      )}
      {previous && (
        <Button
          type="button"
          size={size}
          variant="ghost"
          disabled={pending}
          onClick={() => move(previous)}
        >
          <Undo2 className="h-4 w-4" aria-hidden />
          {t("common.undo")}
        </Button>
      )}
    </div>
  );
}

/** One tap to catch up leaves recorded before HRMS tracking existed. */
export function MarkAllAppliedButton({ eventIds }: { eventIds: string[] }) {
  const count = eventIds.length;
  const router = useRouter();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const run = () => {
    startTransition(async () => {
      const result = await markLeavesApplied(eventIds);
      setOpen(false);
      if (toastResult(result, t("hrms.markedApplied"))) router.refresh();
    });
  };
  return (
    <>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setOpen(true)}>
        <CheckCheck className="h-4 w-4" aria-hidden />
        {pending ? t("common.saving") : t("hrms.markAll")}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("hrms.markAllTitle")}
        description={t("hrms.markAllConfirm", { count })}
        cancelLabel={t("common.cancel")}
        confirmLabel={t("hrms.markAll")}
        pendingLabel={t("common.saving")}
        pending={pending}
        onConfirm={run}
      />
    </>
  );
}
