import type { Campaign } from "@repo/common";
import { canEditInRegion, isActive, nowUtc } from "@repo/common";
import { CaretLeftIcon, NotePencilIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useMemo, useRef, useState } from "react";
import { EditCampaignDialog } from "@frontend/components/campaigns-list/edit-campaign-dialog.tsx";
import { CampaignNotes } from "@frontend/components/campaigns/campaign-notes.tsx";
import { NotFound } from "@frontend/components/NotFound.tsx";
import { CampaignTimeline } from "@frontend/components/campaigns/campaign-timeline.tsx";
import { CampaignWebTraffic } from "@frontend/components/campaigns/campaign-web-traffic.tsx";
import type { WebTrafficDay } from "@frontend/components/campaigns/campaign-web-traffic.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { currentYearMonth, parseMonth } from "@frontend/lib/calendarMonth.ts";
import type { CampaignSearch } from "@frontend/lib/campaignSearch.ts";
import { parseCampaignSearch } from "@frontend/lib/campaignSearch.ts";
import { linkedEmails } from "@frontend/lib/campaignDetails.ts";
import { useDataPageTitle } from "@frontend/lib/dataPageTitle.ts";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";

/**
 * Where the visitor came from, as carried in the URL. `month` is the calendar
 * month they were looking at and `list` the campaign list's search, so going
 * back restores either view as they left it.
 */
type BackTarget = {
  from?: "calendar" | "campaigns";
  month?: string;
  list?: CampaignSearch;
};

/**
 * One campaign. The trailing `_` on `campaigns_` keeps this page out of the
 * list page's layout, which has no `<Outlet />`, while the URL stays
 * `/campaigns/<id>`. The id always comes from the URL, so every campaign can
 * be linked to.
 */
export const Route = createFileRoute("/_app/campaigns_/$campaignId")({
  // Until the campaign loads, and if it can't. The page then titles itself with
  // the campaign's name.
  head: () => pageTitle("Campaign"),
  // Where the visitor came from, so the back button returns there. Anything
  // unrecognised falls back to the campaign list.
  validateSearch: (search: Record<string, unknown>): BackTarget => {
    if (search.from === "calendar") {
      return { from: "calendar", month: parseMonth(search.month) };
    }
    if (search.from === "campaigns") {
      const list = search.list;
      return {
        from: "campaigns",
        // The list's own search, so back restores its filters.
        list: parseCampaignSearch(
          typeof list === "object" && list !== null
            ? (list as Record<string, unknown>)
            : {},
        ),
      };
    }
    return {};
  },
  component: CampaignDetails,
});

/**
 * Sample web traffic until real figures are available: 90 days of a slow
 * weekly swell on top of a gentle upward drift, with conversions a steady
 * share of visitors. No noise terms, so the chart stays smooth.
 */
const TEMPLATE_TRAFFIC_DATA: WebTrafficDay[] = Array.from(
  { length: 90 },
  (_, day) => {
    const date = new Date(Date.UTC(2026, 7, 1 + day));
    const visitors = Math.round(
      420 + day * 1.2 + 70 * Math.sin(day / 4.5) + 30 * Math.sin(day / 14),
    );
    return {
      date: date.toISOString().slice(0, 10),
      visitors,
      conversions: Math.round(visitors * (0.09 + 0.02 * Math.sin(day / 9))),
    };
  },
);

