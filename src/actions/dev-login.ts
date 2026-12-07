"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { DEV_ACCOUNTS, isDevAccountKind, isDevLoginEnabled } from "@/lib/dev-login";

/**
 * Sign in as a fixed dev account without Google. Refuses unless isDevLoginEnabled(): development
 * mode, a database on this machine, and not switched off. The session is a real Better Auth
 * session, so everything after it (layouts, requireAdmin, keep-alive) behaves as for a real user.
 */
export async function devSignIn(kind: string): Promise<void> {
  if (!isDevLoginEnabled() || !isDevAccountKind(kind)) {
    throw new Error("Dev sign-in is not available");
  }
  const account = DEV_ACCOUNTS[kind];

  await prisma.user.upsert({
    where: { id: account.id },
    create: {
      id: account.id,
      email: account.email,
      name: account.name,
      emailVerified: true,
      role: account.role,
    },
    update: { role: account.role, banned: false, banReason: null, banExpires: null },
  });

  const { devAuth } = await import("@/lib/dev-auth");
  const ctx = await devAuth.$context;
  const { cookies: signed } = await ctx.test.login({ userId: account.id });
  const jar = await cookies();
  for (const c of signed) {
    jar.set(c.name, c.value, {
      httpOnly: c.httpOnly,
      secure: c.secure,
      sameSite: c.sameSite?.toLowerCase() as "lax" | "strict" | "none" | undefined,
      path: c.path,
      expires: c.expires ? new Date(c.expires * 1000) : undefined,
    });
  }
  redirect("/");
}
