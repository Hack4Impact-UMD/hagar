import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Calendar } from "@frontend/components/ui/calendar.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@frontend/components/ui/popover.tsx";
import {
  CalendarBlankIcon,
  DotsThreeVerticalIcon,
  NotePencilIcon,
  PencilSimpleIcon,
  UserPlusIcon,
} from "@phosphor-icons/react";
import type {
  EmailCampaignRecord,
  EmailCampaignStats,
  UserRegion,
} from "@repo/common";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@frontend/components/ui/dropdown-menu.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Input } from "@frontend/components/ui/input.tsx";
import {
  CELL_PADDING,
  ListTableFrame,
  ListTableMessage,
  ListTableSkeleton,
} from "@frontend/components/list/list-table.tsx";
import type { ListColumn } from "@frontend/components/list/list-table.tsx";
import {
  MultiSelectFilter,
  SearchBox,
  SingleSelectFilter,
} from "@frontend/components/list/list-filters.tsx";
import { TableCell, TableRow } from "@frontend/components/ui/table.tsx";
import { EditEmailDialog } from "@frontend/components/emails/edit-email-dialog.tsx";
import {
  calendarDateToUtcString,
  utcStringToCalendarDate,
} from "@frontend/lib/emailDates.ts";
import type { EmailEdits } from "@frontend/components/emails/edit-email-dialog.tsx";
import type { SortDirection } from "@frontend/lib/listFilters.ts";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  emailCampaignStats,
  isActive,
  reportsSends,
  userRegions,
} from "@repo/common";
import { formatCount, formatRate } from "@frontend/lib/emailFormat.ts";

export const Route = createFileRoute("/_app/emails/list")({
  head: () => pageTitle("Emails"),
  component: Emails,
});

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const NUMBER_FORMATTER = new Intl.NumberFormat("en-US");

function formatSentDate(utcDate: string): string {
  return DATE_FORMATTER.format(new Date(utcDate));
}

const ALL_FILTER = "all";

type DateFilterOption =
  | typeof ALL_FILTER
  | "scheduled"
  | "unscheduled"
  | "last_30_days";

// The unfiltered choice comes first, as `SingleSelectFilter` expects.
const DATE_FILTER_OPTIONS: readonly DateFilterOption[] = [
  ALL_FILTER,
  "scheduled",
  "unscheduled",
  "last_30_days",
];

const DATE_FILTER_LABELS: Record<DateFilterOption, string> = {
  all: "All dates",
  scheduled: "Has date",
  unscheduled: "Needs date",
  last_30_days: "Last 30 days",
};

function filterEmails(
  emails: readonly EmailCampaignRecord[],
  search: string,
  dateFilter: DateFilterOption,
  regionFilter: readonly UserRegion[],
  now = new Date(),
): EmailCampaignRecord[] {
  const normalizedQuery = search.trim().toLowerCase();
  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  // Picked dates can be in the future, which aren't "in the last 30 days".
  // Compared by calendar day, since picked dates are stored as noon UTC.
  const startOfTomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  ).getTime();

  return emails.filter((email) => {
    if (
      normalizedQuery &&
      !email.name.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }

    if (regionFilter.length > 0 && !regionFilter.includes(email.region)) {
      return false;
    }

    if (dateFilter === "unscheduled") {
      return email.sentAt === undefined;
    }
    if (dateFilter === "scheduled") {
      return email.sentAt !== undefined;
    }
    if (dateFilter === "last_30_days") {
      if (email.sentAt === undefined) return false;
      return (
        new Date(email.sentAt).getTime() >= thirtyDaysAgoMs &&
        utcStringToCalendarDate(email.sentAt).getTime() < startOfTomorrow
      );
    }

    return true;
  });
}

function sortEmailsByDate(
  emails: readonly EmailCampaignRecord[],
  direction: SortDirection,
): EmailCampaignRecord[] {
  return [...emails].sort((a, b) => {
    if (a.sentAt === undefined && b.sentAt === undefined) return 0;
    if (a.sentAt === undefined) return 1;
    if (b.sentAt === undefined) return -1;

    const diff = new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime();
    return direction === "asc" ? diff : -diff;
  });
}

