"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Monitor, Moon, Sun } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { cn } from "@/lib/utils";

const options = [
  { value: "light", labelKey: "theme.light", icon: Sun },
  { value: "dark", labelKey: "theme.dark", icon: Moon },
  { value: "system", labelKey: "theme.system", icon: Monitor },
] as const satisfies readonly { value: string; labelKey: MessageKey; icon: unknown }[];

function useIsMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const t = useT();
  const mounted = useIsMounted();

  if (!mounted) {
    return (
      <div className={cn("grid grid-cols-3 gap-2", className)}>
        {options.map(({ value }) => (
          <div
            key={value}
            className="h-10 animate-pulse rounded-xl bg-muted"
            aria-hidden
          />
        ))}
      </div>
    );
  }

  return (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      {options.map(({ value, labelKey, icon: Icon }) => {
        const active = theme === value;
        return (
          <Button
            key={value}
            type="button"
            variant={active ? "default" : "outline"}
            className="h-10 gap-2"
            onClick={() => setTheme(value)}
            aria-pressed={active}
          >
            <Icon className="h-4 w-4" />
            {t(labelKey)}
          </Button>
        );
      })}
    </div>
  );
}
