import Link from "next/link";
import { requireUserId } from "@/lib/auth-server";
import { getPaySettings } from "@/lib/pay-settings";
import { getCrExpiryDays } from "@/lib/services/event-service";
import { PaySettingsForm } from "@/components/settings/pay-settings-form";
import { RestDayForm } from "@/components/settings/rest-day-form";
import { getRestWeekday } from "@/lib/user-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";

export default async function SettingsPage() {
  const userId = await requireUserId();
  const t = await getT();
  const [pay, crExpiryDays, restWeekday] = await Promise.all([
    getPaySettings(userId),
    getCrExpiryDays(userId),
    getRestWeekday(userId),
  ]);

  return (
    <div className="mx-auto min-w-0 max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{t("nav.settings")}</h1>
      <PaySettingsForm
        basicPay={pay.basicPay}
        payLevel={pay.payLevel}
        daPercentOverride={pay.daPercentOverride}
        officialDaPercent={pay.officialDaPercentToday}
        taRateOverride={pay.taRateOverride}
        crExpiryDays={crExpiryDays}
        clEntitlement={pay.clEntitlement}
        autoLeaveCredits={pay.autoLeaveCredits}
      />
      <RestDayForm restWeekday={restWeekday} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("language.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">{t("language.description")}</p>
          <LanguageSwitcher />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings.appearanceTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            {t("settings.appearanceDescription")}
          </p>
          <ThemeToggle />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings.helpTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">{t("settings.helpDescription")}</p>
          <Link href="/guide" className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full")}>
            {t("settings.helpLink")}
          </Link>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings.accountTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            {t("settings.accountDescription")}
          </p>
          <div className="space-y-2">
            <SignOutButton fullWidth />
            <SignOutButton fullWidth scope="all" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
