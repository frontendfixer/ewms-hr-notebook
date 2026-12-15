// The guide scripts create fictional users and data. They may only ever do that in a throwaway
// database on this machine whose name says so, never in the dev or the deployed one.
import { isLocalDatabase } from "../../src/lib/dev-login";

/** Throws unless `databaseUrl` is a loopback database whose name contains "guide". */
export function assertGuideDatabase(databaseUrl: string | undefined): asserts databaseUrl is string {
  if (!isLocalDatabase(databaseUrl)) {
    throw new Error("Refusing to run: DATABASE_URL is not a database on this machine.");
  }
  const name = new URL(databaseUrl as string).pathname.replace(/^\//, "");
  if (!name.toLowerCase().includes("guide")) {
    throw new Error(
      `Refusing to run: the database is called "${name}", and the guide scripts only use one with "guide" in its name.`,
    );
  }
}

/** The fictional account every screenshot shows. No real person, no real mailbox. */
export const DEMO_NAME = "Asha Demo";
export const DEMO_EMAIL_DOMAIN = "example.com";

export const GUIDE_USERS = {
  demo: { id: "guide-demo", email: `asha.demo@${DEMO_EMAIL_DOMAIN}` },
  freshEn: { id: "guide-new-en", email: `asha.new.en@${DEMO_EMAIL_DOMAIN}` },
  freshHi: { id: "guide-new-hi", email: `asha.new.hi@${DEMO_EMAIL_DOMAIN}` },
} as const;
