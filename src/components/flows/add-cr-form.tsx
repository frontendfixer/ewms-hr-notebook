"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { DatePicker } from "@/components/ui/date-picker";
import { formatLocalDateValue, parseLocalDateValue } from "@/lib/date-values";
import { recordHolidayWork } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { weekdayName } from "@/lib/rest-day";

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
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const [workDate, setWorkDate] = useState(
    edit?.workDate ?? formatLocalDateValue(yesterday),
  );
  const [restDay, setRestDay] = useState(edit?.restDay ?? false);

  const parsed = parseLocalDateValue(workDate);
  const isFuture = parsed != null && parsed > new Date();
  const dayKind = !parsed
    ? null
    : parsed.getDay() === restWeekday
      ? restWeekday === 0
        ? "Sunday"
        : `Weekly rest day (${weekdayName(restWeekday, "en")})`
      : holidays[workDate]
        ? `Holiday — ${holidays[workDate]}`
        : null;

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>{edit ? "Edit CR" : "Add CR"}</CardTitle>
        <p className="text-sm text-muted-foreground">
          Record any day you worked to earn compensatory rest: your weekly
          rest day ({weekdayName(restWeekday, "en")}), a holiday, a rostered rest
          day or an ordinary working day.
        </p>
      </CardHeader>
      <CardContent>
        <form
          action={async (fd) => {
            const result = await recordHolidayWork(fd);
            if (!toastResult(result, edit ? "CR updated" : "CR recorded")) return;
            router.push(edit ? `/timeline/${result.data?.id}` : "/timeline?filter=CR");
          }}
          className="space-y-4"
        >
          {edit && <input type="hidden" name="replacesEventId" value={edit.eventId} />}
          <div>
            <Label id="cr-work-date-label" required>
              Work date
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
                  ? "CR can only be recorded after the work is done."
                  : dayKind
                    ? `${dayKind} — eligible for CR.`
                    : restDay
                      ? "Rostered rest day — eligible for CR."
                      : "Working day — this CR will be recorded as working-day duty."}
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
                This was a rostered rest day (optional)
                <span className="block text-xs text-muted-foreground">
                  If your rest day has changed for good,{" "}
                  <Link href="/settings" className="text-primary underline">
                    update it in Settings
                  </Link>
                  . If it was a holiday,{" "}
                  <Link href="/settings/holidays" className="text-primary underline">
                    add it to your holiday calendar
                  </Link>{" "}
                  instead.
                </span>
              </span>
            </label>
          )}
          <div>
            <Label htmlFor="cr-amount" required>
              CR earned
            </Label>
            <Select id="cr-amount" name="amount" required defaultValue={String(edit?.amount ?? 1)}>
              <option value="1">Full day (1 CR)</option>
              <option value="0.5">Half day (0.5 CR)</option>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Valid for {expiryDays} days (change in Settings to match your
              office&apos;s orders).
            </p>
          </div>
          <div>
            <Label htmlFor="cr-remarks">Remarks</Label>
            <Textarea
              id="cr-remarks"
              name="remarks"
              rows={2}
              placeholder="Work done, ordered by"
              defaultValue={edit?.remarks ?? undefined}
            />
          </div>
          <SubmitButton
            className="w-full"
            pendingLabel={edit ? "Saving…" : "Recording…"}
            disabled={!parsed || isFuture}
          >
            {edit ? "Save changes" : "Record"}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
