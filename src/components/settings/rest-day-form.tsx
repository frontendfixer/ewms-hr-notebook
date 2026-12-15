"use client";

import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Label } from "@/components/localized-pickers";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateRestDay } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { weekdayNames } from "@/lib/rest-day";
import { useI18n } from "@/i18n/client";
import { keepFormValues } from "@/lib/keep-form-values";

export function RestDayForm({ restWeekday }: { restWeekday: number }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("settings.rest.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onReset={keepFormValues}
          action={async (fd) => {
            if (toastResult(await updateRestDay(fd), t("settings.rest.saved"))) router.refresh();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="restWeekday">{t("settings.rest.label")}</Label>
            <Select id="restWeekday" name="restWeekday" defaultValue={String(restWeekday)}>
              {weekdayNames(locale).map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("settings.rest.hint")}
            </p>
          </div>
          <SubmitButton pendingLabel={t("common.saving")}>{t("common.save")}</SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
