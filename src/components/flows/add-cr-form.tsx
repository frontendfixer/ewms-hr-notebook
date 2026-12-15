"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { DatePicker, Label } from "@/components/localized-pickers";
import { LinkedText } from "@/components/linked-text";
import { useI18n } from "@/i18n/client";
import { holidayName } from "@/lib/holiday-names";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatLocalDateValue, parseLocalDateValue } from "@/lib/date-values";
import { recordHolidayWork } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { weekdayName } from "@/lib/rest-day";
import { indiaDayStart } from "@/lib/utils";
import { keepFormValues } from "@/lib/keep-form-values";

type AddCrFormProps = {
  /** `yyyy-MM-dd` → holiday name */
  holidays: Record<string, string>;
  expiryDays: number;
  /** Weekly rest day as `Date.getDay()`. */
  restWeekday: number;
  /** Pre-fills the form to replace an existing entry. */
  edit?: {
    eventId: string;
    workDate: string;
    amount: number;
    restDay: boolean;
    remarks: string | null;
  };
};

export function AddCrForm({ holidays, expiryDays, restWeekday, edit }: AddCrFormProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  // India's yesterday: the server renders this form in UTC, which is still the day before for hours of each night.
  const yesterday = indiaDayStart();
  yesterday.setDate(yesterday.getDate() - 1);
  const [workDate, setWorkDate] = useState(
    edit?.workDate ?? formatLocalDateValue(yesterday),
  );
  const [restDay, setRestDay] = useState(edit?.restDay ?? false);

  const parsed = parseLocalDateValue(workDate);
  const isFuture = parsed != null && parsed > indiaDayStart();
  // What kind of day it is, worded as the whole "eligible" message; null for an ordinary day.
  const dayKind = !parsed
    ? null
    : parsed.getDay() === restWeekday
      ? restWeekday === 0
        ? t("crForm.eligible.sunday", { day: weekdayName(0, locale) })
        : t("crForm.eligible.restDay", { day: weekdayName(restWeekday, locale) })
      : holidays[workDate]
        ? t("crForm.eligible.holiday", { name: holidayName(holidays[workDate], t) })
        : null;

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>{edit ? t("crForm.editTitle") : t("crForm.addTitle")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("crForm.intro", { day: weekdayName(restWeekday, locale) })}
        </p>
      </CardHeader>
      <CardContent>
        <form
          onReset={keepFormValues}
          action={async (fd) => {
            const result = await recordHolidayWork(fd);
            if (!toastResult(result, edit ? t("crForm.toast.updated") : t("crForm.toast.recorded"))) return;
            router.push(edit ? `/timeline/${result.data?.id}` : "/timeline?filter=CR");
          }}
          className="space-y-4"
        >
          {edit && <input type="hidden" name="replacesEventId" value={edit.eventId} />}
          <div>
            <Label id="cr-work-date-label" required>
              {t("crForm.workDate")}
            </Label>
            <DatePicker
              aria-labelledby="cr-work-date-label"
              aria-required
              name="workDate"
              required
              value={workDate}
              onValueChange={setWorkDate}
            />
            {parsed && (
              <p className="mt-1 text-xs text-muted-foreground">
                {isFuture
                  ? t("crForm.future")
                  : dayKind
                    ? dayKind
                    : restDay
                      ? t("crForm.eligible.rostered")
                      : t("crForm.eligible.working")}
              </p>
            )}
          </div>
          {parsed && !dayKind && (
            <label className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm">
              <input
                type="checkbox"
                name="restDayConfirmed"
                checked={restDay}
                onChange={(e) => setRestDay(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                {t("crForm.rostered")}
                <span className="block text-xs text-muted-foreground">
                  <LinkedText message={t("crForm.restChanged")} href="/settings" />{" "}
                  <LinkedText message={t("crForm.wasHoliday")} href="/settings/holidays" />
                </span>
              </span>
            </label>
          )}
          <div>
            <Label htmlFor="cr-amount" required>
              {t("summary.crEarned")}
            </Label>
            <Select id="cr-amount" name="amount" required defaultValue={String(edit?.amount ?? 1)}>
              <option value="1">{t("crForm.full")}</option>
              <option value="0.5">{t("crForm.half")}</option>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("crForm.validFor", { count: expiryDays })}
            </p>
          </div>
          <div>
            <Label htmlFor="cr-remarks">{t("common.remarks")}</Label>
            <Textarea
              id="cr-remarks"
              name="remarks"
              rows={2}
              placeholder={t("crForm.remarksPlaceholder")}
              defaultValue={edit?.remarks ?? undefined}
            />
          </div>
          <SubmitButton
            className="w-full"
            pendingLabel={edit ? t("common.saving") : t("common.recording")}
            disabled={!parsed || isFuture}
          >
            {edit ? t("common.saveChanges") : t("quick.record")}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
