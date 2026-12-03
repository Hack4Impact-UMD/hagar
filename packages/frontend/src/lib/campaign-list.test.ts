import type { Campaign } from "@repo/common";
import { describe, expect, it } from "vitest";
import type {
  CampaignFilters,
  CampaignRow,
} from "@frontend/lib/campaign-list.ts";
import {
  NO_FILTERS,
  campaignChannels,
  campaignStatus,
  filterCampaigns,
  sortCampaigns,
  toCampaignRows,
} from "@frontend/lib/campaign-list.ts";
import { formatDateRange } from "@frontend/lib/listFilters.ts";
import { localDay } from "@frontend/lib/campaign-dates.ts";

const NOW = new Date("2026-06-15T12:00:00.000Z");
const TODAY = localDay(NOW);

/** A campaign date `offset` days from the viewer's today, at UTC midnight. */
function day(offset: number): string {
  const date = new Date(`${TODAY}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString();
}

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    campaignId: "c1",
    name: "Year-End Giving Appeal",
    region: "US",
    color: "Blue",
    startDate: day(-10),
    endDate: day(10),
    notes: "",
    updatedAt: NOW.toISOString(),
    utmCodes: [],
    linkedItems: [],
    ...overrides,
  };
}

function dated(
  campaignId: string,
  start: number,
  end: number,
  overrides: Partial<Campaign> = {},
): Campaign {
  return campaign({
    campaignId,
    startDate: day(start),
    endDate: day(end),
    ...overrides,
  });
}

describe("campaignStatus", () => {
  const status = (start: number, end: number) =>
    campaignStatus({ startDate: day(start), endDate: day(end) }, TODAY);

  it("is Not started until the start day", () => {
    expect(status(1, 10)).toBe("Not started");
  });

  it("is Active from the start day through the end day", () => {
    expect(status(0, 10)).toBe("Active");
    expect(status(-10, 0)).toBe("Active");
  });

  it("is Ended the day after the end day", () => {
    expect(status(-10, -1)).toBe("Ended");
  });
});

describe("formatDateRange", () => {
  const format = (startDate: string, endDate: string) =>
    formatDateRange({ startDate, endDate }, "UTC");

  it("writes the year once when both ends share it", () => {
    expect(format("2026-10-02T00:00:00.000Z", "2026-12-15T00:00:00.000Z")).toBe(
      "Oct 2 – Dec 15, 2026",
    );
  });

  it("writes both years when the range crosses into a new year", () => {
    expect(format("2025-12-20T00:00:00.000Z", "2026-01-05T00:00:00.000Z")).toBe(
      "Dec 20, 2025 – Jan 5, 2026",
    );
  });

  it("writes a single date for a one-day campaign", () => {
    expect(format("2026-10-02T00:00:00.000Z", "2026-10-02T00:00:00.000Z")).toBe(
      "Oct 2, 2026",
    );
  });

  it("uses the given time zone to decide the day", () => {
    const midnightUtc = {
      startDate: "2026-10-03T00:00:00.000Z",
      endDate: "2026-10-03T00:00:00.000Z",
    };
    expect(formatDateRange(midnightUtc, "America/New_York")).toBe(
      "Oct 2, 2026",
    );
  });
});

describe("campaignChannels", () => {
  it("lists each kind of linked item once", () => {
    const withEmails = campaign({
      linkedItems: [
        { type: "EMAIL", id: "e1" },
        { type: "EMAIL", id: "e2" },
      ],
    });
    expect(campaignChannels(withEmails)).toEqual(["EMAIL"]);
  });

  it("is empty for a campaign with no links", () => {
    expect(campaignChannels(campaign())).toEqual([]);
  });
});

describe("filterCampaigns", () => {
  const rows = toCampaignRows(
    [
      dated("active", -20, 5, {
        name: "Year-End Giving Appeal",
        linkedItems: [{ type: "EMAIL", id: "e1" }],
      }),
      dated("ended", -60, -45, { name: "Spring Gala", region: "Canada" }),
      dated("old", -400, -380, { name: "Last Year Drive" }),
      dated("upcoming", 10, 40, { name: "Giving Tuesday" }),
    ],
    NOW,
  );

  const ids = (filters: Partial<CampaignFilters>) =>
    filterCampaigns(rows, { ...NO_FILTERS, ...filters }, NOW).map(
      (row) => row.campaign.campaignId,
    );

  it("keeps everything with no filters", () => {
    expect(ids({})).toEqual(["active", "ended", "old", "upcoming"]);
  });

  it("matches names containing the search, ignoring case and outer spaces", () => {
    expect(ids({ search: "  GIVING " })).toEqual(["active", "upcoming"]);
  });

  it("matches campaigns that run at any point in the date window", () => {
    expect(ids({ date: "LAST_30_DAYS" })).toEqual(["active"]);
    // "ended" started before the window but runs into it.
    expect(ids({ date: "LAST_90_DAYS" })).toEqual(["active", "ended"]);
  });

  it("leaves campaigns that haven't started out of windows ending now", () => {
    expect(ids({ date: "THIS_YEAR" })).not.toContain("upcoming");
  });

  it("counts a campaign's first day in full for a custom range", () => {
    const from = day(-50).slice(0, 10);
    expect(ids({ date: { from, to: day(-20).slice(0, 10) } })).toEqual([
      "active",
      "ended",
    ]);
    expect(ids({ date: { from, to: day(-21).slice(0, 10) } })).toEqual([
      "ended",
    ]);
  });

  it("matches any of the chosen statuses", () => {
    expect(ids({ statuses: ["Active", "Not started"] })).toEqual([
      "active",
      "upcoming",
    ]);
  });

  it("matches any of the chosen regions", () => {
    expect(ids({ regions: ["Canada"] })).toEqual(["ended"]);
  });

  it("matches campaigns with any of the chosen channels", () => {
    expect(ids({ channels: ["EMAIL"] })).toEqual(["active"]);
  });

  it("requires every filter to match at once", () => {
    expect(ids({ search: "giving", statuses: ["Ended"] })).toEqual([]);
  });
});

describe("sortCampaigns", () => {
  const rows: CampaignRow[] = toCampaignRows(
    [
      dated("older", -90, -60, { name: "Older" }),
      dated("upcoming", 5, 20, { name: "Upcoming" }),
      dated("newer", -30, -1, { name: "Newer" }),
    ],
    NOW,
  );
  const ids = (sorted: CampaignRow[]) =>
    sorted.map((row) => row.campaign.campaignId);

  it("puts the latest end date first by default", () => {
    expect(ids(sortCampaigns(rows))).toEqual(["upcoming", "newer", "older"]);
  });

  it("puts the earliest end date first when ascending", () => {
    expect(ids(sortCampaigns(rows, "asc"))).toEqual([
      "older",
      "newer",
      "upcoming",
    ]);
  });

  it("breaks ties on the same end date by name", () => {
    const tied = toCampaignRows(
      [
        dated("z", -10, -5, { name: "Zeta" }),
        dated("a", -20, -5, { name: "Alpha" }),
      ],
      NOW,
    );
    expect(ids(sortCampaigns(tied))).toEqual(["a", "z"]);
  });

  it("does not reorder the list it was given", () => {
    sortCampaigns(rows);
    expect(ids(rows)).toEqual(["older", "upcoming", "newer"]);
  });
});