function CampaignDetails() {
  const { campaignId } = Route.useParams();
  const back = Route.useSearch();
  // Fixed per visit so the query key, and with it the cache entry, stays put.
  const sentTo = useMemo(() => nowUtc(), []);

  const campaign = useQuery(trpc.campaigns.get.queryOptions({ campaignId }));
  // Follows renames, including ones made from the edit dialog.
  useDataPageTitle(campaign.data?.name);
  // Every email sent so far; the campaign's own are picked out below.
  const emails = useQuery(trpc.emails.campaigns.queryOptions({ sentTo }));
  // Already cached by the root route's guard, so this resolves immediately.
  const { data: me } = useQuery({
    ...trpc.me.queryOptions(),
    staleTime: "static",
  });

  if (campaign.isPending) return <CampaignDetailsSkeleton />;

  // Only a failed first load replaces the page. If a background refetch fails,
  // the last loaded campaign stays on screen, so unsaved notes aren't lost.
  if (campaign.isLoadingError) {
    if (campaign.error.data?.code === "NOT_FOUND") return <NotFound />;
    return (
      <PageMessage testId="campaign-error" title="Couldn't load this campaign">
        <p>Something went wrong. Check your connection and try again.</p>
        <Button
          data-testid="campaign-retry"
          variant="outline"
          onClick={() => void campaign.refetch()}
        >
          Try again
        </Button>
      </PageMessage>
    );
  }

  // The backend also refuses saves from Viewers and from Local Admins in other
  // regions; hiding the controls keeps the UI from offering something that
  // would fail.
  const canEdit =
    me !== undefined &&
    isActive(me) &&
    canEditInRegion(me, campaign.data.region);

  return (
    <main className="flex flex-1 flex-col gap-10 px-8 pt-10 pb-10 md:px-14">
      <header>
        {/* The chevron sits in the page's left padding, so the title lines up
            with the other pages' titles. */}
        <div className="relative flex items-start justify-between gap-4">
          <BackButton {...back} />
          <h1
            data-testid="campaign-name"
            className="min-w-0 text-[2.1875rem] leading-none font-bold break-words"
          >
            {campaign.data.name}
          </h1>
          {canEdit ? (
            <EditCampaignButton campaign={campaign.data} back={back} />
          ) : null}
        </div>
        <p
          data-testid="campaign-region"
          className="text-muted-foreground mt-2.5 text-2xl leading-none"
        >
          {campaign.data.region}
        </p>
      </header>

      {campaign.isRefetchError ? (
        <div
          role="alert"
          data-testid="campaign-refresh-error"
          className="flex items-center gap-3"
        >
          <p className="text-muted-foreground">
            Couldn&apos;t refresh this campaign. You&apos;re seeing the last
            loaded version.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void campaign.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : null}

      <div className="-mt-4 grid gap-x-12.5 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <CampaignWebTraffic data={TEMPLATE_TRAFFIC_DATA} />
          {emails.isPending ? (
            <TimelineSkeleton />
          ) : emails.isError ? (
            <div
              role="alert"
              data-testid="timeline-error"
              className="flex items-center gap-3"
            >
              <p className="text-muted-foreground">
                Couldn&apos;t load this campaign&apos;s emails.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void emails.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : (
            <CampaignTimeline
              emails={linkedEmails(campaign.data, emails.data)}
            />
          )}
        </div>
        <CampaignNotes
          key={campaign.data.campaignId}
          campaign={campaign.data}
          canEdit={canEdit}
        />
      </div>
    </main>
  );
}

// The same dialog as the campaign list's row menu. Only render it for people
// who can edit.
function EditCampaignButton({
  campaign,
  back,
}: {
  campaign: Campaign;
  back: BackTarget;
}) {
  const [editing, setEditing] = useState(false);
  const navigate = useNavigate();
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        data-testid="edit-campaign-button"
        onClick={() => setEditing(true)}
        className="shrink-0 cursor-pointer gap-2 rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        <NotePencilIcon aria-hidden className="size-5" />
        Edit campaign
      </Button>
      <EditCampaignDialog
        campaign={campaign}
        open={editing}
        onOpenChange={setEditing}
        // Opened from a plain button rather than a Trigger, so Radix has
        // nowhere to send focus back to on close.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          buttonRef.current?.focus();
        }}
        onDeleted={() => {
          // Dropped so going back doesn't show the deleted campaign from cache.
          queryClient.removeQueries({
            queryKey: trpc.campaigns.get.queryKey({
              campaignId: campaign.campaignId,
            }),
          });
          if (back.from === "calendar") {
            void navigate({
              to: "/calendar",
              search: { month: back.month ?? currentYearMonth() },
            });
          } else {
            void navigate({ to: "/campaigns", search: back.list ?? {} });
          }
        }}
      />
    </>
  );
}

function BackButton({ from, month, list }: BackTarget) {
  const className =
    "text-muted-foreground hover:text-foreground absolute top-2.25 -left-7.75 rounded-md";
  const icon = <CaretLeftIcon aria-hidden className="size-6" />;

  if (from === "calendar") {
    return (
      <Link
        to="/calendar"
        search={{ month: month ?? currentYearMonth() }}
        aria-label="Back to calendar"
        data-testid="back-to-calendar"
        className={className}
      >
        {icon}
      </Link>
    );
  }
  return (
    <Link
      to="/campaigns"
      search={list ?? {}}
      aria-label="Back to campaigns"
      data-testid="back-to-campaigns"
      className={className}
    >
      {icon}
    </Link>
  );
}

function PageMessage({
  testId,
  title,
  children,
}: {
  testId: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 data-testid={testId} className="text-2xl font-semibold">
        {title}
      </h1>
      <div className="text-muted-foreground flex flex-col items-center gap-4">
        {children}
      </div>
      <Link to="/campaigns" className="underline">
        Back to campaigns
      </Link>
    </main>
  );
}

function CampaignDetailsSkeleton() {
  return (
    <main
      aria-busy
      aria-label="Loading campaign"
      data-testid="campaign-loading"
      className="flex flex-1 flex-col gap-10 px-8 pt-10 pb-10 md:px-14"
    >
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-[2.1875rem] w-80 max-w-full" />
        <Skeleton className="h-6 w-40" />
      </div>
      <div className="-mt-4 grid gap-x-12.5 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* The chart card's rendered height: header, 16rem chart, legend. */}
          <Skeleton className="h-[22.6875rem] w-full rounded-[1.25rem]" />
          <div className="lg:-mt-8.5">
            <TimelineSkeleton />
          </div>
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    </main>
  );
}

function TimelineSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-10 pt-10">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-6">
          <Skeleton className="h-11 w-16" />
          <Skeleton className="size-6 rounded-full" />
          <Skeleton className="h-12.5 flex-1" />
        </div>
      ))}
    </div>
  );
}
