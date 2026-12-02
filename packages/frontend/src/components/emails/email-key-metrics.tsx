import type { EmailCampaignStats } from "@repo/common";
import { UsersIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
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
}: {
  stats: EmailCampaignStats | null;
}) {
  return (
    <EmailCard data-testid="email-key-metrics">
      <EmailCardTitle>Key Metrics</EmailCardTitle>
      {stats === null ? (
        <NoEmailStats />
      ) : (
        <dl className="mt-6 divide-y">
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
    <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-x-4 py-6 text-base">
      <span className="flex justify-center">{icon}</span>
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{count}</dd>
      <dd className="text-muted-foreground text-right font-medium">{rate}</dd>
    </div>
  );
}
