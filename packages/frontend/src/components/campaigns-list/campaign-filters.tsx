import { userRegions } from "@repo/common";
import {
  DateRangeFilter,
  FilterChips,
  MultiSelectFilter,
  SearchBox,
} from "@frontend/components/list/list-filters.tsx";
import type { UpdateSearch as UpdateListSearch } from "@frontend/components/list/list-filters.tsx";
import { dateChip, orUndefined, without } from "@frontend/lib/listFilters.ts";
import type { Chip } from "@frontend/lib/listFilters.ts";
import type { CampaignStatus } from "@frontend/lib/campaign-list.ts";
import {
  CHANNEL_LABELS,
  STATUS_DOT_CLASS,
  campaignStatuses,
  channels,
} from "@frontend/lib/campaign-list.ts";
import type { CampaignSearch } from "@frontend/lib/campaignSearch.ts";

export type UpdateSearch = UpdateListSearch<CampaignSearch>;

/** The search box and filter dropdowns above the table. */
export function CampaignFilterBar({
  search,
  setSearch,
  latestQ,
}: {
  search: CampaignSearch;
  setSearch: UpdateSearch;
  latestQ: () => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox
        label="Search campaigns by name"
        testId="campaign-search"
        value={search.q ?? ""}
        latestValue={latestQ}
        onChange={(text) =>
          // One history entry per keystroke would make Back unusable.
          setSearch(
            (prev) => ({ ...prev, q: text === "" ? undefined : text }),
            {
              replace: true,
            },
          )
        }
      />
      <DateRangeFilter
        search={search}
        setSearch={setSearch}
        testIdPrefix="campaign"
        hint="Shows campaigns running at any point in this range."
      />
      <MultiSelectFilter
        label="Status"
        testId="campaign-filter-status"
        options={campaignStatuses}
        selected={search.status ?? []}
        onChange={(update) =>
          setSearch((prev) => ({
            ...prev,
            status: orUndefined(update(prev.status ?? [])),
          }))
        }
        renderOption={(status: CampaignStatus) => (
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${STATUS_DOT_CLASS[status]}`}
            />
            {status}
          </span>
        )}
      />
      <MultiSelectFilter
        label="Region"
        testId="campaign-filter-region"
        options={userRegions}
        selected={search.region ?? []}
        onChange={(update) =>
          setSearch((prev) => ({
            ...prev,
            region: orUndefined(update(prev.region ?? [])),
          }))
        }
        renderOption={(region) => region}
      />
      <MultiSelectFilter
        label="Channel"
        testId="campaign-filter-channel"
        options={channels}
        selected={search.channel ?? []}
        onChange={(update) =>
          setSearch((prev) => ({
            ...prev,
            channel: orUndefined(update(prev.channel ?? [])),
          }))
        }
        renderOption={(channel) => CHANNEL_LABELS[channel]}
      />
    </div>
  );
}

function activeChips(search: CampaignSearch): Chip<CampaignSearch>[] {
  const chips: Chip<CampaignSearch>[] = [];
  const date = dateChip(search);
  if (date) chips.push(date);
  for (const status of search.status ?? []) {
    chips.push({
      key: `status-${status}`,
      label: status,
      remove: (prev) => ({ ...prev, status: without(prev.status, status) }),
    });
  }
  for (const region of search.region ?? []) {
    chips.push({
      key: `region-${region}`,
      label: region,
      remove: (prev) => ({ ...prev, region: without(prev.region, region) }),
    });
  }
  for (const channel of search.channel ?? []) {
    chips.push({
      key: `channel-${channel}`,
      label: CHANNEL_LABELS[channel],
      remove: (prev) => ({ ...prev, channel: without(prev.channel, channel) }),
    });
  }
  return chips;
}

/** "Showing X of Y campaigns", a removable chip per filter, and Clear all. */
export function CampaignFilterChips({
  search,
  counts,
  setSearch,
  onClearAll,
}: {
  search: CampaignSearch;
  counts?: { shown: number; total: number };
  setSearch: UpdateSearch;
  onClearAll: () => void;
}) {
  const chips = activeChips(search);
  return (
    <FilterChips
      chips={chips}
      filtered={chips.length > 0 || search.q !== undefined}
      counts={counts}
      noun="campaign"
      testId="campaign-filter-chips"
      clearTestId="campaign-clear-filters"
      setSearch={setSearch}
      onClearAll={onClearAll}
    />
  );
}
