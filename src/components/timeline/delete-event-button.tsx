"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { voidEvent } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { DELETE_REASON } from "@/lib/app-remarks";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

/**
 * Deleting an entry behind an in-app confirmation. The dialog is returned
 * separately so a caller can render it outside a menu that closes on tap.
 */
export function useDeleteEvent(eventId: string, redirectTo?: string) {
  const router = useRouter();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const confirmDelete = () => {
    startTransition(async () => {
      const result = await voidEvent(eventId, DELETE_REASON);
      setOpen(false);
      if (!toastResult(result, t("event.deleted"))) return;
      if (redirectTo) {
        router.push(redirectTo);
      } else {
        router.refresh();
      }
    });
  };

  const dialog = (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={t("event.deleteTitle")}
      description={t("event.deleteConfirm")}
      cancelLabel={t("common.cancel")}
      confirmLabel={t("event.deleteEntry")}
      pendingLabel={t("event.deleting")}
      destructive
      pending={pending}
      onConfirm={confirmDelete}
    />
  );

  return { pending, ask: () => setOpen(true), dialog };
}

type DeleteEventButtonProps = {
  eventId: string;
  redirectTo?: string;
  className?: string;
};

export function DeleteEventButton({ eventId, redirectTo, className }: DeleteEventButtonProps) {
  const t = useT();
  const { pending, ask, dialog } = useDeleteEvent(eventId, redirectTo);

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          ask();
        }}
        disabled={pending}
        className={className}
      >
        <Trash2 className="h-4 w-4" />
        {pending ? t("event.deleting") : t("event.deleteEntry")}
      </Button>
      {dialog}
    </>
  );
}

/** The delete row inside an entry's actions menu; the caller renders the dialog outside the menu. */
export function DeleteEventMenuItem({
  pending,
  onClick,
  className,
}: {
  pending: boolean;
  onClick: () => void;
  className?: string;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className={cn(
        "flex min-h-11 w-full items-center gap-2.5 px-3.5 text-sm text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50",
        className,
      )}
    >
      <Trash2 className="h-4 w-4" aria-hidden />
      {pending ? t("event.deleting") : t("common.delete")}
    </button>
  );
}
