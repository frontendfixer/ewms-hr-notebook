import { describe, expect, it } from "vitest";
import {
  crEditConflict,
  editKeepsBilling,
  editLockReason,
  isEditableEventType,
} from "@/lib/edit-rules";

describe("isEditableEventType", () => {
  it("allows entries the user records", () => {
    for (const type of [
      "HOLIDAY_WORK_RECORDED",
      "CR_CREDIT_ISSUED",
      "LEAVE_RECORDED",
      "NIGHT_DUTY_RECORDED",
      "TRAVEL_RECORDED",
    ]) {
      expect(isEditableEventType(type)).toBe(true);
    }
  });

  it("rejects settlements, status steps and history records", () => {
    for (const type of [
      "MONTHLY_CLAIM_SETTLEMENT",
      "BILL_SUBMITTED",
      "PAYMENT_RECEIVED",
      "EVENT_VOIDED",
      "CR_CONSUMED",
      "LEAVE_LEDGER_ADJUSTMENT",
    ]) {
      expect(isEditableEventType(type)).toBe(false);
    }
  });
});

describe("editLockReason", () => {
  it("never locks an entry because of its bill or a leave using it", () => {
    for (const type of [
      "HOLIDAY_WORK_RECORDED",
      "CR_CREDIT_ISSUED",
      "LEAVE_RECORDED",
      "NIGHT_DUTY_RECORDED",
      "TRAVEL_RECORDED",
    ]) {
      expect(editLockReason(type)).toBeNull();
    }
  });

  it("locks types that can't be edited", () => {
    expect(editLockReason("EVENT_VOIDED")).toBe("edit.locked");
    expect(editLockReason("BILL_SUBMITTED")).toBe("edit.locked");
  });
});

describe("editKeepsBilling", () => {
  const replaced = { amount: 500, settlementId: "s1" };

  it("keeps standing when bill and amount are unchanged", () => {
    expect(editKeepsBilling(replaced, { amount: 500, settlementId: "s1" })).toBe(true);
    expect(editKeepsBilling(replaced, { amount: 500.004, settlementId: "s1" })).toBe(true);
  });

  it("keeps standing when the amount goes down", () => {
    expect(editKeepsBilling(replaced, { amount: 320, settlementId: "s1" })).toBe(true);
  });

  it("is new money when the amount goes up", () => {
    expect(editKeepsBilling(replaced, { amount: 650, settlementId: "s1" })).toBe(false);
  });

  it("is new money when it moves to another month's bill", () => {
    expect(editKeepsBilling(replaced, { amount: 500, settlementId: "s2" })).toBe(false);
  });

  it("is new money for an older entry that had no bill", () => {
    expect(
      editKeepsBilling({ amount: 500, settlementId: null }, { amount: 500, settlementId: "s1" }),
    ).toBe(false);
  });
});

describe("crEditConflict", () => {
  const d = (m: number, day: number, year = 2026) => new Date(year, m - 1, day);
  const use = { leave: "CR leave — 3 Nov 2026", leaveStart: d(11, 3), used: 1 };

  it("allows any edit while no leave uses the credit", () => {
    expect(
      crEditConflict({ earnedOn: d(12, 1), expiresOn: d(12, 5), amount: 0.5 }, []),
    ).toBeNull();
  });

  it("allows a change that still covers the leave", () => {
    expect(
      crEditConflict({ earnedOn: d(10, 5), expiresOn: d(1, 3, 2027), amount: 1 }, [use]),
    ).toBeNull();
    // Expires the day after the leave starts.
    expect(
      crEditConflict({ earnedOn: d(10, 5), expiresOn: d(11, 4), amount: 1 }, [use]),
    ).toBeNull();
  });

  it("blocks a date after the leave starts", () => {
    const conflict = crEditConflict({ earnedOn: d(11, 10), expiresOn: d(2, 8, 2027), amount: 1 }, [use]);
    expect(conflict?.key).toBe("err.cr.startsBefore");
    expect(conflict?.message).toContain("starts before this date");
  });

  it("blocks a date that expires on or before the leave starts", () => {
    const conflict = crEditConflict({ earnedOn: d(8, 3), expiresOn: d(11, 3), amount: 1 }, [use]);
    expect(conflict?.key).toBe("err.cr.expiresBefore");
    expect(conflict?.message).toContain("expire before");
  });

  it("blocks fewer days than the leaves already take", () => {
    const conflict = crEditConflict({ earnedOn: d(10, 5), expiresOn: d(1, 3, 2027), amount: 0.5 }, [use]);
    expect(conflict?.key).toBe("err.cr.tooLittle");
    expect(conflict?.message).toContain("can't be less");
  });
});
