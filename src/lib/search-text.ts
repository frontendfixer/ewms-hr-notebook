// Search that follows what the user reads. The database can only match the English title stored with an
// entry (D6) and the user's own remark, so a Hindi query ("लीव", "नाइट ड्यूटी") would find nothing. This
// matches the query against the words the entry is shown with, in the active language, built from the
// entry's own facts like every other screen. Pure: the page supplies the rows.
import { summarizeEvent, type SummaryEvent } from "@/lib/event-summary";
import type { I18n } from "@/i18n/translate";

/** How many of the latest entries are scanned for words the database cannot see. */
export const SEARCH_SCAN_LIMIT = 1500;

/** One form per spelling: composed Devanagari, lower case, so "Leave" finds "leave" and matras compare equal. */
function fold(text: string): string {
  return text.normalize("NFC").toLocaleLowerCase();
}

/** The words of a query; an entry must contain every one of them (in any order). */
export function searchTerms(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

/** Everything a row shows in the user's language: headline, facts, figure, remark and date. */
export function shownText(event: SummaryEvent, i18n: I18n): string {
  const s = summarizeEvent(event, i18n);
  return fold(
    [s.headline, ...s.meta, s.value, s.pill?.label, s.note, s.tile.day, s.tile.month, s.tile.fullDate]
      .filter(Boolean)
      .join(" "),
  );
}

export function matchesShownText(event: SummaryEvent, terms: string[], i18n: I18n): boolean {
  if (terms.length === 0) return false;
  // One damaged row must not take the whole search down with it.
  let text: string;
  try {
    text = shownText(event, i18n);
  } catch {
    return false;
  }
  return terms.every((term) => text.includes(term));
}

/**
 * The stored-text matches (what the database found) plus the entries whose shown text matches, newest
 * first and without duplicates.
 */
export function mergeSearchResults<E extends SummaryEvent & { id: string }>(
  stored: E[],
  recent: E[],
  query: string,
  i18n: I18n,
  limit: number,
): E[] {
  const terms = searchTerms(query);
  const byId = new Map<string, E>();
  for (const e of stored) byId.set(e.id, e);
  for (const e of recent) {
    if (!byId.has(e.id) && matchesShownText(e, terms, i18n)) byId.set(e.id, e);
  }
  return [...byId.values()]
    // Newest first; entries of the same day keep a fixed order (by id) so the list does not shuffle.
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, limit);
}
