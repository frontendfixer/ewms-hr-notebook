import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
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

// The version lives in package.json, which the release job in CI updates from Conventional Commits.
const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
// Railway and GitHub Actions both expose the commit being built.
const commit = (process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "").slice(0, 7);

const nextConfig: NextConfig = {
  // The /guide page reads docs/guide/*.md at runtime; keep them in a traced (standalone) build too.
  outputFileTracingIncludes: { "/guide": ["./docs/guide/*.md"] },
  turbopack: {},
  experimental: {
    agentUpgrade: "security",
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_APP_COMMIT: commit,
  },
};

export default withSerwist(nextConfig);
