/** A usable 1-based page number: NaN, fractions and out-of-range values are pulled into range. */
export function clampPage(requested: unknown, pageCount: number): number {
  const wanted = Math.floor(Number(requested));
  const last = Math.max(1, Math.floor(pageCount) || 1);
  if (!Number.isFinite(wanted) || wanted < 1) return 1;
  return Math.min(wanted, last);
}
