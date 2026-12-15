import { z } from "zod";
import {
  ClaimStatus,
  EventDomain,
  LeaveDuration,
  LeaveType,
  WorkEventType,
} from "@/generated/prisma/client";
import type { PlainKey } from "@/i18n/translate";
import { startOfDay } from "@/lib/utils";

/**
 * Validation messages are message keys, not English text: the schemas stay free of any language, and
 * the action turns the key of the first failing check into the user's language
 * (`src/lib/action-errors.ts`). Typed, so a misspelt key is a compile error.
 */
const m = (key: PlainKey): string => key;

const timeString = z
  .string()
  .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, m("err.time"));

/**
 * A required date. `z.coerce.date()` alone turns a missing field (`FormData.get` gives null) into
 * 1970-01-01 and would save it, so a missing or blank value is rejected before coercion.
 */
const requiredDate = z.preprocess((v) => (v == null || v === "" ? undefined : v), z.coerce.date());

const optionalNumber = z.preprocess(
  (v) => (v === "" || v == null ? undefined : v),
  z.coerce.number().optional(),
);

export const CR_DAY_KINDS = ["SUNDAY", "HOLIDAY", "REST_DAY", "WORKING_DAY"] as const;

export const holidayWorkSchema = z.object({
  workDate: requiredDate,
  /** Optional: marks a date that is neither the weekly rest day nor a saved holiday as a rostered rest day. */
  restDayConfirmed: z.boolean().default(false),
  amount: z.coerce
    .number()
    .refine((v) => v === 1 || v === 0.5, m("err.cr.amount")),
  remarks: z.string().optional(),
});

export const leaveRecordSchema = z
  .object({
    leaveType: z.enum(LeaveType),
    startDate: requiredDate,
    endDate: requiredDate,
    duration: z.enum(LeaveDuration).default("FULL"),
    reason: z.string().optional(),
    usesCr: z.boolean().default(false),
    crCreditEventIds: z.array(z.string()).optional(),
  })
  .refine((d) => startOfDay(d.endDate) >= startOfDay(d.startDate), {
    message: m("err.dates.endBeforeStart"),
    path: ["endDate"],
  })
  .refine(
    (d) =>
      d.duration === "FULL" ||
      startOfDay(d.endDate).getTime() === startOfDay(d.startDate).getTime(),
    {
      message: m("err.leave.halfDay"),
      path: ["duration"],
    },
  )
  .refine(
    (d) =>
      (startOfDay(d.endDate).getTime() - startOfDay(d.startDate).getTime()) /
        86_400_000 <
      730,
    {
      message: m("err.leave.tooLong"),
      path: ["endDate"],
    },
  );

export const nightDutySchema = z
  .object({
    startDate: requiredDate,
    endDate: z.coerce.date().optional(),
    startTime: timeString.default("22:00"),
    endTime: timeString.default("06:00"),
    remarks: z.string().optional(),
  })
  .refine(
    (data) =>
      !data.endDate || startOfDay(data.endDate) >= startOfDay(data.startDate),
    { message: m("err.dates.endBeforeStart"), path: ["endDate"] },
  )
  .refine(
    (data) =>
      !data.endDate ||
      (startOfDay(data.endDate).getTime() - startOfDay(data.startDate).getTime()) /
        86_400_000 <
        62,
    { message: m("err.nd.tooMany"), path: ["endDate"] },
  );

export const travelSchema = z
  .object({
    journeyDate: requiredDate,
    departureTime: timeString.optional(),
    returnDate: z.coerce.date().optional(),
    returnTime: timeString.optional(),
    from: z.string().trim().max(120).optional(),
    to: z.string().trim().min(1, m("err.travel.destination")).max(120),
    purpose: z.string().trim().max(160).optional(),
    beyond8Km: z.boolean().default(true),
    /** Used when times are not entered, or to override the computed slab. */
    claimPercent: optionalNumber.pipe(
      z.number().min(0, m("err.travel.percentNegative")).max(3000, m("err.travel.percentHigh")).optional(),
    ),
    remarks: z.string().optional(),
  })
  .refine(
    (d) =>
      !d.returnDate || startOfDay(d.returnDate) >= startOfDay(d.journeyDate),
    { message: m("err.travel.returnBeforeJourney"), path: ["returnDate"] },
  )
  .refine(
    (d) =>
      !d.returnDate ||
      (startOfDay(d.returnDate).getTime() - startOfDay(d.journeyDate).getTime()) /
        86_400_000 <=
        365,
    { message: m("err.travel.tooLong"), path: ["returnDate"] },
  );

