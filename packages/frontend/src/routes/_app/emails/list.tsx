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
  WarningCircleIcon,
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
  FilterChips,
  MultiSelectFilter,
  SearchBox,
  SingleSelectFilter,
} from "@frontend/components/list/list-filters.tsx";
import {
  OutlineButton,
  StateMessage,
} from "@frontend/components/list/list-states.tsx";
import { TableCell, TableRow } from "@frontend/components/ui/table.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@frontend/components/ui/tooltip.tsx";
import { EditEmailDialog } from "@frontend/components/emails/edit-email-dialog.tsx";
import {
  calendarDateToUtcString,
  utcStringToCalendarDate,
} from "@frontend/lib/emailDates.ts";
import type { EmailEdits } from "@frontend/components/emails/edit-email-dialog.tsx";
import type { Chip, SortDirection } from "@frontend/lib/listFilters.ts";
import { EMAIL_SORT_KEYS, sortEmails } from "@frontend/lib/emailSort.ts";
import type { EmailSortKey } from "@frontend/lib/emailSort.ts";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { trpc } from "@frontend/lib/trpc.ts";
import { useUpdateEmail } from "@frontend/lib/emailMutations.ts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  canEditInRegion,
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

type EmailSort = { key: EmailSortKey; direction: SortDirection };

function isEmailSortKey(key: string): key is EmailSortKey {
  return (EMAIL_SORT_KEYS as readonly string[]).includes(key);
}

type EmailFilters = {
  search: string;
  date: DateFilterOption;
  regions: readonly UserRegion[];
};

const NO_FILTERS: EmailFilters = {
  search: "",
  date: ALL_FILTER,
  regions: [],
};

/** A removable chip for each date or region filter that's set. */
function activeChips(filters: EmailFilters): Chip<EmailFilters>[] {
  const chips: Chip<EmailFilters>[] = [];
  if (filters.date !== ALL_FILTER) {
    chips.push({
      key: "date",
      label: DATE_FILTER_LABELS[filters.date],
      remove: (prev) => ({ ...prev, date: ALL_FILTER }),
    });
  }
  for (const region of filters.regions) {
    chips.push({
      key: `region-${region}`,
      label: region,
      remove: (prev) => ({
        ...prev,
        regions: prev.regions.filter((other) => other !== region),
      }),
    });
  }
  return chips;
}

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

