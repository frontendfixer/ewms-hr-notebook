"use client";

import { useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { DatePicker, Label } from "@/components/localized-pickers";
import { useT } from "@/i18n/client";
import { holidayName } from "@/lib/holiday-names";
import { addHoliday, addNationalHolidays, deleteHoliday } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";

export function AddHolidayForm() {
  const t = useT();
  const formRef = useRef<HTMLFormElement>(null);
  const [date, setDate] = useState("");
  // Clear the form after a holiday is added, but keep what was typed if saving failed.
  const clearOnReset = useRef(false);
  return (
    <form
      ref={formRef}
      onReset={(e) => {
        if (!clearOnReset.current) e.preventDefault();
        clearOnReset.current = false;
      }}
      action={async (fd) => {
        const result = await addHoliday(fd);
        if (toastResult(result, t("holidays.added"))) {
          clearOnReset.current = true;
          formRef.current?.reset();
          setDate("");
        }
      }}
      className="flex flex-wrap items-end gap-2"
    >
      <div className="min-w-[10rem] flex-1">
        <Label>{t("date.short")}</Label>
        <DatePicker name="date" required placeholder={t("holidays.pickDate")} value={date} onValueChange={setDate} />
      </div>
      <div className="min-w-[10rem] flex-1">
        <Label htmlFor="holiday-name">{t("common.name")}</Label>
        <Input id="holiday-name" name="name" placeholder={t("holidays.namePlaceholder")} required />
      </div>
      <SubmitButton pendingLabel={t("holidays.adding")}>{t("holidays.addButton")}</SubmitButton>
    </form>
  );
}

export function AddNationalHolidaysButton({ year }: { year: number }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          toastResult(await addNationalHolidays(year), t("holidays.nationalAdded", { year }));
        })
      }
    >
      {t("holidays.national", { year })}
    </Button>
  );
}

export function DeleteHolidayButton({ id, name }: { id: string; name: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const label = holidayName(name, t);
  return (
    <>
      <button
        type="button"
        aria-label={t("holidays.remove", { name: label })}
        disabled={pending}
        onClick={() => setOpen(true)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("holidays.removeTitle")}
        description={t("holidays.removeConfirm", { name: label })}
        cancelLabel={t("common.cancel")}
        confirmLabel={t("common.delete")}
        destructive
        pending={pending}
        onConfirm={() =>
          startTransition(async () => {
            const result = await deleteHoliday(id);
            setOpen(false);
            toastResult(result, t("holidays.removed"));
          })
        }
      />
    </>
  );
}
