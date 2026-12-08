// A second Better Auth instance, used only to mint a real session for a dev account. The
// test-utils plugin is meant for a test-only instance, not the main config (src/lib/auth.ts), so
// it stays out of there. Same database and BETTER_AUTH_SECRET, so the cookie it signs is valid for
// the real `auth`. Imported only by src/actions/dev-login.ts, after the dev-login guard passes.

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { testUtils } from "better-auth/plugins";
import { prisma } from "@/lib/db";
import { SESSION_LIFETIME_SECONDS, SESSION_REFRESH_SECONDS } from "@/lib/session-policy";

export const devAuth = betterAuth({
  database: prismaAdapter(prisma, { provider: "mysql" }),
  session: { expiresIn: SESSION_LIFETIME_SECONDS, updateAge: SESSION_REFRESH_SECONDS },
  plugins: [testUtils()],
});
