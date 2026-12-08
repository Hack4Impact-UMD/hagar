import { Link, useSearch } from "@tanstack/react-router";
import type { UserRegion } from "@repo/common";
import type { ReactNode } from "react";
import { CampaignRowMenu } from "@frontend/components/campaigns-list/campaign-row-menu.tsx";
import {
  CELL_PADDING,
  ListTableFrame,
  ListTableMessage,
  ListTableSkeleton,
} from "@frontend/components/list/list-table.tsx";
import type {
  ListColumn,
  SortProps,
} from "@frontend/components/list/list-table.tsx";
import { TableCell, TableRow } from "@frontend/components/ui/table.tsx";
import type { CampaignRow } from "@frontend/lib/campaign-list.ts";
import {
  CHANNEL_LABELS,
  STATUS_DOT_CLASS,
} from "@frontend/lib/campaign-list.ts";
import { CAMPAIGN_COLOR_CLASS } from "@frontend/lib/campaign-colors.ts";
import { formatDateRange } from "@frontend/lib/listFilters.ts";
import type { SortDirection } from "@frontend/lib/listFilters.ts";

const COLUMNS: readonly ListColumn[] = [
  { label: "Name", width: "w-[22%]", bar: "w-[9.375rem]" },
  {
    label: "Date",
    width: "w-[21%]",
    bar: "w-[8.875rem]",
    sortTestId: "campaign-sort-date",
  },
  { label: "Region", width: "w-[13%]", bar: "w-[7.5rem]" },
  { label: "Channel", width: "w-[19%]", bar: "w-[6.875rem]" },
  { label: "Status", width: "w-[17%]", bar: "w-[4.75rem]" },
];
// The last, unlabelled column holds each row's ⋮ menu.
const ACTIONS_WIDTH = "w-[8%]";

function CampaignTableRow({
  row,
  canEdit,
}: {
  row: CampaignRow;
  canEdit: boolean;
}) {
  const { campaign, status, channels } = row;
  // Handed to the campaign page so its back button restores these filters.
  const list = useSearch({ from: "/_app/campaigns" });
  return (
    <TableRow
      data-testid={`campaign-row-${campaign.campaignId}`}
      className="relative h-21.25 border-[#ECE8E3] hover:bg-[#FBFAF8]"
    >
      <TableCell className={CELL_PADDING}>
        <div className="flex items-center gap-2">
          {/* The color the campaign is drawn in on the calendar. The name
              says everything the dot does, so it is hidden from screen readers. */}
          <span
            aria-hidden="true"
            data-testid={`campaign-color-${campaign.campaignId}`}
            className={`size-2 shrink-0 rounded-full ${CAMPAIGN_COLOR_CLASS[campaign.color]}`}
          />
          <Link
            to="/campaigns/$campaignId"
            params={{ campaignId: campaign.campaignId }}
            search={{ from: "campaigns", list }}
            className="min-w-0 truncate text-[0.9375rem] font-semibold text-[#1F1F1F] outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            {campaign.name}
          </Link>
        </div>
      </TableCell>
      <TableCell
        className={`${CELL_PADDING} truncate text-[0.9375rem] text-[#6B6B6B]`}
      >
        {formatDateRange(campaign, "UTC")}
      </TableCell>
      <TableCell
        className={`${CELL_PADDING} truncate text-[0.9375rem] text-[#6B6B6B]`}
      >
        {campaign.region}
      </TableCell>
      <TableCell className={CELL_PADDING}>
        <div className="flex flex-wrap gap-1.5">
          {channels.map((channel) => (
            <span
              key={channel}
              className="rounded-full border border-[#D9D4CE] bg-white px-2 py-0.5 text-[0.8125rem] text-[#1F1F1F]"
            >
              {CHANNEL_LABELS[channel]}
            </span>
          ))}
        </div>
      </TableCell>
      <TableCell className={CELL_PADDING}>
        <span className="inline-flex items-center gap-2 text-[0.9375rem] text-[#1F1F1F]">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${STATUS_DOT_CLASS[status]}`}
          />
          {status}
        </span>
      </TableCell>
      <TableCell className={CELL_PADDING}>
        {canEdit ? <CampaignRowMenu campaign={campaign} /> : null}
      </TableCell>
    </TableRow>
  );
}

export function CampaignTable({
  rows,
  canEdit,
  ...sortProps
}: SortProps & {
  rows: readonly CampaignRow[];
  /** Whether the user may change campaigns in a region. Others get no ⋮ menu. */
  canEdit: (region: UserRegion) => boolean;
}) {
  return (
    <ListTableFrame
      columns={COLUMNS}
      actionsWidth={ACTIONS_WIDTH}
      testId="campaign-table"
      {...sortProps}
    >
      {rows.map((row) => (
        <CampaignTableRow
          key={row.campaign.campaignId}
          row={row}
          canEdit={canEdit(row.campaign.region)}
        />
      ))}
    </ListTableFrame>
  );
}

/** The table's header with a message filling the body, such as an empty state. */
export function CampaignTableMessage({
  children,
  ...sortProps
}: SortProps & { children: ReactNode }) {
  return (
    <ListTableMessage
      columns={COLUMNS}
      actionsWidth={ACTIONS_WIDTH}
      {...sortProps}
    >
      {children}
    </ListTableMessage>
  );
}

/** Takes `sort` so the Date caret already points the right way while loading. */
export function CampaignTableSkeleton({ sort }: { sort?: SortDirection }) {
  return (
    <ListTableSkeleton
      columns={COLUMNS}
      actionsWidth={ACTIONS_WIDTH}
      testId="campaign-list-loading"
      sort={sort}
    />
  );
}
