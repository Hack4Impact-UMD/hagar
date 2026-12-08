import type { EmailCampaignSummary } from "@repo/common";
import { emailCampaignStats } from "@repo/common";
import {
  ArrowsInLineVerticalIcon,
  ArrowsOutLineVerticalIcon,
  CaretDownIcon,
  ChatCenteredTextIcon,
  GitCommitIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  EMAIL_RATE_KEYS,
  EMAIL_RATES,
} from "@frontend/components/emails/email-rates.ts";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { emailContentOptions } from "@frontend/lib/emailContent.ts";
import { formatCount, formatRate } from "@frontend/lib/emailFormat.ts";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@frontend/components/ui/collapsible.tsx";

/** The campaign's linked emails, in the order given (oldest first). */
export function CampaignTimeline({
  emails,
}: {
  emails: readonly EmailCampaignSummary[];
}) {
  // Held here rather than in each email so one button can open or close all.
  // It tracks the closed emails, so every email starts open, including any
  // that arrive later.
  const [closedIds, setClosedIds] = useState<ReadonlySet<string>>(new Set());
  const allOpen =
    emails.length > 0 &&
    emails.every((email) => !closedIds.has(email.emailCampaignId));

  return (
    <section aria-label="Timeline" data-testid="campaign-timeline">
      <div className="flex items-center justify-between">
        {/* Figma's timeline mark: a speech bubble over a ring on a line, one
            40×40 mark centered on the timeline. Phosphor pads its icons, so
            each is drawn at 1.75rem to match the Figma's size. */}
        <div aria-hidden className="text-primary relative ml-[5.5rem] size-10">
          <ChatCenteredTextIcon className="absolute top-0 left-1/2 size-7 -translate-x-1/2" />
          <GitCommitIcon className="absolute top-5 left-1/2 size-7 -translate-x-1/2" />
        </div>
        {emails.length > 0 ? (
          <Button
            variant="ghost"
            size="icon-sm"
            data-testid="timeline-toggle-all"
            aria-label={allOpen ? "Collapse all emails" : "Expand all emails"}
            title={allOpen ? "Collapse all" : "Expand all"}
            className="text-primary hover:text-primary mr-6"
            onClick={() =>
              setClosedIds(
                allOpen
                  ? new Set(emails.map((email) => email.emailCampaignId))
                  : new Set(),
              )
            }
          >
            {allOpen ? (
              <ArrowsInLineVerticalIcon />
            ) : (
              <ArrowsOutLineVerticalIcon />
            )}
          </Button>
        ) : null}
      </div>
      {emails.length === 0 ? (
        <p
          data-testid="timeline-empty"
          className="text-muted-foreground border-foreground ml-[6.75rem] border-l py-10 pl-8"
        >
          No emails in this campaign yet.
        </p>
      ) : (
        <div className="relative">
          {/* The line runs through the center of the 1.5rem dots. */}
          <span
            aria-hidden
            className="bg-foreground absolute top-0 bottom-0 left-[6.75rem] w-[0.0625rem]"
          />
          <ol>
            {emails.map((email) => (
              <TimelineEmail
                key={email.emailCampaignId}
                email={email}
                open={!closedIds.has(email.emailCampaignId)}
                onOpenChange={(open) =>
                  setClosedIds((current) => {
                    const next = new Set(current);
                    if (open) next.delete(email.emailCampaignId);
                    else next.add(email.emailCampaignId);
                    return next;
                  })
                }
              />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function TimelineEmail({
  email,
  open,
  onOpenChange,
}: {
  email: EmailCampaignSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const sentAt = email.sentAt === undefined ? null : new Date(email.sentAt);

  return (
    <li
      data-testid="timeline-email"
      className="relative grid grid-cols-[5.25rem_3rem_1fr] items-start py-6"
    >
      {sentAt === null ? (
        // Some platforms report no send time.
        <span className="block pt-3 text-xl leading-none font-bold">
          No date
        </span>
      ) : (
        <time dateTime={email.sentAt} className="pt-3">
          <span className="block text-xl leading-none font-bold">
            {sentAt.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </span>
          <span className="mt-1.25 block text-lg leading-none">
            {sentAt.getFullYear()}
          </span>
        </time>
      )}
      <span
        aria-hidden
        className="bg-primary relative z-10 mt-3.5 size-6 justify-self-center rounded-full"
      />
      {/* ml-3 puts the card 1.5rem from the dot, which stays centered on the
          line in its own column. */}
      <Collapsible
        open={open}
        onOpenChange={onOpenChange}
        className="group/item ml-3 border bg-card"
      >
        <CollapsibleTrigger className="flex h-12 w-full cursor-pointer items-center gap-2 pr-2.5 pl-3 text-left">
          <CaretDownIcon
            aria-hidden
            weight="bold"
            className="text-primary size-3 shrink-0 transition-transform group-data-[state=open]/item:rotate-180"
          />
          <span className="flex-1 truncate text-xl leading-[1.625rem] font-bold">
            {email.name}
          </span>
          <span className="rounded-full border px-2 py-0.5 text-base leading-[1.3125rem]">
            Email
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div
            data-testid="timeline-email-stats"
            className="relative grid h-76 grid-cols-[11rem_minmax(0,1fr)] gap-3 p-6 pt-3"
          >
            <KeyMetrics email={email} />
            {/* Above the link, so the preview scrolls and its retry button
                works instead of both opening the email's page. */}
            <div className="relative z-20 h-full min-w-0">
              <EmailEmbed email={email} />
            </div>
            {/* Laid under the preview rather than wrapped around both boxes,
                since a link can't contain an iframe. Clicking anywhere but the
                preview opens the email's page. */}
            <Link
              to="/emails/details"
              search={{ id: email.emailCampaignId }}
              aria-label={`Open ${email.name}`}
              data-testid="timeline-email-link"
              className="absolute inset-0 z-10"
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * The email's reach and the rates worked out from its latest stats.
 */
function KeyMetrics({ email }: { email: EmailCampaignSummary }) {
  const stats = emailCampaignStats({
    sent: email.sent,
    snapshots: email.latestSnapshot === undefined ? [] : [email.latestSnapshot],
  });

  if (stats === null) {
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center rounded-[0.875rem] border p-6 text-center text-sm">
        No stats reported for this email.
      </div>
    );
  }
  return (
    // Rows share the box's height.
    <dl className="grid h-full auto-rows-fr divide-y rounded-[0.875rem] border px-5 text-sm whitespace-nowrap">
      <MetricRow
        icon={<UsersIcon className="size-5" />}
        label="Recipients"
        value={formatCount(stats.recipients)}
      />
      {EMAIL_RATE_KEYS.map((rate) => (
        <MetricRow
          key={rate}
          icon={
            <span
              className="block size-5 rounded-full"
              style={{ backgroundColor: EMAIL_RATES[rate].color }}
            />
          }
          label={EMAIL_RATES[rate].label}
          value={formatRate(stats[rate])}
        />
      ))}
    </dl>
  );
}

function MetricRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-4">
      <span aria-hidden className="flex shrink-0">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="truncate">{label}</dt>
        <dd className="font-semibold tabular-nums">{value}</dd>
      </div>
    </div>
  );
}

/** The email as recipients saw it, from the HTML stored at `contentPath`. */
function EmailEmbed({ email }: { email: EmailCampaignSummary }) {
  const content = useQuery(emailContentOptions(email.contentPath));

  if (content.isPending) {
    return <Skeleton className="h-full rounded-[0.875rem]" />;
  }
  if (content.isError) {
    return (
      <div
        role="alert"
        className="text-muted-foreground flex h-full flex-col items-center justify-center gap-3 rounded-[0.875rem] border text-center"
      >
        <p>Couldn&apos;t load this email&apos;s content.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void content.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }
  return (
    <iframe
      title={`Preview of ${email.name}`}
      // Links open in a new tab, so clicking one doesn't replace the preview
      // with a site that may refuse to be framed. A leading `<base>` is
      // parsed into the document's head.
      srcDoc={`<base target="_blank">${content.data}`}
      // Scripts stay blocked and the email gets an opaque origin, so its HTML
      // can't touch this page or the user's session. Popups are allowed only
      // so links can open, and escape the sandbox so the linked site loads
      // normally.
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      className="h-full w-full rounded-[0.875rem] border"
    />
  );
}
