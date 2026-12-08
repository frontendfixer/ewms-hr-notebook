import { describe, expect, it } from "vitest";
import { formatEventCardDisplay } from "@/lib/event-card-display";
import { EN } from "./i18n-helpers";

describe("formatEventCardDisplay CR credits", () => {
  const occurredAt = new Date("2026-07-17T00:00:00.000Z");
  const credit = {
    domain: "CR",
    eventType: "CR_CREDIT_ISSUED",
    title: "+1 CR earned (expires 17 Oct 2026)",
    occurredAt,
    payload: { amount: 1, expiresAt: "2026-10-17T00:00:00.000Z" },
  } as const;

  it("shows CR date, expiry, and leave applied date", () => {
    const result = formatEventCardDisplay(credit, EN, {
      leaveAppliedAt: new Date("2026-08-20T00:00:00.000Z"),
    });

    expect(result.headline).toBe("+1 CR earned");
    expect(result.details).toEqual([
      "CR date 17 Jul 2026",
      "Expires 17 Oct 2026",
      "Leave applied 20 Aug 2026",
    ]);
  });

  it("shows placeholder when leave has not been applied", () => {
    const result = formatEventCardDisplay(credit, EN);

    expect(result.details).toEqual([
      "CR date 17 Jul 2026",
      "Expires 17 Oct 2026",
      "Leave applied —",
    ]);
  });
});

describe("a monthly bill saved without its month", () => {
  it("takes the month from the entry's own date instead of showing the stored title", async () => {
    const { EN, HI } = await import("./i18n-helpers");
    const { formatEventCardDisplay } = await import("@/lib/event-card-display");
    const input = {
      domain: "NIGHT_DUTY" as const,
      eventType: "MONTHLY_CLAIM_SETTLEMENT",
      title: "Night Duty bill — November 2026",
      occurredAt: new Date(2026, 10, 1),
      payload: {},
    };
    expect(formatEventCardDisplay(input, EN).headline).toContain("November 2026");
    expect(formatEventCardDisplay(input, HI).headline).not.toContain("November");
  });
});
