"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { recordLeave } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { domainLabel } from "@/lib/design-tokens";
import type { LeaveType } from "@/generated/prisma/client";
import {
  BALANCE_DEDUCTING_LEAVE_TYPES,
  leaveTypeLabel,
  leaveTypeShortLabel,
  LEAVE_TYPES_FORM,
} from "@/lib/leave-types";
import {
  allocateCrCredits,
  countLeaveDays,
  HOLIDAY_EXCLUDING_LEAVE,
  type LeaveDurationValue,
} from "@/lib/calculations/leave";
import { parseLocalDateValue } from "@/lib/date-values";
import { cn, formatDate, formatShortDate } from "@/lib/utils";

type CrCredit = {
  creditEventId: string;
  balance: number;
  expiresAt: string | null;
  earnedAt: string | null;
};

export type LeaveSelection = "USE_CR" | LeaveType;

type LeaveBalances = Partial<Record<LeaveType, number>>;

const USE_CR_LABEL = "Use CR (Compensatory Rest)";

/** Server dates are UTC midnight; compare them as local calendar dates. */
function calendarDate(iso: string | null): Date | null {
  return iso ? (parseLocalDateValue(iso.slice(0, 10)) ?? null) : null;
}

export function LeaveWizard({
  credits,
  balances,
  holidays,
  restWeekday,
  edit,
}: {
  credits: CrCredit[];
  balances: LeaveBalances;
  /** `yyyy-MM-dd` keys of saved holidays. */
  holidays: string[];
  /** Weekly rest day as `Date.getDay()`; skipped for CL and CR. */
  restWeekday: number;
  /**
   * Pre-fills the form to replace an existing leave. `credits` and `balances`
   * should then already include what that leave used.
   */
  edit?: {
    eventId: string;
    selection: LeaveSelection;
    startDate: string;
    endDate: string;
    duration: LeaveDurationValue;
    reason: string | null;
    crCreditEventIds: string[];
  };
}) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const initialSelection: LeaveSelection =
    edit?.selection ??
    (params.get("mode") === "cr" || params.get("usesCr") === "1"
      ? "USE_CR"
      : "CL");
  const preCr = params.get("cr");

  const [selection, setSelection] = useState<LeaveSelection>(initialSelection);
  const [startDate, setStartDate] = useState(edit?.startDate ?? "");
  const [endDate, setEndDate] = useState(edit?.endDate ?? "");
  const [duration, setDuration] = useState<LeaveDurationValue>(edit?.duration ?? "FULL");
  const [preferred, setPreferred] = useState<string[]>(
    edit?.crCreditEventIds ?? (preCr ? [preCr] : []),
  );
  const usesCr = selection === "USE_CR";
  const leaveType: LeaveType = usesCr ? "SPECIAL_CL" : selection;

  const start = parseLocalDateValue(startDate);
  const end = parseLocalDateValue(endDate) ?? start;
  const singleDay = !start || !end || start.getTime() === end.getTime();
  const effectiveDuration: LeaveDurationValue = singleDay ? duration : "FULL";

  const count = useMemo(() => {
    if (!start || !end || end < start) return null;
    return countLeaveDays(start, end, effectiveDuration, {
      excludeHolidays: HOLIDAY_EXCLUDING_LEAVE.has(usesCr ? "CR" : selection),
      holidayKeys: new Set(holidays),
      restWeekday,
    });
  }, [start, end, effectiveDuration, usesCr, selection, holidays, restWeekday]);

  const crPlan = useMemo(() => {
    if (!usesCr || !count || !start) return null;
    return allocateCrCredits(
      credits.map((c) => ({
        ...c,
        expiresAt: calendarDate(c.expiresAt),
        earnedAt: calendarDate(c.earnedAt),
      })),
      count.days,
      start,
      preferred,
    );
  }, [usesCr, count, start, credits, preferred]);

  const deducts = !usesCr && BALANCE_DEDUCTING_LEAVE_TYPES.includes(selection);
  const available = deducts ? (balances[selection as LeaveType] ?? 0) : null;
  const insufficient =
    (available != null && count != null && count.days > available) ||
    (crPlan != null && crPlan.shortfall > 0);
  const totalCr = credits.reduce((s, c) => s + c.balance, 0);

  const selectedBalance = (type: LeaveSelection): string => {
    if (type === "USE_CR") return ` · ${totalCr} avail.`;
    return BALANCE_DEDUCTING_LEAVE_TYPES.includes(type)
      ? ` · ${balances[type] ?? 0} avail.`
      : "";
  };
  const showPanel = Boolean(count) || usesCr;

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader className="flex-row items-baseline justify-between">
        <CardTitle>{edit ? "Edit Leave" : "Take Leave"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          action={async (fd) => {
            const result = await recordLeave(fd);
            if (!toastResult(result, edit ? "Leave updated" : "Leave recorded")) return;
            router.push(edit ? `/timeline/${result.data?.id}` : "/timeline?filter=LEAVE");
          }}
          className="grid gap-3"
        >
          {edit && <input type="hidden" name="replacesEventId" value={edit.eventId} />}
          <input type="hidden" name="leaveType" value={leaveType} />
          <input type="hidden" name="usesCr" value={usesCr ? "true" : "false"} />
          <input type="hidden" name="duration" value={effectiveDuration} />
          {usesCr &&
            crPlan?.allocations.map((a) => (
              <input
                key={a.creditEventId}
                type="hidden"
                name="crCreditEventIds"
                value={a.creditEventId}
              />
            ))}

          <div className="grid gap-1">
            <Label htmlFor="leave-type" required>
              Leave type
            </Label>
            <Select
              id="leave-type"
              name="leaveSelection"
              required
              className="h-11"
              value={selection}
              onChange={(e) => setSelection(e.target.value as LeaveSelection)}
            >
              <option value="USE_CR">
                {USE_CR_LABEL}
                {selectedBalance("USE_CR")}
              </option>
              {LEAVE_TYPES_FORM.map((type) => (
                <option key={type} value={type}>
                  {leaveTypeLabel(type, t)}
                  {selectedBalance(type)}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-1">
            <Label id="leave-dates-label" required>
              Dates
            </Label>
            <div
              className={cn(
                "grid gap-2",
                singleDay && start && "grid-cols-[minmax(0,1fr)_7rem]",
              )}
            >
              <DateRangePicker
                aria-labelledby="leave-dates-label"
                aria-required
                startName="startDate"
                endName="endDate"
                required
                placeholder="Pick leave dates"
                className="h-11"
                defaultStart={edit?.startDate}
                defaultEnd={edit?.endDate}
                closeOnSelect={false}
                onRangeChange={(s, e) => {
                  setStartDate(s);
                  setEndDate(e);
                  if (s && e && s !== e) setDuration("FULL");
                }}
              />
              {singleDay && start && (
                <Select
                  aria-label="Duration"
                  className="h-11"
                  value={effectiveDuration}
                  onChange={(e) => setDuration(e.target.value as LeaveDurationValue)}
                >
                  <option value="FULL">Full day</option>
                  <option value="FIRST_HALF">First half</option>
                  <option value="SECOND_HALF">Second half</option>
                </Select>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Tap the same day twice for a single day.
            </p>
          </div>

          {showPanel && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                "rounded-xl border bg-muted/40 p-2 text-sm",
                insufficient ? "border-destructive/50" : "border-border",
              )}
            >
              {count && (
                <>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-medium">
                      {t("leave.daysOf", {
                        count: count.days,
                        type: usesCr ? domainLabel("CR", t) : leaveTypeShortLabel(selection as LeaveType, t),
                      })}
                    </span>
                    {available != null && (
                      <span className="text-xs text-muted-foreground">
                        Balance {available} → {available - count.days} day
                        {Math.abs(available - count.days) === 1 ? "" : "s"}
                      </span>
                    )}
                  </p>
                  {available != null && count.days > available && (
                    <p className="text-xs text-destructive">
                      Not enough balance for these dates.
                    </p>
                  )}
                  {count.excludedDays.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Not counted (rest day/holiday):{" "}
                      {count.excludedDays
                        .map((d) => formatShortDate(parseLocalDateValue(d) ?? d))
                        .join(", ")}
                    </p>
                  )}
                  {!deducts && !usesCr && (
                    <p className="text-xs text-muted-foreground">
                      Does not deduct from your leave balance.
                    </p>
                  )}
                </>
              )}

              {usesCr && credits.length > 0 && (
                <div className={cn(count && "mt-2 border-t border-border pt-1")}>
                  <p className="text-xs text-muted-foreground">
                    CR credits, oldest expiry used first. Tick a credit to use it first.
                  </p>
                  {credits.map((c) => {
                    const planned = crPlan?.allocations.find(
                      (a) => a.creditEventId === c.creditEventId,
                    );
                    const expiry = calendarDate(c.expiresAt);
                    const expired = start && expiry ? expiry <= start : false;
                    return (
                      <label
                        key={c.creditEventId}
                        className={cn(
                          "flex min-h-11 items-center gap-2 text-sm",
                          expired ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={preferred.includes(c.creditEventId)}
                          disabled={expired}
                          onChange={(e) =>
                            setPreferred((prev) =>
                              e.target.checked
                                ? [...prev, c.creditEventId]
                                : prev.filter((id) => id !== c.creditEventId),
                            )
                          }
                          className="h-4 w-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <span className="flex-1">
                          {c.balance} day — worked{" "}
                          {c.earnedAt ? formatDate(c.earnedAt) : "—"}
                          {c.expiresAt && (
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              · {expired ? "expired by leave date" : `valid till ${formatDate(c.expiresAt)}`}
                            </span>
                          )}
                        </span>
                        {planned && (
                          <span className="text-xs font-medium text-primary">
                            Uses {planned.amount}
                          </span>
                        )}
                      </label>
                    );
                  })}
                  {crPlan && crPlan.shortfall > 0 && (
                    <p className="text-xs text-destructive">
                      {crPlan.shortfall} more CR day(s) needed for these dates.
                    </p>
                  )}
                </div>
              )}

              {usesCr && credits.length === 0 && (
                <p className={cn("text-sm text-destructive", count && "mt-1")}>
                  No CR credits available. Add CR from holiday work first.
                </p>
              )}
            </div>
          )}

          <div className="grid gap-1">
            <Label htmlFor="leave-reason">Reason (optional)</Label>
            <Textarea
              id="leave-reason"
              name="reason"
              rows={2}
              className="min-h-14 resize-y"
              defaultValue={edit?.reason ?? undefined}
            />
          </div>
          <SubmitButton
            className="h-11 w-full"
            pendingLabel={edit ? "Saving…" : "Submitting…"}
            disabled={!count || count.days === 0 || insufficient || (usesCr && credits.length === 0)}
          >
            {edit ? "Save changes" : "Submit Leave"}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
