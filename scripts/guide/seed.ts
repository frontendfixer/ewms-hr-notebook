// Fictional demo data for the user guide's screenshots. Run by scripts/guide/screenshots.ts, or alone:
//
//   DATABASE_URL=mysql://root:guide@127.0.0.1:3407/ewms_guide TZ=UTC bun run scripts/guide/seed.ts
//
// Everything goes through the real services and the real zod schemas (the same calls the server actions in
// src/actions/events.ts make, minus the session and the cache revalidation), so the data has exactly the
// shape the app writes. Dates are relative to today (India's calendar), so the screenshots always show a
// recent month. Nothing here is a real person: "Asha Demo", example.com, "DEMO" references.
import {
  EventDomain,
  LedgerAccount,
  WorkEventType,
  type LeaveType,
} from "../../src/generated/prisma/client";
import { prisma } from "../../src/lib/db";
import { SETTING_KEYS } from "../../src/lib/design-tokens";
import { upsertUserSettings } from "../../src/lib/pay-settings";
import { eventService } from "../../src/lib/services/event-service";
import { monthlyClaimService } from "../../src/lib/services/monthly-claim-service";
import { settlementCorrelationId } from "../../src/lib/services/monthly-claim-utils";
import { addDays, indiaDayStart } from "../../src/lib/utils";
import {
  holidayWorkSchema,
  leaveRecordSchema,
  nightDutySchema,
  statusTransitionSchema,
  travelSchema,
} from "../../src/lib/validations/schemas";
import { assertGuideDatabase, DEMO_NAME, GUIDE_USERS } from "./db-guard";

