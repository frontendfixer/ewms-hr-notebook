"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * Remember the language the user picked. The only place that writes the locale cookie: reading the
 * language never does. Anything that is not a supported language is ignored, so a forged request
 * cannot store arbitrary text. Writing a cookie in a server action makes Next re-render the current
 * page and invalidate its client-side router caches, so the caller needs no manual refresh.
 */
export async function setLocale(value: string): Promise<void> {
  if (!isLocale(value)) return;
  (await cookies()).set(LOCALE_COOKIE, value, {
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    // Only the server reads it.
    httpOnly: true,
  });
}
