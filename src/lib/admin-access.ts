// Who counts as an admin and what an admin may do. Pure, so the auth config,
// the server guards and the tests share one definition.
//
// Admins moderate accounts only: change roles, suspend, end sessions. They never
// see or touch another person's records, so everything else the plugin offers
// (impersonate, delete, get/update, passwords, listing users or their sessions,
// which would expose tokens, IPs and devices) is left out of the role. The
// admin overview reads accounts itself, and auth.ts switches the plugin's HTTP
// routes off, so these actions can only be reached through src/actions/admin.ts
// and its guards (see moderationRefusal).

import { createAccessControl } from "better-auth/plugins/access";

export const ADMIN_ROLE = "admin";
export const USER_ROLE = "user";

const statements = {
  user: ["set-role", "ban"],
  session: ["revoke"],
} as const;

export const adminAccess = createAccessControl(statements);

export const adminRoles = {
  [ADMIN_ROLE]: adminAccess.newRole({
    user: ["set-role", "ban"],
    session: ["revoke"],
  }),
  [USER_ROLE]: adminAccess.newRole({ user: [], session: [] }),
};

/**
 * `role` is a string, or several joined with commas ("admin,user"). Split the
 * way Better Auth splits it (no trimming), so we never admit someone whose
 * calls the plugin would then refuse.
 */
export function isAdminRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return role.split(",").includes(ADMIN_ROLE);
}

/** A ban counts until its expiry; an expired one is lifted at the user's next sign-in. */
export function isBanActive(
  user: { banned?: boolean | null; banExpires?: Date | null },
  now: Date = new Date(),
): boolean {
  if (!user.banned) return false;
  return !user.banExpires || user.banExpires.getTime() > now.getTime();
}

export type ModerationAction = "make-admin" | "remove-admin" | "suspend";

/**
 * Rules every moderation action must pass, as the message to show when one is
 * refused (null when it is fine). Locking yourself out, or leaving the app
 * without an admin, can only be repaired in the database.
 */
export function moderationRefusal(input: {
  action: ModerationAction;
  actorId: string;
  targetId: string;
  targetIsAdmin: boolean;
  targetBanned?: boolean;
  /** Admins in the system right now. */
  adminCount: number;
}): string | null {
  const { action, actorId, targetId, targetIsAdmin, targetBanned, adminCount } = input;
  if (actorId === targetId) {
    return action === "suspend"
      ? "You can't suspend yourself"
      : "You can't change your own role. Ask another admin.";
  }
  if (action === "make-admin" && targetBanned) {
    return "Unsuspend this user before making them an admin";
  }
  if (action === "suspend" && targetIsAdmin) {
    return "Remove their admin role before suspending them";
  }
  if (action === "remove-admin" && targetIsAdmin && adminCount <= 1) {
    return "There must be at least one admin";
  }
  return null;
}
