/**
 * The running build's version, inlined at build time by `next.config.ts` (the
 * semver comes from package.json, which the release job in CI updates when a
 * merge to main contains a releasable Conventional Commit, see README).
 */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";

/** Short commit hash of the build, or "" when the host doesn't expose one (local builds). */
export const APP_COMMIT = process.env.NEXT_PUBLIC_APP_COMMIT ?? "";

/** "v1.2.3", for display. */
export const APP_VERSION_LABEL = `v${APP_VERSION}`;
