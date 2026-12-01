import type { Report } from "@repo/common";
import { dateWindow } from "@frontend/lib/listFilters.ts";
import type { DateFilter, SortDirection } from "@frontend/lib/listFilters.ts";

export const UNKNOWN_VIEW_NAME = "Unknown view";

/**
 * The name to show for a report. A report stores only its view's id, so the
 * name comes from the views list and is the view's current name. Every listed
 * report's view should be in that list, but a missing one must not leave the
 * row blank.
 */
export function viewNameFor(
  viewNames: ReadonlyMap<string, string>,
  viewId: string,
): string {
  return viewNames.get(viewId) ?? UNKNOWN_VIEW_NAME;
}

/**
 * The reports whose view name contains `query`, ignoring case and surrounding
 * spaces. Keeps the order of `reports`, and a blank query keeps them all.
 */
export function filterReports<T extends Pick<Report, "viewId">>(
  reports: readonly T[],
  viewNames: ReadonlyMap<string, string>,
  query: string,
): T[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") return [...reports];
  return reports.filter((report) =>
    viewNameFor(viewNames, report.viewId).toLocaleLowerCase().includes(needle),
  );
}

export type ReportFilters = {
  search: string;
  date: DateFilter;
  // An empty list means that filter is off, not that nothing matches.
  authors: readonly string[];
};

export const NO_REPORT_FILTERS: ReportFilters = {
  search: "",
  date: "ALL_TIME",
  authors: [],
};

/**
 * The reports that match every filter: the view name contains the search, the
 * report was taken inside the date window, and its requester is one of the
 * chosen authors. Keeps the order of `reports`.
 */
export function applyReportFilters<
  T extends Pick<Report, "viewId" | "takenAt" | "requesterUid">,
>(
  reports: readonly T[],
  viewNames: ReadonlyMap<string, string>,
  filters: ReportFilters,
  now: Date,
): T[] {
  const window = dateWindow(filters.date, now);
  return filterReports(reports, viewNames, filters.search).filter((report) => {
    if (window) {
      const takenAt = new Date(report.takenAt);
      if (takenAt < window.start || takenAt > window.end) return false;
    }
    return (
      filters.authors.length === 0 ||
      filters.authors.includes(report.requesterUid)
    );
  });
}

/**
 * Orders by when each report was taken, newest first by default. Reports taken
 * at the same moment fall back to their id so the order is stable.
 */
export function sortReports<T extends Pick<Report, "reportId" | "takenAt">>(
  reports: readonly T[],
  direction: SortDirection = "desc",
): T[] {
  const sign = direction === "desc" ? -1 : 1;
  return [...reports].sort((a, b) => {
    if (a.takenAt !== b.takenAt) return a.takenAt < b.takenAt ? -sign : sign;
    return a.reportId.localeCompare(b.reportId);
  });
}
