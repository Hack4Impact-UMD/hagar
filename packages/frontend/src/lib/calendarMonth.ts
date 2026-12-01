const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The viewer's current month, as `YYYY-MM`. */
export function currentYearMonth(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/** `raw` if it is a `YYYY-MM` month, otherwise undefined. */
export function parseMonth(raw: unknown): string | undefined {
  return typeof raw === "string" && MONTH_PATTERN.test(raw) ? raw : undefined;
}