function Emails() {
  const emailsQuery = useQuery(trpc.emails.list.queryOptions());
  const emails = useMemo(() => emailsQuery.data ?? [], [emailsQuery.data]);
  // Edits only change the loaded list for now: there is no procedure to save
  // them yet, so the next refetch brings back what's stored.
  const setEmails = (
    update: (prev: EmailCampaignRecord[]) => EmailCampaignRecord[],
  ) =>
    queryClient.setQueryData(trpc.emails.list.queryKey(), (prev) =>
      prev ? update(prev) : prev,
    );
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilterOption>(ALL_FILTER);
  const [regionFilter, setRegionFilter] = useState<readonly UserRegion[]>([]);
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const visibleEmails = useMemo(() => {
    const filtered = filterEmails(emails, search, dateFilter, regionFilter);
    return sortEmailsByDate(filtered, sortDirection);
  }, [emails, search, dateFilter, regionFilter, sortDirection]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    dateFilter !== ALL_FILTER ||
    regionFilter.length > 0;

  const resetFilters = () => {
    setSearch("");
    setDateFilter(ALL_FILTER);
    setRegionFilter([]);
  };

  const toggleDateSort = () => {
    setSortDirection((prev) => (prev === "desc" ? "asc" : "desc"));
  };

  const updateRecipients = (emailCampaignId: string, sent: number) => {
    setEmails((prev) =>
      prev.map((email) =>
        email.emailCampaignId === emailCampaignId ? { ...email, sent } : email,
      ),
    );
  };

  const updateSentAt = (
    emailCampaignId: string,
    sentAt: string | undefined,
  ) => {
    setEmails((prev) =>
      prev.map((email) =>
        email.emailCampaignId === emailCampaignId
          ? { ...email, sentAt }
          : email,
      ),
    );
  };

  const [editingRecipientsId, setEditingRecipientsId] = useState<string | null>(
    null,
  );

  const updateEmail = (emailCampaignId: string, edits: EmailEdits) => {
    setEmails((prev) =>
      prev.map((email) =>
        email.emailCampaignId === emailCampaignId
          ? { ...email, ...edits }
          : email,
      ),
    );
  };

  const deleteEmail = (emailCampaignId: string) => {
    setEmails((prev) =>
      prev.filter((email) => email.emailCampaignId !== emailCampaignId),
    );
  };

  return (
    <main className="flex h-svh flex-col gap-6 px-8 pt-10 pb-6 md:px-14">
      <h1
        data-testid="emails-heading"
        className="shrink-0 text-[2.1875rem] leading-[normal] font-bold text-black"
      >
        Emails
      </h1>

      {emailsQuery.isError ? (
        <Message>
          <p role="alert" className="text-destructive">
            Emails could not be loaded.
          </p>
          <Button variant="outline" onClick={() => void emailsQuery.refetch()}>
            Try again
          </Button>
        </Message>
      ) : emailsQuery.isPending ? (
        <ListTableSkeleton
          columns={COLUMNS}
          actionsWidth={ACTIONS_WIDTH}
          testId="emails-loading"
          sort={sortDirection}
        />
      ) : emails.length === 0 ? (
        <Message>
          <p>
            No emails yet. They show up here once they sync from their platform.
          </p>
        </Message>
      ) : (
        <section className="flex min-h-0 flex-1 flex-col gap-6">
          <div className="flex shrink-0 flex-col gap-12.5">
            <div
              aria-label="Email filters"
              className="flex flex-wrap items-center gap-2"
            >
              <SearchBox
                label="Search emails by name"
                testId="emails-search"
                value={search}
                // Filters live in this page's state rather than the URL, so the
                // box's value never trails what was typed.
                latestValue={() => search}
                onChange={setSearch}
              />
              <SingleSelectFilter
                label="Date"
                panelLabel="Date sent"
                options={DATE_FILTER_OPTIONS}
                optionLabels={DATE_FILTER_LABELS}
                selected={dateFilter}
                onChange={setDateFilter}
                testId="emails-date-filter"
              />
              <MultiSelectFilter
                label="Region"
                testId="emails-region-filter"
                options={userRegions}
                selected={regionFilter}
                onChange={(update) => setRegionFilter((prev) => update(prev))}
                renderOption={(region) => region}
              />

              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>

            <p
              data-testid="emails-count"
              className="text-base leading-none text-[#6B6B6B]"
            >
              Showing {visibleEmails.length} of {emails.length} emails
            </p>
          </div>

          {visibleEmails.length === 0 ? (
            <ListTableMessage
              columns={COLUMNS}
              actionsWidth={ACTIONS_WIDTH}
              sort={sortDirection}
              onToggleSort={toggleDateSort}
            >
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>No emails match your filters.</p>
                <Button type="button" variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              </div>
            </ListTableMessage>
          ) : (
            <EmailsTable
              emails={visibleEmails}
              sortDirection={sortDirection}
              onToggleDateSort={toggleDateSort}
              onUpdateRecipients={updateRecipients}
              onUpdateSentAt={updateSentAt}
              onUpdateEmail={updateEmail}
              editingRecipientsId={editingRecipientsId}
              onEditRecipients={setEditingRecipientsId}
              onDeleteEmail={deleteEmail}
            />
          )}
        </section>
      )}
    </main>
  );
}

const COLUMNS: readonly ListColumn[] = [
  { label: "Name", width: "w-[19%]", bar: "w-24" },
  {
    label: "Date Sent",
    width: "w-[13%]",
    bar: "w-24",
    sortTestId: "sort-date-sent",
  },
  { label: "Region", width: "w-[13%]", bar: "w-20" },
  { label: "Recipients", width: "w-[11%]", bar: "w-20" },
  {
    label: "Open Rate",
    width: "w-[11%]",
    bar: "w-14",
    dot: "var(--chart-open-rate)",
  },
  {
    label: "Click Rate",
    width: "w-[11%]",
    bar: "w-14",
    dot: "var(--chart-click-rate)",
  },
  { label: "CTOR", width: "w-[11%]", bar: "w-14", dot: "var(--chart-ctor)" },
];
// The last, unlabelled column holds each row's engagement bar and ⋮ menu.
const ACTIONS_WIDTH = "w-[11%]";

function EmailsTable({
  emails,
  sortDirection,
  onToggleDateSort,
  onUpdateRecipients,
  onUpdateSentAt,
  onUpdateEmail,
  editingRecipientsId,
  onEditRecipients,
  onDeleteEmail,
}: {
  emails: readonly EmailCampaignRecord[];
  sortDirection: SortDirection;
  onToggleDateSort: () => void;
  onUpdateRecipients: (emailCampaignId: string, sent: number) => void;
  onUpdateSentAt: (emailCampaignId: string, sentAt: string | undefined) => void;
  onUpdateEmail: (emailCampaignId: string, edits: EmailEdits) => void;
  editingRecipientsId: string | null;
  onEditRecipients: (emailCampaignId: string | null) => void;
  onDeleteEmail: (emailCampaignId: string) => void;
}) {
  return (
    <ListTableFrame
      columns={COLUMNS}
      actionsWidth={ACTIONS_WIDTH}
      testId="emails-table"
      sort={sortDirection}
      onToggleSort={onToggleDateSort}
    >
      {emails.map((email) => (
        <EmailRow
          key={email.emailCampaignId}
          email={email}
          isEditingRecipients={editingRecipientsId === email.emailCampaignId}
          onUpdateRecipients={onUpdateRecipients}
          onUpdateSentAt={onUpdateSentAt}
          onUpdateEmail={onUpdateEmail}
          onEditRecipients={onEditRecipients}
          onDeleteEmail={onDeleteEmail}
        />
      ))}
    </ListTableFrame>
  );
}

function RecipientsCell({
  email,
  isEditing,
  onStartEditing,
  onStopEditing,
  onSave,
}: {
  email: EmailCampaignRecord;
  isEditing: boolean;
  onStartEditing: () => void;
  onStopEditing: () => void;
  onSave: (sent: number) => void;
}) {
  if (isEditing) {
    return (
      <RecipientsInput email={email} onStop={onStopEditing} onSave={onSave} />
    );
  }

  if (email.sent === undefined) {
    return (
      <button
        type="button"
        data-testid={`add-recipients-${email.emailCampaignId}`}
        onClick={onStartEditing}
        className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <UserPlusIcon className="size-4" aria-hidden />
        Add count
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid={`edit-recipients-${email.emailCampaignId}`}
      aria-label={`Edit recipients for ${email.name}`}
      onClick={onStartEditing}
      className="group -ml-2.5 inline-flex cursor-pointer items-center gap-2 rounded-md border border-transparent px-2.5 py-1 text-[#6B6B6B] transition-colors hover:border-border hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span>{NUMBER_FORMATTER.format(email.sent)}</span>
      <PencilSimpleIcon
        className="size-3.5 opacity-60 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
    </button>
  );
}

// Mounted fresh for each edit, so it always starts from the saved count.
function RecipientsInput({
  email,
  onStop,
  onSave,
}: {
  email: EmailCampaignRecord;
  onStop: () => void;
  onSave: (sent: number) => void;
}) {
  const [draft, setDraft] = useState(
    email.sent === undefined ? "" : String(email.sent),
  );
  const inputRef = useRef<HTMLInputElement>(null);
  // Opened by a click on purpose, so typing should go straight in.
  useEffect(() => inputRef.current?.focus(), []);

  const commit = () => {
    const parsed = Number(draft.trim().replaceAll(",", ""));
    if (draft.trim() !== "" && Number.isInteger(parsed) && parsed >= 0) {
      onSave(parsed);
    }
    onStop();
  };

  return (
    <Input
      type="text"
      inputMode="numeric"
      ref={inputRef}
      aria-label={`Recipients for ${email.name}`}
      data-testid={`recipients-input-${email.emailCampaignId}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        } else if (e.key === "Escape") {
          e.preventDefault();
          onStop();
        }
      }}
      className="h-8 w-28 border-primary px-2.5 text-sm"
    />
  );
}

function DateSentCell({
  email,
  onSave,
}: {
  email: EmailCampaignRecord;
  onSave: (sentAt: string | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draftDate, setDraftDate] = useState<Date | undefined>(() =>
    email.sentAt ? utcStringToCalendarDate(email.sentAt) : undefined,
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftDate(
        email.sentAt ? utcStringToCalendarDate(email.sentAt) : undefined,
      );
    }
    setOpen(nextOpen);
  };

  const handleClear = () => {
    setDraftDate(undefined);
  };

  const handleDone = () => {
    onSave(draftDate ? calendarDateToUtcString(draftDate) : undefined);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        type="button"
        data-testid={`edit-date-${email.emailCampaignId}`}
        aria-label={
          email.sentAt
            ? `Edit date sent for ${email.name}`
            : `Add date sent for ${email.name}`
        }
        className={
          open
            ? "-ml-2.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-primary bg-background px-2.5 py-1 text-foreground"
            : email.sentAt
              ? "group -ml-2.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2.5 py-1 text-[#6B6B6B] transition-colors hover:border-border hover:bg-muted/60 hover:text-foreground"
              : "-ml-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 font-medium text-primary hover:underline"
        }
      >
        {email.sentAt ? (
          <>
            <span>{formatSentDate(email.sentAt)}</span>
            <CalendarBlankIcon
              className={
                open
                  ? "size-4 text-primary"
                  : "size-4 opacity-0 transition-opacity group-hover:opacity-100"
              }
              aria-hidden
            />
          </>
        ) : (
          <>
            <CalendarBlankIcon
              className={open ? "size-4 text-primary" : "size-4"}
              aria-hidden
            />
            <span>Add date</span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3">
        <Calendar
          mode="single"
          selected={draftDate}
          onSelect={setDraftDate}
          defaultMonth={draftDate}
        />
        <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
          <Button type="button" variant="ghost" size="sm" onClick={handleClear}>
            Clear
          </Button>
          <Button type="button" size="sm" onClick={handleDone}>
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function EmailRow({
  email,
  onUpdateRecipients,
  onUpdateSentAt,
  onUpdateEmail,
  onEditRecipients,
  isEditingRecipients,
  onDeleteEmail,
}: {
  email: EmailCampaignRecord;
  isEditingRecipients: boolean;
  onUpdateRecipients: (emailCampaignId: string, sent: number) => void;
  onUpdateSentAt: (emailCampaignId: string, sentAt: string | undefined) => void;
  onUpdateEmail: (emailCampaignId: string, edits: EmailEdits) => void;
  onEditRecipients: (emailCampaignId: string | null) => void;
  onDeleteEmail: (emailCampaignId: string) => void;
}) {
  const navigate = useNavigate();
  const stats = emailCampaignStats(email);
  // Already cached by the root route's guard, so this resolves immediately.
  const { data: me } = useQuery({
    ...trpc.me.queryOptions(),
    staleTime: "static",
  });
  const canEdit = me !== undefined && isActive(me) && me.role !== "Viewer";
  // The platform's sync owns these when it reports them.
  const sendsLocked = !canEdit || reportsSends(email.platform);
  const [editing, setEditing] = useState(false);
  const actionsRef = useRef<HTMLButtonElement>(null);

  const openDetails = () => {
    void navigate({
      to: "/emails/details",
      search: { id: email.emailCampaignId },
    });
  };

  // Clicks inside editable cells shouldn't also open the email.
  const stopRowClick = {
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
  };

  return (
    <TableRow
      tabIndex={0}
      data-testid={`email-row-${email.emailCampaignId}`}
      onClick={openDetails}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          openDetails();
        }
      }}
      className="h-21.25 cursor-pointer border-[#ECE8E3] text-[0.9375rem] hover:bg-[#FBFAF8] focus-visible:bg-[#FBFAF8] focus-visible:outline-none"
    >
      <TableCell
        className={`${CELL_PADDING} truncate font-semibold text-[#1F1F1F]`}
      >
        {email.name}
      </TableCell>
      {sendsLocked ? (
        <TableCell className={`${CELL_PADDING} truncate text-[#6B6B6B]`}>
          {email.sentAt ? formatSentDate(email.sentAt) : "—"}
        </TableCell>
      ) : (
        <TableCell className={CELL_PADDING} {...stopRowClick}>
          <DateSentCell
            email={email}
            onSave={(sentAt) => onUpdateSentAt(email.emailCampaignId, sentAt)}
          />
        </TableCell>
      )}
      <TableCell className={`${CELL_PADDING} truncate text-[#6B6B6B]`}>
        {email.region}
      </TableCell>
      {sendsLocked ? (
        <TableCell className={`${CELL_PADDING} truncate text-[#6B6B6B]`}>
          {email.sent === undefined ? "—" : NUMBER_FORMATTER.format(email.sent)}
        </TableCell>
      ) : (
        <TableCell className={CELL_PADDING} {...stopRowClick}>
          <RecipientsCell
            email={email}
            isEditing={isEditingRecipients}
            onStartEditing={() => onEditRecipients(email.emailCampaignId)}
            onStopEditing={() => onEditRecipients(null)}
            onSave={(sent) => onUpdateRecipients(email.emailCampaignId, sent)}
          />
        </TableCell>
      )}
      <MetricCell
        hasRecipients={email.sent !== undefined}
        rate={stats?.openRate ?? null}
        count={stats?.uniqOpens ?? null}
      />
      <MetricCell
        hasRecipients={email.sent !== undefined}
        rate={stats?.clickRate ?? null}
        count={stats?.uniqClicks ?? null}
      />
      <MetricCell
        hasRecipients={email.sent !== undefined}
        rate={stats?.clickToOpenRate ?? null}
        count={stats?.uniqClicks ?? null}
      />
      <TableCell className={CELL_PADDING} {...stopRowClick}>
        <div className="flex items-center justify-end gap-3">
          <EngagementBar stats={stats?.recipients === null ? null : stats} />
          {canEdit ? (
            <>
              {/* Not modal, as in the campaign list's row menu. */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    ref={actionsRef}
                    type="button"
                    aria-label={`Actions for ${email.name}`}
                    data-testid={`email-actions-${email.emailCampaignId}`}
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#1F1F1F] outline-none hover:bg-[#F1EDE8] focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <DotsThreeVerticalIcon weight="bold" className="size-5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="min-w-36 rounded-md border-[#D9D4CE] bg-white p-1"
                >
                  <DropdownMenuItem
                    data-testid={`email-edit-${email.emailCampaignId}`}
                    onSelect={() => setEditing(true)}
                    className="cursor-pointer text-sm text-[#1F1F1F] focus:bg-[#F1DED2]"
                  >
                    Edit
                    <NotePencilIcon
                      aria-hidden="true"
                      className="ml-auto size-4 text-[#1C1917]"
                    />
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    data-testid={`email-delete-${email.emailCampaignId}`}
                    onSelect={() => onDeleteEmail(email.emailCampaignId)}
                    className="cursor-pointer text-sm text-[#1F1F1F] focus:bg-[#F1DED2]"
                  >
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <EditEmailDialog
                email={email}
                open={editing}
                onOpenChange={setEditing}
                onSave={(edits) => onUpdateEmail(email.emailCampaignId, edits)}
                // Opened from a menu item, so Radix has nowhere to send focus back
                // to on close.
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  actionsRef.current?.focus();
                }}
              />
            </>
          ) : (
            // Keeps the bars lined up with rows that have the menu.
            <span aria-hidden className="size-8 shrink-0" />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function MetricCell({
  hasRecipients,
  rate,
  count,
}: {
  hasRecipients: boolean;
  rate: number | null;
  count: number | null;
}) {
  return (
    <TableCell className={`${CELL_PADDING} leading-tight text-[#6B6B6B]`}>
      {hasRecipients ? (
        rate === null || count === null ? (
          "—"
        ) : (
          <>
            <span className="block text-[#1F1F1F]">{formatRate(rate)}</span>
            <span className="block">({formatCount(count)})</span>
          </>
        )
      ) : (
        <span className="text-sm">
          Needs
          <br />
          Recipients
        </span>
      )}
    </TableCell>
  );
}

const ENGAGEMENT_SEGMENTS = [
  { key: "openRate", color: "var(--chart-open-rate)" },
  { key: "clickRate", color: "var(--chart-click-rate)" },
  { key: "clickToOpenRate", color: "var(--chart-ctor)" },
] as const;

function EngagementBar({ stats }: { stats: EmailCampaignStats | null }) {
  return (
    <div
      aria-label={
        stats
          ? `Open ${formatRate(stats.openRate)}, Click ${formatRate(stats.clickRate)}, CTOR ${formatRate(stats.clickToOpenRate)}`
          : undefined
      }
      aria-hidden={stats ? undefined : true}
      className="flex h-2 w-16 shrink-0 overflow-hidden rounded-xs bg-[#EEEAE5]"
    >
      {/* The three rates aren't parts of one whole, so each gets a third of
          the bar. A full third is 100%, and the bar can never overflow. */}
      {stats
        ? ENGAGEMENT_SEGMENTS.map(({ key, color }) => (
            <span
              key={key}
              style={{
                width: `${(Math.min(1, Math.max(0, stats[key] ?? 0)) * 100) / 3}%`,
                backgroundColor: color,
              }}
            />
          ))
        : null}
    </div>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-[#ECE8E3] py-16 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
