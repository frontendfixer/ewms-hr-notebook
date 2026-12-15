"use client";

import { Languages } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Switches the guide to the other language by reloading it with `?lang=`. It keeps the `#section` the
 * reader is at, which only the browser knows, so this is a client link. It does not touch the language
 * cookie: opening a shared guide in Hindi must not change what language the app itself is in.
 */
export function GuideLanguageLink({
  href,
  label,
  lang,
}: {
  href: string;
  label: string;
  /** Language code of the label text (the target language). */
  lang: string;
}) {
  return (
    <a
      href={href}
      lang={lang}
      onClick={(event) => {
        if (window.location.hash) event.currentTarget.hash = window.location.hash;
      }}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-11")}
    >
      <Languages className="h-4 w-4" aria-hidden />
      {label}
    </a>
  );
}
