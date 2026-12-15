"use client";

import { claimStatusLabel } from "@/lib/design-tokens";
import { useI18n } from "@/i18n/client";
import type { Translator } from "@/i18n/translate";
import { cn, formatCurrency, indiaDayStart } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { DatePicker, Label } from "@/components/localized-pickers";
import { revertClaimStatus, transitionClaimStatus } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { formatLocalDateValue } from "@/lib/date-values";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Undo2 } from "lucide-react";
import { keepFormValues } from "@/lib/keep-form-values";

type ClaimStatus =
  | "DRAFT"
  | "BILL_SUBMITTED"
  | "PASSED"
  | "PAID"
  | "VOIDED";

const steps: ClaimStatus[] = [
  "DRAFT",
  "BILL_SUBMITTED",
  "PASSED",
  "PAID",
];

/** The first step is a fact (entries exist), not a pending state. */
function stepLabel(step: ClaimStatus, t: Translator) {
  return step === "DRAFT" ? t("claim.step.recorded") : claimStatusLabel(step, t);
}

/** The steps a person can mark; the first step ("entries recorded") is never marked. */
type StepAction = "BILL_SUBMITTED" | "PASSED" | "PAID";

export type StepDetail = { date?: string; note?: string };

export function StatusTimeline({
  claimEventId,
  currentStatus,
  outstanding,
  shortPaid = 0,
  stepDetails = {},
}: {
  claimEventId: string;
  currentStatus: ClaimStatus;
  /** Amount still to be received; prefilled when marking paid. */
  outstanding: number;
  shortPaid?: number;
  stepDetails?: Partial<Record<ClaimStatus, StepDetail>>;
}) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [pending, startTransition] = useTransition();
  const currentIdx = steps.indexOf(currentStatus);
  const today = formatLocalDateValue(indiaDayStart());

  const [undoOpen, setUndoOpen] = useState(false);

  const undo = () => {
    startTransition(async () => {
      const result = await revertClaimStatus(claimEventId);
      setUndoOpen(false);
      if (toastResult(result, t("claim.undone"))) {
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-0">
      {steps.map((step, idx) => {
        const done = idx <= currentIdx;
        const isNext = idx === currentIdx + 1;
        const detail = stepDetails[step];
        return (
          <div key={step} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-medium",
                  done
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-muted bg-muted text-muted-foreground",
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={cn(
                    "w-0.5 min-h-4 flex-1",
                    idx < currentIdx ? "bg-emerald-500" : "bg-muted",
                  )}
                />
              )}
            </div>
            <div className="min-w-0 flex-1 pb-4">
              <p
                className={cn(
                  "text-sm font-medium leading-7",
                  done ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {stepLabel(step, t)}
              </p>
              {done && detail && (detail.date || detail.note) && (
                <p className="text-xs text-muted-foreground">
                  {[detail.date, detail.note].filter(Boolean).join(" · ")}
                </p>
              )}
              {step === "PAID" && shortPaid > 0 && (
                <p className="text-xs font-medium text-destructive">
                  {t("claim.shortPaidBy", { amount: formatCurrency(shortPaid, locale) })}
                </p>
              )}
              {isNext && (
                <form
                  className="mt-2 space-y-2 rounded-xl border border-border p-3"
                  onReset={keepFormValues}
                  action={async (fd) => {
                    const result = await transitionClaimStatus(fd);
                    if (toastResult(result, t(`claim.action.marked.${step as StepAction}`))) {
                      router.refresh();
                    }
                  }}
                >
                  <input type="hidden" name="claimEventId" value={claimEventId} />
                  <input type="hidden" name="toStatus" value={step} />
                  {step === "BILL_SUBMITTED" && (
                    <div>
                      <Label htmlFor="billNumber">{t("claim.field.bill")}</Label>
                      <Input id="billNumber" name="billNumber" />
                    </div>
                  )}
                  {step === "PAID" && (
                    <PaymentFields idPrefix="paid" amount={outstanding} today={today} t={t} />
                  )}
                  <SubmitButton
                    size="sm"
                    disabled={pending}
                    pendingLabel={t("common.saving")}
                    className="h-10 w-full sm:w-auto"
                  >
                    {t(`claim.action.mark.${step as StepAction}`)}
                  </SubmitButton>
                </form>
              )}
            </div>
          </div>
        );
      })}
      {currentStatus === "PAID" && shortPaid > 0 && (
        <form
          className="mb-3 space-y-2 rounded-xl border border-border p-3"
          onReset={keepFormValues}
          action={async (fd) => {
            const result = await transitionClaimStatus(fd);
            if (toastResult(result, t("claim.action.recordedBalance"))) {
              router.refresh();
            }
          }}
        >
          <input type="hidden" name="claimEventId" value={claimEventId} />
          <input type="hidden" name="toStatus" value="PAID" />
          <PaymentFields idPrefix="balance" amount={shortPaid} today={today} t={t} />
          <SubmitButton
            size="sm"
            disabled={pending}
            pendingLabel={t("common.saving")}
            className="h-10 w-full sm:w-auto"
          >
            {t("claim.action.recordBalance")}
          </SubmitButton>
        </form>
      )}
      {currentIdx > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-10"
          onClick={() => setUndoOpen(true)}
          disabled={pending}
        >
          <Undo2 className="h-4 w-4" />
          {t("claim.undoStep")}
        </Button>
      )}
      <ConfirmDialog
        open={undoOpen}
        onOpenChange={setUndoOpen}
        title={t("claim.undoTitle")}
        description={t("claim.undoConfirm")}
        cancelLabel={t("common.cancel")}
        confirmLabel={t("claim.undoStep")}
        pendingLabel={t("common.saving")}
        pending={pending}
        onConfirm={undo}
      />
    </div>
  );
}

/** Amount, date and reference for a payment: the first one, or a later balance. */
function PaymentFields({
  idPrefix,
  amount,
  today,
  t,
}: {
  idPrefix: string;
  amount: number;
  today: string;
  t: Translator;
}) {
  return (
    <>
      <div>
        <Label htmlFor={`${idPrefix}-amount`}>{t("claim.field.received")}</Label>
        <Input
          id={`${idPrefix}-amount`}
          name="amount"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.01}
          defaultValue={amount}
          required
        />
      </div>
      <div>
        <Label>{t("claim.field.paidOn")}</Label>
        <DatePicker name="paymentDate" defaultValue={today} />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-reference`}>{t("claim.field.reference")}</Label>
        <Input
          id={`${idPrefix}-reference`}
          name="paymentReference"
          placeholder={t("claim.field.referencePlaceholder")}
        />
      </div>
    </>
  );
}
