import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Calendar } from "@frontend/components/ui/calendar.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@frontend/components/ui/popover.tsx";
import {
  CalendarBlankIcon,
  CaretDownIcon,
  DotsThreeVerticalIcon,
  MagnifyingGlassIcon,
  EyeIcon,
  PencilSimpleIcon,
  TrashIcon,
  UserPlusIcon,
  CaretUpIcon,
} from "@phosphor-icons/react";
import type {
  EmailCampaignRecord,
  EmailEngagementMetrics,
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
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@frontend/components/ui/select.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { useState, useMemo } from "react";
import { emailEngagementMetrics, userRegions } from "@repo/common";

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

const PERCENT_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatRate(value: number): string {
  return `${PERCENT_FORMATTER.format(value)}%`;
}

const ALL_FILTER = "all";

type DateFilterOption =
  | typeof ALL_FILTER
  | "scheduled"
  | "unscheduled"
  | "last_30_days";

const DATE_FILTER_LABELS: Record<DateFilterOption, string> = {
  all: "Date",
  scheduled: "Has date",
  unscheduled: "Needs date",
  last_30_days: "Last 30 days",
};

function filterEmails(
  emails: readonly EmailCampaignRecord[],
  search: string,
  dateFilter: DateFilterOption,
  regionFilter: UserRegion | typeof ALL_FILTER,
  now = new Date(),
): EmailCampaignRecord[] {
  const normalizedQuery = search.trim().toLowerCase();
  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;

  return emails.filter((email) => {
    if (
      normalizedQuery &&
      !email.name.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }

    if (regionFilter !== ALL_FILTER && email.region !== regionFilter) {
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
      return new Date(email.sentAt).getTime() >= thirtyDaysAgoMs;
    }

    return true;
  });
}

type SortDirection = "asc" | "desc";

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

const SEED_SAMPLE_EMAILS: EmailCampaignRecord[] = [
  {
    emailCampaignId: "email-1",
    platform: "MailChimp",
    region: "US",
    platformCampaignID: "mc-001",
    listIDs: ["list-1"],
    name: "Email 1",
    contentPath: "emails/email-1.html",
    utmCodes: [],
    lastFetchedAt: "2026-11-30T00:00:00Z",
    notes: "",
    snapshots: [],
  },
  {
    emailCampaignId: "email-2",
    platform: "MailChimp",
    region: "Canada",
    platformCampaignID: "mc-002",
    listIDs: ["list-2"],
    name: "Email 2",
    contentPath: "emails/email-2.html",
    utmCodes: ["year-end-ca-2026"],
    sentAt: "2026-12-02T12:00:00Z",
    sent: 142881,
    lastFetchedAt: "2026-11-30T00:00:00Z",
    notes: "",
    snapshots: [
      {
        fetchedAt: "2026-11-30T00:00:00Z",
        bounced: 120,
        uniqOpens: 27014,
        uniqClicks: 11427,
        unsubscribers: 45,
        complaints: 2,
      },
    ],
  },
  {
    emailCampaignId: "email-3",
    platform: "Campaign_Monitor",
    region: "Australia",
    platformCampaignID: "cm-003",
    listIDs: ["list-3"],
    name: "Email 3",
    contentPath: "emails/email-3.html",
    utmCodes: ["summer-au-2026"],
    sentAt: "2026-12-02T12:00:00Z",
    sent: 156432,
    lastFetchedAt: "2026-11-30T00:00:00Z",
    notes: "",
    snapshots: [
      {
        fetchedAt: "2026-11-30T00:00:00Z",
        bounced: 90,
        uniqOpens: 80053,
        uniqClicks: 33772,
        unsubscribers: 31,
        complaints: 1,
      },
    ],
  },
  {
    emailCampaignId: "email-4",
    platform: "Klaviyo",
    region: "New Zealand",
    platformCampaignID: "kl-004",
    listIDs: ["list-4"],
    name: "Email 4",
    contentPath: "emails/email-4.html",
    utmCodes: [],
    sentAt: "2026-10-31T12:00:00Z",
    lastFetchedAt: "2026-11-30T00:00:00Z",
    notes: "",
    snapshots: [],
  },
];

function utcStringToCalendarDate(utcDate: string): Date {
  const parsed = new Date(utcDate);
  return new Date(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
  );
}

function calendarDateToUtcString(date: Date): string {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0),
  ).toISOString();
}

