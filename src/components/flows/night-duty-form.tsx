"use client";

import { useState } from "react";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { DatePicker } from "@/components/ui/date-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { recordNightDuty } from "@/actions/events";
import { AllowancePreview } from "@/components/flows/allowance-preview";
import { toastResult } from "@/lib/action-toast";
import { parseLocalDateValue } from "@/lib/date-values";
import {
  DEFAULT_NIGHT_DUTY_END,
  DEFAULT_NIGHT_DUTY_START,
} from "@/lib/calculations/allowances";

const MAX_NIGHTS = 62;
const LIST_LIMIT = 6;

/** Plain-language summary of the nights a range will save (one entry each). */
function summariseNights(start: string, end: string) {
  const from = parseLocalDateValue(start);
  if (!from) return null;
  const to = parseLocalDateValue(end) ?? from;
  const count = differenceInCalendarDays(to, from) + 1;
  if (count < 1) return null;
  if (count > MAX_NIGHTS) return { count, tooMany: true as const, text: "" };
  if (count === 1) {
    return { count, tooMany: false as const, text: `1 entry: ${format(from, "d MMM")}` };
  }
  if (count > LIST_LIMIT) {
    return {
      count,
      tooMany: false as const,
      text: `${format(from, "d MMM")} … ${format(to, "d MMM")} (${count} entries)`,
    };
  }
  const days = Array.from({ length: count }, (_, i) => addDays(from, i));
  // Show the month once per run, e.g. "30, 31 Dec, 1, 2 Jan".
  const parts = days.map((d, i) => {
    const next = days[i + 1];
    const sameMonthAsNext = next && next.getMonth() === d.getMonth();
    return sameMonthAsNext ? format(d, "d") : format(d, "d MMM");
  });
  return {
    count,
    tooMany: false as const,
    text: `Records ${count} separate entries: ${parts.join(", ")}`,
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
  const [startDate, setStartDate] = useState(edit?.date ?? "");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState(edit?.startTime ?? DEFAULT_NIGHT_DUTY_START);
  const [endTime, setEndTime] = useState(edit?.endTime ?? DEFAULT_NIGHT_DUTY_END);

  const nights = edit ? null : summariseNights(startDate, endDate);

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>{edit ? "Edit Night Duty" : "Record Night Duty"}</CardTitle>
        <p className="text-sm text-muted-foreground">
          NDA is paid for duty performed between 22:00 and 06:00.
        </p>
      </CardHeader>
      <CardContent>
        <form
          action={async (fd) => {
            const result = await recordNightDuty(fd);
            const count = result.ok ? (result.data?.count ?? 1) : 0;
            const message = edit
              ? "Night duty updated"
              : count === 1
                ? "Night duty recorded"
                : `${count} night duties recorded`;
            if (!toastResult(result, message)) return;
            router.push(edit ? `/timeline/${result.data?.id}` : "/timeline?filter=NIGHT_DUTY");
          }}
          className="space-y-4"
        >
          {edit && <input type="hidden" name="replacesEventId" value={edit.eventId} />}
          {edit ? (
            <div>
              <Label id="nd-date-label" required>
                Duty date
              </Label>
              <p className="mb-2 text-xs text-muted-foreground">
                The date the duty started.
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
                Editing a single night. To add more nights, use Record Night Duty.
              </p>
            </div>
          ) : (
            <div>
              <Label id="nd-date-label" required>
                Night(s) on duty
              </Label>
              <p className="mb-2 text-xs text-muted-foreground">
                The date the duty started. Pick a from–to range for several
                nights with the same timings; the end date is optional.
              </p>
              <DateRangePicker
                aria-labelledby="nd-date-label"
                aria-required
                startName="startDate"
                endName="endDate"
                required
                optionalEnd
                closeOnSelect={false}
                placeholder="Pick night duty dates"
                onRangeChange={(start, end) => {
                  setStartDate(start);
                  setEndDate(end);
                }}
              />
              {nights &&
                (nights.tooMany ? (
                  <p className="mt-1.5 text-xs text-destructive" role="alert">
                    {nights.count} nights is too many. Record at most {MAX_NIGHTS} nights at a
                    time.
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
                On duty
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
                Off duty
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
            <Label htmlFor="nd-remarks">Remarks</Label>
            <Textarea
              id="nd-remarks"
              name="remarks"
              rows={2}
              placeholder="e.g. Shift, roster no., certifying officer"
              defaultValue={edit?.remarks ?? undefined}
            />
          </div>
          <SubmitButton
            className="w-full"
            pendingLabel={edit ? "Saving…" : "Recording…"}
            disabled={basicPay <= 0 || !startDate}
          >
            {edit ? "Save changes" : "Record"}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
