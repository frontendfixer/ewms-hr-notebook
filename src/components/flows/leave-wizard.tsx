"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { DateRangePicker, Label } from "@/components/localized-pickers";
import { SubmitButton } from "@/components/ui/submit-button";
import { recordLeave } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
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
import { formatLocalShortDate, parseLocalDateValue } from "@/lib/date-values";
import { cn, formatDate, trimNumber } from "@/lib/utils";
import { keepFormValues } from "@/lib/keep-form-values";

type CrCredit = {
  creditEventId: string;
  balance: number;
  expiresAt: string | null;
  earnedAt: string | null;
};

export type LeaveSelection = "USE_CR" | LeaveType;

type LeaveBalances = Partial<Record<LeaveType, number>>;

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
  const { t, locale } = useI18n();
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
    // The option reads "Casual Leave (CL) · 6 avail."; types that don't deduct show no count.
    if (type === "USE_CR") return t("leaveForm.optionAvail", { name: t("leaveForm.useCr"), avail: trimNumber(totalCr) });
    const name = leaveTypeLabel(type, t);
    return BALANCE_DEDUCTING_LEAVE_TYPES.includes(type)
      ? t("leaveForm.optionAvail", { name, avail: trimNumber(balances[type] ?? 0) })
      : name;
  };
  const showPanel = Boolean(count) || usesCr;

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader className="flex-row items-baseline justify-between">
        <CardTitle>{edit ? t("leaveForm.editTitle") : t("quick.takeLeave")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onReset={keepFormValues}
          action={async (fd) => {
            const result = await recordLeave(fd);
            if (!toastResult(result, edit ? t("leaveForm.toast.updated") : t("leaveForm.toast.recorded"))) return;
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
              {t("leaveForm.type")}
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
                {selectedBalance("USE_CR")}
              </option>
              {LEAVE_TYPES_FORM.map((type) => (
                <option key={type} value={type}>
                  {selectedBalance(type)}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-1">
            <Label id="leave-dates-label" required>
              {t("leaveForm.dates")}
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
                placeholder={t("leaveForm.pickDates")}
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
                  aria-label={t("leaveForm.duration")}
                  className="h-11"
                  value={effectiveDuration}
                  onChange={(e) => setDuration(e.target.value as LeaveDurationValue)}
                >
                  <option value="FULL">{t("leaveForm.fullDay")}</option>
                  <option value="FIRST_HALF">{t("leave.half.first")}</option>
                  <option value="SECOND_HALF">{t("leave.half.second")}</option>
                </Select>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("leaveForm.rangeHint")}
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
                        {t("leaveForm.balanceChange", {
                          from: trimNumber(available),
                          to: trimNumber(available - count.days),
                          count: Math.abs(available - count.days),
                        })}
                      </span>
                    )}
                  </p>
                  {available != null && count.days > available && (
                    <p className="text-xs text-destructive">
                      {t("leaveForm.notEnough")}
                    </p>
                  )}
                  {count.excludedDays.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t("leaveForm.notCounted", {
                        dates: count.excludedDays
                          .map((d) => formatLocalShortDate(parseLocalDateValue(d) ?? new Date(d), locale))
                          .join(", "),
                      })}
                    </p>
                  )}
                  {!deducts && !usesCr && (
                    <p className="text-xs text-muted-foreground">
                      {t("leaveForm.noDeduct")}
                    </p>
                  )}
                </>
              )}

              {usesCr && credits.length > 0 && (
                <div className={cn(count && "mt-2 border-t border-border pt-1")}>
                  <p className="text-xs text-muted-foreground">
                    {t("leaveForm.crHelp")}
                  </p>
                  {credits.map((c) => {
                    const planned = crPlan?.allocations.find(
                      (a) => a.creditEventId === c.creditEventId,
                    );
                    const expiry = calendarDate(c.expiresAt);
                    const expired = start && expiry ? expiry <= start : false;
                    // The server only uses CR earned on or before the leave starts.
                    const earned = calendarDate(c.earnedAt);
                    const notYetEarned = !expired && start && earned ? earned > start : false;
                    const unusable = expired || notYetEarned;
                    return (
                      <label
                        key={c.creditEventId}
                        className={cn(
                          "flex min-h-11 items-center gap-2 text-sm",
                          unusable ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={preferred.includes(c.creditEventId)}
                          disabled={unusable}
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
                          {t("leaveForm.crWorked", {
                            count: c.balance,
                            date: c.earnedAt ? formatDate(c.earnedAt, locale) : "—",
                          })}
                          {(c.expiresAt || notYetEarned) && (
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              ·{" "}
                              {expired
                                ? t("leaveForm.crExpired")
                                : notYetEarned
                                  ? t("leaveForm.crNotYetEarned")
                                  : t("leaveForm.crValidTill", { date: formatDate(c.expiresAt!, locale) })}
                            </span>
                          )}
                        </span>
                        {planned && (
                          <span className="text-xs font-medium text-primary">
                            {t("leaveForm.crUses", { amount: trimNumber(planned.amount) })}
                          </span>
                        )}
                      </label>
                    );
                  })}
                  {crPlan && crPlan.shortfall > 0 && (
                    <p className="text-xs text-destructive">
                      {t("leaveForm.crShort", { count: crPlan.shortfall })}
                    </p>
                  )}
                </div>
              )}

              {usesCr && credits.length === 0 && (
                <p className={cn("text-sm text-destructive", count && "mt-1")}>
                  {t("leaveForm.noCr")}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-1">
            <Label htmlFor="leave-reason">{t("leaveForm.reason")}</Label>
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
            pendingLabel={edit ? t("common.saving") : t("leaveForm.submitting")}
            disabled={!count || count.days === 0 || insufficient || (usesCr && credits.length === 0)}
          >
            {edit ? t("common.saveChanges") : t("leaveForm.submit")}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
