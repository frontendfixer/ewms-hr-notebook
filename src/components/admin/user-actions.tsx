"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { banUser, revokeUserSessions, setUserAdmin, unbanUser } from "@/actions/admin";
import { toastResult } from "@/lib/action-toast";

type UserActionsProps = {
  userId: string;
  name: string;
  isAdmin: boolean;
  banned: boolean;
  isSelf: boolean;
  activeSessions: number;
};

export function UserActions({
  userId,
  name,
  isAdmin,
  banned,
  isSelf,
  activeSessions,
}: UserActionsProps) {
  const [pending, startTransition] = useTransition();

  // You can't act on yourself: lock-outs are easy to cause and the server refuses them anyway.
  if (isSelf) return <p className="text-xs text-muted-foreground">This is you.</p>;

  const toggleAdmin = () => {
    const message = isAdmin
      ? `Remove admin access from ${name}?`
      : `Make ${name} an admin? They will be able to promote, suspend and sign out other users (never see anyone's records).`;
    if (!confirm(message)) return;
    startTransition(async () => {
      toastResult(
        await setUserAdmin(userId, !isAdmin),
        isAdmin ? "Admin access removed" : "Now an admin",
      );
    });
  };

  const toggleBan = () => {
    if (banned) {
      if (!confirm(`Let ${name} sign in again?`)) return;
      startTransition(async () => {
        toastResult(await unbanUser(userId), "Suspension lifted");
      });
      return;
    }
    const reason = prompt(
      `Suspend ${name}? They are signed out everywhere and can't sign in again.\n\nReason (optional, shown only to admins):`,
    );
    if (reason === null) return;
    startTransition(async () => {
      toastResult(await banUser(userId, reason), "Suspended");
    });
  };

  const signOutEverywhere = () => {
    if (!confirm(`Sign ${name} out of all devices? They can sign in again.`)) return;
    startTransition(async () => {
      toastResult(await revokeUserSessions(userId), "Signed out everywhere");
    });
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={isAdmin ? `Remove admin access from ${name}` : `Make ${name} an admin`}
        onClick={toggleAdmin}
      >
        {isAdmin ? "Remove admin" : "Make admin"}
      </Button>
      {/* Admins can't be suspended: say why in text, since a disabled button's tooltip never shows on touch. */}
      {isAdmin && !banned ? (
        <p className="self-center text-xs text-muted-foreground">
          Remove admin access before suspending.
        </p>
      ) : (
        <Button
          type="button"
          size="sm"
          variant={banned ? "outline" : "destructive"}
          disabled={pending}
          aria-label={banned ? `Lift suspension for ${name}` : `Suspend ${name}`}
          onClick={toggleBan}
        >
          {banned ? "Lift suspension" : "Suspend"}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending || activeSessions === 0}
        aria-label={`Sign ${name} out of all devices`}
        onClick={signOutEverywhere}
      >
        Sign out everywhere
      </Button>
    </div>
  );
}