export type GuideIds = {
  demoUserId: string;
  freshUserIds: { en: string; hi: string };
  /** A night duty in last month; its bill is submitted (the claim stepper on its detail page). */
  ndEventIdM1: string;
  /** A journey in last month (its edit page). */
  travelEventIdM1: string;
  /** A leave in last month that used CR (its detail page). */
  leaveEventIdM1: string;
  /** Last month's night-duty bill: Bill Submitted, next step Passed. */
  ndSettlementM1: string;
  /** The month before's travel bill: paid, short by ₹350. */
  taSettlementM2: string;
  /** "YYYY-MM" of this month, last month and the month before. */
  months: { m0: string; m1: string; m2: string };
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const startOfMonth = (today: Date, offset: number) => new Date(today.getFullYear(), today.getMonth() + offset, 1);
const dayOf = (monthStart: Date, day: number) => new Date(monthStart.getFullYear(), monthStart.getMonth(), day);
const isWeekday = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;
const nextWeekday = (d: Date) => {
  let cursor = d;
  while (!isWeekday(cursor)) cursor = addDays(cursor, 1);
  return cursor;
};
const nextMonday = (d: Date) => {
  let cursor = d;
  while (cursor.getDay() !== 1) cursor = addDays(cursor, 1);
  return cursor;
};
const sundayOnOrBefore = (d: Date) => addDays(d, -d.getDay());

function requireUtc() {
  // Date-only values are stored as UTC midnight, which is a local midnight only when the process runs in UTC.
  if (new Date(2026, 0, 1).getTimezoneOffset() !== 0) {
    throw new Error("The seed must run with TZ=UTC (date-only values are stored as UTC midnight).");
  }
}

/** Looks the ids up in an already seeded database (for `--reuse-db` runs). */
export async function lookupGuideIds(now: Date = new Date()): Promise<GuideIds | null> {
  requireUtc();
  const demo = await prisma.user.findUnique({ where: { id: GUIDE_USERS.demo.id } });
  if (!demo) return null;
  const today = indiaDayStart(now);
  const [m1, m2] = [startOfMonth(today, -1), startOfMonth(today, -2)];
  const settlement = async (domain: "NIGHT_DUTY" | "TRAVEL", month: Date) =>
    prisma.workEvent.findFirst({
      where: {
        userId: demo.id,
        eventType: WorkEventType.MONTHLY_CLAIM_SETTLEMENT,
        correlationId: settlementCorrelationId(domain, month.getFullYear(), month.getMonth() + 1),
      },
    });
  const inMonth = (month: Date) => ({ gte: month, lt: startOfMonth(month, 1) });
  const [nd, trip, leave, ndSettlement, taSettlement] = await Promise.all([
    prisma.workEvent.findFirst({
      where: { userId: demo.id, eventType: WorkEventType.NIGHT_DUTY_RECORDED, voidedAt: null, occurredAt: inMonth(m1) },
      orderBy: { occurredAt: "asc" },
    }),
    prisma.workEvent.findFirst({
      where: {
        userId: demo.id,
        eventType: WorkEventType.TRAVEL_RECORDED,
        voidedAt: null,
        occurredAt: inMonth(m1),
        title: "Travel — Vidisha",
      },
    }),
    prisma.workEvent.findFirst({
      where: { userId: demo.id, eventType: WorkEventType.LEAVE_RECORDED, voidedAt: null, occurredAt: inMonth(m1) },
    }),
    settlement("NIGHT_DUTY", m1),
    settlement("TRAVEL", m2),
  ]);
  if (!nd || !trip || !leave || !ndSettlement || !taSettlement) return null;
  return {
    demoUserId: demo.id,
    freshUserIds: { en: GUIDE_USERS.freshEn.id, hi: GUIDE_USERS.freshHi.id },
    ndEventIdM1: nd.id,
    travelEventIdM1: trip.id,
    leaveEventIdM1: leave.id,
    ndSettlementM1: ndSettlement.id,
    taSettlementM2: taSettlement.id,
    months: { m0: monthKey(today), m1: monthKey(m1), m2: monthKey(m2) },
  };
}

export async function seedGuideData(now: Date = new Date()): Promise<GuideIds> {
  requireUtc();
  assertGuideDatabase(process.env.DATABASE_URL);
  const userId = GUIDE_USERS.demo.id;
  const today = indiaDayStart(now);
  const [m0, m1, m2] = [startOfMonth(today, 0), startOfMonth(today, -1), startOfMonth(today, -2)];

  // ── Users ────────────────────────────────────────────────────────────────
  // Fresh accounts have no profile row: the onboarding page creates it, as it does for a real first sign-in.
  for (const account of [GUIDE_USERS.demo, GUIDE_USERS.freshEn, GUIDE_USERS.freshHi]) {
    await prisma.user.create({
      data: { id: account.id, name: DEMO_NAME, email: account.email, emailVerified: true, role: "user", image: null },
    });
  }

  // ── Profile, pay and settings (what completeOnboarding in src/actions/events.ts writes) ──
  await prisma.userProfile.create({
    data: {
      userId,
      onboardingDone: true,
      designation: "Senior Section Engineer",
      department: "Electrical (TRD)",
      personnelNo: "DEMO0001",
      joinDate: new Date(2012, 6, 2),
    },
  });
  await upsertUserSettings(userId, {
    [SETTING_KEYS.PAY_LEVEL]: "6",
    [SETTING_KEYS.BASIC_PAY]: "44900",
    [SETTING_KEYS.REST_WEEKDAY]: "0",
    [SETTING_KEYS.CR_EXPIRY_DAYS]: "90",
    [SETTING_KEYS.CL_ENTITLEMENT]: "8",
    [SETTING_KEYS.AUTO_LEAVE_CREDITS]: "true",
  });

  // Opening balances, dated four months back so every leave below has something to draw on.
  const opening = addDays(today, -120);
  const setup = await prisma.workEvent.create({
    data: {
      userId,
      eventType: WorkEventType.LEAVE_LEDGER_ADJUSTMENT,
      domain: EventDomain.LEAVE,
      occurredAt: opening,
      title: "Opening leave balances",
      payload: { type: "onboarding" },
    },
  });
  await prisma.ledgerEntry.createMany({
    data: [
      { account: LedgerAccount.LEAVE_CL, amount: 8 },
      { account: LedgerAccount.LEAVE_LAP, amount: 186 },
      { account: LedgerAccount.LEAVE_LHAP, amount: 92 },
    ].map((entry) => ({ ...entry, userId, eventId: setup.id, occurredAt: opening })),
  });

  // ── Holidays: the three national ones (as addNationalHolidays does), a festive one, and a local one ──
  const year = today.getFullYear();
  const holidays: { date: Date; name: string }[] = [];
  for (const y of [year - 1, year, year + 1]) {
    holidays.push(
      { date: new Date(y, 0, 26), name: "Republic Day" },
      { date: new Date(y, 7, 15), name: "Independence Day" },
      { date: new Date(y, 9, 2), name: "Gandhi Jayanti" },
    );
  }
  holidays.push({ date: new Date(year, 11, 25), name: "Christmas" }, { date: new Date(year + 1, 11, 25), name: "Christmas" });
  // The CR below is earned on a holiday that falls on a working day: Gandhi Jayanti if it was recent, else a local one.
  const recentGandhiJayanti = [year - 1, year]
    .map((y) => new Date(y, 9, 2))
    .filter((d) => d < today && d >= addDays(today, -85) && d.getDay() !== 0)
    .at(-1);
  const holidayWorkDay = recentGandhiJayanti ?? nextWeekday(addDays(today, -33));
  if (!recentGandhiJayanti) holidays.push({ date: holidayWorkDay, name: "Foundation Day" });
  for (const { date, name } of holidays) {
    await prisma.publicHoliday.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, name },
      update: { name },
    });
  }

  // ── CR (Sunday work, a holiday's half day) ───────────────────────────────
  const crSundayOld = sundayOnOrBefore(addDays(today, -80)); // expires within about ten days: the reminder shows
  const crSundayNext = addDays(crSundayOld, 7);
  const crSundayRecent = sundayOnOrBefore(addDays(today, -27));
  const crSundayLast = sundayOnOrBefore(addDays(today, -6));
  const cr = (date: Date, amount: number, remarks?: string) =>
    eventService.recordHolidayWork(
      userId,
      holidayWorkSchema.parse({ workDate: iso(date), restDayConfirmed: false, amount, remarks }),
    );
  await cr(crSundayOld, 1, "Track block at Itarsi yard");
  await cr(crSundayNext, 1);
  await cr(holidayWorkDay, 0.5, "Emergency OHE breakdown");
  await cr(crSundayRecent, 1);
  await cr(crSundayLast, 1);

  // ── Night duty (22:00-06:00, one record per night) ────────────────────────
  const nd = async (start: Date, end: Date, remarks?: string) =>
    eventService.recordNightDuty(
      userId,
      nightDutySchema.parse({ startDate: iso(start), endDate: iso(end), startTime: "22:00", endTime: "06:00", remarks }),
    );
  await nd(dayOf(m2, 5), dayOf(m2, 10));
  const ndM1a = await nd(dayOf(m1, 3), dayOf(m1, 4), "Relieving SSE on leave");
  await nd(dayOf(m1, 5), dayOf(m1, 7));
  // Three nights just before today, kept inside this month; one is then corrected, so the timeline shows "Entry edited".
  const lastNight = addDays(today, -1);
  const firstNight = lastNight.getDate() >= 3 ? addDays(lastNight, -2) : dayOf(m0, 1);
  const ndNow = await nd(firstNight, lastNight.getTime() >= firstNight.getTime() ? lastNight : firstNight);
  await eventService.recordNightDuty(
    userId,
    nightDutySchema.parse({
      startDate: iso(ndNow[0].occurredAt),
      startTime: "21:30",
      endTime: "06:30",
      remarks: "Reported 30 minutes early for the block",
    }),
    ndNow[0].id,
  );

  // ── Travel (from Bhopal, beyond 8 km) ─────────────────────────────────────
  const trip = (
    journey: Date,
    to: string,
    purpose: string,
    times: { dep: string; ret: string; returnDate?: Date },
  ) =>
    eventService.recordTravel(
      userId,
      travelSchema.parse({
        journeyDate: iso(journey),
        departureTime: times.dep,
        returnDate: times.returnDate ? iso(times.returnDate) : undefined,
        returnTime: times.ret,
        from: "Bhopal",
        to,
        purpose,
        beyond8Km: true,
      }),
    );
  await trip(nextWeekday(dayOf(m2, 13)), "Itarsi", "OHE inspection", { dep: "07:30", ret: "19:45" });
  const vidisha = nextWeekday(dayOf(m1, 11));
  const vidishaTrip = await trip(vidisha, "Vidisha", "Track renewal block", { dep: "09:00", ret: "17:30" });
  const jabalpur = nextWeekday(dayOf(m1, 17));
  await trip(jabalpur, "Jabalpur", "Divisional meeting", { dep: "18:00", ret: "11:00", returnDate: addDays(jabalpur, 1) });
  // Entered twice by mistake (a few minutes apart), then deleted: it stays in the history as "Deleted".
  const duplicate = await trip(vidisha, "Vidisha", "Track renewal block", { dep: "09:05", ret: "17:30" });
  await eventService.voidEvent(userId, duplicate.id, "Entered twice");
  const nowTripDay = addDays(today, -6);
  await trip(isWeekday(nowTripDay) && nowTripDay >= m0 ? nowTripDay : nextWeekday(m0), "Itarsi", "Signal cable survey", {
    dep: "10:00",
    ret: "14:30",
  });

  // ── Leave ────────────────────────────────────────────────────────────────
  const leave = async (type: LeaveType, start: Date, end: Date, extra: { usesCr?: boolean; reason?: string } = {}) =>
    eventService.recordLeave(
      userId,
      leaveRecordSchema.parse({
        leaveType: type,
        startDate: iso(start),
        endDate: iso(end),
        duration: "FULL",
        usesCr: extra.usesCr ?? false,
        reason: extra.reason,
      }),
    );
  const clStart = nextMonday(dayOf(m2, 19));
  const clLeave = await leave("CL", clStart, addDays(clStart, 1), { reason: "Family function" });
  const sclDay = nextMonday(dayOf(m1, 22));
  const sclLeave = await leave("SPECIAL_CL", sclDay, sclDay, { usesCr: true, reason: "Against Sunday duty" });
  const lapStart = nextWeekday(addDays(today, 20));
  const lapLeave = await leave("LAP", lapStart, addDays(lapStart, 2), { reason: "Daughter's school admission" });
  await eventService.setLeaveHrmsStatus(userId, clLeave.id, "PASSED");
  await eventService.setLeaveHrmsStatus(userId, sclLeave.id, "APPLIED");
  void lapLeave; // left as "not applied": it is what the HRMS reminder on Home points at

  // ── Monthly bills ────────────────────────────────────────────────────────
  const settlementOf = async (domain: "NIGHT_DUTY" | "TRAVEL", month: Date) => {
    const found = await prisma.workEvent.findFirst({
      where: {
        userId,
        eventType: WorkEventType.MONTHLY_CLAIM_SETTLEMENT,
        correlationId: settlementCorrelationId(domain, month.getFullYear(), month.getMonth() + 1),
        voidedAt: null,
      },
    });
    if (!found) throw new Error(`No ${domain} bill for ${monthKey(month)}: the seed above did not create one.`);
    return found;
  };
  const step = async (
    settlementId: string,
    toStatus: "BILL_SUBMITTED" | "PASSED" | "PAID",
    date: Date,
    extra: { billNumber?: string; amount?: number; paymentReference?: string } = {},
  ) =>
    eventService.transitionClaimStatus(
      userId,
      statusTransitionSchema.parse({
        claimEventId: settlementId,
        toStatus,
        paymentDate: iso(date),
        ...extra,
      }),
    );
  const totalOf = async (settlementId: string) => (await monthlyClaimService.getSettlementSummary(settlementId)).total;

  const ndM2 = await settlementOf("NIGHT_DUTY", m2);
  await step(ndM2.id, "BILL_SUBMITTED", dayOf(m1, 3), { billNumber: "CO7/ND/118" });
  await step(ndM2.id, "PASSED", dayOf(m1, 14));
  await step(ndM2.id, "PAID", addDays(today, -20), { amount: await totalOf(ndM2.id), paymentReference: "DEMO123456" });

  // Travel of two months back: paid, but ₹350 short of the bill.
  const taM2 = await settlementOf("TRAVEL", m2);
  await step(taM2.id, "BILL_SUBMITTED", dayOf(m1, 3), { billNumber: "CO7/TA/062" });
  await step(taM2.id, "PASSED", dayOf(m1, 14));
  await step(taM2.id, "PAID", addDays(today, -20), {
    amount: Math.max(0, (await totalOf(taM2.id)) - 350),
    paymentReference: "DEMO123457",
  });

  const ndM1 = await settlementOf("NIGHT_DUTY", m1);
  await step(ndM1.id, "BILL_SUBMITTED", addDays(today, -9), { billNumber: "CO7/ND/131" });

  const taM1 = await settlementOf("TRAVEL", m1);
  await step(taM1.id, "BILL_SUBMITTED", addDays(today, -9), { billNumber: "CO7/TA/075" });
  await step(taM1.id, "PASSED", addDays(today, -4));
  // This month's night duty and travel are left "not yet billed".

  return {
    demoUserId: userId,
    freshUserIds: { en: GUIDE_USERS.freshEn.id, hi: GUIDE_USERS.freshHi.id },
    ndEventIdM1: ndM1a[0].id,
    travelEventIdM1: vidishaTrip.id,
    leaveEventIdM1: sclLeave.id,
    ndSettlementM1: ndM1.id,
    taSettlementM2: taM2.id,
    months: { m0: monthKey(today), m1: monthKey(m1), m2: monthKey(m2) },
  };
}

// Standalone run: seed whatever DATABASE_URL points at (a throwaway "guide" database only).
if (process.argv[1]?.endsWith("guide/seed.ts")) {
  seedGuideData()
    .then(async (ids) => {
      console.log(JSON.stringify(ids, null, 2));
      await prisma.$disconnect();
    })
    .catch(async (error) => {
      console.error(error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
