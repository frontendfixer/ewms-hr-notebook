"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/localized-pickers";
import { useI18n } from "@/i18n/client";
import { SubmitButton } from "@/components/ui/submit-button";
import { updatePaySettings } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import {
  calculateNda,
  dailyAllowanceRate,
  NDA_BASIC_PAY_CEILING,
  NDA_MAX_PAY_LEVEL,
} from "@/lib/calculations/allowances";
import { formatCurrency, formatCurrencyExact } from "@/lib/utils";
import { keepFormValues } from "@/lib/keep-form-values";

type PaySettingsFormProps = {
  basicPay: number;
  payLevel: number | null;
  daPercentOverride: number | null;
  officialDaPercent: number | null;
  taRateOverride: number | null;
  crExpiryDays: number;
  clEntitlement: number;
  autoLeaveCredits: boolean;
};

export function PaySettingsForm(props: PaySettingsFormProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [basicPayInput, setBasicPayInput] = useState(
    props.basicPay > 0 ? String(props.basicPay) : "",
  );
  const [payLevelInput, setPayLevelInput] = useState(
    props.payLevel != null ? String(props.payLevel) : "",
  );
  const [daOverrideInput, setDaOverrideInput] = useState(
    props.daPercentOverride != null ? String(props.daPercentOverride) : "",
  );

  const daPercent =
    daOverrideInput.trim() !== ""
      ? parseFloat(daOverrideInput)
      : (props.officialDaPercent ?? 0);

  const derived = useMemo(() => {
    const bp = parseFloat(basicPayInput);
    const level = parseInt(payLevelInput, 10);
    if (!Number.isFinite(daPercent)) return null;
    return {
      nda: Number.isFinite(bp) && bp > 0 ? calculateNda(bp, daPercent) : null,
      taRate: Number.isFinite(level) ? dailyAllowanceRate(level, daPercent) : null,
      level: Number.isFinite(level) ? level : null,
      cappedBasic: Number.isFinite(bp) && bp > NDA_BASIC_PAY_CEILING,
    };
  }, [basicPayInput, payLevelInput, daPercent]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("settings.pay.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onReset={keepFormValues}
          action={async (fd) => {
            const result = await updatePaySettings(fd);
            if (toastResult(result, t("settings.saved"))) router.refresh();
          }}
          className="space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="payLevel">{t("settings.pay.payLevel")}</Label>
              <Input
                id="payLevel"
                name="payLevel"
                type="number"
                inputMode="numeric"
                min={1}
                max={18}
                step={1}
                required
                value={payLevelInput}
                onChange={(e) => setPayLevelInput(e.target.value)}
                placeholder={t("settings.pay.payLevelPlaceholder")}
              />
            </div>
            <div>
              <Label htmlFor="basicPay">{t("settings.pay.basicPay")}</Label>
              <Input
                id="basicPay"
                name="basicPay"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={basicPayInput}
                onChange={(e) => setBasicPayInput(e.target.value)}
                placeholder={t("settings.pay.basicPayPlaceholder")}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="daPercentOverride">{t("settings.pay.da")}</Label>
            <Input
              id="daPercentOverride"
              name="daPercentOverride"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.01}
              value={daOverrideInput}
              onChange={(e) => setDaOverrideInput(e.target.value)}
              placeholder={
                props.officialDaPercent != null
                  ? t("settings.pay.daOfficial", { percent: props.officialDaPercent })
                  : t("settings.pay.daOfficialRate")
              }
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {props.officialDaPercent != null
                ? t("settings.pay.daHintCurrent", { percent: props.officialDaPercent })
                : t("settings.pay.daHint")}
            </p>
          </div>

          {derived && (derived.nda || derived.taRate) && (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {derived.nda && (
                <>
                  <p>
                    {t(derived.cappedBasic ? "settings.pay.ndaLineCapped" : "settings.pay.ndaLine", {
                      rate: formatCurrencyExact(derived.nda.hourlyRate, locale),
                      amount: formatCurrencyExact(derived.nda.amount, locale),
                      ceiling: formatCurrency(NDA_BASIC_PAY_CEILING, locale),
                    })}
                  </p>
                  {derived.level != null && derived.level > NDA_MAX_PAY_LEVEL && (
                    <p>{t("settings.pay.ndaLevelNote", { max: NDA_MAX_PAY_LEVEL })}</p>
                  )}
                </>
              )}
              {derived.taRate && (
                <p>{t("settings.pay.taLine", { rate: formatCurrency(derived.taRate, locale) })}</p>
              )}
            </div>
          )}

          <details className="rounded-xl border border-border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{t("settings.pay.advanced")}</summary>
            <div className="mt-4 space-y-4">
              <div>
                <Label htmlFor="taRateOverride">{t("settings.pay.taOverride")}</Label>
                <Input
                  id="taRateOverride"
                  name="taRateOverride"
                  type="number"
                  min={1}
                  step={1}
                  defaultValue={props.taRateOverride ?? ""}
                  placeholder={derived?.taRate ? t("settings.pay.taAuto", { rate: derived.taRate }) : t("settings.pay.auto")}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("settings.pay.taOverrideHint")}
                </p>
              </div>
              <div>
                <Label htmlFor="crExpiryDays">{t("settings.pay.crExpiry")}</Label>
                <Input
                  id="crExpiryDays"
                  name="crExpiryDays"
                  type="number"
                  min={1}
                  max={365}
                  defaultValue={props.crExpiryDays}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("settings.pay.crExpiryHint")}
                </p>
              </div>
              <div>
                <Label htmlFor="clEntitlement">{t("settings.pay.clEntitlement")}</Label>
                <Input
                  id="clEntitlement"
                  name="clEntitlement"
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  defaultValue={props.clEntitlement}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("settings.pay.clHint")}
                </p>
              </div>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="autoLeaveCredits"
                  defaultChecked={props.autoLeaveCredits}
                  className="mt-0.5 h-4 w-4 accent-primary"
                />
                <span>
                  {t("settings.pay.autoCredit")}
                  <span className="block text-xs text-muted-foreground">
                    {t("settings.pay.autoCreditHint")}
                  </span>
                </span>
              </label>
            </div>
          </details>

          <SubmitButton pendingLabel={t("common.saving")}>{t("common.save")}</SubmitButton>
        </form>
        <div className="mt-4 flex flex-col gap-2 text-sm">
          <Link href="/settings/holidays" className="text-primary hover:underline">
            {t("settings.pay.manageHolidays")}
          </Link>
          <Link href="/profile" className="text-primary hover:underline">
            {t("settings.pay.editProfile")}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