function Emails() {
  const emailsQuery = useQuery(trpc.emails.list.queryOptions());
  const emails = useMemo(() => emailsQuery.data ?? [], [emailsQuery.data]);
  const updateStored = useUpdateEmail();
  // Edits made in the table save as soon as they're made, with no form to keep
  // open, so a failure is reported here instead.
  const [saveFailed, setSaveFailed] = useState(false);
  const saveInTable = async (save: Promise<unknown>) => {
    setSaveFailed(false);
    try {
      await save;
    } catch {
      setSaveFailed(true);
    }
  };
  // Filters live in this page's state rather than the URL, so the search box's
  // value never trails what was typed.
  const [filters, setFilters] = useState<EmailFilters>(NO_FILTERS);
  const [sort, setSort] = useState<EmailSort>({
    key: "sentAt",
    direction: "desc",
  });

  const visibleEmails = useMemo(() => {
    const filtered = filterEmails(
      emails,
      filters.search,
      filters.date,
      filters.regions,
    );
    return sortEmails(filtered, sort.key, sort.direction);
  }, [emails, filters, sort]);

  const chips = activeChips(filters);
  const resetFilters = () => setFilters(NO_FILTERS);

  // Clicking the sorted column flips it. Clicking another starts with the
  // highest first, which is what people look for in counts and rates.
  const sortBy = (key: string) => {
    if (!isEmailSortKey(key)) return;
    setSort((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "desc" ? "asc" : "desc",
    }));
  };

  const emailById = (emailCampaignId: string) =>
    emails.find((email) => email.emailCampaignId === emailCampaignId);

  const updateRecipients = (emailCampaignId: string, sent: number) => {
    const email = emailById(emailCampaignId);
    if (email) saveInTable(updateStored(email, { sent }));
  };

  const updateSentAt = (
    emailCampaignId: string,
    sentAt: string | undefined,
  ) => {
    const email = emailById(emailCampaignId);
    if (email) saveInTable(updateStored(email, { sentAt }));
  };

  const [editingRecipientsId, setEditingRecipientsId] = useState<string | null>(
    null,
  );

  const updateEmail = (emailCampaignId: string, edits: EmailEdits) => {
    const email = emailById(emailCampaignId);
    return email ? updateStored(email, edits) : Promise.resolve();
  };

  return (
    // The layout's header is h-12 (3rem). Filling the rest of the screen lets
    // the list scroll inside the table while everything above it stays put.
    <main className="flex h-[calc(100svh-3rem)] flex-col gap-6 px-8 pt-10 pb-6 md:px-14">
      <header className="shrink-0">
        <h1
          data-testid="emails-heading"
          className="text-[2.1875rem] leading-[normal] font-bold text-black"
        >
          Emails
        </h1>
        <p className="text-[1.5rem] leading-[normal] text-muted-foreground">
          View and edit the emails sent from your platforms.
        </p>
      </header>

      {emailsQuery.isError ? (
        <ListTableMessage
          columns={COLUMNS}
          actionsWidth={ACTIONS_WIDTH}
          sort={sort.direction}
          sortBy={sort.key}
          onSortBy={sortBy}
        >
          <StateMessage
            testId="emails-error"
            title="Couldn't load emails"
            description="Something went wrong. Please try again."
            alert
          >
            <OutlineButton onClick={() => void emailsQuery.refetch()}>
              Try again
            </OutlineButton>
          </StateMessage>
        </ListTableMessage>
      ) : emailsQuery.isPending ? (
        <ListTableSkeleton
          columns={COLUMNS}
          actionsWidth={ACTIONS_WIDTH}
          testId="emails-loading"
          sort={sort.direction}
          sortBy={sort.key}
        />
      ) : emails.length === 0 ? (
        <ListTableMessage
          columns={COLUMNS}
          actionsWidth={ACTIONS_WIDTH}
          sort={sort.direction}
          sortBy={sort.key}
          onSortBy={sortBy}
        >
          <StateMessage
            testId="emails-empty"
            title="No emails yet"
            description="They show up here once they sync from their platform."
          />
        </ListTableMessage>
      ) : (
        <>
          {saveFailed ? (
            <p
              role="alert"
              data-testid="emails-save-error"
              className="flex shrink-0 items-center gap-2 text-sm text-destructive"
            >
              <WarningCircleIcon className="size-4 shrink-0" aria-hidden />
              Couldn&apos;t save your last change. Try again.
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSaveFailed(false)}
              >
                Dismiss
              </Button>
            </p>
          ) : null}
          <div className="flex shrink-0 flex-col gap-12.5">
            <div
              aria-label="Email filters"
              className="flex flex-wrap items-center gap-2"
            >
              <SearchBox
                label="Search emails by name"
                testId="emails-search"
                value={filters.search}
                latestValue={() => filters.search}
                onChange={(search) =>
                  setFilters((prev) => ({ ...prev, search }))
                }
              />
              <SingleSelectFilter
                label="Date"
                panelLabel="Date sent"
                options={DATE_FILTER_OPTIONS}
                optionLabels={DATE_FILTER_LABELS}
                selected={filters.date}
                onChange={(date) => setFilters((prev) => ({ ...prev, date }))}
                testId="emails-date-filter"
              />
              <MultiSelectFilter
                label="Region"
                testId="emails-region-filter"
                options={userRegions}
                selected={filters.regions}
                onChange={(update) =>
                  setFilters((prev) => ({
                    ...prev,
                    regions: update(prev.regions),
                  }))
                }
                renderOption={(region) => region}
              />
            </div>

            <FilterChips
              chips={chips}
              filtered={chips.length > 0 || filters.search.trim() !== ""}
              counts={{ shown: visibleEmails.length, total: emails.length }}
              noun="email"
              testId="emails-filter-chips"
              clearTestId="emails-clear-filters"
              setSearch={(update) => setFilters(update)}
              onClearAll={resetFilters}
            />
          </div>

          {visibleEmails.length === 0 ? (
            <ListTableMessage
              columns={COLUMNS}
              actionsWidth={ACTIONS_WIDTH}
              sort={sort.direction}
              sortBy={sort.key}
              onSortBy={sortBy}
            >
              <StateMessage
                testId="emails-no-matches"
                title="No emails match these filters"
                description="Try removing a filter or searching for something else."
              >
                <OutlineButton onClick={resetFilters}>
                  Clear all filters
                </OutlineButton>
              </StateMessage>
            </ListTableMessage>
          ) : (
            <EmailsTable
              emails={visibleEmails}
              sort={sort}
              onSortBy={sortBy}
              onUpdateRecipients={updateRecipients}
              onUpdateSentAt={updateSentAt}
              onUpdateEmail={updateEmail}
              editingRecipientsId={editingRecipientsId}
              onEditRecipients={setEditingRecipientsId}
            />
          )}
        </>
      )}
    </main>
  );
}

