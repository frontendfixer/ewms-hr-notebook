import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  completeOnboarding,
  updatePaySettings,
  updateProfile,
  updateRestDay,
} from "@/actions/events";
import { SETTING_KEYS } from "@/lib/design-tokens";

const tx = vi.hoisted(() => ({
  user: { update: vi.fn() },
  userProfile: { upsert: vi.fn(), updateMany: vi.fn() },
  userSetting: { upsert: vi.fn(), deleteMany: vi.fn() },
  workEvent: { create: vi.fn() },
  ledgerEntry: { createMany: vi.fn() },
}));

vi.mock("@/lib/db", () => ({
  prisma: { $transaction: (work: (client: typeof tx) => unknown) => work(tx) },
  INTERACTIVE_TX_OPTIONS: {},
}));
vi.mock("@/lib/auth-server", () => ({
  requireUserId: () => "staff",
  ensureProfile: () => ({ onboardingDone: false }),
}));
vi.mock("@/lib/services/event-service", () => ({ eventService: {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const required = {
  name: "Asha",
  restWeekday: "0",
  basicPay: "35400",
  payLevel: "6",
  clBalance: "8",
  lapBalance: "0",
  lhapBalance: "12.5",
};

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function expectSetting(key: string, value: string) {
  expect(tx.userSetting.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      create: { userId: "staff", key, value },
    }),
  );
}

describe("notebook setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.userProfile.updateMany.mockResolvedValue({ count: 1 });
    tx.workEvent.create.mockResolvedValue({ id: "opening" });
  });

  it("seeds the ledger with only required fields, including a zero balance", async () => {
    expect(await completeOnboarding(form(required))).toMatchObject({ ok: true });
    expectSetting(SETTING_KEYS.BASIC_PAY, "35400");
    expectSetting(SETTING_KEYS.PAY_LEVEL, "6");
    expectSetting(SETTING_KEYS.REST_WEEKDAY, "0");
    expect(tx.ledgerEntry.createMany.mock.calls[0][0].data).toMatchObject([
      { account: "LEAVE_CL", amount: 8 },
      { account: "LEAVE_LAP", amount: 0 },
      { account: "LEAVE_LHAP", amount: 12.5 },
    ]);
  });

  it("saves employment details and advanced leave preferences", async () => {
    expect(
      await completeOnboarding(
        form({
          ...required,
          designation: "Technician",
          department: "Electrical",
          joinDate: "2020-05-01",
          clEntitlement: "10",
          crExpiryDays: "120",
          autoLeaveCredits: "false",
        }),
      ),
    ).toMatchObject({ ok: true });
    expect(tx.userProfile.upsert.mock.calls[0][0].update).toMatchObject({
      designation: "Technician",
      department: "Electrical",
      joinDate: new Date("2020-05-01"),
    });
    expectSetting(SETTING_KEYS.CL_ENTITLEMENT, "10");
    expectSetting(SETTING_KEYS.CR_EXPIRY_DAYS, "120");
    expectSetting(SETTING_KEYS.AUTO_LEAVE_CREDITS, "false");
  });

  it.each(Object.keys(required))("rejects blank %s before writing", async (key) => {
    expect(await completeOnboarding(form({ ...required, [key]: "" }))).toMatchObject({ ok: false });
    expect(tx.userProfile.updateMany).not.toHaveBeenCalled();
  });

  it("skips all writes if another submission already claimed the opening balances", async () => {
    tx.userProfile.updateMany.mockResolvedValue({ count: 0 });
    expect(await completeOnboarding(form(required))).toMatchObject({ ok: true });
    expect(tx.workEvent.create).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it("keeps the joining date when saving Profile and accepts Settings edits", async () => {
    expect(
      await updateProfile(form({ name: "Asha", designation: "JE", restWeekday: "4" })),
    ).toMatchObject({ ok: true });
    expect(tx.userProfile.upsert.mock.calls[0][0].update).toMatchObject({ designation: "JE" });
    expect(tx.userProfile.upsert.mock.calls[0][0].update).not.toHaveProperty("joinDate");
    expectSetting(SETTING_KEYS.REST_WEEKDAY, "4");
    expect(
      await updatePaySettings(form({ basicPay: "40000", payLevel: "7", autoLeaveCredits: "on" })),
    ).toMatchObject({ ok: true });
    expectSetting(SETTING_KEYS.BASIC_PAY, "40000");
    expectSetting(SETTING_KEYS.AUTO_LEAVE_CREDITS, "true");
    expect(await updateRestDay(form({ restWeekday: "3" }))).toMatchObject({ ok: true });
    expectSetting(SETTING_KEYS.REST_WEEKDAY, "3");
  });
});
