// Dev-only sign-in that skips Google, so the app can be tried locally without an OAuth setup.
// Everything here is a guard or a constant; the sign-in itself is src/actions/dev-login.ts.
//
// It is on only when ALL of these hold, and a production build can never satisfy the first:
//   1. NODE_ENV is "development" (`next dev`; `next build` / `next start` are "production");
//   2. DATABASE_URL points at this machine. A remote database (a shared or production one) never
//      gets throwaway admin accounts and sessions made in it;
//   3. DEV_LOGIN is not "0" (a switch to turn it off locally).

import { ADMIN_ROLE, USER_ROLE } from "@/lib/admin-access";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isLocalDatabase(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    return LOOPBACK_HOSTS.has(new URL(databaseUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isDevLoginEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.NODE_ENV === "development" && env.DEV_LOGIN !== "0" && isLocalDatabase(env.DATABASE_URL)
  );
}

/** Fixed accounts, so a dev session survives restarts and the data stays between runs. */
export const DEV_ACCOUNTS = {
  user: { id: "dev-user", email: "dev@ewms.local", name: "Dev User", role: USER_ROLE },
  admin: { id: "dev-admin", email: "dev-admin@ewms.local", name: "Dev Admin", role: ADMIN_ROLE },
} as const;

export type DevAccountKind = keyof typeof DEV_ACCOUNTS;

export function isDevAccountKind(value: unknown): value is DevAccountKind {
  return typeof value === "string" && Object.hasOwn(DEV_ACCOUNTS, value);
}