function Emails() {
  const [emails, setEmails] =
    useState<EmailCampaignRecord[]>(SEED_SAMPLE_EMAILS);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilterOption>(ALL_FILTER);
  const [regionFilter, setRegionFilter] = useState<
    UserRegion | typeof ALL_FILTER
  >(ALL_FILTER);
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const visibleEmails = useMemo(() => {
    const filtered = filterEmails(emails, search, dateFilter, regionFilter);
    return sortEmailsByDate(filtered, sortDirection);
  }, [emails, search, dateFilter, regionFilter, sortDirection]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    dateFilter !== ALL_FILTER ||
    regionFilter !== ALL_FILTER;

  const resetFilters = () => {
    setSearch("");
    setDateFilter(ALL_FILTER);
    setRegionFilter(ALL_FILTER);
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

  const deleteEmail = (emailCampaignId: string) => {
    setEmails((prev) =>
      prev.filter((email) => email.emailCampaignId !== emailCampaignId),
    );
  };

  return (
    <main className="flex flex-1 flex-col px-6 pt-16 pb-10 md:px-10">
      <header className="mb-6">
        <h1
          data-testid="emails-heading"
          className="text-[2.1875rem] leading-[normal] font-bold text-foreground"
        >
          Emails
        </h1>
      </header>

      {isError ? (
        <Message>
          <p role="alert" className="text-destructive">
            Emails could not be loaded.
          </p>
          <Button variant="outline" onClick={() => setIsError(false)}>
            Try again!
          </Button>
        </Message>
      ) : isLoading ? (
        <EmailsSkeletonTable />
      ) : emails.length === 0 ? (
        <Message>
          <p>No emails yet.</p>
          <Button variant="outline" onClick={() => setIsLoading(true)}>
            Reload
          </Button>
        </Message>
      ) : (
        <section className="flex flex-col gap-5">
          <div
            aria-label="Email filters"
            className="flex flex-wrap items-center gap-2.5"
          >
            <div className="relative w-64">
              <MagnifyingGlassIcon
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Search emails"
                placeholder="Search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 rounded-lg bg-background pl-9"
              />
            </div>

            <Select
              value={dateFilter}
              onValueChange={(next) => setDateFilter(next as DateFilterOption)}
            >
              <SelectTrigger
                aria-label="Filter by date"
                data-testid="emails-date-filter"
                className="data-[size=default]:h-9 rounded-lg bg-background"
              >
                <SelectValue>{DATE_FILTER_LABELS[dateFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All dates</SelectItem>
                <SelectItem value="scheduled">Has date</SelectItem>
                <SelectItem value="unscheduled">Needs date</SelectItem>
                <SelectItem value="last_30_days">Last 30 days</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={regionFilter}
              onValueChange={(next) =>
                setRegionFilter(next as UserRegion | typeof ALL_FILTER)
              }
            >
              <SelectTrigger
                aria-label="Filter by region"
                data-testid="emails-region-filter"
                className="data-[size=default]:h-9 rounded-lg bg-background"
              >
                <SelectValue>
                  {regionFilter === ALL_FILTER ? "Region" : regionFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All regions</SelectItem>
                {userRegions.map((region) => (
                  <SelectItem key={region} value={region}>
                    {region}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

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
            className="text-sm text-muted-foreground"
          >
            Showing {visibleEmails.length} out of {emails.length} emails
          </p>

          {visibleEmails.length === 0 ? (
            <Message>
              <p>No emails match your filters.</p>
              <Button type="button" variant="outline" onClick={resetFilters}>
                Clear filters
              </Button>
            </Message>
          ) : (
            <EmailsTable
              emails={visibleEmails}
              sortDirection={sortDirection}
              onToggleDateSort={toggleDateSort}
              onUpdateRecipients={updateRecipients}
              onUpdateSentAt={updateSentAt}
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

function EmailsTable({
  emails,
  sortDirection,
  onToggleDateSort,
  onUpdateRecipients,
  onUpdateSentAt,
  editingRecipientsId,
  onEditRecipients,
  onDeleteEmail,
}: {
  emails: readonly EmailCampaignRecord[];
  sortDirection: SortDirection;
  onToggleDateSort: () => void;
  onUpdateRecipients: (emailCampaignId: string, sent: number) => void;
  onUpdateSentAt: (emailCampaignId: string, sentAt: string | undefined) => void;
  editingRecipientsId: string | null;
  onEditRecipients: (emailCampaignId: string | null) => void;
  onDeleteEmail: (emailCampaignId: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-background">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
            <th scope="col" className="py-3.5 pr-4 pl-6">
              Name
            </th>
            <th
              scope="col"
              aria-sort={sortDirection === "desc" ? "descending" : "ascending"}
              className="px-4 py-3.5"
            >
              <button
                type="button"
                data-testid="sort-date-sent"
                onClick={onToggleDateSort}
                className="inline-flex cursor-pointer items-center gap-1 rounded hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span>Date Sent</span>
                {sortDirection === "desc" ? (
                  <CaretDownIcon
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                ) : (
                  <CaretUpIcon
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                )}
              </button>
            </th>
            <th scope="col" className="px-4 py-3.5">
              Region
            </th>
            <th scope="col" className="px-4 py-3.5">
              Recipients
            </th>
            <th scope="col" className="px-4 py-3.5 text-center">
              <MetricHeader dotColor="#3B9EDB" label="Open Rate" />
            </th>
            <th scope="col" className="px-4 py-3.5 text-center">
              <MetricHeader dotColor="#F59E0B" label="Click Rate" />
            </th>
            <th scope="col" className="px-4 py-3.5 text-center">
              <MetricHeader dotColor="#C095E4" label="CTOR" />
            </th>
            <th scope="col" className="py-3.5 pr-6 pl-4">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {emails.map((email) => (
            <EmailRow
              key={email.emailCampaignId}
              email={email}
              isEditingRecipients={
                editingRecipientsId === email.emailCampaignId
              }
              onUpdateRecipients={onUpdateRecipients}
              onUpdateSentAt={onUpdateSentAt}
              onEditRecipients={onEditRecipients}
              onDeleteEmail={onDeleteEmail}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetricHeader({
  dotColor,
  label,
}: {
  dotColor: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center justify-center gap-1.5">
      <span
        aria-hidden
        className="size-2 rounded-full"
        style={{ backgroundColor: dotColor }}
      />
      <span>{label}</span>
    </span>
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
  const [draft, setDraft] = useState("");

  const handleStartEditing = () => {
    setDraft(email.sent === undefined ? "" : String(email.sent));
    onStartEditing();
  };

  const commitEditing = () => {
    const trimmed = draft.trim().replaceAll(",", "");
    if (trimmed === "") {
      onStopEditing();
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isInteger(parsed) && parsed >= 0) {
      onSave(parsed);
    }
    onStopEditing();
  };

  if (isEditing) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <Input
          type="text"
          inputMode="numeric"
          aria-label={`Recipients for ${email.name}`}
          data-testid={`recipients-input-${email.emailCampaignId}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEditing}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitEditing();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onStopEditing();
            }
          }}
          className="h-8 w-28 border-primary px-2.5 text-sm"
        />
      </div>
    );
  }

  if (email.sent === undefined) {
    return (
      <button
        type="button"
        data-testid={`add-recipients-${email.emailCampaignId}`}
        onClick={handleStartEditing}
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
      onClick={handleStartEditing}
      className="group inline-flex cursor-pointer items-center gap-2 rounded-md border border-transparent px-2.5 py-1 text-muted-foreground transition-colors hover:border-border hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span>{NUMBER_FORMATTER.format(email.sent)}</span>
      <PencilSimpleIcon
        className="size-3.5 opacity-60 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
    </button>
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
            ? "inline-flex cursor-pointer items-center gap-2 rounded-lg border border-primary bg-background px-2.5 py-1 text-foreground"
            : email.sentAt
              ? "group inline-flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2.5 py-1 text-muted-foreground transition-colors hover:border-border hover:bg-muted/60 hover:text-foreground"
              : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 font-medium text-primary hover:underline"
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
  onEditRecipients,
  isEditingRecipients,
  onDeleteEmail,
}: {
  email: EmailCampaignRecord;
  isEditingRecipients: boolean;
  onUpdateRecipients: (emailCampaignId: string, sent: number) => void;
  onUpdateSentAt: (emailCampaignId: string, sentAt: string | undefined) => void;
  onEditRecipients: (emailCampaignId: string | null) => void;
  onDeleteEmail: (emailCampaignId: string) => void;
}) {
  const navigate = useNavigate();
  const hasRecipients = email.sent !== undefined;
  const metrics = emailEngagementMetrics(email);

  const openDetails = () => {
    void navigate({
      to: "/emails/details" as never,
      search: { id: email.emailCampaignId } as never,
    });
  };

  return (
    <tr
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
      className="h-18 cursor-pointer transition-colors hover:bg-muted/30 focus-visible:bg-muted/30 focus-visible:outline-none"
    >
      <td className="py-4 pr-4 pl-6 font-semibold text-foreground">
        {email.name}
      </td>
      <td
        className="px-4 py-4"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DateSentCell
          email={email}
          onSave={(sentAt) => onUpdateSentAt(email.emailCampaignId, sentAt)}
        />
      </td>
      <td className="px-4 py-4 text-muted-foreground">{email.region}</td>
      <td
        className="px-4 py-4"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <RecipientsCell
          key={`${email.emailCampaignId}-${isEditingRecipients ? "edit" : "view"}`}
          email={email}
          isEditing={isEditingRecipients}
          onStartEditing={() => onEditRecipients(email.emailCampaignId)}
          onStopEditing={() => onEditRecipients(null)}
          onSave={(sent) => onUpdateRecipients(email.emailCampaignId, sent)}
        />
      </td>
      <td className="px-4 py-4 text-muted-foreground">{email.region}</td>

      <td className="px-4 py-4 text-center text-xs text-muted-foreground">
        {hasRecipients ? (
          metrics ? (
            <MetricCell rate={metrics.openRate} count={metrics.uniqOpens} />
          ) : (
            "—"
          )
        ) : (
          <NeedsRecipientsText />
        )}
      </td>
      <td className="px-4 py-4 text-center text-xs text-muted-foreground">
        {hasRecipients ? (
          metrics ? (
            <MetricCell rate={metrics.clickRate} count={metrics.uniqClicks} />
          ) : (
            "—"
          )
        ) : (
          <NeedsRecipientsText />
        )}
      </td>
      <td className="px-4 py-4 text-center text-xs text-muted-foreground">
        {hasRecipients ? (
          metrics ? (
            <MetricCell rate={metrics.ctor} count={metrics.uniqClicks} />
          ) : (
            "—"
          )
        ) : (
          <NeedsRecipientsText />
        )}
      </td>
      <td
        className="py-4 pr-6 pl-4"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-end gap-3">
          <EngagementBar metrics={metrics} />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Actions for ${email.name}`}
              data-testid={`email-actions-${email.emailCampaignId}`}
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <DotsThreeVerticalIcon className="size-4" weight="bold" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  openDetails();
                }}
              >
                <EyeIcon className="size-4" />
                View
              </DropdownMenuItem>
              <DropdownMenuItem
                className="ml-auto"
                onSelect={() => {
                  onEditRecipients(email.emailCampaignId);
                }}
              >
                <PencilSimpleIcon className="size-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  onDeleteEmail(email.emailCampaignId);
                }}
              >
                <TrashIcon className="size-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </tr>
  );
}

function MetricCell({ rate, count }: { rate: number; count: number }) {
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="text-sm font-medium text-foreground">
        {formatRate(rate)}
      </span>
      <span className="text-xs text-muted-foreground">
        ({NUMBER_FORMATTER.format(count)})
      </span>
    </div>
  );
}

function EngagementBar({
  metrics,
}: {
  metrics: EmailEngagementMetrics | undefined;
}) {
  if (!metrics) {
    return <div aria-hidden className="h-2 w-20 rounded-xs bg-muted" />;
  }

  return (
    <div
      aria-label={`Open ${formatRate(metrics.openRate)}, Click ${formatRate(metrics.clickRate)}, CTOR ${formatRate(metrics.ctor)}`}
      className="flex h-2 w-20 overflow-hidden rounded-xs bg-muted"
    >
      <span
        style={{
          width: `${Math.min(100, Math.max(0, metrics.openRate))}%`,
          backgroundColor: "#3B9EDB",
        }}
      />
      <span
        style={{
          width: `${Math.min(100, Math.max(0, metrics.clickRate))}%`,
          backgroundColor: "#F59E0B",
        }}
      />
      <span
        style={{
          width: `${Math.min(100, Math.max(0, metrics.ctor))}%`,
          backgroundColor: "#C095E4",
        }}
      />
    </div>
  );
}

function NeedsRecipientsText() {
  return (
    <span className="inline-block leading-tight text-muted-foreground">
      Needs
      <br />
      Recipients
    </span>
  );
}

function EmailsSkeletonTable() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading emails"
      className="overflow-hidden rounded-xl border border-border"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex h-16 items-center justify-between border-b border-border px-6 last:border-b-0"
        >
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border py-16 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
