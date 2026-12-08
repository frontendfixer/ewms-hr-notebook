// The reasons the app itself stores with an edit or a delete. They are English on purpose (D6: stored
// data stays English), so a screen must never show them as if the user had written them.

export const EDIT_REASON = "Edited by user";
export const DELETE_REASON = "Deleted by user";

/** True for the app's own remark on an "Edited"/"Deleted" history entry; the user's own words are never matched. */
export function isAppVoidRemark(eventType: string | undefined, remarks: string | null | undefined): boolean {
  return eventType === "EVENT_VOIDED" && (remarks === EDIT_REASON || remarks === DELETE_REASON);
}
