import type { EmailCampaignRecord } from "@common/emails.ts";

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
 * The stats from an email's most recent snapshot, or `null` when it has none,
 * as for platforms that report no stats.
 */
export function emailCampaignStats(
  email: Pick<EmailCampaignRecord, "sent" | "snapshots">,
): EmailCampaignStats | null {
  if (email.snapshots.length === 0) return null;
  // Picked by time rather than position, so the order snapshots are stored in
  // doesn't matter. `fetchedAt` strings sort in time order.
  const latest = email.snapshots.reduce((newest, snapshot) =>
    snapshot.fetchedAt > newest.fetchedAt ? snapshot : newest,
  );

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

function ratio(part: number, whole: number | null): number | null {
  return whole === null || whole === 0 ? null : part / whole;
}
