import { emailCampaignStats } from "@repo/common";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  useCanGoBack,
  useRouter,
} from "@tanstack/react-router";
import { EmailKeyMetrics } from "@frontend/components/emails/email-key-metrics.tsx";
import { EmailPreview } from "@frontend/components/emails/email-preview.tsx";
import { EmailRatesChart } from "@frontend/components/emails/email-rates-chart.tsx";
import { NotFound } from "@frontend/components/NotFound.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { useDataPageTitle } from "@frontend/lib/dataPageTitle.ts";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { trpc } from "@frontend/lib/trpc.ts";

/** One email's preview and analytics, at `/emails/details?id=<emailCampaignId>`. */
export const Route = createFileRoute("/_app/emails/details")({
  // Until the email loads, and if it can't. The page then titles itself with
  // the email's name.
  head: () => pageTitle("Email"),
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search.id === "string" && search.id !== "" ? { id: search.id } : {},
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

  return (
    // Side by side, the page fits the window rather than scrolling: the
    // preview and the key metrics take whatever height is left, and the email
    // scrolls inside its own frame. Stacked on narrower screens, it scrolls.
    <main className="flex flex-1 flex-col gap-10 px-8 pt-10 pb-10 md:px-14 xl:min-h-0">
      <header>
        {/* The chevron sits in the page's left padding, so the title lines up
            with the other pages' titles. */}
        <div className="relative">
          <BackButton />
          <h1
            data-testid="email-name"
            className="min-w-0 text-[2.1875rem] leading-none font-bold break-words"
          >
            {email.data.name}
          </h1>
        </div>
        <p className="text-muted-foreground mt-2.5 text-2xl leading-none">
          Track email engagement and explore performance metrics.
        </p>
      </header>

      <div className="grid gap-5 xl:min-h-0 xl:flex-1 xl:grid-cols-2">
        <EmailPreview
          name={email.data.name}
          contentPath={email.data.contentPath}
        />
        <div className="flex flex-col gap-5">
          <EmailKeyMetrics stats={stats} className="xl:flex-1" />
          <EmailRatesChart
            name={email.data.name}
            sentAt={email.data.sentAt}
            stats={stats}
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
    "text-muted-foreground hover:text-foreground absolute top-1.5 -left-7.75 rounded-md";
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
