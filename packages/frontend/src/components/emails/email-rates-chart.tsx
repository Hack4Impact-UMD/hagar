import type { EmailCampaignStats } from "@repo/common";
import {
  EmailCard,
  EmailCardTitle,
} from "@frontend/components/emails/email-card.tsx";
import {
  EMAIL_RATE_KEYS,
  EMAIL_RATES,
} from "@frontend/components/emails/email-rates.ts";
import { NoEmailStats } from "@frontend/components/emails/no-email-stats.tsx";
import { formatRate, formatSentDate } from "@frontend/lib/emailFormat.ts";

/** The email's rates side by side, under its name and send date. */
export function EmailRatesChart({
  name,
  sentAt,
  stats,
}: {
  name: string;
  sentAt: string | undefined;
  stats: EmailCampaignStats | null;
}) {
  return (
    <EmailCard data-testid="email-rates-chart">
      <EmailCardTitle>{name}</EmailCardTitle>
      {sentAt === undefined ? null : (
        <p className="text-muted-foreground mt-2 text-base">
          {formatSentDate(sentAt)}
        </p>
      )}
      {stats === null ? <NoEmailStats /> : <RateBars stats={stats} />}
    </EmailCard>
  );
}

function RateBars({ stats }: { stats: EmailCampaignStats }) {
  // Bars are drawn against the largest rate rather than 100%, as in the
  // Figma, so small rates are still easy to compare.
  const largest = Math.max(...EMAIL_RATE_KEYS.map((rate) => stats[rate] ?? 0));

  return (
    <dl className="mt-8 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-7 gap-y-2.5">
      {EMAIL_RATE_KEYS.map((rate) => {
        const { label, color } = EMAIL_RATES[rate];
        const value = stats[rate];
        const width = value === null || largest === 0 ? 0 : value / largest;
        return (
          <div key={rate} className="contents">
            <dt className="text-right text-sm">{label}</dt>
            <dd title={formatRate(value)} className="h-8.5">
              <span className="sr-only">{formatRate(value)}</span>
              <span
                aria-hidden
                className="block h-full rounded-md"
                style={{ width: `${width * 100}%`, backgroundColor: color }}
              />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
