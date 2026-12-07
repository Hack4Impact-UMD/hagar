import {
  emailCampaignStats,
  firestoreDocId,
  isActive,
  reportsSends,
} from "@repo/common";
import { CaretLeftIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  createFileRoute,
  Link,
  useCanGoBack,
  useRouter,
} from "@tanstack/react-router";
import { EditEmailDialog } from "@frontend/components/emails/edit-email-dialog.tsx";
import type { EmailEdits } from "@frontend/components/emails/edit-email-dialog.tsx";
import { EmailKeyMetrics } from "@frontend/components/emails/email-key-metrics.tsx";
import { EmailPreview } from "@frontend/components/emails/email-preview.tsx";
import { EmailRatesChart } from "@frontend/components/emails/email-rates-chart.tsx";
import { NotFound } from "@frontend/components/NotFound.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { useDataPageTitle } from "@frontend/lib/dataPageTitle.ts";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";

/** One email's preview and analytics, at `/emails/details?id=<emailCampaignId>`. */
export const Route = createFileRoute("/_app/emails/details")({
  // Until the email loads, and if it can't. The page then titles itself with
  // the email's name.
  head: () => pageTitle("Email"),
  // An id Firestore would reject is dropped here, so it shows Not Found
  // instead of reaching the backend as a failed request.
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search.id === "string" && firestoreDocId.allows(search.id)
      ? { id: search.id }
      : {},
  component: EmailDetailsPage,
});

function EmailDetailsPage() {
  const { id } = Route.useSearch();
  if (id === undefined) return <NotFound />;
  // Keyed so moving to another email starts from a fresh page.
  return <EmailDetails key={id} emailCampaignId={id} />;
}

function EmailDetails({ emailCampaignId }: { emailCampaignId: string }) {
  const email = useQuery(trpc.emails.get.queryOptions({ emailCampaignId }));
  useDataPageTitle(email.data?.name);
  // Already cached by the root route's guard, so this resolves immediately.
  const { data: me } = useQuery({
    ...trpc.me.queryOptions(),
    staleTime: "static",
  });
  const [editing, setEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  // Edits only change the loaded email, and the emails list if it's loaded:
  // there is no procedure to save them yet, so the next refetch brings back
  // what's stored.
  const applyEdits = (edits: EmailEdits) => {
    queryClient.setQueryData(
      trpc.emails.get.queryKey({ emailCampaignId }),
      (prev) => prev && { ...prev, ...edits },
    );
    queryClient.setQueryData(trpc.emails.list.queryKey(), (prev) =>
      prev?.map((other) =>
        other.emailCampaignId === emailCampaignId
          ? { ...other, ...edits }
          : other,
      ),
    );
  };

  if (email.isPending) return <EmailDetailsSkeleton />;
  if (email.isError) {
    if (email.error.data?.code === "NOT_FOUND") return <NotFound />;
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 data-testid="email-error" className="text-2xl font-semibold">
          Couldn&apos;t load this email
        </h1>
        <p className="text-muted-foreground">
          Something went wrong. Check your connection and try again.
        </p>
        <Button variant="outline" onClick={() => void email.refetch()}>
          Try again
        </Button>
      </main>
    );
  }

  const stats = emailCampaignStats(email.data);
  // Viewers can't edit, so they aren't offered the control.
  const canEdit = me !== undefined && isActive(me) && me.role !== "Viewer";
  // Missing send details can only be filled in when the platform doesn't
  // report them; otherwise its sync would overwrite them.
  const openEditor =
    canEdit && !reportsSends(email.data.platform)
      ? () => setEditing(true)
      : undefined;

  return (
    // Side by side, the page fits the window rather than scrolling: the
    // preview and the key metrics take whatever height is left, and the email
    // scrolls inside its own frame. Stacked on narrower screens, it scrolls.
    <main className="flex flex-1 flex-col gap-10 px-8 pt-10 pb-10 md:px-14 xl:min-h-0">
      <header>
        {/* The chevron sits in the page's left padding, so the title lines up
            with the other pages' titles. */}
        <div className="relative flex items-start gap-2">
          <BackButton />
          <h1
            data-testid="email-name"
            className="min-w-0 text-[2.1875rem] leading-none font-bold break-words"
          >
            {email.data.name}
          </h1>
          {canEdit ? (
            <Button
              ref={editButtonRef}
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Edit email"
              data-testid="edit-email-button"
              onClick={() => setEditing(true)}
              className="text-muted-foreground hover:text-foreground shrink-0"
            >
              <PencilSimpleIcon aria-hidden className="size-6" />
            </Button>
          ) : null}
          {canEdit ? (
            <EditEmailDialog
              email={email.data}
              open={editing}
              onOpenChange={setEditing}
              onSave={applyEdits}
              // Opened from a plain button rather than a Trigger, so Radix has
              // nowhere to send focus back to on close.
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                editButtonRef.current?.focus();
              }}
            />
          ) : null}
        </div>
        <p
          data-testid="email-region-platform"
          className="text-muted-foreground mt-2.5 text-2xl leading-none"
        >
          {/* Platform ids use underscores, as in `Campaign_Monitor`. */}
          {email.data.region} · {email.data.platform.replaceAll("_", " ")}
        </p>
      </header>

      <div className="grid gap-5 xl:min-h-0 xl:flex-1 xl:grid-cols-2">
        <EmailPreview
          name={email.data.name}
          contentPath={email.data.contentPath}
        />
        <div className="flex flex-col gap-5">
          <EmailKeyMetrics
            stats={stats}
            recipients={email.data.sent ?? null}
            onAddRecipients={openEditor}
            className="xl:flex-1"
          />
          <EmailRatesChart
            name={email.data.name}
            sentAt={email.data.sentAt}
            stats={stats}
            onAddDate={openEditor}
          />
        </div>
      </div>
    </main>
  );
}

/**
 * Emails are opened from several pages, so back returns to whichever one the
 * visitor came from. With no earlier page, such as a pasted link, it goes
 * home.
 */
function BackButton() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const className =
    "text-muted-foreground hover:text-foreground absolute top-2.25 -left-7.75 rounded-md";
  const icon = <CaretLeftIcon aria-hidden className="size-6" />;

  if (canGoBack) {
    return (
      <button
        type="button"
        aria-label="Back"
        data-testid="email-back"
        className={`${className} cursor-pointer`}
        onClick={() => router.history.back()}
      >
        {icon}
      </button>
    );
  }
  return (
    <Link
      to="/"
      aria-label="Back to homepage"
      data-testid="email-back"
      className={className}
    >
      {icon}
    </Link>
  );
}

function EmailDetailsSkeleton() {
  return (
    <main
      aria-busy
      aria-label="Loading email"
      data-testid="email-loading"
      className="flex flex-1 flex-col gap-10 px-8 pt-10 pb-10 md:px-14"
    >
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-[2.1875rem] w-80 max-w-full" />
        <Skeleton className="h-6 w-[32rem] max-w-full" />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-[40rem] rounded-[1.25rem]" />
        <div className="flex flex-col gap-5">
          <Skeleton className="h-[25rem] rounded-[1.25rem]" />
          <Skeleton className="h-[16.5rem] rounded-[1.25rem]" />
        </div>
      </div>
    </main>
  );
}
