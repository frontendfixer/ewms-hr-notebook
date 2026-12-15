import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, ensureProfile } from "@/lib/auth-server";
import { BrandDisclaimer, Logo } from "@/components/brand/logo";
import { getT } from "@/i18n/server";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const profile = await ensureProfile(session.user.id);
  if (profile.onboardingDone) redirect("/home");
  const t = await getT();

  return (
    <main className="flex min-h-dvh flex-col items-center bg-gradient-to-b from-primary/5 to-background px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6">
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-5">
        <Logo className="w-full max-w-md" size="md" tagline={t("brand.tagline")} href={null} />
        <OnboardingWizard
          userName={session.user.name}
          userImage={session.user.image}
        />
        {/* A new tab, so the half-filled wizard is not lost. */}
        <Link
          href="/guide#getting-started"
          target="_blank"
          rel="noopener"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("onboarding.guideLink")}
        </Link>
      </div>
      <BrandDisclaimer className="mt-6">{t("brand.disclaimer")}</BrandDisclaimer>
    </main>
  );
}
