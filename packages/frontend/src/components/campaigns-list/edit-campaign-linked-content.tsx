import type { LinkedItem, UserRegion } from "@repo/common";
import { isSameLinkedItem, userRegions } from "@repo/common";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import { Input } from "@frontend/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import type {
  LinkedContent,
  LinkedContentFilters,
} from "@frontend/lib/campaign-linked-content.ts";
import {
  describeLinkedItems,
  searchUnlinked,
} from "@frontend/lib/campaign-linked-content.ts";
import { CHANNEL_LABELS, channels } from "@frontend/lib/campaign-list.ts";
import { trpc } from "@frontend/lib/trpc.ts";

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const PILL =
  "rounded-full border border-[#D9D4CE] bg-white px-2.5 py-0.5 text-[0.8125rem] text-[#1F1F1F]";
// As tall as the search box beside them.
const FILTER_TRIGGER =
  "h-10 w-auto gap-2 rounded-md border-[#D9D4CE] px-3 text-sm text-[#1F1F1F] shadow-none data-[size=default]:h-10";

function subtitle(content: LinkedContent) {
  return [
    content.region,
    content.date && shortDate.format(new Date(content.date)),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function LinkedContentTab({
  linked,
  campaignRegion,
  sentTo,
  onChange,
}: {
  linked: LinkedItem[];
  /** The region the search starts out limited to, or "ALL" for none. */
  campaignRegion: UserRegion | "ALL";
  /**
   * The end of the range of emails to offer. The dialog sets it once, so this
   * shares the dialog's own emails query instead of fetching them again.
   */
  sentTo: string;
  onChange: (next: LinkedItem[]) => void;
}) {
  const emails = useQuery(trpc.emails.campaigns.queryOptions({ sentTo }));
  const [query, setQuery] = useState("");
  // These narrow the search results for adding content. They don't affect the
  // list of what is already linked.
  const [filters, setFilters] = useState<LinkedContentFilters>({
    region: campaignRegion,
    channel: "ALL",
  });
  const id = useId();

  if (emails.isPending) {
    return <p className="text-sm text-[#6B6B6B]">Loading content…</p>;
  }
  if (emails.isError) {
    return (
      <div
        role="alert"
        className="flex items-center gap-3 text-sm text-destructive"
      >
        Couldn&apos;t load content.
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void emails.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }

  const content = describeLinkedItems(linked, emails.data);
  const results = searchUnlinked(emails.data, linked, query, filters);
  const filtering = filters.region !== "ALL" || filters.channel !== "ALL";
  const remove = (item: LinkedItem) =>
    onChange(linked.filter((other) => !isSameLinkedItem(other, item)));

  return (
    <div className="flex flex-col gap-5">
      {/* The results list hangs from this row, so it is as wide as the search
          box and the filters together. */}
      <div className="relative flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={`${id}-search`} className="sr-only">
            Search to add more content
          </label>
          <MagnifyingGlassIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6B6B6B]"
          />
          <Input
            id={`${id}-search`}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            // The whole dialog is one form, so Enter here would otherwise save.
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
            placeholder="Search to add more content"
            autoComplete="off"
            data-testid="linked-content-search"
            className="h-10 rounded-md border-[#D9D4CE] pl-9 text-sm shadow-none md:text-sm"
          />
        </div>
        <Select
          value={filters.region}
          onValueChange={(region) =>
            setFilters((prev) => ({
              ...prev,
              region: region as LinkedContentFilters["region"],
            }))
          }
        >
          <SelectTrigger
            aria-label="Filter search by region"
            data-testid="linked-content-region-filter"
            className={FILTER_TRIGGER}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="ALL">All regions</SelectItem>
            {userRegions.map((region: UserRegion) => (
              <SelectItem key={region} value={region}>
                {region}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.channel}
          onValueChange={(channel) =>
            setFilters((prev) => ({
              ...prev,
              channel: channel as LinkedContentFilters["channel"],
            }))
          }
        >
          <SelectTrigger
            aria-label="Filter search by channel"
            data-testid="linked-content-channel-filter"
            className={FILTER_TRIGGER}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="ALL">All channels</SelectItem>
            {channels.map((channel) => (
              <SelectItem key={channel} value={channel}>
                {CHANNEL_LABELS[channel]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {query.trim() === "" ? null : (
          <ul
            aria-label="Search results"
            className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-md border border-[#D9D4CE] bg-white p-1 shadow-md"
          >
            {results.length === 0 ? (
              <li className="px-3 py-2 text-sm text-[#6B6B6B]">
                No matching content
                {filtering ? ". Check the region and channel filters." : null}
              </li>
            ) : (
              results.map((result) => (
                <li key={`${result.item.type}:${result.item.id}`}>
                  <button
                    type="button"
                    data-testid={`linked-content-add-${result.item.id}`}
                    onClick={() => {
                      onChange([...linked, result.item]);
                      setQuery("");
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-left hover:bg-[#F1EDE8] focus-visible:bg-[#F1EDE8] focus-visible:outline-none"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-[#1F1F1F]">
                        {result.title}
                      </span>
                      <span className="block text-xs text-[#6B6B6B]">
                        {subtitle(result)}
                      </span>
                    </span>
                    <span className={PILL}>
                      {CHANNEL_LABELS[result.item.type]}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      <h3 className="text-sm font-semibold text-[#1F1F1F]">
        Linked ({linked.length})
      </h3>

      {content.length === 0 ? (
        <p className="rounded-md border border-dashed border-[#D9D4CE] px-4 py-6 text-center text-sm text-[#6B6B6B]">
          Nothing linked yet. Search above to add content.
        </p>
      ) : (
        <ul
          data-testid="linked-content-list"
          className="divide-y divide-[#ECE8E3] rounded-md border border-[#ECE8E3]"
        >
          {content.map((entry) => (
            <li
              key={`${entry.item.type}:${entry.item.id}`}
              className="flex items-center gap-4 px-5 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.9375rem] text-[#1F1F1F]">
                  {entry.title}
                </p>
                <p className="text-sm text-[#6B6B6B]">{subtitle(entry)}</p>
              </div>
              <span className={PILL}>{CHANNEL_LABELS[entry.item.type]}</span>
              <button
                type="button"
                aria-label={`Unlink ${entry.title}`}
                data-testid={`linked-content-remove-${entry.item.id}`}
                onClick={() => remove(entry.item)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-[#464646] hover:bg-[#F1EDE8] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <XIcon className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
