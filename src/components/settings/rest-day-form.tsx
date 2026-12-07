"use client";

import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateRestDay } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { weekdayNames } from "@/lib/rest-day";
import { useLocale } from "@/i18n/client";

export function RestDayForm({ restWeekday }: { restWeekday: number }) {
  const router = useRouter();
  const locale = useLocale();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Weekly rest day</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          action={async (fd) => {
            if (toastResult(await updateRestDay(fd), "Rest day saved")) router.refresh();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="restWeekday">Rest day</Label>
            <Select id="restWeekday" name="restWeekday" defaultValue={String(restWeekday)}>
              {weekdayNames(locale).map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Work on this day earns CR automatically, and it is skipped when
              counting CL and CR leave. Change it if your roster gives you a
              day other than Sunday. Saved entries keep their day counts until
              you edit them.
            </p>
          </div>
          <SubmitButton>Save</SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
