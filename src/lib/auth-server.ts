import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdminRole, isBanActive } from "@/lib/admin-access";

// Layouts and pages both check the session; cache() keeps it to one lookup per request.
export const getSession = cache(async () => {
  // Page loads only read the session. Renewing it (database expiry AND cookie)
  // is the keep-alive route's job: a Server Component can't write the cookie, so
  // refreshing here would move the database expiry without the cookie and leave
  // the browser holding a cookie that dies on the old date.
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableRefresh: true },
  });
  // Suspending someone deletes their sessions, but a sign-in that was already in
  // flight can still land one afterwards (and a ban set in the database
  // deletes nothing): a suspended account never counts as signed in.
  if (session?.user && isBanActive(session.user)) return null;
  return session;
});

export async function requireUser() {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }
  return session.user;
}

/**
 * Gate for everything under /admin: pages, server actions and route handlers
 * each call it themselves (a layout is not re-checked on client navigation).
 * Anyone else gets a 404, so the section's existence isn't advertised. The role
 * is read from the database with every session lookup, so a demotion or ban
 * takes effect on the next request.
 */
export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdminRole(user.role)) notFound();
  return user;
}

export async function requireUserId() {
  const user = await requireUser();
  return user.id;
}

export async function ensureProfile(userId: string) {
  // upsert, not find-then-create: the layout and page can both run this on a
  // user's first visit, and the second create would hit the userId unique key.
  return prisma.userProfile.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}
