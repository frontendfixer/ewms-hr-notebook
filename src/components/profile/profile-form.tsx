"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/localized-pickers";
import { updateProfile } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { weekdayNames } from "@/lib/rest-day";
import { useI18n } from "@/i18n/client";
import { keepFormValues } from "@/lib/keep-form-values";

type ProfileFormProps = {
  name: string;
  personnelNo: string;
  designation: string;
  department: string;
  /** Weekly rest day as `Date.getDay()`. */
  restWeekday: number;
};

export function ProfileForm({
  name,
  personnelNo,
  designation,
  department,
  restWeekday,
}: ProfileFormProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onReset={keepFormValues}
      action={(formData) => {
        startTransition(async () => {
          if (toastResult(await updateProfile(formData), t("profile.saved"))) {
            router.refresh();
          }
        });
      }}
    >
      <div>
        <Label htmlFor="profile-name">{t("common.name")}</Label>
        <Input id="profile-name" name="name" defaultValue={name} required />
      </div>
      <div>
        <Label htmlFor="profile-personnel-no">{t("profile.personnelNo")}</Label>
        <Input
          id="profile-personnel-no"
          name="personnelNo"
          inputMode="numeric"
          autoComplete="off"
          maxLength={40}
          placeholder={t("profile.personnelNoPlaceholder")}
          defaultValue={personnelNo}
        />
      </div>
      <div>
        <Label htmlFor="profile-designation">{t("profile.designation")}</Label>
        <Input
          id="profile-designation"
          name="designation"
          defaultValue={designation}
        />
      </div>
      <div>
        <Label htmlFor="profile-department">{t("profile.department")}</Label>
        <Input
          id="profile-department"
          name="department"
          defaultValue={department}
        />
      </div>
      <div>
        <Label htmlFor="profile-rest-day">{t("settings.rest.title")}</Label>
        <Select
          id="profile-rest-day"
          name="restWeekday"
          defaultValue={String(restWeekday)}
        >
          {weekdayNames(locale).map((dayName, i) => (
            <option key={dayName} value={i}>
              {dayName}
            </option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("profile.restHint")}
        </p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? t("common.saving") : t("common.save")}
      </Button>
    </form>
  );
}
