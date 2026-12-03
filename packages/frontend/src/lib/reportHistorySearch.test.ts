import { describe, expect, it } from "vitest";
import {
  parseReportHistorySearch,
  toReportFilters,
  toReportSortDirection,
} from "@frontend/lib/reportHistorySearch.ts";

describe("parseReportHistorySearch", () => {
  it("returns all defaults for an empty URL", () => {
    expect(parseReportHistorySearch({})).toEqual({});
  });

  it("keeps every valid value", () => {
    const search = {
      q: "overview",
      date: "LAST_90_DAYS",
      author: ["uid-1", "uid-2"],
      sort: "asc",
    };
    expect(parseReportHistorySearch(search)).toEqual(search);
  });

  it("keeps a custom range and drops the preset it replaces", () => {
    expect(
      parseReportHistorySearch({
        date: "THIS_YEAR",
        from: "2026-01-01",
        to: "2026-02-01",
      }),
    ).toEqual({ from: "2026-01-01", to: "2026-02-01" });
  });

  it("drops unknown values instead of throwing", () => {
    expect(
      parseReportHistorySearch({
        date: "forever",
        author: "uid-1",
        sort: "newest",
      }),
    ).toEqual({});
  });

  it("removes duplicate and empty author ids, and reads numeric ones as text", () => {
    expect(
      parseReportHistorySearch({ author: ["a", "a", "", 123, null] }),
    ).toEqual({ author: ["a", "123"] });
  });

  it("drops an author id too long to be a requester", () => {
    expect(
      parseReportHistorySearch({ author: ["a".repeat(129), "ok"] }),
    ).toEqual({ author: ["ok"] });
  });
});

describe("toReportFilters", () => {
  it("turns an empty URL into no filters", () => {
    expect(toReportFilters({})).toEqual({
      search: "",
      date: "ALL_TIME",
      authors: [],
    });
  });

  it("turns a custom range into the date filter", () => {
    expect(
      toReportFilters({
        q: "q3",
        from: "2026-01-01",
        to: "2026-02-01",
        author: ["a"],
      }),
    ).toEqual({
      search: "q3",
      date: { from: "2026-01-01", to: "2026-02-01" },
      authors: ["a"],
    });
  });
});

describe("toReportSortDirection", () => {
  it("sorts newest first unless the URL asks otherwise", () => {
    expect(toReportSortDirection({})).toBe("desc");
    expect(toReportSortDirection({ sort: "asc" })).toBe("asc");
  });
});
