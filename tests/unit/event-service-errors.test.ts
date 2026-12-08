// The real service raising its errors (Prisma mocked): what each error names, in both languages. The
// leave a message names is read from its own facts, never from the English title stored with it (D6),
// including a legacy leave that has no payload at all.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  workEvent: { findFirst: vi.fn(), findMany: vi.fn() },
  userSetting: { findUnique: vi.fn(), findMany: vi.fn() },
  publicHoliday: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db, INTERACTIVE_TX_OPTIONS: {} }));

import { eventService } from "@/lib/services/event-service";
import { UserError } from "@/lib/user-error";
import { EN, HI } from "./i18n-helpers";

const LATIN = /[A-Za-z]/;

// A leave recorded before payloads carried facts: only the stored English title says what it was.
const legacyLeave = {
  id: "leave1",
  domain: "LEAVE",
  eventType: "LEAVE_RECORDED",
  title: "CR leave — 26 Nov 2026",
  occurredAt: new Date(2026, 10, 26),
  payload: { days: 1 },
};
const consumption = {
  id: "use1",
  eventType: "CR_CONSUMED",
  occurredAt: new Date(2026, 10, 26),
  payload: { amount: 1, crCreditEventId: "credit1" },
  parentEvent: legacyLeave,
};

async function failure(run: () => Promise<unknown>): Promise<UserError> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(UserError);
    return error as UserError;
  }
  throw new Error("expected the service to refuse");
}

beforeEach(() => {
  vi.clearAllMocks();
  db.userSetting.findUnique.mockResolvedValue(null);
  db.publicHoliday.findMany.mockResolvedValue([]);
});

describe("deleting a CR that a leave uses", () => {
  it("names the leave in the reader's language, even for a legacy row", async () => {
    db.workEvent.findFirst.mockResolvedValue({ id: "credit1", eventType: "CR_CREDIT_ISSUED", parentEventId: null });
    db.workEvent.findMany.mockResolvedValue([consumption]);
    const error = await failure(() => eventService.voidEvent("u1", "credit1"));
    expect(error.key).toBe("err.void.crUsed");
    expect(error.text(EN)).toBe("This CR is used by “CR leave — 26 Nov”. Delete that leave first.");
    expect(error.text(HI)).toBe("यह सीआर “सीआर लीव — 26 नव॰” में इस्तेमाल हुआ है। पहले उस लीव को डिलीट करें।");
    expect(error.text(HI)).not.toMatch(LATIN);
  });

  it("refuses history entries, bills' status steps and whole months with their own messages", async () => {
    const cases: [string, string][] = [
      ["EVENT_VOIDED", "err.void.history"],
      ["CR_CONSUMED", "err.void.crLeave"],
      ["MONTHLY_CLAIM_SETTLEMENT", "err.void.month"],
      ["BILL_SUBMITTED", "err.void.status"],
    ];
    for (const [eventType, key] of cases) {
      db.workEvent.findFirst.mockResolvedValue({ id: "e1", eventType, parentEventId: null });
      expect((await failure(() => eventService.voidEvent("u1", "e1"))).key, eventType).toBe(key);
    }
    db.workEvent.findFirst.mockResolvedValue(null);
    expect((await failure(() => eventService.voidEvent("u1", "gone"))).key).toBe("err.entry.notFound");
  });
});

describe("editing a CR that a leave uses", () => {
  const work = { id: "work1", eventType: "HOLIDAY_WORK_RECORDED", domain: "CR", occurredAt: new Date(2026, 10, 1), title: "CR work", payload: {} };
  const credit = { id: "credit1", eventType: "CR_CREDIT_ISSUED", parentEventId: "work1" };

  beforeEach(() => {
    db.workEvent.findFirst.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      if (where.occurredAt) return null; // no other CR on that date
      if (where.parentEventId) return credit;
      return work;
    });
    db.workEvent.findMany.mockResolvedValue([consumption]);
  });

  const edit = (workDate: Date, amount: 1 | 0.5 = 1) =>
    eventService.recordHolidayWork("u1", { workDate, restDayConfirmed: false, amount }, "work1");

  it("a date after the leave starts names that leave", async () => {
    const error = await failure(() => edit(new Date(2026, 10, 30)));
    expect(error.key).toBe("err.cr.startsBefore");
    expect(error.text(EN)).toBe("“CR leave — 26 Nov” starts before this date. Edit or delete that leave first.");
    expect(error.text(HI)).toBe("“सीआर लीव — 26 नव॰” इस तारीख से पहले शुरू होती है। पहले उस लीव को एडिट या डिलीट करें।");
  });

  it("fewer days than the leave takes names the leave and the days", async () => {
    const error = await failure(() => edit(new Date(2026, 10, 2), 0.5));
    expect(error.key).toBe("err.cr.tooLittle");
    expect(error.text(HI)).toBe("यह क्रेडिट “सीआर लीव — 26 नव॰” में 1 दिन के लिए पहले से इस्तेमाल हो चुका है, इसलिए इससे कम नहीं हो सकता।");
  });

  it("an entry that can't be edited is refused with the shared lock message", async () => {
    db.workEvent.findFirst.mockResolvedValue({ id: "bill1", eventType: "BILL_SUBMITTED" });
    const error = await failure(() => edit(new Date(2026, 10, 2)));
    expect(error.key).toBe("edit.locked");
    expect(error.text(HI)).toBe("इस एंट्री को एडिट नहीं किया जा सकता");
  });

  it("the error carries English text of its own for logs, whatever the reader's language", async () => {
    const error = await failure(() => edit(new Date(2026, 10, 30)));
    expect(error.message).toBe("“CR leave — 26 Nov” starts before this date. Edit or delete that leave first.");
  });
});
