"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useT } from "@/i18n/client";

// The app's own error page, in the user's language (Next's default one is English only). It sits below the
// root layout, so the translations are available; a failure of the root layout itself still shows Next's page.
// `retry` fetches the segment again (Next 16.2+); `reset` would only re-render what already failed.
export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <TriangleAlert className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold">{t("error.title")}</h1>
      <p className="max-w-xs text-sm text-muted-foreground">{t("error.body")}</p>
      <div className="flex gap-2">
        <Button onClick={() => retry()}>{t("error.retry")}</Button>
        <Link href="/home" className={buttonVariants({ variant: "outline" })}>
          {t("notFound.home")}
        </Link>
      </div>
    </main>
  );
}
