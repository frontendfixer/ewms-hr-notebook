import { describe, expect, it } from "vitest";
import { DEV_ACCOUNTS, isDevAccountKind, isDevLoginEnabled, isLocalDatabase } from "@/lib/dev-login";

const local = "mysql://ewms:ewms@localhost:3306/ewms";

describe("isDevLoginEnabled", () => {
  it("is on in development against a database on this machine", () => {
    expect(isDevLoginEnabled({ NODE_ENV: "development", DATABASE_URL: local })).toBe(true);
    expect(
      isDevLoginEnabled({ NODE_ENV: "development", DATABASE_URL: "mysql://u:p@127.0.0.1:3307/x" }),
    ).toBe(true);
    expect(
      isDevLoginEnabled({ NODE_ENV: "development", DATABASE_URL: "mysql://u:p@[::1]:3306/x" }),
    ).toBe(true);
  });

  it("is never on outside development", () => {
    for (const NODE_ENV of ["production", "test", undefined, ""]) {
      expect(isDevLoginEnabled({ NODE_ENV, DATABASE_URL: local })).toBe(false);
    }
    // Even if someone sets the switch explicitly.
    expect(isDevLoginEnabled({ NODE_ENV: "production", DATABASE_URL: local, DEV_LOGIN: "1" })).toBe(
      false,
    );
  });

  it("is never on against a remote database", () => {
    const remote = [
      "mysql://u:p@junction.proxy.rlwy.net:42717/railway",
      "mysql://u:p@db.internal:3306/x",
      "mysql://u:p@localhost.evil.com:3306/x",
      "mysql://u:p@10.0.0.5:3306/x",
    ];
    for (const DATABASE_URL of remote) {
      expect(isDevLoginEnabled({ NODE_ENV: "development", DATABASE_URL })).toBe(false);
    }
  });

  it("is off when the database is missing or unreadable", () => {
    expect(isDevLoginEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(isDevLoginEnabled({ NODE_ENV: "development", DATABASE_URL: "not a url" })).toBe(false);
  });

  it("can be switched off with DEV_LOGIN=0", () => {
    expect(isDevLoginEnabled({ NODE_ENV: "development", DATABASE_URL: local, DEV_LOGIN: "0" })).toBe(
      false,
    );
  });
});

describe("isLocalDatabase", () => {
  it("looks at the host only, not at lookalike names in the URL", () => {
    expect(isLocalDatabase("mysql://localhost@evil.com:3306/localhost")).toBe(false);
    expect(isLocalDatabase("mysql://u:p@LOCALHOST:3306/x")).toBe(true);
  });
});

describe("dev accounts", () => {
  it("has a plain user and an admin", () => {
    expect(DEV_ACCOUNTS.user.role).toBe("user");
    expect(DEV_ACCOUNTS.admin.role).toBe("admin");
  });

  it("accepts only its own keys (not inherited ones)", () => {
    expect(isDevAccountKind("user")).toBe(true);
    expect(isDevAccountKind("admin")).toBe(true);
    expect(isDevAccountKind("constructor")).toBe(false);
    expect(isDevAccountKind("root")).toBe(false);
    expect(isDevAccountKind(undefined)).toBe(false);
  });
});
