import type { EmailCampaignStats } from "@repo/common";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import {
  EmailCard,
  EmailCardTitle,
} from "@frontend/components/emails/email-card.tsx";
import {
  EMAIL_RATE_KEYS,
  EMAIL_RATES,
} from "@frontend/components/emails/email-rates.ts";
import { formatRate, formatSentDate } from "@frontend/lib/emailFormat.ts";

/**
 * The email's rates side by side, under its name and send date. A missing
 * send date can be added when `onAddDate` is given.
 */
export function EmailRatesChart({
  name,
  sentAt,
  stats,
  onAddDate,
}: {
  name: string;
  sentAt: string | undefined;
  stats: EmailCampaignStats | null;
  onAddDate?: () => void;
}) {
  return (
    <EmailCard data-testid="email-rates-chart">
      <EmailCardTitle>{name}</EmailCardTitle>
      {sentAt === undefined ? (
        onAddDate ? (
          <button
            type="button"
            data-testid="email-add-date"
            onClick={onAddDate}
            className="text-primary mt-2 inline-flex cursor-pointer items-center gap-1.5 text-base font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <CalendarBlankIcon aria-hidden className="size-4" />
            Add date
          </button>
        ) : null
      ) : (
        <p className="text-muted-foreground mt-2 text-base">
          {formatSentDate(sentAt)}
        </p>
      )}
      <RateBars stats={stats} />
    </EmailCard>
  );
}

function RateBars({ stats }: { stats: EmailCampaignStats | null }) {
  // Bars are drawn against the largest rate rather than 100%, as in the
  // Figma, so small rates are still easy to compare.
  const largest = Math.max(
    ...EMAIL_RATE_KEYS.map((rate) => stats?.[rate] ?? 0),
  );

  return (
    <dl className="mt-8 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-7 gap-y-2.5">
      {EMAIL_RATE_KEYS.map((rate) => {
        const { label, color } = EMAIL_RATES[rate];
        const value = stats?.[rate] ?? null;
        const width = value === null || largest === 0 ? 0 : value / largest;
        return (
          <div key={rate} className="contents">
            <dt className="text-right text-sm">{label}</dt>
            {/* An empty track stands in for a rate that can't be worked
                out, so the card keeps its shape. */}
            <dd
              title={formatRate(value)}
              className={
                value === null ? "h-8.5 rounded-md bg-[#EEEAE5]" : "h-8.5"
              }
            >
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