export const paySettingsSchema = z.object({
  // A blank or missing basic pay is rejected, not saved as 0.
  basicPay: z.preprocess(
    (v) => (v == null || (typeof v === "string" && v.trim() === "") ? undefined : v),
    z.coerce.number().min(0, m("err.pay.basicNegative")),
  ),
  payLevel: z.coerce
    .number()
    .int(m("err.pay.levelWhole"))
    .min(1, m("err.pay.levelRange"))
    .max(18, m("err.pay.levelRange")),
  daPercentOverride: optionalNumber.pipe(
    z.number().min(0, m("err.pay.daLow")).max(300, m("err.pay.daHigh")).optional(),
  ),
  taRateOverride: optionalNumber.pipe(z.number().min(1, m("err.pay.taRate")).optional()),
  crExpiryDays: optionalNumber.pipe(
    z.number().int(m("err.pay.crExpiryWhole")).min(1, m("err.pay.crExpiry")).max(365, m("err.pay.crExpiry")).optional(),
  ),
  clEntitlement: optionalNumber.pipe(
    z
      .number()
      .min(0, m("err.pay.clEntitlement"))
      .max(30, m("err.pay.clEntitlement"))
      .multipleOf(0.5, m("err.balances.half"))
      .optional(),
  ),
  autoLeaveCredits: z.boolean().default(true),
});

export const statusTransitionSchema = z.object({
  claimEventId: z.string(),
  toStatus: z.enum(ClaimStatus),
  billNumber: z.string().optional(),
  amount: optionalNumber.pipe(z.number().min(0, m("err.amount.negative")).optional()),
  paymentDate: z.coerce.date().optional(),
  paymentReference: z.string().optional(),
  remarks: z.string().optional(),
});

export const profileSchema = z.object({
  name: z.string().trim().min(1, m("err.enter.name")).max(120),
  personnelNo: z.string().trim().max(40).optional(),
  designation: z.string().trim().max(120).optional(),
  department: z.string().trim().max(120).optional(),
  joinDate: z.coerce.date().optional(),
  payLevel: optionalNumber.pipe(
    z.number().int(m("err.pay.levelWhole")).min(1, m("err.pay.levelRange")).max(18, m("err.pay.levelRange")).optional(),
  ),
  basicPay: optionalNumber.pipe(z.number().min(0, m("err.pay.basicNegative")).optional()),
});

/** Weekly rest day as `Date.getDay()` (0 = Sunday … 6 = Saturday). */
export const restWeekdaySchema = z.preprocess(
  (v) => (v == null || (typeof v === "string" && v.trim() === "") ? undefined : v),
  z.coerce.number({ error: m("err.enter.restWeekday") }).int(m("err.restDay.invalid")).min(0, m("err.restDay.invalid")).max(6, m("err.restDay.invalid")),
);

const requiredValue = z.string().trim().min(1, m("err.required"));
const openingBalance = requiredValue.pipe(z.coerce.number<string>().min(0, m("err.balances.negative"))
  .multipleOf(0.5, m("err.balances.half")));

const nonblank = (value: unknown) =>
  typeof value === "string" && value.trim() !== "" ? value : undefined;

export const onboardingSchema = z.object({
  name: requiredValue,
  payLevel: z.preprocess(nonblank, paySettingsSchema.shape.payLevel),
  basicPay: z.preprocess(nonblank, paySettingsSchema.shape.basicPay).refine(n => n > 0, m("err.pay.basicZero")),
  restWeekday: z.preprocess(nonblank, restWeekdaySchema),
  clBalance: openingBalance,
  lapBalance: openingBalance.refine(n => n <= 315, m("err.lap.max")),
  lhapBalance: openingBalance,
  crExpiryDays: paySettingsSchema.shape.crExpiryDays,
  clEntitlement: paySettingsSchema.shape.clEntitlement.refine(
    n => n === undefined || n === 8 || n === 10, m("err.cl.choice"),
  ),
  autoLeaveCredits: z.enum(["true", "false", ""]).optional(),
});

const requiredBalance = z.preprocess(
  (v) => (v == null || (typeof v === "string" && v.trim() === "") ? undefined : v),
  z.coerce
    .number({ error: m("err.required") })
    .min(0, m("err.balances.negative"))
    .multipleOf(0.5, m("err.balances.half")),
);

export const leaveBalanceAdjustSchema = z.object({
  clBalance: requiredBalance,
  lapBalance: requiredBalance.refine((n) => n <= 315, m("err.lap.max")),
  lhapBalance: requiredBalance,
  reason: z.string().optional(),
});

export const holidaySchema = z.object({
  date: requiredDate,
  name: z.string().trim().min(1, m("err.enter.name")).max(120),
});

export type HolidayWorkInput = z.infer<typeof holidayWorkSchema>;
export type LeaveRecordInput = z.infer<typeof leaveRecordSchema>;
export type LeaveBalanceAdjustInput = z.infer<typeof leaveBalanceAdjustSchema>;
export type NightDutyInput = z.infer<typeof nightDutySchema>;
export type TravelInput = z.infer<typeof travelSchema>;
export type StatusTransitionInput = z.infer<typeof statusTransitionSchema>;
export type PaySettingsInput = z.infer<typeof paySettingsSchema>;

export { WorkEventType, EventDomain, LeaveType, ClaimStatus, LeaveDuration };