const COLUMNS: readonly ListColumn[] = [
  { label: "Name", width: "w-[22%]", bar: "w-24" },
  {
    label: "Date Sent",
    width: "w-[12%]",
    bar: "w-24",
    sortKey: "sentAt",
    sortTestId: "sort-date-sent",
  },
  { label: "Region", width: "w-[12%]", bar: "w-20" },
  {
    label: "Recipients",
    width: "w-[9%]",
    bar: "w-20",
    sortKey: "sent",
    sortTestId: "sort-recipients",
  },
  {
    label: "Open Rate",
    width: "w-[10%]",
    bar: "w-14",
    dot: "var(--chart-open-rate)",
    sortKey: "openRate",
    sortTestId: "sort-open-rate",
  },
  {
    label: "Click Rate",
    width: "w-[10%]",
    bar: "w-14",
    dot: "var(--chart-click-rate)",
    sortKey: "clickRate",
    sortTestId: "sort-click-rate",
  },
  {
    label: "CTOR",
    width: "w-[10%]",
    bar: "w-14",
    dot: "var(--chart-ctor)",
    sortKey: "clickToOpenRate",
    sortTestId: "sort-ctor",
  },
];
// The last, unlabelled column holds each row's engagement bar and ⋮ menu.
const ACTIONS_WIDTH = "w-[15%]";

