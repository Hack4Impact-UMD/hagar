import { type } from "arktype";
import { utcDateString } from "@common/dates.ts";
import { firestoreDocId } from "@common/ids.ts";
import { userRegion } from "@common/user.ts";
import { utmCode } from "@common/utm.ts";

export const EmailPlatform = type(
  "'MailChimp' | 'Campaign_Monitor' | 'Klaviyo' | 'Virtuous'",
);
const count = type("number.integer >= 0");

export const EmailListCountSnapshot = type({
  count: count,
  fetchedAt: utcDateString,
});
export const EmailList = type({
  platform: EmailPlatform,
  platformListID: "string >= 1",
  name: "string",
  lastFetchedAt: utcDateString,
  snapshots: EmailListCountSnapshot.array().atLeastLength(1),
});
export const EmailCampaignSnapshot = type({
  fetchedAt: utcDateString,
  bounced: count,
  uniqOpens: count,
  uniqClicks: count,
  unsubscribers: count,
  complaints: count,
});
/** The counts a snapshot reports for a campaign, by name. */
export const EmailCampaignMetric =
  EmailCampaignSnapshot.omit("fetchedAt").keyof();
/**
 * What we know about a campaign from its platform, and what is stored at
 * `email-campaigns/{emailCampaignId}`. Platforms do not know our id, so
 * fetching returns this shape.
 */
export const StoredEmailCampaignRecord = type({
  platform: EmailPlatform,
  // Platforms do not report this, so whatever syncs the campaign sets it. It
  // describes the campaign and does not limit who can see or change it.
  region: userRegion,
  platformCampaignID: "string >= 1",
  listIDs: "string[]",
  name: "string",
  contentPath: "string >= 1",
  // The UTM codes on the email's links. A campaign with the same code can find
  // the email by it. Empty when the platform reports none.
  utmCodes: utmCode.array(),
  // Some platforms report neither of these.
  "sentAt?": utcDateString,
  "sent?": count,
  lastFetchedAt: utcDateString,
  notes: "string",
  // Empty for platforms that report no stats, such as Virtuous.
  snapshots: EmailCampaignSnapshot.array(),
});
/** Our own id for the campaign, which other records such as campaigns link to. */
export const EmailCampaignRecord = type({ emailCampaignId: "string >= 1" }).and(
  StoredEmailCampaignRecord,
);

export type EmailPlatform = typeof EmailPlatform.infer;
export type EmailListCountSnapshot = typeof EmailListCountSnapshot.infer;
export type EmailList = typeof EmailList.infer;
export type EmailCampaignSnapshot = typeof EmailCampaignSnapshot.infer;
export type EmailCampaignMetric = typeof EmailCampaignMetric.infer;
export type StoredEmailCampaignRecord = typeof StoredEmailCampaignRecord.infer;
export type EmailCampaignRecord = typeof EmailCampaignRecord.infer;

/**
 * Whether the platform's API reports when an email went out and how many
 * people it went to. Those syncs overwrite `sentAt` and `sent`, so people only
 * fill them in by hand for the other platforms.
 */
export function reportsSends(platform: EmailPlatform): boolean {
  return platform !== "Virtuous";
}

// Procedure inputs reject undeclared keys, as in `campaigns.ts`.
export const listEmailCampaignsInput = type({
  "sentFrom?": utcDateString,
  sentTo: utcDateString,
}).onUndeclaredKey("reject");
export type ListEmailCampaignsInput = typeof listEmailCampaignsInput.infer;

export const getEmailCampaignInput = type({
  emailCampaignId: firestoreDocId,
}).onUndeclaredKey("reject");
export type GetEmailCampaignInput = typeof getEmailCampaignInput.infer;

/**
 * What `emails.campaigns` returns for each email. `sentAt` is missing for
 * emails whose platform doesn't report a send time.
 */
export type EmailCampaignSummary = Pick<
  EmailCampaignRecord,
  "emailCampaignId" | "name" | "region" | "platform" | "sentAt" | "utmCodes"
>;

/** What `emails.lists` returns for each list. */
export type EmailListSummary = { emailListId: string } & Pick<
  EmailList,
  "name" | "platform"
>;

export type EmailEngagementMetrics = {
  openRate: number;
  clickRate: number;
  ctor: number;
  uniqOpens: number;
  uniqClicks: number;
};

/**
 * this derives Open Rate, Click Rate, and CTOR percentages (0–100) from `sent` and
 * the most recent snapshot. Returns `undefined` when recipient count or
 * snapshot stats are unavailable, so we can have this calculation helper without mounting to a React component
 */
export function emailEngagementMetrics(
  email: Pick<EmailCampaignRecord, "sent" | "snapshots">,
): EmailEngagementMetrics | undefined {
  if (email.sent === undefined) return undefined;
  const latest = email.snapshots.at(-1);
  if (!latest) return undefined;

  const openRate = email.sent > 0 ? (latest.uniqOpens / email.sent) * 100 : 0;
  const clickRate = email.sent > 0 ? (latest.uniqClicks / email.sent) * 100 : 0;
  const ctor =
    latest.uniqOpens > 0 ? (latest.uniqClicks / latest.uniqOpens) * 100 : 0;

  return {
    openRate,
    clickRate,
    ctor,
    uniqOpens: latest.uniqOpens,
    uniqClicks: latest.uniqClicks,
  };
}
