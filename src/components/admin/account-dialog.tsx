"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { LogOut, ShieldCheck, ShieldOff, UserCheck, UserX, X, type LucideIcon } from "lucide-react";
import { banUser, revokeUserSessions, setUserAdmin, unbanUser } from "@/actions/admin";
import { toastResult } from "@/lib/action-toast";
import type { ActionResult } from "@/actions/events";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Same cap as the server (src/actions/admin.ts), so nothing typed is silently cut. */
const MAX_REASON_LENGTH = 300;

/** Results heading on the page: where focus lands if the account's row is gone after a change. */
export const ADMIN_RESULTS_ID = "admin-results";

/** Account-only facts, already formatted on the server (dates in the app's time zone). */
export type AccountSummary = {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  banned: boolean;
  banReason: string | null;
  /** Formatted suspension end, or null when it has none. */
  banUntil: string | null;
  joined: string;
  /** Formatted latest update of an active session, or null when there is none. */
  lastActive: string | null;
  activeSessions: number;
  /** Items the person added: counts only, never what they are. */
  itemsMonth: number;
  itemsYear: number;
  itemsAll: number;
  /** Formatted date the latest item was recorded, or null when there is none. */
  lastItem: string | null;
};

type Kind = "make-admin" | "remove-admin" | "suspend" | "unsuspend" | "sign-out";

type ActionCopy = {
  label: string;
  icon: LucideIcon;
  title: string;
  consequence: string;
  verb: string;
  pending: string;
  success: string;
  destructive?: boolean;
};

function copyFor(kind: Kind, account: AccountSummary): ActionCopy {
  const n = account.activeSessions;
  switch (kind) {
    case "make-admin":
      return {
        label: "Make admin",
        icon: ShieldCheck,
        title: "Make this account an admin?",
        consequence:
          "They'll be able to make or remove admins, suspend accounts and sign people out. Admins never see anyone's records.",
        verb: "Make admin",
        pending: "Making admin…",
        success: "Now an admin",
      };
    case "remove-admin":
      return {
        label: "Remove admin access",
        icon: ShieldOff,
        title: "Remove admin access?",
        consequence:
          "They lose the Admin section straight away. Their account and records are unchanged.",
        verb: "Remove admin access",
        pending: "Removing admin access…",
        success: "Admin access removed",
      };
    case "suspend":
      return {
        label: "Suspend account",
        icon: UserX,
        title: "Suspend this account?",
        consequence:
          "They're signed out of every device immediately and can't sign in again until an admin lifts the suspension. Their records are kept.",
        verb: "Suspend account",
        pending: "Suspending…",
        success: "Account suspended",
        destructive: true,
      };
    case "unsuspend":
      return {
        label: "Lift suspension",
        icon: UserCheck,
        title: "Lift the suspension?",
        consequence: "They can sign in again straight away.",
        verb: "Lift suspension",
        pending: "Lifting suspension…",
        success: "Suspension lifted",
      };
    case "sign-out":
      return {
        label: "Sign out everywhere",
        icon: LogOut,
        title: "Sign out of every device?",
        consequence: `${n === 1 ? "Their 1 active session ends" : `All ${n} active sessions end`} now. They can sign in again.`,
        verb: "Sign out everywhere",
        pending: "Signing out…",
        success: "Signed out everywhere",
        destructive: true,
      };
  }
}

function runAction(kind: Kind, userId: string, reason: string): Promise<ActionResult> {
  switch (kind) {
    case "make-admin":
      return setUserAdmin(userId, true);
    case "remove-admin":
      return setUserAdmin(userId, false);
    case "suspend":
      return banUser(userId, reason);
    case "unsuspend":
      return unbanUser(userId);
    case "sign-out":
      return revokeUserSessions(userId);
  }
}

