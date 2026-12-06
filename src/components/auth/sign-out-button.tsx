"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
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
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const handleSignOut = () => {
    startTransition(async () => {
      if (scope === "all") await authClient.revokeSessions();
      await authClient.signOut({
        fetchOptions: {
          onSuccess: async () => {
            // Signing out on purpose: don't sign straight back in on the login page.
            forgetSignedInUser();
            await clearPrivateCaches();
            router.push("/login?signedout=1");
          },
        },
      });
    });
  };

  const label = scope === "all" ? "Sign out of all devices" : "Sign out";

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
            {pending ? "Signing out…" : label}
          </span>
        </AlertDialogTrigger>
      </Card>
    ) : (
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            variant="destructive"
            className={cn(fullWidth && "w-full", className)}
          />
        }
        disabled={pending}
      >
        <LogOut className="h-4 w-4" />
        {pending ? "Signing out…" : "Sign out"}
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
            {scope === "all" ? "Sign out of every device?" : "Sign out?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {scope === "all"
              ? "This ends every session of your account, including this one. You'll need to sign in again."
              : "You'll need to sign in again to see your notebook on this device."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            // Doesn't close the dialog: it stays up (and locked) until the redirect.
            onClick={handleSignOut}
          >
            {pending ? "Signing out…" : label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