function EmailsTable({
  emails,
  sort,
  onSortBy,
  onUpdateRecipients,
  onUpdateSentAt,
  onUpdateEmail,
  editingRecipientsId,
  onEditRecipients,
}: {
  emails: readonly EmailCampaignRecord[];
  sort: EmailSort;
  onSortBy: (sortKey: string) => void;
  onUpdateRecipients: (emailCampaignId: string, sent: number) => void;
  onUpdateSentAt: (emailCampaignId: string, sentAt: string | undefined) => void;
  onUpdateEmail: (
    emailCampaignId: string,
    edits: EmailEdits,
  ) => Promise<unknown>;
  editingRecipientsId: string | null;
  onEditRecipients: (emailCampaignId: string | null) => void;
}) {
  return (
    <ListTableFrame
      columns={COLUMNS}
      actionsWidth={ACTIONS_WIDTH}
      testId="emails-table"
      sort={sort.direction}
      sortBy={sort.key}
      onSortBy={onSortBy}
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
  // Still editable, with a warning, but the icons would suggest the count is
  // ours to set when the platform fills it in.
  const managed = reportsSends(email.platform);

  if (email.sent === undefined) {
    return (
      <button
        type="button"
        data-testid={`add-recipients-${email.emailCampaignId}`}
        onClick={onStartEditing}
        className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {managed ? null : <UserPlusIcon className="size-4" aria-hidden />}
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
      {managed ? null : (
        <PencilSimpleIcon
          className="size-3.5 opacity-60 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      )}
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

  const input = (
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
  if (!reportsSends(email.platform)) return input;

  // Open for as long as the input is, since the tooltip is the only place the
  // warning appears in this cell.
  return (
    <Tooltip open>
      <TooltipTrigger asChild>{input}</TooltipTrigger>
      <TooltipContent side="bottom" align="start">
        <ManagedWarning platform={email.platform} />
      </TooltipContent>
    </Tooltip>
  );
}

function ManagedWarning({
  platform,
}: {
  platform: EmailCampaignRecord["platform"];
}) {
  return (
    <span className="flex items-center gap-1.5">
      <WarningCircleIcon className="size-4 shrink-0" aria-hidden />
      Managed by {platform.replaceAll("_", " ")}. Your change may be overwritten
      at the next sync.
    </span>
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

  // As in `RecipientsCell`, no calendar icon when the platform sets the date.
  const managed = reportsSends(email.platform);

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
            {managed ? null : (
              <CalendarBlankIcon
                className={
                  open
                    ? "size-4 text-primary"
                    : "size-4 opacity-0 transition-opacity group-hover:opacity-100"
                }
                aria-hidden
              />
            )}
          </>
        ) : (
          <>
            {managed ? null : (
              <CalendarBlankIcon
                className={open ? "size-4 text-primary" : "size-4"}
                aria-hidden
              />
            )}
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
        {reportsSends(email.platform) ? (
          <output className="mt-2 flex max-w-64 items-start gap-1.5 border-t border-border pt-2 text-xs text-muted-foreground">
            <WarningCircleIcon className="mt-px size-4 shrink-0" aria-hidden />
            Managed by {email.platform.replaceAll("_", " ")}. Your change may be
            overwritten at the next sync.
          </output>
        ) : null}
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
}: {
  email: EmailCampaignRecord;
  isEditingRecipients: boolean;
  onUpdateRecipients: (emailCampaignId: string, sent: number) => void;
  onUpdateSentAt: (emailCampaignId: string, sentAt: string | undefined) => void;
  onUpdateEmail: (
    emailCampaignId: string,
    edits: EmailEdits,
  ) => Promise<unknown>;
  onEditRecipients: (emailCampaignId: string | null) => void;
}) {
  const navigate = useNavigate();
  const stats = emailCampaignStats(email);
  // Already cached by the root route's guard, so this resolves immediately.
  const { data: me } = useQuery({
    ...trpc.me.queryOptions(),
    staleTime: "static",
  });
  // A Local Admin can only change emails in their own region.
  const canEdit =
    me !== undefined && isActive(me) && canEditInRegion(me, email.region);
  const sendsLocked = !canEdit;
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
        rate={stats?.openRate ?? null}
        count={stats?.uniqOpens ?? null}
      />
      <MetricCell
        rate={stats?.clickRate ?? null}
        count={stats?.uniqClicks ?? null}
      />
      <MetricCell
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

// A rate is missing without a recipient count, so that case shows the dash too.
function MetricCell({
  rate,
  count,
}: {
  rate: number | null;
  count: number | null;
}) {
  return (
    <TableCell className={`${CELL_PADDING} leading-tight text-[#6B6B6B]`}>
      {rate === null || count === null ? (
        "—"
      ) : (
        <>
          <span className="block text-[#1F1F1F]">{formatRate(rate)}</span>
          <span className="block">({formatCount(count)})</span>
        </>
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
      className="flex h-2.5 w-20 shrink-0 overflow-hidden rounded-xs bg-[#EEEAE5]"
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
