import { describe, expect, it } from "vitest";
import {
  NO_REPORT_FILTERS,
  applyReportFilters,
  filterReports,
  sortReports,
  UNKNOWN_VIEW_NAME,
  viewNameFor,
} from "@frontend/lib/reportSearch.ts";
import type { ReportFilters } from "@frontend/lib/reportSearch.ts";

const viewNames = new Map([
  ["v1", "Q3 Sales"],
  ["v2", "Executive Overview"],
  ["v3", "Staff Overview"],
]);

// Newest first, as the backend returns them.
const reports = [
  { reportId: "r1", viewId: "v2" },
  { reportId: "r2", viewId: "v1" },
  { reportId: "r3", viewId: "v3" },
  { reportId: "r4", viewId: "v2" },
  { reportId: "r5", viewId: "missing" },
];

function ids(query: string) {
  return filterReports(reports, viewNames, query).map((r) => r.reportId);
}

describe("filterReports", () => {
  it("keeps every report for an empty or blank query", () => {
    expect(ids("")).toEqual(["r1", "r2", "r3", "r4", "r5"]);
    expect(ids("   ")).toEqual(["r1", "r2", "r3", "r4", "r5"]);
  });

  it("matches anywhere in the view name, ignoring case and spaces around it", () => {
    expect(ids("overview")).toEqual(["r1", "r3", "r4"]);
    expect(ids("  EXEC ")).toEqual(["r1", "r4"]);
    expect(ids("sales")).toEqual(["r2"]);
  });

  it("keeps the original order", () => {
    expect(ids("view")).toEqual(["r1", "r3", "r4", "r5"]);
  });

  it("matches a report whose view is missing by the name it shows", () => {
    expect(ids("unknown")).toEqual(["r5"]);
  });

  it("returns nothing when no name matches", () => {
    expect(ids("budget")).toEqual([]);
  });
});

describe("viewNameFor", () => {
  it("falls back when the view isn't in the list", () => {
    expect(viewNameFor(viewNames, "v1")).toBe("Q3 Sales");
    expect(viewNameFor(viewNames, "missing")).toBe(UNKNOWN_VIEW_NAME);
  });
});

describe("applyReportFilters", () => {
  const NOW = new Date("2026-06-15T12:00:00.000Z");
  const daysAgo = (days: number) =>
    new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  const dated = [
    { reportId: "r1", viewId: "v1", takenAt: daysAgo(2), requesterUid: "ana" },
    { reportId: "r2", viewId: "v2", takenAt: daysAgo(40), requesterUid: "bo" },
    {
      reportId: "r3",
      viewId: "v2",
      takenAt: daysAgo(400),
      requesterUid: "ana",
    },
  ];
  const ids = (filters: Partial<ReportFilters>) =>
    applyReportFilters(
      dated,
      viewNames,
      { ...NO_REPORT_FILTERS, ...filters },
      NOW,
    ).map((r) => r.reportId);

  it("keeps everything with no filters", () => {
    expect(ids({})).toEqual(["r1", "r2", "r3"]);
  });

  it("keeps reports taken inside the date window", () => {
    expect(ids({ date: "LAST_30_DAYS" })).toEqual(["r1"]);
    expect(ids({ date: "LAST_90_DAYS" })).toEqual(["r1", "r2"]);
  });

  it("includes both days of a custom range", () => {
    // Local calendar days, so the days are worked out in local time.
    const localDay = (iso: string) => {
      const date = new Date(iso);
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${date.getFullYear()}-${month}-${day}`;
    };
    const day = localDay(daysAgo(40));
    expect(ids({ date: { from: day, to: day } })).toEqual(["r2"]);
  });

  it("keeps reports from any of the chosen authors", () => {
    expect(ids({ authors: ["ana"] })).toEqual(["r1", "r3"]);
    expect(ids({ authors: ["ana", "bo"] })).toEqual(["r1", "r2", "r3"]);
  });

  it("matches nothing for an author who has no reports", () => {
    expect(ids({ authors: ["nobody"] })).toEqual([]);
  });

  it("requires every filter to match at once", () => {
    expect(
      ids({ search: "overview", date: "LAST_90_DAYS", authors: ["bo"] }),
    ).toEqual(["r2"]);
  });
});

describe("sortReports", () => {
  const rows = [
    { reportId: "b", takenAt: "2026-05-01T00:00:00.000Z" },
    { reportId: "c", takenAt: "2026-06-01T00:00:00.000Z" },
    { reportId: "a", takenAt: "2026-05-01T00:00:00.000Z" },
  ];
  const ids = (sorted: typeof rows) => sorted.map((r) => r.reportId);

  it("puts the most recent report first by default, breaking ties on id", () => {
    expect(ids(sortReports(rows))).toEqual(["c", "a", "b"]);
  });

  it("puts the oldest report first when ascending", () => {
    expect(ids(sortReports(rows, "asc"))).toEqual(["a", "b", "c"]);
  });

  it("does not reorder the list it was given", () => {
    sortReports(rows);
    expect(ids(rows)).toEqual(["b", "c", "a"]);
  });
});
