"use client";

import { useState } from "react";
import { addDays, differenceInCalendarDays } from "date-fns";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { DatePicker, DateRangePicker, Label } from "@/components/localized-pickers";
import { useI18n } from "@/i18n/client";
import type { Translator } from "@/i18n/translate";
import type { Locale } from "@/i18n/config";
import { SubmitButton } from "@/components/ui/submit-button";
import { recordNightDuty } from "@/actions/events";
import { AllowancePreview } from "@/components/flows/allowance-preview";
import { toastResult } from "@/lib/action-toast";
import { formatLocalDay, formatLocalShortDate, parseLocalDateValue } from "@/lib/date-values";
import {
  DEFAULT_NIGHT_DUTY_END,
  DEFAULT_NIGHT_DUTY_START,
} from "@/lib/calculations/allowances";
import { keepFormValues } from "@/lib/keep-form-values";

const MAX_NIGHTS = 62;
const LIST_LIMIT = 6;

/** Plain-language summary of the nights a range will save (one entry each). */
function summariseNights(start: string, end: string, t: Translator, locale: Locale) {
  const from = parseLocalDateValue(start);
  if (!from) return null;
  const to = parseLocalDateValue(end) ?? from;
  const count = differenceInCalendarDays(to, from) + 1;
  if (count < 1) return null;
  if (count > MAX_NIGHTS) return { count, tooMany: true as const, text: "" };
  if (count === 1) {
    return { count, tooMany: false as const, text: t("nd.entryOne", { date: formatLocalShortDate(from, locale) }) };
  }
  if (count > LIST_LIMIT) {
    return {
      count,
      tooMany: false as const,
      text: t("nd.entryRange", {
        from: formatLocalShortDate(from, locale),
        to: formatLocalShortDate(to, locale),
        count,
      }),
    };
  }
  const days = Array.from({ length: count }, (_, i) => addDays(from, i));
  // Show the month once per run, e.g. "30, 31 Dec, 1, 2 Jan".
  const parts = days.map((d, i) => {
    const next = days[i + 1];
    const sameMonthAsNext = next && next.getMonth() === d.getMonth();
    return sameMonthAsNext ? formatLocalDay(d, locale) : formatLocalShortDate(d, locale);
  });
  return {
    count,
    tooMany: false as const,
    text: t("nd.entryList", { count, days: parts.join(", ") }),
  };
}

type NightDutyFormProps = {
  basicPay: number;
  payLevel: number | null;
  daPercentOverride: number | null;
  /** Pre-fills the form to replace one recorded night. */
  edit?: {
    eventId: string;
    date: string;
    startTime: string;
    endTime: string;
    remarks: string | null;
  };
};

export function NightDutyForm({
  basicPay,
  payLevel,
  daPercentOverride,
  edit,
}: NightDutyFormProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [startDate, setStartDate] = useState(edit?.date ?? "");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState(edit?.startTime ?? DEFAULT_NIGHT_DUTY_START);
  const [endTime, setEndTime] = useState(edit?.endTime ?? DEFAULT_NIGHT_DUTY_END);

  const nights = edit ? null : summariseNights(startDate, endDate, t, locale);

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>{edit ? t("nd.editTitle") : t("nd.recordTitle")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("nd.intro")}
        </p>
      </CardHeader>
      <CardContent>
        <form
          onReset={keepFormValues}
          action={async (fd) => {
            const result = await recordNightDuty(fd);
            const count = result.ok ? (result.data?.count ?? 1) : 0;
            const message = edit
              ? t("nd.toast.updated")
              : count === 1
                ? t("nd.toast.recorded")
                : t("nd.toast.recordedMany", { count });
            if (!toastResult(result, message)) return;
            router.push(edit ? `/timeline/${result.data?.id}` : "/timeline?filter=NIGHT_DUTY");
          }}
          className="space-y-4"
        >
          {edit && <input type="hidden" name="replacesEventId" value={edit.eventId} />}
          {edit ? (
            <div>
              <Label id="nd-date-label" required>
                {t("nd.dutyDate")}
              </Label>
              <p className="mb-2 text-xs text-muted-foreground">
                {t("nd.dateStarted")}
              </p>
              <DatePicker
                aria-labelledby="nd-date-label"
                aria-required
                name="startDate"
                required
                value={startDate}
                onValueChange={setStartDate}
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                {t("nd.editingNote")}
              </p>
            </div>
          ) : (
            <div>
              <Label id="nd-date-label" required>
                {t("nd.nights")}
              </Label>
              <p className="mb-2 text-xs text-muted-foreground">
                {t("nd.rangeHelp")}
              </p>
              <DateRangePicker
                aria-labelledby="nd-date-label"
                aria-required
                startName="startDate"
                endName="endDate"
                required
                optionalEnd
                closeOnSelect={false}
                placeholder={t("nd.pickDates")}
                onRangeChange={(start, end) => {
                  setStartDate(start);
                  setEndDate(end);
                }}
              />
              {nights &&
                (nights.tooMany ? (
                  <p className="mt-1.5 text-xs text-destructive" role="alert">
                    {t("nd.tooMany", { count: nights.count, max: MAX_NIGHTS })}
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {nights.text}
                  </p>
                ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="nd-start" required>
                {t("nd.onDuty")}
              </Label>
              <Input
                id="nd-start"
                name="startTime"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="nd-end" required>
                {t("nd.offDuty")}
              </Label>
              <Input
                id="nd-end"
                name="endTime"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>
          <AllowancePreview
            basicPay={basicPay}
            payLevel={payLevel}
            daPercentOverride={daPercentOverride}
            startDate={startDate}
            endDate={endDate || startDate}
            startTime={startTime}
            endTime={endTime}
          />
          <div>
            <Label htmlFor="nd-remarks">{t("common.remarks")}</Label>
            <Textarea
              id="nd-remarks"
              name="remarks"
              rows={2}
              placeholder={t("nd.remarksPlaceholder")}
              defaultValue={edit?.remarks ?? undefined}
            />
          </div>
          <SubmitButton
            className="w-full"
            pendingLabel={edit ? t("common.saving") : t("common.recording")}
            disabled={basicPay <= 0 || !startDate}
          >
            {edit ? t("common.saveChanges") : t("quick.record")}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
