import type {
  EmailCampaignCounts,
  EmailCampaignRecord,
  EmailCampaignSnapshot,
} from "@common/emails.ts";

/**
 * An email's latest counts and the rates worked out from them. Rates are
 * fractions from 0 to 1. A rate is `null` when what it divides by is unknown
 * or zero, so callers show a placeholder instead of 0% or NaN.
 */
export type EmailCampaignStats = {
  /** `null` when the platform doesn't report how many it sent to. */
  recipients: number | null;
  uniqOpens: number;
  uniqClicks: number;
  /** Unique opens out of recipients. */
  openRate: number | null;
  /** Unique clicks out of recipients. */
  clickRate: number | null;
  /** Click-to-open rate: unique clicks out of unique opens. */
  clickToOpenRate: number | null;
};

/**
 * An email's most recent snapshot, or `undefined` when it has none, as for
 * platforms that report no stats.
 */
export function latestSnapshot(
  email: Pick<EmailCampaignRecord, "snapshots">,
): EmailCampaignSnapshot | undefined {
  // Picked by time rather than position, so the order snapshots are stored in
  // doesn't matter. `fetchedAt` strings sort in time order.
  let latest: EmailCampaignSnapshot | undefined;
  for (const snapshot of email.snapshots) {
    if (latest === undefined || snapshot.fetchedAt > latest.fetchedAt) {
      latest = snapshot;
    }
  }
  return latest;
}

/**
 * The stats from an email's most recent snapshot, or `null` when it has none.
 */
export function emailCampaignStats(
  email: Pick<EmailCampaignRecord, "sent" | "snapshots">,
): EmailCampaignStats | null {
  const latest = latestSnapshot(email);
  if (latest === undefined) return null;

  const recipients = email.sent ?? null;
  return {
    recipients,
    uniqOpens: latest.uniqOpens,
    uniqClicks: latest.uniqClicks,
    openRate: ratio(latest.uniqOpens, recipients),
    clickRate: ratio(latest.uniqClicks, recipients),
    clickToOpenRate: ratio(latest.uniqClicks, latest.uniqOpens),
  };
}

/**
 * Whether the counts differ from the latest snapshot's. An email with no
 * snapshot is compared against all zeros, so counts of 0 aren't a change.
 */
export function countsChanged(
  email: Pick<EmailCampaignRecord, "snapshots">,
  counts: EmailCampaignCounts,
): boolean {
  const latest = latestSnapshot(email);
  return Object.entries(counts).some(
    ([metric, count]) =>
      count !== (latest?.[metric as keyof EmailCampaignCounts] ?? 0),
  );
}

/**
 * The email's snapshots with a new one for the counts. Earlier ones are kept,
 * so the history of the counts over time still reads true. Unchanged counts add
 * nothing.
 */
export function withNewCounts(
  email: Pick<EmailCampaignRecord, "snapshots">,
  counts: EmailCampaignCounts,
  fetchedAt: EmailCampaignSnapshot["fetchedAt"],
): EmailCampaignSnapshot[] {
  return countsChanged(email, counts)
    ? [...email.snapshots, { fetchedAt, ...counts }]
    : email.snapshots;
}

function ratio(part: number, whole: number | null): number | null {
  return whole === null || whole === 0 ? null : part / whole;
}
