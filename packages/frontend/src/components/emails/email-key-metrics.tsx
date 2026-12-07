import type { EmailCampaignStats } from "@repo/common";
import { UserPlusIcon, UsersIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { cn } from "cn";
import {
  EmailCard,
  EmailCardTitle,
} from "@frontend/components/emails/email-card.tsx";
import type { EmailRate } from "@frontend/components/emails/email-rates.ts";
import { EMAIL_RATES } from "@frontend/components/emails/email-rates.ts";
import { formatCount, formatRate } from "@frontend/lib/emailFormat.ts";

/**
 * Which count sits beside each rate. Platforms only report unique clicks, so
 * total and unique clicks show the same count, each with its own rate.
 */
const RATE_ROWS: readonly {
  label: string;
  count: keyof Pick<EmailCampaignStats, "uniqOpens" | "uniqClicks">;
  rate: EmailRate;
}[] = [
  { label: "Total Opens", count: "uniqOpens", rate: "openRate" },
  { label: "Total Clicks", count: "uniqClicks", rate: "clickRate" },
  {
    label: "Total Unique Clicks",
    count: "uniqClicks",
    rate: "clickToOpenRate",
  },
];

/**
 * The email's headline counts, each with the rate worked out from it. Counts
 * the platform doesn't report show a placeholder, and a missing recipient
 * count can be added when `onAddRecipients` is given.
 */
export function EmailKeyMetrics({
  stats,
  recipients,
  onAddRecipients,
  className,
}: {
  stats: EmailCampaignStats | null;
  recipients: number | null;
  onAddRecipients?: () => void;
  className?: string;
}) {
  return (
    <EmailCard
      data-testid="email-key-metrics"
      className={cn("flex flex-col", className)}
    >
      <EmailCardTitle>Key Metrics</EmailCardTitle>
      {/* One set of columns for every row, so the counts and rates line up
          down the card. Each column is at least as wide as its widest text,
          so nothing wraps onto a second line. Rows share whatever height the
          card is given, so they spread out on tall windows and close up on
          short ones. Phones are too narrow for four columns, so there each
          rate drops under its label. */}
      <dl className="mt-6 grid flex-1 auto-rows-fr grid-cols-[1.75rem_1fr_max-content] gap-x-3 divide-y text-base whitespace-nowrap sm:grid-cols-[1.75rem_minmax(max-content,1fr)_minmax(max-content,1fr)_max-content] sm:gap-x-8">
        <MetricRow
          icon={<UsersIcon aria-hidden className="size-6" />}
          label="Total Recipients"
          count={
            recipients === null && onAddRecipients ? (
              <button
                type="button"
                data-testid="email-add-recipients"
                onClick={onAddRecipients}
                className="text-primary inline-flex cursor-pointer items-center gap-1.5 font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <UserPlusIcon aria-hidden className="size-4" />
                Add count
              </button>
            ) : (
              formatCount(recipients)
            )
          }
        />
        {RATE_ROWS.map((row) => {
          const { label, color } = EMAIL_RATES[row.rate];
          return (
            <MetricRow
              key={row.label}
              icon={
                <span
                  aria-hidden
                  className="size-5 rounded-full"
                  style={{ backgroundColor: color }}
                />
              }
              label={row.label}
              count={formatCount(stats?.[row.count] ?? null)}
              rate={`${formatRate(stats?.[row.rate] ?? null)} ${label}`}
            />
          );
        })}
      </dl>
    </EmailCard>
  );
}

function MetricRow({
  icon,
  label,
  count,
  rate,
}: {
  icon: ReactNode;
  label: string;
  count: ReactNode;
  rate?: string;
}) {
  return (
    <div className="col-span-full grid grid-cols-subgrid items-center py-6 xl:py-3">
      <span className="flex justify-center">{icon}</span>
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{count}</dd>
      <dd className="text-muted-foreground col-span-2 col-start-2 font-medium sm:col-span-1 sm:col-start-auto sm:text-right">
        {rate}
      </dd>
    </div>
  );
}
