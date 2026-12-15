"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { clearPrivateCaches } from "@/lib/clear-private-caches";
import { forgetSignedInUser } from "@/lib/session-hint";

type SignOutButtonProps = {
  className?: string;
  fullWidth?: boolean;
  variant?: "button" | "row";
  /** "all" ends every session of this account (a lost phone, a shared device). */
  scope?: "device" | "all";
};

export function SignOutButton({
  className,
  fullWidth = false,
  variant = "button",
  scope = "device",
}: SignOutButtonProps) {
  const router = useRouter();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const handleSignOut = () => {
    startTransition(async () => {
      const failed = () => {
        // Offline or the server refused: say so and let them try again, rather than
        // leaving a locked dialog with nothing happening.
        toast.error(t("signOut.error"));
        setOpen(false);
      };
      try {
        if (scope === "all") {
          const revoked = await authClient.revokeSessions();
          if (revoked?.error) return failed();
        }
        const result = await authClient.signOut({
          fetchOptions: {
            onSuccess: async () => {
              // Signing out on purpose: don't sign straight back in on the login page.
              forgetSignedInUser();
              await clearPrivateCaches();
              router.push("/login?signedout=1");
            },
          },
        });
        if (result?.error) failed();
      } catch {
        failed();
      }
    });
  };

  const label = scope === "all" ? t("signOut.all") : t("common.signOut");

  const trigger =
    variant === "row" ? (
      <Card className="overflow-hidden">
        <AlertDialogTrigger
          disabled={pending}
          className={cn(
            "flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-destructive/5 active:bg-destructive/10 disabled:opacity-50",
            className,
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <LogOut className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <span className="text-sm font-medium text-destructive">
            {pending ? t("signOut.pending") : label}
          </span>
        </AlertDialogTrigger>
      </Card>
    ) : (
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            // Plain sign-out is the common action: solid. Signing out everywhere is the
            // heavier one, so it reads as secondary until you open its dialog.
            variant={scope === "all" ? "outline" : "destructive"}
            className={cn(
              fullWidth && "w-full",
              scope === "all" && "border-destructive/40 text-destructive hover:bg-destructive/10",
              className,
            )}
          />
        }
        disabled={pending}
      >
        <LogOut className="h-4 w-4" />
        {pending ? t("signOut.pending") : label}
      </AlertDialogTrigger>
    );

  return (
    <AlertDialog open={open} onOpenChange={(next, details) => {
        // Locked while signing out; the redirect closes it.
        if (pending) details.cancel();
        else setOpen(next);
      }}>
      {trigger}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {scope === "all" ? t("signOut.allTitle") : t("signOut.title")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {scope === "all" ? t("signOut.allDescription") : t("signOut.description")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            // Doesn't close the dialog: it stays up (and locked) until the redirect.
            onClick={handleSignOut}
          >
            {pending ? t("signOut.pending") : label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
