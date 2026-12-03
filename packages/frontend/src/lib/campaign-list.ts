import type { Campaign, LinkedItem, UserRegion } from "@repo/common";
import { customWindow, dateWindow } from "@frontend/lib/listFilters.ts";
import type { DateFilter, SortDirection } from "@frontend/lib/listFilters.ts";
import { campaignDateToDay, localDay } from "@frontend/lib/campaign-dates.ts";

export const campaignStatuses = ["Active", "Not started", "Ended"] as const;
export type CampaignStatus = (typeof campaignStatuses)[number];

/** The dot drawn beside a status in the table and in the Status filter. */
export const STATUS_DOT_CLASS: Record<CampaignStatus, string> = {
  Active: "bg-[#30A46C]",
  "Not started": "bg-[#D6AE51]",
  Ended: "bg-[#5EB1EF]",
};

export type Channel = LinkedItem["type"];

/** Typed against `LinkedItem` so a new kind of item fails to compile until it has a label. */
export const CHANNEL_LABELS: Record<Channel, string> = {
  EMAIL: "Email",
};
export const channels = Object.keys(CHANNEL_LABELS) as Channel[];

/**
 * Not started: starts after `today`. Active: `today` is between the start and
 * end days, both included. Ended: the end day has passed. `today` is the
 * viewer's own calendar day, so a campaign doesn't end early for anyone behind
 * UTC.
 */
export function campaignStatus(
  campaign: Pick<Campaign, "startDate" | "endDate">,
  today: string,
): CampaignStatus {
  // Days as YYYY-MM-DD compare in date order.
  if (today < campaignDateToDay(campaign.startDate)) return "Not started";
  if (today > campaignDateToDay(campaign.endDate)) return "Ended";
  return "Active";
}

/** One entry per kind of linked item, in the order each first appears. */
export function campaignChannels(campaign: Campaign): Channel[] {
  return [...new Set(campaign.linkedItems.map((item) => item.type))];
}

export type CampaignRow = {
  campaign: Campaign;
  status: CampaignStatus;
  channels: Channel[];
};

/** Works out what the table shows for each campaign as of `now`. */
export function toCampaignRows(
  campaigns: readonly Campaign[],
  now: Date,
): CampaignRow[] {
  const today = localDay(now);
  return campaigns.map((campaign) => ({
    campaign,
    status: campaignStatus(campaign, today),
    channels: campaignChannels(campaign),
  }));
}

export type CampaignFilters = {
  search: string;
  date: DateFilter;
  // An empty list means that filter is off, not that nothing matches.
  statuses: readonly CampaignStatus[];
  regions: readonly UserRegion[];
  channels: readonly Channel[];
};

export const NO_FILTERS: CampaignFilters = {
  search: "",
  date: "ALL_TIME",
  statuses: [],
  regions: [],
  channels: [],
};

function matchesDate(row: CampaignRow, date: DateFilter, now: Date): boolean {
  const window = dateWindow(date, now);
  if (!window) return true;
  // Read as whole local days, like the window, so a campaign's first and last
  // days count in full.
  const runs = customWindow({
    from: campaignDateToDay(row.campaign.startDate),
    to: campaignDateToDay(row.campaign.endDate),
  });
  // A campaign matches if it runs at any point in the window.
  return runs.start <= window.end && runs.end >= window.start;
}

function matchesAny<T>(selected: readonly T[], values: readonly T[]): boolean {
  return selected.length === 0 || values.some((v) => selected.includes(v));
}

export function filterCampaigns(
  rows: readonly CampaignRow[],
  filters: CampaignFilters,
  now: Date,
): CampaignRow[] {
  const search = filters.search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      row.campaign.name.toLowerCase().includes(search) &&
      matchesDate(row, filters.date, now) &&
      matchesAny(filters.statuses, [row.status]) &&
      matchesAny(filters.regions, [row.campaign.region]) &&
      matchesAny(filters.channels, row.channels),
  );
}

/**
 * Orders by end date, latest first by default. Ties fall back to name so the
 * order is stable.
 */
export function sortCampaigns(
  rows: readonly CampaignRow[],
  direction: SortDirection = "desc",
): CampaignRow[] {
  const sign = direction === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const aEnd = a.campaign.endDate;
    const bEnd = b.campaign.endDate;
    if (aEnd !== bEnd) return aEnd < bEnd ? -sign : sign;
    return a.campaign.name.localeCompare(b.campaign.name);
  });
}
