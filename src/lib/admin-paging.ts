import { DEFAULT_PERIOD, type AdminPeriod } from "@/lib/admin-usage";

/** A usable 1-based page number: NaN, fractions and out-of-range values are pulled into range. */
export function clampPage(requested: unknown, pageCount: number): number {
  const wanted = Math.floor(Number(requested));
  const last = Math.max(1, Math.floor(pageCount) || 1);
  if (!Number.isFinite(wanted) || wanted < 1) return 1;
  return Math.min(wanted, last);
}

/**
 * The admin overview's filter chips. "all" is the default and is left out of URLs.
 * "inactive" is accounts with no items added in the selected period.
 */
export const ADMIN_STATUSES = ["all", "admins", "suspended", "inactive"] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

/** `?status=` as a known filter; anything else (missing, repeated, misspelt) is "all". */
export function parseStatus(value: unknown): AdminStatus {
  const raw = Array.isArray(value) ? value[0] : value;
  return ADMIN_STATUSES.find((s) => s === raw) ?? "all";
}

/**
 * Link to the overview with only the non-default parameters, so `/admin` stays
 * the canonical "everyone, first page" URL. URLSearchParams does the encoding.
 */
export function buildAdminHref(
  q: string | undefined,
  status: AdminStatus,
  page = 1,
  period: AdminPeriod = DEFAULT_PERIOD,
): string {
  const params = new URLSearchParams();
  const query = q?.trim();
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);
  if (period !== DEFAULT_PERIOD) params.set("period", period);
  if (Number.isFinite(page) && Math.floor(page) > 1) params.set("page", String(Math.floor(page)));
  const qs = params.toString();
  return qs ? `/admin?${qs}` : "/admin";
}
