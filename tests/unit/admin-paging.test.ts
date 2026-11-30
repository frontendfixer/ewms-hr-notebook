import { describe, expect, it } from "vitest";
import { buildAdminHref, clampPage, parseStatus } from "@/lib/admin-paging";

describe("parseStatus", () => {
  it("accepts the known filters", () => {
    expect(parseStatus("all")).toBe("all");
    expect(parseStatus("admins")).toBe("admins");
    expect(parseStatus("suspended")).toBe("suspended");
    expect(parseStatus("inactive")).toBe("inactive");
  });

  it("falls back to all for missing or malformed values", () => {
    expect(parseStatus(undefined)).toBe("all");
    expect(parseStatus("")).toBe("all");
    expect(parseStatus("Admins")).toBe("all");
    expect(parseStatus("banned")).toBe("all");
    expect(parseStatus(" suspended")).toBe("all");
    expect(parseStatus(42)).toBe("all");
  });

  it("reads the first of repeated values", () => {
    expect(parseStatus(["suspended", "admins"])).toBe("suspended");
    expect(parseStatus([])).toBe("all");
  });
});

describe("buildAdminHref", () => {
  it("omits every default", () => {
    expect(buildAdminHref("", "all", 1)).toBe("/admin");
    expect(buildAdminHref(undefined, "all")).toBe("/admin");
    expect(buildAdminHref("   ", "all", 1)).toBe("/admin");
    expect(buildAdminHref("", "all", 0)).toBe("/admin");
    expect(buildAdminHref("", "all", Number.NaN)).toBe("/admin");
  });

  it("keeps the search and filter while paging", () => {
    expect(buildAdminHref("ravi", "admins", 3)).toBe("/admin?q=ravi&status=admins&page=3");
    expect(buildAdminHref("", "suspended", 2)).toBe("/admin?status=suspended&page=2");
  });

  it("resets to the first page when only the search or filter is given", () => {
    expect(buildAdminHref("ravi", "suspended")).toBe("/admin?q=ravi&status=suspended");
  });

  it("encodes searches", () => {
    expect(buildAdminHref("a&b=c", "all")).toBe("/admin?q=a%26b%3Dc");
    expect(buildAdminHref("ravi kumar", "all")).toBe("/admin?q=ravi+kumar");
    expect(buildAdminHref("x+y@mail.com", "all")).toBe("/admin?q=x%2By%40mail.com");
    expect(buildAdminHref("#1?", "all")).toBe("/admin?q=%231%3F");
    const href = buildAdminHref("Ünïcode & co", "admins", 2);
    expect(new URL(href, "http://x").searchParams.get("q")).toBe("Ünïcode & co");
  });

  it("trims the search", () => {
    expect(buildAdminHref("  ravi  ", "all")).toBe("/admin?q=ravi");
  });

  it("keeps a non-default period and leaves the default out", () => {
    expect(buildAdminHref("", "all", 1, "month")).toBe("/admin");
    expect(buildAdminHref("", "all", 1, "year")).toBe("/admin?period=year");
    expect(buildAdminHref("ravi", "inactive", 2, "all")).toBe(
      "/admin?q=ravi&status=inactive&period=all&page=2",
    );
  });

  it("round-trips through clampPage", () => {
    const href = buildAdminHref("ravi", "all", 4);
    const page = new URL(href, "http://x").searchParams.get("page");
    expect(clampPage(page, 10)).toBe(4);
  });
});
