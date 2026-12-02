import type { EmailCampaignStats } from "@repo/common";
import { UsersIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { cn } from "cn";
import {
  EmailCard,
  EmailCardTitle,
} from "@frontend/components/emails/email-card.tsx";
import type { EmailRate } from "@frontend/components/emails/email-rates.ts";
import { EMAIL_RATES } from "@frontend/components/emails/email-rates.ts";
import { NoEmailStats } from "@frontend/components/emails/no-email-stats.tsx";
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

/** The email's headline counts, each with the rate worked out from it. */
export function EmailKeyMetrics({
  stats,
  className,
}: {
  stats: EmailCampaignStats | null;
  className?: string;
}) {
  return (
    <EmailCard
      data-testid="email-key-metrics"
      className={cn("flex flex-col", className)}
    >
      <EmailCardTitle>Key Metrics</EmailCardTitle>
      {stats === null ? (
        <NoEmailStats />
      ) : (
        // One set of columns for every row, so the counts and rates line up
        // down the card. Each column is at least as wide as its widest text,
        // so nothing wraps onto a second line. Rows share whatever height the
        // card is given, so they spread out on tall windows and close up on
        // short ones.
        <dl className="mt-6 grid flex-1 auto-rows-fr grid-cols-[1.75rem_minmax(max-content,1fr)_minmax(max-content,1fr)_max-content] gap-x-8 divide-y text-base whitespace-nowrap">
          <MetricRow
            icon={<UsersIcon aria-hidden className="size-6" />}
            label="Total Recipients"
            count={formatCount(stats.recipients)}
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
                count={formatCount(stats[row.count])}
                rate={`${formatRate(stats[row.rate])} ${label}`}
              />
            );
          })}
        </dl>
      )}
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
  count: string;
  rate?: string;
}) {
  return (
    <div className="col-span-full grid grid-cols-subgrid items-center py-6 xl:py-3">
      <span className="flex justify-center">{icon}</span>
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{count}</dd>
      <dd className="text-muted-foreground text-right font-medium">{rate}</dd>
    </div>
  );
}
