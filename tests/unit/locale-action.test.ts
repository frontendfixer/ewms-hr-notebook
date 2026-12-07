import { beforeEach, describe, expect, it, vi } from "vitest";

const set = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));

import { setLocale } from "@/actions/locale";

describe("setLocale", () => {
  beforeEach(() => set.mockClear());

  it("stores a supported language in a server-only cookie for a year", async () => {
    await setLocale("hi");
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(
      "locale",
      "hi",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      }),
    );
  });

  it("is only Secure in production", async () => {
    await setLocale("en");
    expect(set.mock.calls[0][2].secure).toBe(process.env.NODE_ENV === "production");
  });

  it("ignores anything that is not a supported language", async () => {
    for (const value of ["fr", "", "HI", "hi ", "<script>", "constructor", undefined, null, 5]) {
      await setLocale(value as never);
    }
    expect(set).not.toHaveBeenCalled();
  });
});
