import { type } from "arktype";
import type { Type } from "arktype";

/*
 * The date presets, URL parsing and sort direction that list pages with a
 * search box and filters (campaigns, report history) have in common.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

export const datePresets = [
  "LAST_30_DAYS",
  "LAST_90_DAYS",
  "THIS_YEAR",
  "ALL_TIME",
] as const;
export type DatePreset = (typeof datePresets)[number];

export const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  LAST_30_DAYS: "Last 30 days",
  LAST_90_DAYS: "Last 90 days",
  THIS_YEAR: "This year",
  ALL_TIME: "All time",
};

/** Whole days as `YYYY-MM-DD`, as a date input writes them. Both ends are included. */
export type CustomRange = { from: string; to: string };
/** A preset, or a custom range picked in the Date panel. */
export type DateFilter = DatePreset | CustomRange;

export type SortDirection = "desc" | "asc";

/** The window a preset covers, ending now. `ALL_TIME` has none. */
export function presetWindow(
  preset: DatePreset,
  now: Date,
): { start: Date; end: Date } | null {
  switch (preset) {
    case "ALL_TIME":
      return null;
    case "LAST_30_DAYS":
      return { start: new Date(now.getTime() - 30 * DAY_MS), end: now };
    case "LAST_90_DAYS":
      return { start: new Date(now.getTime() - 90 * DAY_MS), end: now };
    case "THIS_YEAR":
      return { start: new Date(now.getFullYear(), 0, 1), end: now };
  }
}

/**
 * The window a custom range covers, in local time like the presets: from the
 * start of `from` to the end of `to`. A date-time with no offset parses as local.
 */
export function customWindow({ from, to }: CustomRange): {
  start: Date;
  end: Date;
} {
  return {
    start: new Date(`${from}T00:00:00`),
    end: new Date(`${to}T23:59:59.999`),
  };
}

/** The window a date filter covers, or `null` when it keeps everything. */
export function dateWindow(
  date: DateFilter,
  now: Date,
): { start: Date; end: Date } | null {
  return typeof date === "string"
    ? presetWindow(date, now)
    : customWindow(date);
}

/**
 * "Oct 2 – Dec 15, 2026". The year is written once when both ends share it,
 * and a range within one day collapses to a single date. `timeZone` defaults
 * to the viewer's own, so dates match the day the email arrived for them.
 */
export function formatDateRange(
  range: { startDate: string; endDate: string },
  timeZone?: string,
): string {
  const monthDay = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone,
  });
  const year = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone });
  const start = new Date(range.startDate);
  const end = new Date(range.endDate);
  const startYear = year.format(start);
  const endYear = year.format(end);

  if (startYear === endYear) {
    const from = monthDay.format(start);
    const to = monthDay.format(end);
    return from === to ? `${to}, ${endYear}` : `${from} – ${to}, ${endYear}`;
  }
  return `${monthDay.format(start)}, ${startYear} – ${monthDay.format(end)}, ${endYear}`;
}

/** The chip label for a custom range, like "Oct 1 – Dec 31, 2026". */
export function formatCustomRange(range: CustomRange): string {
  const { start, end } = customWindow(range);
  return formatDateRange({
    startDate: start.toISOString(),
    endDate: end.toISOString(),
  });
}

// "All time" is the default, so it never appears in the URL.
const urlDatePresets = datePresets.filter(
  (preset): preset is Exclude<DatePreset, "ALL_TIME"> => preset !== "ALL_TIME",
);

export const searchText = type("string >= 1");
export const urlDatePreset = type.enumerated(...urlDatePresets);
export const sortParam = type("'asc'");
// A whole day as `<input type="date">` writes it. The round trip rejects
// impossible days like Feb 30, which `Date` would roll over into March.
export const dayParam = type(/^\d{4}-\d{2}-\d{2}$/).narrow((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
  );
});

/** The date part of a list page's URL: a preset, or a custom range of days. */
export type DateSearch = {
  date?: Exclude<DatePreset, "ALL_TIME">;
  from?: string;
  to?: string;
};

export function valid<T extends string>(
  schema: Type<T>,
  value: unknown,
): T | undefined {
  // `allows` narrows to ArkType's distilled input type, which TypeScript
  // can't relate back to a generic `T`.
  return schema.allows(value) ? (value as T) : undefined;
}

// Filtering `allowed` rather than `value` drops unknown entries and
// duplicates, and keeps a stable order however the URL lists them.
export function validEntries<T extends string>(
  allowed: readonly T[],
  value: unknown,
): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const kept = allowed.filter((option) => value.includes(option));
  return kept.length > 0 ? kept : undefined;
}

/** The search text from the URL. */
export function parseSearchText(raw: unknown): string | undefined {
  // The router JSON-parses each param, so `?q=2026` arrives as a number.
  return valid(searchText, typeof raw === "number" ? String(raw) : raw);
}

/**
 * Reads `date`, `from` and `to` from the URL, dropping what is invalid. A
 * custom range needs both ends, in order, or it is dropped as a whole. It
 * replaces any preset, so a link can't ask for both.
 */
export function parseDateSearch(raw: Record<string, unknown>): DateSearch {
  const from = valid(dayParam, raw.from);
  const to = valid(dayParam, raw.to);
  const range = from && to && from <= to ? { from, to } : undefined;
  return {
    date: range ? undefined : valid(urlDatePreset, raw.date),
    from: range?.from,
    to: range?.to,
  };
}

export function toDateFilter(search: DateSearch): DateFilter {
  return search.from && search.to
    ? { from: search.from, to: search.to }
    : (search.date ?? "ALL_TIME");
}

/** A removable chip for one active filter. */
export type Chip<S> = {
  key: string;
  label: string;
  remove: (prev: S) => S;
};

// A filter list with nothing picked is left out of the URL entirely.
export function orUndefined<T>(list: T[]): T[] | undefined {
  return list.length > 0 ? list : undefined;
}

export function without<T>(list: readonly T[] | undefined, value: T) {
  return orUndefined((list ?? []).filter((item) => item !== value));
}

/** The chip for the date filter, if one is set. */
export function dateChip<S extends DateSearch>(search: S): Chip<S> | undefined {
  if (search.from && search.to) {
    return {
      key: "date",
      label: formatCustomRange({ from: search.from, to: search.to }),
      remove: (prev) => ({ ...prev, from: undefined, to: undefined }),
    };
  }
  if (search.date) {
    return {
      key: "date",
      label: DATE_PRESET_LABELS[search.date],
      remove: (prev) => ({ ...prev, date: undefined }),
    };
  }
  return undefined;
}
