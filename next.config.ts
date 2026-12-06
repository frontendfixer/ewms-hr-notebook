import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // A new revision per build, so the stored offline page always matches the build's chunks.
  additionalPrecacheEntries: [{ url: "/offline", revision: randomUUID() }],
  // Not caching on in-app navigation: it would store signed-in pages that are never served back.
  // Not reloading when the connection returns either: it would wipe half-filled forms; the
  // /offline page reloads itself instead.
  cacheOnNavigation: false,
  reloadOnOnline: false,
  // Registered by <UpdatePrompt>, which also needs to hear about waiting updates.
  register: false,
  // The service worker is only built (and registered) for production builds.
  disable: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  turbopack: {},
};

export default withSerwist(nextConfig);
