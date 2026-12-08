import {
  EmailList,
  StoredEmailCampaignRecord,
  latestSnapshot,
  nowUtc,
  withNewCounts,
} from "@repo/common";
import type {
  ActiveUserProfile,
  EmailCampaignRecord,
  EmailCampaignSummary,
  EmailListSummary,
  GetEmailCampaignInput,
  ListEmailCampaignsInput,
  UpdateEmailCampaignInput,
} from "@repo/common";
import { TRPCError } from "@trpc/server";
import {
  assertCanChangeRegion,
  assertCanEditInRegion,
} from "@backend/services/permissions.ts";
import type { Firestore } from "firebase-admin/firestore";

const CAMPAIGNS_COLLECTION = "email-campaigns";
const LISTS_COLLECTION = "email-lists";

// trimming down to only the summary fields
const parseCampaignSummary = StoredEmailCampaignRecord.pick(
  "name",
  "region",
  "platform",
  "sentAt",
  "sent",
  "utmCodes",
  "contentPath",
  "snapshots",
).onUndeclaredKey("delete");

// Drops any stray fields in the document so they never reach the client.
const parseCampaignRecord = StoredEmailCampaignRecord.onUndeclaredKey("delete");

const parseListSummary = EmailList.pick("name", "platform").onUndeclaredKey(
  "delete",
);

/**
 * Lists the emails sent within the range, inclusive, newest first. Emails with
 * no `sentAt` can't be placed in a range, so they are always included, after
 * the dated ones and sorted by name.
 */
export async function listEmailCampaigns(
  db: Firestore,
  _actor: ActiveUserProfile,
  input: ListEmailCampaignsInput,
): Promise<EmailCampaignSummary[]> {
  // A range filter in the query would drop the undated emails, so every email
  // is read and the range is applied here.
  const snapshot = await db.collection(CAMPAIGNS_COLLECTION).get();
  const emails: EmailCampaignSummary[] = snapshot.docs.map((doc) => {
    const { snapshots, ...summary } = parseCampaignSummary.assert(doc.data());
    // Only the newest counts are shown, so the rest of the history isn't sent.
    const latest = latestSnapshot({ snapshots });
    return {
      emailCampaignId: doc.id,
      ...summary,
      ...(latest === undefined ? {} : { latestSnapshot: latest }),
    };
  });

  const dated = emails
    .filter(
      (email) =>
        email.sentAt !== undefined &&
        // sentAt strings sort in time order, so string comparison works.
        email.sentAt <= input.sentTo &&
        (input.sentFrom === undefined || email.sentAt >= input.sentFrom),
    )
    .toSorted((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  const undated = emails
    .filter((email) => email.sentAt === undefined)
    .toSorted((a, b) => a.name.localeCompare(b.name));
  return [...dated, ...undated];
}

function emailNotFound(): TRPCError {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "That email does not exist.",
  });
}

/** Returns one email with all its stats, or throws `NOT_FOUND`. */
export async function getEmailCampaign(
  db: Firestore,
  _actor: ActiveUserProfile,
  input: GetEmailCampaignInput,
): Promise<EmailCampaignRecord> {
  const doc = await db
    .collection(CAMPAIGNS_COLLECTION)
    .doc(input.emailCampaignId)
    .get();
  if (!doc.exists) throw emailNotFound();
  return { emailCampaignId: doc.id, ...parseCampaignRecord.assert(doc.data()) };
}

/**
 * Sets the details people fill in by hand, or throws `NOT_FOUND`. Throws
 * `FORBIDDEN` unless the actor may change emails in the email's region, and
 * unless they are a Global Admin when the region itself changes. Changed
 * counts are added as a new snapshot. The platform's own fields, such as the
 * name and the content, are left as they are. `lastFetchedAt` is left alone
 * too, since it records the platform's last sync and an edit isn't one.
 */
export function updateEmailCampaign(
  db: Firestore,
  actor: ActiveUserProfile,
  input: UpdateEmailCampaignInput,
): Promise<EmailCampaignRecord> {
  const ref = db.collection(CAMPAIGNS_COLLECTION).doc(input.emailCampaignId);

  return db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw emailNotFound();
    const current = parseCampaignRecord.assert(doc.data());
    assertCanEditInRegion(actor, current.region);
    if (input.region !== current.region) assertCanChangeRegion(actor);

    // Dropped rather than set to `undefined`, which Firestore rejects.
    const { sentAt: _sentAt, sent: _sent, ...kept } = current;
    const next: StoredEmailCampaignRecord = {
      ...kept,
      region: input.region,
      ...(input.sentAt === undefined ? {} : { sentAt: input.sentAt }),
      ...(input.sent === undefined ? {} : { sent: input.sent }),
      utmCodes: input.utmCodes,
      notes: input.notes,
      snapshots: input.counts
        ? withNewCounts(current, input.counts, nowUtc())
        : current.snapshots,
    };
    tx.set(ref, next);
    return { emailCampaignId: ref.id, ...next };
  });
}

/** Lists every email list, sorted by name. */
export async function listEmailLists(
  db: Firestore,
  _actor: ActiveUserProfile,
): Promise<EmailListSummary[]> {
  const snapshot = await db.collection(LISTS_COLLECTION).get();

  // sorted here because firestore's orderBy is case-sensitive
  return snapshot.docs
    .map((doc) => ({
      emailListId: doc.id,
      ...parseListSummary.assert(doc.data()),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

/**
 * Lists every email with all its fields, for the emails page. Unsorted, since
 * the page sorts by whichever column is picked.
 */
export async function listAllEmailCampaigns(
  db: Firestore,
  _actor: ActiveUserProfile,
): Promise<EmailCampaignRecord[]> {
  const snapshot = await db.collection(CAMPAIGNS_COLLECTION).get();
  return snapshot.docs.map((doc) => ({
    emailCampaignId: doc.id,
    ...parseCampaignRecord.assert(doc.data()),
  }));
}
