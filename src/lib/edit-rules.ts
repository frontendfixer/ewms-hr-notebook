/**
 * Entries a user records directly. CR is edited through the credit the cards
 * show, or the holiday-work event behind it. Everything else on record is
 * either derived (monthly bills, leave postings) or history (status steps,
 * "Edited"/"Deleted" notes) and changes only through the entry it belongs to.
 */
const EDITABLE_EVENT_TYPES = new Set([
  "HOLIDAY_WORK_RECORDED",
  "CR_CREDIT_ISSUED",
  "LEAVE_RECORDED",
  "NIGHT_DUTY_RECORDED",
  "TRAVEL_RECORDED",
]);

export function isEditableEventType(eventType: string): boolean {
  return EDITABLE_EVENT_TYPES.has(eventType);
}

/** Why an entry can't be edited, or null when it can. */
export function editLockReason(eventType: string): string | null {
  return isEditableEventType(eventType) ? null : "This entry can't be edited";
}

/**
 * Whether an edited claim keeps the billing standing of the one it replaces:
 * same monthly bill and no more money than before. Then a paid entry stays
 * paid; a higher amount, or a move to another bill, is new money that reopens
 * that bill.
 */
export function editKeepsBilling(
  replaced: { amount: number; settlementId: string | null },
  next: { amount: number; settlementId: string },
): boolean {
  return (
    replaced.settlementId === next.settlementId &&
    next.amount <= replaced.amount + 0.005
  );
}

export type CrUse = {
  /** Title of the leave using the credit. */
  leaveTitle: string;
  leaveStart: Date;
  /** Days of the credit that leave takes. */
  used: number;
};

/**
 * Whether an edited CR credit can still cover the leaves already using it.
 * Returns what stops it, or null. The same rules apply when a leave picks a
 * credit: earned on or before the leave starts, still valid on that day, and
 * with enough days.
 */
export function crEditConflict(
  credit: { earnedOn: Date; expiresOn: Date; amount: number },
  uses: CrUse[],
): string | null {
  for (const use of uses) {
    if (credit.earnedOn > use.leaveStart) {
      return `“${use.leaveTitle}” starts before this date. Edit or delete that leave first.`;
    }
    if (credit.expiresOn <= use.leaveStart) {
      return `This date would make the credit expire before “${use.leaveTitle}” starts. Edit or delete that leave first.`;
    }
  }
  const used = Math.round(uses.reduce((sum, u) => sum + u.used, 0) * 100) / 100;
  if (credit.amount < used) {
    const names = uses.map((u) => `“${u.leaveTitle}”`).join(", ");
    return `${names} already uses ${used} day${used === 1 ? "" : "s"} of this credit, so it can't be less than that.`;
  }
  return null;
}
