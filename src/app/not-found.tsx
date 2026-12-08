import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/i18n/server";

// Shown for an unknown address and for `notFound()` (a deleted or foreign entry), in the user's language.
export default async function NotFound() {
  const t = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <FileQuestion className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold">{t("notFound.title")}</h1>
      <p className="max-w-xs text-sm text-muted-foreground">{t("notFound.body")}</p>
      <Link href="/home" className={buttonVariants()}>
        {t("notFound.home")}
      </Link>
    </main>
  );
}
