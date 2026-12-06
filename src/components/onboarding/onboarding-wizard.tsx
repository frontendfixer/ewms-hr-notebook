"use client";

import { useRef, useState, useTransition, type ComponentProps, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { completeOnboarding } from "@/actions/events";
import { UserAvatar } from "@/components/user-avatar";
import { toastResult } from "@/lib/action-toast";
import { DEFAULT_REST_WEEKDAY, WEEKDAY_NAMES } from "@/lib/rest-day";
import { DEFAULT_CR_EXPIRY_DAYS } from "@/lib/design-tokens";

const steps = ["Your profile", "Pay & rest day", "Leave balances"];

/** Red asterisk for required fields; the input's `required` attribute is what screen readers announce. */
function RequiredMark() {
  return (
    <span aria-hidden className="text-destructive">
      {" "}*
    </span>
  );
}

function Field({
  label,
  name,
  required,
  ...props
}: ComponentProps<typeof Input> & { label: string; name: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={name}>
        {label}
        {required && <RequiredMark />}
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
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const draft = useRef(new FormData());
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const [today] = useState(() => new Date().toLocaleDateString("en-CA"));

  function goTo(next: number) {
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    for (const [key, value] of fields) draft.current.set(key, value);
    if (step < steps.length - 1) {
      goTo(step + 1);
      return;
    }
    draft.current.set("autoLeaveCredits", String(fields.has("autoLeaveCredits")));
    startTransition(async () => {
      if (toastResult(await completeOnboarding(draft.current), "Setup complete!"))
        router.replace("/home");
    });
  }

  return (
    <Card className="w-full max-w-md p-4 sm:p-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <UserAvatar name={userName} image={userImage} size="sm" decorative />
        <span className="truncate">Welcome, {userName}</span>
      </div>
      <div className="mb-4 mt-3 flex gap-1" aria-hidden>
        {steps.map((title, i) => (
          <span
            key={title}
            className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>
      <p className="text-xs font-medium text-muted-foreground" aria-hidden>
        Step {step + 1} of 3
      </p>
      <h1 ref={heading} tabIndex={-1} className="my-1 text-2xl font-semibold tracking-tight">
        {steps[step]}
        <span className="sr-only">, step {step + 1} of 3</span>
      </h1>
      <p className="mb-4 text-xs text-muted-foreground" aria-hidden>
        <span className="text-destructive">*</span> Required for setup
      </p>
      {/* method="post" keeps a pre-hydration submit from putting fields in the URL. */}
      <form method="post" onSubmit={submit} className="space-y-4">
        <fieldset hidden={step !== 0} disabled={step !== 0} className="space-y-3">
          <Field
            label="Name"
            name="name"
            defaultValue={userName}
            autoComplete="name"
            pattern={".*\\S.*"}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Designation" name="designation" placeholder="e.g. Technician" />
            <Field label="Department" name="department" placeholder="e.g. Electrical" />
          </div>
          <Field label="Date of joining" name="joinDate" type="date" max={today} />
        </fieldset>
        <fieldset hidden={step !== 1} disabled={step !== 1} className="space-y-3">
          <p id="pay-hint" className="text-sm text-muted-foreground">
            Use your latest payslip for night duty and travel allowance estimates.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Pay level (7th CPC)"
              name="payLevel"
              type="number"
              min={1}
              max={18}
              inputMode="numeric"
              aria-describedby="pay-hint"
              required
            />
            <Field
              label="Monthly basic pay (₹)"
              name="basicPay"
              type="number"
              min={1}
              inputMode="numeric"
              aria-describedby="pay-hint"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="restWeekday">
              Weekly rest day <RequiredMark />
            </Label>
            <Select
              id="restWeekday"
              name="restWeekday"
              defaultValue={DEFAULT_REST_WEEKDAY}
              aria-describedby="rest-hint"
            >
              {WEEKDAY_NAMES.map((day, i) => (
                <option key={day} value={i}>
                  {day}
                </option>
              ))}
            </Select>
            <p id="rest-hint" className="text-xs text-muted-foreground">
              Choose your rostered day for CR eligibility and leave counting.
            </p>
          </div>
        </fieldset>
        <fieldset hidden={step !== 2} disabled={step !== 2 || pending} className="space-y-3">
          <p id="balance-hint" className="text-sm text-muted-foreground">
            Enter today’s balances from your leave account in days. Enter 0 for an empty balance.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Field
              label="CL"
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
              label="LAP"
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
              label="LHAP"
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
              Advanced leave settings
            </summary>
            <div className="space-y-3 pb-3">
              <div className="space-y-1">
                <Label htmlFor="clEntitlement">Casual leave per year (days)</Label>
                <Select name="clEntitlement" id="clEntitlement" defaultValue="8">
                  <option>8</option>
                  <option>10</option>
                </Select>
              </div>
              <Field
                label="CR validity (days)"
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
                Credit leave automatically
              </Label>
            </div>
          </details>
        </fieldset>
        <div className="flex items-center justify-between border-t border-border pt-3">
          {step > 0 && (
            <Button type="button" variant="ghost" disabled={pending} onClick={() => goTo(step - 1)}>
              Back
            </Button>
          )}
          <Button type="submit" disabled={pending} className="ml-auto">
            {step < 2 ? (
              <>
                Next <ArrowRight size={16} aria-hidden />
              </>
            ) : pending ? (
              "Finishing…"
            ) : (
              "Finish setup"
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
