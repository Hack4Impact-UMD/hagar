import { createFileRoute } from "@tanstack/react-router";
import type { EmailCampaignRecord } from "@repo/common";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { useState } from "react";

export const Route = createFileRoute("/_app/emails/list")({
  head: () => pageTitle("Emails"),
  component: Emails,
});

const SEED_SAMPLE_EMAILS: EmailCampaignRecord[] = [
  {
    emailCampaignId: "email-1",
    platform: "MailChimp",
    region: "US",
    platformCampaignID: "mc-001",
    listIDs: ["list-1"],
    name: "Email 1",
    contentPath: "emails/email-1.html",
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
    sentAt: "2026-10-31T12:00:00Z",
    lastFetchedAt: "2026-11-30T00:00:00Z",
    notes: "",
    snapshots: [],
  },
];

function Emails() {
  const emails: readonly EmailCampaignRecord[] = SEED_SAMPLE_EMAILS;
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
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
        <div
          data-testid="emails-ready"
          className="text-sm text-muted-foreground"
        >
          Showing {emails.length} out of {emails.length} emails
        </div>
      )}
    </main>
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
