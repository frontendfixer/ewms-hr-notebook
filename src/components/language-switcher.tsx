"use client";

import { useState, useTransition } from "react";
import { setLocale } from "@/actions/locale";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { useLocale, useT } from "@/i18n/client";
import { clearPrivateCaches } from "@/lib/clear-private-caches";
import { cn } from "@/lib/utils";

/**
 * Language choice as a segmented control. Each language is written in its own script, so it can be
 * found whichever language the page is in. Saves the choice in a cookie; Next re-renders the page
 * (and layouts) when a server action writes a cookie, so no manual refresh is needed.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const choose = (next: Locale) => {
    // aria-disabled, not disabled: keyboard focus stays on the button while saving.
    if (pending) return;
    setFailed(false);
    startTransition(async () => {
      try {
        // Also when it is the language already shown: that records an explicit choice, so it
        // survives a change of the browser's own language preference.
        await setLocale(next);
        // The service worker keeps copies of pages it has shown; they are in the old language.
        // Nothing to drop when the language did not change.
        if (next !== locale) await clearPrivateCaches();
      } catch {
        // Offline or the request failed: keep showing the language that is actually saved.
        setFailed(true);
      }
    });
  };

  return (
    <div className={className}>
      <div
        role="group"
        aria-label={t("language.switcherLabel")}
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
      >
        {LOCALES.map((code) => {
          const active = code === locale;
          return (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={active}
              aria-disabled={pending}
              onClick={() => choose(code)}
              className={cn(
                "min-h-9 rounded-lg px-3 text-sm font-medium transition-colors aria-disabled:opacity-70",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {LOCALE_NAMES[code]}
            </button>
          );
        })}
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {t("language.error")}
        </p>
      )}
    </div>
  );
}
