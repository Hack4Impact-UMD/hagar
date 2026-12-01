import { NO_REPORT_FILTERS } from "@frontend/lib/reportSearch.ts";
import type { ReportFilters } from "@frontend/lib/reportSearch.ts";
import {
  parseDateSearch,
  parseSearchText,
  sortParam,
  toDateFilter,
  valid,
} from "@frontend/lib/listFilters.ts";
import type { DateSearch, SortDirection } from "@frontend/lib/listFilters.ts";

/** A requester id is at most this long, so anything longer can't match a report. */
const MAX_UID_LENGTH = 128;

/**
 * The report history's search, filters and sort, kept in the URL so a filtered
 * view survives a reload and can be shared. A missing key means its default.
 */
export type ReportHistorySearch = DateSearch & {
  q?: string;
  /** Requester ids. They aren't checked against the reports, so an id nobody has just matches nothing. */
  author?: string[];
  // Newest first ("desc") is the default.
  sort?: "asc";
};

// The router JSON-parses each param, so an id made only of digits arrives as
// a number.
function parseAuthors(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const uids = raw
    .map((entry) => (typeof entry === "number" ? String(entry) : entry))
    .filter(
      (entry): entry is string =>
        typeof entry === "string" &&
        entry.length > 0 &&
        entry.length <= MAX_UID_LENGTH,
    );
  const unique = [...new Set(uids)];
  return unique.length > 0 ? unique : undefined;
}

/**
 * Reads the search params one key at a time, dropping anything unrecognised
 * instead of throwing, so a stale or hand-edited link still opens the page.
 */
export function parseReportHistorySearch(
  raw: Record<string, unknown>,
): ReportHistorySearch {
  return {
    q: parseSearchText(raw.q),
    ...parseDateSearch(raw),
    author: parseAuthors(raw.author),
    sort: valid(sortParam, raw.sort),
  };
}

export function toReportFilters(search: ReportHistorySearch): ReportFilters {
  return {
    search: search.q ?? NO_REPORT_FILTERS.search,
    date: toDateFilter(search),
    authors: search.author ?? NO_REPORT_FILTERS.authors,
  };
}

export function toReportSortDirection(
  search: ReportHistorySearch,
): SortDirection {
  return search.sort ?? "desc";
}
