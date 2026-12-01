import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "@frontend/lib/campaign-list.ts";
import {
  parseCampaignSearch,
  toFilters,
  toSortDirection,
} from "@frontend/lib/campaignSearch.ts";

describe("parseCampaignSearch", () => {
  it("returns all defaults for an empty URL", () => {
    expect(parseCampaignSearch({})).toEqual({});
  });

  it("keeps every valid value", () => {
    const search = {
      q: "appeal",
      date: "LAST_90_DAYS",
      status: ["Active", "Ended"],
      region: ["US"],
      channel: ["EMAIL"],
      sort: "asc",
    };
    expect(parseCampaignSearch(search)).toEqual(search);
  });

  it("drops unknown values instead of throwing", () => {
    expect(
      parseCampaignSearch({
        date: "forever",
        status: "Active",
        region: ["Mars"],
        sort: "newest",
      }),
    ).toEqual({});
  });

  it("drops ALL_TIME, since it is the default", () => {
    expect(parseCampaignSearch({ date: "ALL_TIME" })).toEqual({});
  });

  it("keeps the valid entries of a list and drops the rest", () => {
    expect(parseCampaignSearch({ status: ["Ended", "Bogus"] })).toEqual({
      status: ["Ended"],
    });
  });

  it("removes duplicates and puts list entries in a fixed order", () => {
    expect(
      parseCampaignSearch({ status: ["Ended", "Not Started", "Ended"] }),
    ).toEqual({ status: ["Not Started", "Ended"] });
  });

  it("reads a numeric search as text", () => {
    expect(parseCampaignSearch({ q: 2026 })).toEqual({ q: "2026" });
  });

  it("treats an empty search as no search", () => {
    expect(parseCampaignSearch({ q: "" })).toEqual({});
  });

  it("keeps a custom range and drops the preset it replaces", () => {
    expect(
      parseCampaignSearch({
        date: "LAST_30_DAYS",
        from: "2026-10-01",
        to: "2026-12-31",
      }),
    ).toEqual({ from: "2026-10-01", to: "2026-12-31" });
  });

  it("drops a custom range missing an end or ending before it starts", () => {
    expect(parseCampaignSearch({ from: "2026-10-01" })).toEqual({});
    expect(
      parseCampaignSearch({ from: "2026-12-31", to: "2026-10-01" }),
    ).toEqual({});
  });

  it("drops impossible days", () => {
    expect(
      parseCampaignSearch({ from: "2026-02-30", to: "2026-03-01" }),
    ).toEqual({});
  });
});

describe("toFilters", () => {
  it("turns an empty URL into no filters", () => {
    expect(toFilters({})).toEqual(NO_FILTERS);
  });

  it("carries every URL value into the filters", () => {
    expect(
      toFilters({
        q: "appeal",
        date: "THIS_YEAR",
        status: ["Active"],
        region: ["Canada"],
        channel: ["EMAIL"],
      }),
    ).toEqual({
      search: "appeal",
      date: "THIS_YEAR",
      statuses: ["Active"],
      regions: ["Canada"],
      channels: ["EMAIL"],
    });
  });

  it("turns a custom range into the date filter", () => {
    expect(toFilters({ from: "2026-10-01", to: "2026-12-31" }).date).toEqual({
      from: "2026-10-01",
      to: "2026-12-31",
    });
  });
});

describe("toSortDirection", () => {
  it("sorts newest first unless the URL asks otherwise", () => {
    expect(toSortDirection({})).toBe("desc");
    expect(toSortDirection({ sort: "asc" })).toBe("asc");
  });
});
