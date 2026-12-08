import { describe, expect, it } from "vitest";
import { adminRoles, isAdminRole, isBanActive, moderationRefusal } from "@/lib/admin-access";
import { clampPage } from "@/lib/admin-paging";
import { en } from "@/i18n/messages/en";
import { createTranslator } from "@/i18n/translate";
import { loginErrorMessage } from "@/lib/login-errors";

const t = createTranslator("en", en);

const NOW = new Date("2026-11-30T06:00:00.000Z");

describe("isAdminRole", () => {
  it("accepts admin, alone or among several roles", () => {
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("user,admin")).toBe(true);
  });

  it("rejects everyone else, including missing and look-alike roles", () => {
    expect(isAdminRole(undefined)).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isAdminRole("")).toBe(false);
    expect(isAdminRole("user")).toBe(false);
    expect(isAdminRole("superadmin")).toBe(false);
    // Better Auth doesn't trim either, so it would refuse this person's calls.
    expect(isAdminRole("user, admin")).toBe(false);
  });
});

describe("isBanActive", () => {
  it("is false for users who were never banned", () => {
    expect(isBanActive({ banned: false }, NOW)).toBe(false);
    expect(isBanActive({ banned: null }, NOW)).toBe(false);
    expect(isBanActive({}, NOW)).toBe(false);
  });

  it("is permanent without an expiry and ends at the expiry otherwise", () => {
    expect(isBanActive({ banned: true, banExpires: null }, NOW)).toBe(true);
    expect(isBanActive({ banned: true, banExpires: new Date("2026-12-01") }, NOW)).toBe(true);
    expect(isBanActive({ banned: true, banExpires: new Date("2026-11-29") }, NOW)).toBe(false);
  });
});

describe("admin role permissions", () => {
  const can = (role: "admin" | "user", statements: Record<string, string[]>) =>
    adminRoles[role].authorize(statements as never).success;

  it("lets admins change roles, suspend and end sessions", () => {
    expect(can("admin", { user: ["set-role"] })).toBe(true);
    expect(can("admin", { user: ["ban"] })).toBe(true);
    expect(can("admin", { session: ["revoke"] })).toBe(true);
  });

  it("keeps admins away from other people's data and credentials", () => {
    for (const action of ["impersonate", "delete", "get", "update", "create", "set-password", "list"]) {
      expect(can("admin", { user: [action] }), `user:${action}`).toBe(false);
    }
    // Listing sessions would reveal tokens, IP addresses and devices.
    expect(can("admin", { session: ["list"] })).toBe(false);
    expect(can("admin", { session: ["delete"] })).toBe(false);
  });

  it("gives plain users nothing", () => {
    expect(can("user", { user: ["ban"] })).toBe(false);
    expect(can("user", { user: ["set-role"] })).toBe(false);
    expect(can("user", { session: ["revoke"] })).toBe(false);
  });
});

describe("moderationRefusal", () => {
  const base = { actorId: "a", targetId: "b", targetIsAdmin: false, adminCount: 2 };

  it("allows ordinary moderation of someone else", () => {
    expect(moderationRefusal({ ...base, action: "make-admin" })).toBeNull();
    expect(moderationRefusal({ ...base, action: "suspend" })).toBeNull();
    expect(moderationRefusal({ ...base, action: "remove-admin", targetIsAdmin: true })).toBeNull();
  });

  it("refuses every change to yourself", () => {
    for (const action of ["make-admin", "remove-admin", "suspend"] as const) {
      expect(moderationRefusal({ ...base, action, targetId: "a", targetIsAdmin: true })).toMatch(
        /yourself|your own/,
      );
    }
  });

  it("refuses suspending an admin until they are demoted", () => {
    expect(moderationRefusal({ ...base, action: "suspend", targetIsAdmin: true })).toMatch(
      /Remove their admin role/,
    );
  });

  it("never lets the last admin be removed", () => {
    expect(
      moderationRefusal({ ...base, action: "remove-admin", targetIsAdmin: true, adminCount: 1 }),
    ).toMatch(/at least one admin/);
  });
});

describe("clampPage", () => {
  it("keeps valid pages and pulls bad ones into range", () => {
    expect(clampPage(2, 5)).toBe(2);
    expect(clampPage(undefined, 5)).toBe(1);
    expect(clampPage(Number.NaN, 5)).toBe(1);
    expect(clampPage(0, 5)).toBe(1);
    expect(clampPage(-3, 5)).toBe(1);
    expect(clampPage(99, 5)).toBe(5);
    expect(clampPage(2.7, 5)).toBe(2);
    expect(clampPage("3", 5)).toBe(3);
    expect(clampPage(4, 0)).toBe(1);
  });
});

describe("suspended sign-in message", () => {
  it("explains a suspended account", () => {
    expect(loginErrorMessage("BANNED_USER", t)).toMatch(/suspended/i);
    expect(loginErrorMessage("banned_user", t)).toMatch(/suspended/i);
  });
});
