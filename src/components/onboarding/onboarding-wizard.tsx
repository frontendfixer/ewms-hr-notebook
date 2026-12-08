"use client";

import { useRef, useState, useTransition, type ComponentProps, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/localized-pickers";
import { completeOnboarding } from "@/actions/events";
import { UserAvatar } from "@/components/user-avatar";
import { toastResult } from "@/lib/action-toast";
import { DEFAULT_REST_WEEKDAY, weekdayNames } from "@/lib/rest-day";
import { useI18n } from "@/i18n/client";
import { DEFAULT_CR_EXPIRY_DAYS } from "@/lib/design-tokens";
import { leaveTypeShortLabel } from "@/lib/leave-types";
import { indiaDayStart } from "@/lib/utils";
import { formatLocalDateValue } from "@/lib/date-values";

const STEP_KEYS = ["onboarding.step.profile", "onboarding.step.pay", "onboarding.step.leave"] as const;

function Field({
  label,
  name,
  required,
  ...props
}: ComponentProps<typeof Input> & { label: string; name: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={name} required={required}>
        {label}
      </Label>
      <Input id={name} name={name} required={required} {...props} />
    </div>
  );
}

export function OnboardingWizard({
  userName,
  userImage,
}: {
  userName: string;
  userImage?: string | null;
}) {
  const { t, locale } = useI18n();
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const draft = useRef(new FormData());
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const [today] = useState(() => formatLocalDateValue(indiaDayStart()));

  function goTo(next: number) {
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    for (const [key, value] of fields) draft.current.set(key, value);
    if (step < STEP_KEYS.length - 1) {
      goTo(step + 1);
      return;
    }
    draft.current.set("autoLeaveCredits", String(fields.has("autoLeaveCredits")));
    startTransition(async () => {
      if (toastResult(await completeOnboarding(draft.current), t("onboarding.complete")))
        router.replace("/home");
    });
  }

  return (
    <Card className="w-full max-w-md p-4 sm:p-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <UserAvatar name={userName} image={userImage} size="sm" decorative />
        <span className="truncate">{t("onboarding.welcome", { name: userName })}</span>
      </div>
      <div className="mb-4 mt-3 flex gap-1" aria-hidden>
        {STEP_KEYS.map((key, i) => (
          <span
            key={key}
            className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>
      <p className="text-xs font-medium text-muted-foreground" aria-hidden>
        {t("onboarding.stepOf", { step: step + 1 })}
      </p>
      <h1 ref={heading} tabIndex={-1} className="my-1 text-2xl font-semibold tracking-tight">
        {t(STEP_KEYS[step])}
        <span className="sr-only">{t("onboarding.stepOfSr", { step: step + 1 })}</span>
      </h1>
      <p className="mb-4 text-xs text-muted-foreground" aria-hidden>
        <span className="text-destructive">*</span> {t("onboarding.requiredNote")}
      </p>
      {/* method="post" keeps a pre-hydration submit from putting fields in the URL. */}
      <form method="post" onSubmit={submit} className="space-y-4">
        <fieldset hidden={step !== 0} disabled={step !== 0} className="space-y-3">
          <Field
            label={t("common.name")}
            name="name"
            defaultValue={userName}
            autoComplete="name"
            pattern={".*\\S.*"}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("profile.designation")} name="designation" placeholder={t("onboarding.designationPlaceholder")} />
            <Field label={t("profile.department")} name="department" placeholder={t("onboarding.departmentPlaceholder")} />
          </div>
          <Field label={t("onboarding.joinDate")} name="joinDate" type="date" max={today} />
        </fieldset>
        <fieldset hidden={step !== 1} disabled={step !== 1} className="space-y-3">
          <p id="pay-hint" className="text-sm text-muted-foreground">
            {t("onboarding.payHint")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={t("settings.pay.payLevel")}
              name="payLevel"
              type="number"
              min={1}
              max={18}
              inputMode="numeric"
              aria-describedby="pay-hint"
              required
            />
            <Field
              label={t("onboarding.monthlyBasic")}
              name="basicPay"
              type="number"
              min={1}
              inputMode="numeric"
              aria-describedby="pay-hint"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="restWeekday" required>
              {t("settings.rest.title")}
            </Label>
            <Select
              id="restWeekday"
              name="restWeekday"
              defaultValue={DEFAULT_REST_WEEKDAY}
              aria-describedby="rest-hint"
            >
              {weekdayNames(locale).map((day, i) => (
                <option key={day} value={i}>
                  {day}
                </option>
              ))}
            </Select>
            <p id="rest-hint" className="text-xs text-muted-foreground">
              {t("onboarding.restHint")}
            </p>
          </div>
        </fieldset>
        <fieldset hidden={step !== 2} disabled={step !== 2 || pending} className="space-y-3">
          <p id="balance-hint" className="text-sm text-muted-foreground">
            {t("onboarding.balanceHint")}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Field
              label={leaveTypeShortLabel("CL", t)}
              name="clBalance"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.5}
              defaultValue={8}
              aria-describedby="balance-hint"
              required
            />
            <Field
              label={leaveTypeShortLabel("LAP", t)}
              name="lapBalance"
              type="number"
              inputMode="decimal"
              min={0}
              max={315}
              step={0.5}
              aria-describedby="balance-hint"
              required
            />
            <Field
              label={leaveTypeShortLabel("LHAP", t)}
              name="lhapBalance"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.5}
              aria-describedby="balance-hint"
              required
            />
          </div>
          <details className="rounded-xl border border-border px-3">
            <summary className="cursor-pointer py-3 text-sm font-medium">
              {t("onboarding.advancedLeave")}
            </summary>
            <div className="space-y-3 pb-3">
              <div className="space-y-1">
                <Label htmlFor="clEntitlement">{t("settings.pay.clEntitlement")}</Label>
                <Select name="clEntitlement" id="clEntitlement" defaultValue="8">
                  <option>8</option>
                  <option>10</option>
                </Select>
              </div>
              <Field
                label={t("onboarding.crValidity")}
                name="crExpiryDays"
                type="number"
                min={1}
                max={365}
                defaultValue={DEFAULT_CR_EXPIRY_DAYS}
              />
              <Label className="flex min-h-10 items-center gap-2">
                <input
                  type="checkbox"
                  name="autoLeaveCredits"
                  defaultChecked
                  className="size-4 accent-primary"
                />
                {t("settings.pay.autoCredit")}
              </Label>
            </div>
          </details>
        </fieldset>
        <div className="flex items-center justify-between border-t border-border pt-3">
          {step > 0 && (
            <Button type="button" variant="ghost" disabled={pending} onClick={() => goTo(step - 1)}>
              {t("common.back")}
            </Button>
          )}
          <Button type="submit" disabled={pending} className="ml-auto">
            {step < 2 ? (
              <>
                {t("onboarding.next")} <ArrowRight size={16} aria-hidden />
              </>
            ) : pending ? (
              t("onboarding.finishing")
            ) : (
              t("onboarding.finish")
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
