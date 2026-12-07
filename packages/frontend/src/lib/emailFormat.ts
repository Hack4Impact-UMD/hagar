/** Shown in place of a count or rate the platform didn't report. */
export const MISSING_STAT = "—";

/** A count with thousands separators, like `156,432`. */
export function formatCount(count: number | null): string {
  return count === null ? MISSING_STAT : count.toLocaleString("en-US");
}

/** A 0–1 rate as a percentage with one decimal place, like `51.2%`. */
export function formatRate(rate: number | null): string {
  return rate === null
    ? MISSING_STAT
    : rate.toLocaleString("en-US", {
        style: "percent",
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
}

/**
 * A send time as its UTC calendar day, like `October 2, 2026`. Picked dates
 * are stored as noon UTC, so this keeps them on the day that was picked.
 */
export function formatSentDate(sentAt: string): string {
  return new Date(sentAt).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
