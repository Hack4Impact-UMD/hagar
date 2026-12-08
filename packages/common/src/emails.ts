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
/** A snapshot's counts without the time they were fetched. */
export const EmailCampaignCounts = EmailCampaignSnapshot.omit("fetchedAt");
/** The counts a snapshot reports for a campaign, by name. */
export const EmailCampaignMetric = EmailCampaignCounts.keyof();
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
export type EmailCampaignCounts = typeof EmailCampaignCounts.infer;
export type EmailCampaignMetric = typeof EmailCampaignMetric.infer;
export type StoredEmailCampaignRecord = typeof StoredEmailCampaignRecord.infer;
export type EmailCampaignRecord = typeof EmailCampaignRecord.infer;

/**
 * Whether the platform's API reports when an email went out and how many
 * people it went to. Those syncs may overwrite `sentAt` and `sent`, so editing
 * them by hand for these platforms comes with a warning.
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
 * What `emails.campaigns` returns for each email. `sentAt` and `sent` are
 * missing for emails whose platform doesn't report them, and `latestSnapshot`
 * for emails with no stats yet.
 */
export type EmailCampaignSummary = Pick<
  EmailCampaignRecord,
  | "emailCampaignId"
  | "name"
  | "region"
  | "platform"
  | "sentAt"
  | "sent"
  | "utmCodes"
  | "contentPath"
> & { latestSnapshot?: EmailCampaignSnapshot };

/** What `emails.lists` returns for each list. */
export type EmailListSummary = { emailListId: string } & Pick<
  EmailList,
  "name" | "platform"
>;

// The edit form adds codes one at a time and refuses repeats. This stops a
// caller sending the same code twice.
const uniqueUtmCodes = utmCode
  .array()
  .narrow(
    (codes, ctx) =>
      new Set(codes).size === codes.length ||
      ctx.mustBe("a list without repeated codes"),
  );

/** The longest note an email can have, as for a campaign's. */
export const MAX_EMAIL_NOTES_LENGTH = 10_000;

/**
 * The details people set by hand, which replace the email's current ones. A
 * missing `sentAt` or `sent` clears it. `counts` are new stats, saved as a new
 * snapshot when they differ from the latest one.
 */
export const updateEmailCampaignInput = type({
  emailCampaignId: firestoreDocId,
  region: userRegion,
  "sentAt?": utcDateString,
  "sent?": count,
  utmCodes: uniqueUtmCodes,
  notes: type("string").atMostLength(MAX_EMAIL_NOTES_LENGTH),
  "counts?": EmailCampaignCounts.onUndeclaredKey("reject"),
}).onUndeclaredKey("reject");
export type UpdateEmailCampaignInput = typeof updateEmailCampaignInput.infer;