function focusResults() {
  document.getElementById(ADMIN_RESULTS_ID)?.focus();
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

/**
 * One account's moderation surface, opened from its row. The row (server
 * rendered) is passed in as children and becomes the dialog's trigger, so the
 * list keeps a single tab stop per account.
 */
export function AccountDialog({
  account,
  isSelf,
  adminCount,
  triggerClassName,
  children,
}: {
  account: AccountSummary;
  isSelf: boolean;
  /** Admins in the whole system. */
  adminCount: number;
  triggerClassName?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<Kind | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const actionRefs = useRef<Partial<Record<Kind, HTMLButtonElement | null>>>({});
  const returnTo = useRef<Kind | null>(null);
  const ids = useId();

  // A change can remove this row (e.g. lifting a suspension under "Suspended").
  // The dialog has already handed focus back to the row by then, so once the row
  // is gone focus falls to the page body: put it on the results line instead.
  // (Skipped when focus is somewhere real, as after clicking a filter or page link.)
  useEffect(
    () => () => {
      queueMicrotask(() => {
        if (document.activeElement === document.body || !document.activeElement) focusResults();
      });
    },
    [],
  );

  // Moving between the action list and a confirmation swaps the content in
  // place; keep focus where the user expects it.
  useEffect(() => {
    if (!open) return;
    if (confirming) {
      cancelRef.current?.focus();
    } else if (returnTo.current) {
      actionRefs.current[returnTo.current]?.focus();
      returnTo.current = null;
    }
  }, [confirming, open]);

  const reset = () => {
    setConfirming(null);
    setReason("");
    setError(null);
    returnTo.current = null;
  };

  const onOpenChange = (next: boolean) => {
    if (pending && !next) return; // Don't hide a change that is still being made.
    setOpen(next);
    if (!next) reset();
  };

  const blockedReason = (kind: Kind): string | null => {
    if (isSelf) return "You can't moderate your own account.";
    if (kind === "remove-admin" && adminCount <= 1)
      return "This is the only admin. Make someone else an admin first.";
    if (kind === "suspend" && account.isAdmin) return "Remove admin access before suspending.";
    if (kind === "sign-out" && account.activeSessions === 0) return "No active sessions to end.";
    return null;
  };

  const kinds: Kind[] = [
    account.isAdmin ? "remove-admin" : "make-admin",
    account.banned ? "unsuspend" : "suspend",
    "sign-out",
  ];

  const choose = (kind: Kind) => {
    setError(null);
    setConfirming(kind);
  };

  const cancel = () => {
    returnTo.current = confirming;
    setError(null);
    setConfirming(null);
  };

  const confirm = () => {
    if (!confirming || pending) return;
    const kind = confirming;
    const copy = copyFor(kind, account);
    setError(null);
    startTransition(async () => {
      const result = await runAction(kind, account.id, reason);
      if (toastResult(result, copy.success)) {
        setOpen(false);
        reset();
        // The row may have left the list (filters) by the time the refresh lands.
        setTimeout(() => {
          if (!triggerRef.current?.isConnected) focusResults();
        }, 0);
      } else {
        // Keep the dialog and whatever was typed; show why it failed.
        setError(result.ok ? null : result.error);
      }
    });
  };

  const copy = confirming ? copyFor(confirming, account) : null;
  const statusText = pending && copy ? copy.pending : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger ref={triggerRef} className={triggerClassName}>
        {children}
      </DialogTrigger>
      <DialogContent
        // The dialog is portalled to <body>, outside the admin layout's lang="en" wrapper.
        lang="en"
        // Escape and outside presses go through onOpenChange, which ignores them while pending.
        finalFocus={() => {
          if (triggerRef.current?.isConnected) return true;
          focusResults();
          return false;
        }}
      >
        <div className="flex items-start gap-3 px-4 pt-3 lg:px-5 lg:pt-1">
          <div className="min-w-0 flex-1">
            <DialogTitle className="break-words">{account.name}</DialogTitle>
            <DialogDescription className="break-all">{account.email}</DialogDescription>
          </div>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2 h-11 w-11 shrink-0"
              />
            }
            aria-label="Close"
            disabled={pending}
          >
            <X className="h-5 w-5" aria-hidden />
          </DialogClose>
        </div>

        <dl className="mx-4 mt-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-muted/60 p-3 lg:mx-5">
          <Fact label="Access">{account.isAdmin ? "Admin" : "Member"}</Fact>
          <Fact label="Joined">{account.joined}</Fact>
          <Fact label="Active sessions">{account.activeSessions}</Fact>
          <Fact label="Last session activity">{account.lastActive ?? "No active sessions"}</Fact>
          <Fact label="Items this month">{account.itemsMonth}</Fact>
          <Fact label="Items this year">{account.itemsYear}</Fact>
          <Fact label="Items, all time">{account.itemsAll}</Fact>
          <Fact label="Last item added">{account.lastItem ?? "Never"}</Fact>
          {account.banned && (
            <>
              <Fact label="Suspension">
                  {account.banUntil ? `Until ${account.banUntil}` : "Until an admin lifts it"}
                </Fact>
              <Fact label="Reason">{account.banReason || "None given"}</Fact>
            </>
          )}
        </dl>

        <p role="status" aria-live="polite" className="sr-only">
          {statusText}
        </p>

        {!copy ? (
          <div className="mt-4 space-y-2 px-4 lg:px-5">
            <h3 className="text-xs font-semibold text-muted-foreground">Account access</h3>
            {isSelf && (
              <p className="rounded-xl border border-border/60 p-3 text-sm text-muted-foreground">
                You can&apos;t moderate your own account. Ask another admin.
              </p>
            )}
            <ul className="space-y-2">
              {kinds.map((kind) => {
                const c = copyFor(kind, account);
                const blocked = blockedReason(kind);
                const noteId = `${ids}-${kind}-note`;
                const Icon = c.icon;
                return (
                  <li key={kind}>
                    <Button
                      ref={(el) => {
                        actionRefs.current[kind] = el;
                      }}
                      type="button"
                      variant="outline"
                      className={cn(
                        "h-auto min-h-11 w-full justify-start whitespace-normal py-2.5 text-left",
                        c.destructive && !blocked && "text-destructive",
                      )}
                      disabled={!!blocked || pending}
                      aria-describedby={blocked && !isSelf ? noteId : undefined}
                      onClick={() => choose(kind)}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden />
                      {c.label}
                    </Button>
                    {blocked && !isSelf && (
                      <p id={noteId} className="mt-1 px-1 text-xs text-muted-foreground">
                        {blocked}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div
            className="mt-4 space-y-3 px-4 lg:px-5"
            role="group"
            aria-labelledby={`${ids}-confirm-title`}
          >
            <div className="space-y-1">
              <h3 id={`${ids}-confirm-title`} className="text-sm font-semibold">
                {copy.title}
              </h3>
              <p className="break-all text-sm font-medium">{account.email}</p>
              <p className="text-sm text-muted-foreground">{copy.consequence}</p>
            </div>

            {confirming === "suspend" && (
              <div className="space-y-1.5">
                <Label htmlFor={`${ids}-reason`}>Reason for admins (optional)</Label>
                <Textarea
                  id={`${ids}-reason`}
                  value={reason}
                  maxLength={MAX_REASON_LENGTH}
                  rows={3}
                  disabled={pending}
                  aria-describedby={`${ids}-reason-hint`}
                  onChange={(e) => setReason(e.target.value)}
                />
                <p id={`${ids}-reason-hint`} className="text-xs text-muted-foreground">
                  Only admins see this. {reason.length}/{MAX_REASON_LENGTH}
                </p>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                {error}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                ref={cancelRef}
                type="button"
                variant="outline"
                className="h-11"
                disabled={pending}
                onClick={cancel}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={copy.destructive ? "destructive" : "default"}
                // aria-disabled, not disabled: a disabled button drops focus out of the dialog.
                className={cn("h-11", pending && "cursor-wait opacity-60")}
                aria-disabled={pending}
                onClick={confirm}
              >
                {pending ? copy.pending : copy.verb}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
