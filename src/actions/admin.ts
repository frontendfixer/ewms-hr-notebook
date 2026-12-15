"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import {
  ADMIN_ROLE,
  USER_ROLE,
  isAdminRole,
  isBanActive,
  moderationRefusal,
  type ModerationAction,
} from "@/lib/admin-access";
import { adminUserService } from "@/lib/services/admin-user-service";
import type { ActionResult } from "@/actions/events";

// Account moderation only. Every action re-checks the caller is an admin
// (requireAdmin) and applies moderationRefusal; Better Auth checks the role's
// permissions again. The plugin's own HTTP routes are disabled (see auth.ts), so
// this file is the only way in and its guards can't be skipped.

const MAX_REASON_LENGTH = 300;

/** A refusal with a message that is safe to show. */
class GuardError extends Error {}

type AuditEntry = { action: string; actorId: string; targetId: string };

/**
 * Runs `fn`, which returns what to log once it succeeded. One JSON line per
 * change goes to the server log: there is no audit table, but it answers "who
 * suspended or promoted whom, and when".
 */
async function run(fn: () => Promise<AuditEntry>): Promise<ActionResult> {
  try {
    const entry = await fn();
    console.info(JSON.stringify({ evt: "admin_action", ...entry, at: new Date().toISOString() }));
    revalidatePath("/admin");
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof GuardError || error instanceof APIError) {
      return { ok: false, error: error.message };
    }
    console.error(error);
    return { ok: false, error: "Couldn't do that right now — please try again" };
  }
}

async function loadTarget(userId: unknown) {
  if (typeof userId !== "string" || !userId) throw new GuardError("Choose a user");
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, banned: true, banExpires: true },
  });
  if (!target) throw new GuardError("That user no longer exists");
  return target;
}

async function guard(
  action: ModerationAction,
  actorId: string,
  target: { id: string; role: string | null; banned: boolean | null; banExpires: Date | null },
) {
  const refusal = moderationRefusal({
    action,
    actorId,
    targetId: target.id,
    targetIsAdmin: isAdminRole(target.role),
    targetBanned: isBanActive(target),
    adminCount: await adminUserService.countAdmins(),
  });
  if (refusal) throw new GuardError(refusal);
}

export async function setUserAdmin(userId: string, makeAdmin: boolean) {
  return run(async () => {
    const me = await requireAdmin();
    const target = await loadTarget(userId);
    await guard(makeAdmin ? "make-admin" : "remove-admin", me.id, target);
    await auth.api.setRole({
      body: { userId: target.id, role: makeAdmin ? ADMIN_ROLE : USER_ROLE },
      headers: await headers(),
    });
    // Two admins removing each other at the same moment both pass the count
    // above. If that left nobody, put the target back.
    if (!makeAdmin && (await adminUserService.countAdmins()) === 0) {
      await prisma.user.update({ where: { id: target.id }, data: { role: ADMIN_ROLE } });
      throw new GuardError("There must be at least one admin");
    }
    return { action: makeAdmin ? "make-admin" : "remove-admin", actorId: me.id, targetId: target.id };
  });
}

export async function banUser(userId: string, reason?: string) {
  return run(async () => {
    const me = await requireAdmin();
    const target = await loadTarget(userId);
    await guard("suspend", me.id, target);
    const banReason = typeof reason === "string" ? reason.trim().slice(0, MAX_REASON_LENGTH) : "";
    // Banning also deletes the user's sessions, so they are signed out everywhere.
    await auth.api.banUser({
      body: { userId: target.id, ...(banReason ? { banReason } : {}) },
      headers: await headers(),
    });
    return { action: "suspend", actorId: me.id, targetId: target.id };
  });
}

export async function unbanUser(userId: string) {
  return run(async () => {
    const me = await requireAdmin();
    const target = await loadTarget(userId);
    await auth.api.unbanUser({ body: { userId: target.id }, headers: await headers() });
    return { action: "unsuspend", actorId: me.id, targetId: target.id };
  });
}

export async function revokeUserSessions(userId: string) {
  return run(async () => {
    const me = await requireAdmin();
    const target = await loadTarget(userId);
    await auth.api.revokeUserSessions({
      body: { userId: target.id },
      headers: await headers(),
    });
    return { action: "revoke-sessions", actorId: me.id, targetId: target.id };
  });
}
