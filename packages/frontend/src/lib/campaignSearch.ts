import { type } from "arktype";
import { userRegion, userRegions } from "@repo/common";
import {
  NO_FILTERS,
  campaignStatuses,
  channels,
} from "@frontend/lib/campaign-list.ts";
import type { CampaignFilters } from "@frontend/lib/campaign-list.ts";
import {
  dayParam,
  parseDateSearch,
  parseSearchText,
  searchText,
  sortParam,
  toDateFilter,
  urlDatePreset,
  valid,
  validEntries,
} from "@frontend/lib/listFilters.ts";
import type { SortDirection } from "@frontend/lib/listFilters.ts";

const campaignStatus = type.enumerated(...campaignStatuses);
const channel = type.enumerated(...channels);

/**
 * The campaign list's search, filters and sort, kept in the URL so a filtered
 * view survives a reload and can be shared. A missing key means its default.
 */
export const campaignSearch = type({
  "q?": searchText,
  "date?": urlDatePreset,
  // A custom range, as whole days. Set together, and in place of `date`.
  "from?": dayParam,
  "to?": dayParam,
  "status?": campaignStatus.array().atLeastLength(1),
  "region?": userRegion.array().atLeastLength(1),
  "channel?": channel.array().atLeastLength(1),
  // Newest first ("desc") is the default.
  "sort?": sortParam,
});
export type CampaignSearch = typeof campaignSearch.infer;

/**
 * Reads the search params against `campaignSearch` one key at a time,
 * dropping anything unrecognised instead of throwing, so a stale or
 * hand-edited link still opens the page. ArkType rejects a whole value, so
 * lists are cleaned entry by entry first to keep their valid entries.
 *
 * Kept as a function rather than passing `campaignSearch` to `validateSearch`
 * directly: the router types links and `navigate` from a schema's input, and
 * this keeps that input as `CampaignSearch` rather than `unknown`.
 */
export function parseCampaignSearch(
  raw: Record<string, unknown>,
): CampaignSearch {
  return {
    q: parseSearchText(raw.q),
    ...parseDateSearch(raw),
    status: validEntries(campaignStatuses, raw.status),
    region: validEntries(userRegions, raw.region),
    channel: validEntries(channels, raw.channel),
    sort: valid(sortParam, raw.sort),
  };
}

export function toFilters(search: CampaignSearch): CampaignFilters {
  return {
    search: search.q ?? NO_FILTERS.search,
    date: toDateFilter(search),
    statuses: search.status ?? NO_FILTERS.statuses,
    regions: search.region ?? NO_FILTERS.regions,
    channels: search.channel ?? NO_FILTERS.channels,
  };
}

export function toSortDirection(search: CampaignSearch): SortDirection {
  return search.sort ?? "desc";
}
