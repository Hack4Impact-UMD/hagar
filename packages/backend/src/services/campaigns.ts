import {
  storedCampaign,
  nowUtc,
  withLinkedItem,
  withoutLinkedItem,
  withUtmCode,
  withoutUtmCode,
} from "@repo/common";
import type {
  ActiveUserProfile,
  Campaign,
  CreateCampaignInput,
  GetCampaignInput,
  LinkedItem,
  LinkedItemInput,
  SetCampaignNotesInput,
  StoredCampaign,
  UtmCodeInput,
  UpdateCampaignInput,
} from "@repo/common";
import { TRPCError } from "@trpc/server";
import {
  assertCanChangeRegion,
  assertCanEditInRegion,
} from "@backend/services/permissions.ts";
import type { Firestore, Transaction } from "firebase-admin/firestore";

export const COLLECTION = "campaigns";
/**
 * The collection each kind of linked item points into, by the item's `type`.
 * Typed against `LinkedItem` so adding a new kind of item fails to compile
 * until it is given a collection here.
 */
export const LINKED_ITEM_COLLECTIONS: Record<LinkedItem["type"], string> = {
  // Documents are `EmailCampaignRecord`s, keyed by `emailCampaignId`.
  EMAIL: "email-campaigns",
};

// Drops any stray fields in the document so they never reach the client.
export const parseStoredCampaign = storedCampaign.onUndeclaredKey("delete");

/** Turns a `campaigns/{id}` document into the shape procedures return. */
export function toCampaign(id: string, data: unknown): Campaign {
  return { campaignId: id, ...parseStoredCampaign.assert(data) };
}

export function campaignNotFound(): TRPCError {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "That campaign does not exist.",
  });
}

/** Lists every campaign, most recently updated first. */
export async function listCampaigns(
  db: Firestore,
  _actor: ActiveUserProfile,
): Promise<Campaign[]> {
  const snapshot = await db
    .collection(COLLECTION)
    .orderBy("updatedAt", "desc")
    .get();
  return snapshot.docs.map((doc) => toCampaign(doc.id, doc.data()));
}

/**
 * Creates an empty campaign with an auto-generated id. A Local Admin may only
 * create one in their own region.
 */
export async function createCampaign(
  db: Firestore,
  actor: ActiveUserProfile,
  input: CreateCampaignInput,
): Promise<Campaign> {
  assertCanEditInRegion(actor, input.region);
  const ref = db.collection(COLLECTION).doc();
  const stored: StoredCampaign = {
    name: input.name,
    region: input.region,
    color: input.color,
    startDate: input.startDate,
    endDate: input.endDate,
    notes: "",
    utmCodes: [],
    linkedItems: [],
    updatedAt: nowUtc(),
  };
  // create fails rather than overwriting if the generated id were ever taken
  await ref.create(stored);
  return { campaignId: ref.id, ...stored };
}

/**
 * Deletes a campaign, or throws `NOT_FOUND`, or `FORBIDDEN` if the actor
 * can't change campaigns in its region. Its linked items are left alone,
 * since the campaign only links to them.
 */
export function deleteCampaign(
  db: Firestore,
  actor: ActiveUserProfile,
  input: GetCampaignInput,
): Promise<void> {
  const ref = db.collection(COLLECTION).doc(input.campaignId);
  return db.runTransaction(async (tx) => {
    // Firestore's delete succeeds on a missing document, so check first to report NOT_FOUND to the caller
    const doc = await tx.get(ref);
    if (!doc.exists) throw campaignNotFound();
    assertCanEditInRegion(actor, parseStoredCampaign.assert(doc.data()).region);
    tx.delete(ref);
  });
}

/** Returns one campaign, or throws `NOT_FOUND`. */
export async function getCampaign(
  db: Firestore,
  _actor: ActiveUserProfile,
  input: GetCampaignInput,
): Promise<Campaign> {
  const doc = await db.collection(COLLECTION).doc(input.campaignId).get();
  if (!doc.exists) throw campaignNotFound();
  return toCampaign(doc.id, doc.data());
}

/**
 * Runs `edit` on a campaign in one transaction and saves only `field`, plus a
 * fresh `updatedAt`. When `edit` returns the campaign it was given, nothing is
 * written. `edit` may read more documents through `tx`, since every write
 * happens after it returns.
 */
function editCampaign(
  db: Firestore,
  actor: ActiveUserProfile,
  campaignId: string,
  fields: readonly (keyof StoredCampaign)[],
  edit: (
    current: StoredCampaign,
    tx: Transaction,
  ) => StoredCampaign | Promise<StoredCampaign>,
): Promise<Campaign> {
  const ref = db.collection(COLLECTION).doc(campaignId);

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) throw campaignNotFound();
    const current = parseStoredCampaign.assert(snapshot.data());
    assertCanEditInRegion(actor, current.region);

    const next = await edit(current, tx);
    if (next === current) return { campaignId, ...current };

    const updatedAt = nowUtc();
    const changed = Object.fromEntries(
      fields.map((field) => [field, next[field]]),
    );
    tx.update(ref, { ...changed, updatedAt });
    return { campaignId, ...next, updatedAt };
  });
}

/** Replaces a campaign's notes and bumps `updatedAt`. */
export function setCampaignNotes(
  db: Firestore,
  actor: ActiveUserProfile,
  input: SetCampaignNotesInput,
): Promise<Campaign> {
  return editCampaign(db, actor, input.campaignId, ["notes"], (current) =>
    current.notes === input.notes
      ? current
      : { ...current, notes: input.notes },
  );
}

const DETAIL_FIELDS = [
  "name",
  "region",
  "color",
  "startDate",
  "endDate",
  "utmCodes",
] as const;

/**
 * Sets the details in `input` and bumps `updatedAt`, or changes nothing if
 * they already match. Details left out of `input` keep their current values
 * and are not written, and the links and notes are left alone. Throws
 * `BAD_REQUEST` if the result would end before it starts, which `input` alone
 * can't show when it holds only one of the two dates.
 */
export function updateCampaign(
  db: Firestore,
  actor: ActiveUserProfile,
  input: UpdateCampaignInput,
): Promise<Campaign> {
  const { campaignId, ...details } = input;
  const sent = DETAIL_FIELDS.filter((field) => details[field] !== undefined);
  return editCampaign(db, actor, campaignId, sent, (current) => {
    const next: StoredCampaign = {
      ...current,
      name: details.name ?? current.name,
      region: details.region ?? current.region,
      color: details.color ?? current.color,
      startDate: details.startDate ?? current.startDate,
      endDate: details.endDate ?? current.endDate,
      utmCodes: details.utmCodes ?? current.utmCodes,
    };
    if (next.region !== current.region) assertCanChangeRegion(actor);
    if (next.endDate < next.startDate) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "A campaign can't end before it starts.",
      });
    }
    // Every detail is a string or a list of strings, so JSON compares them exactly.
    const unchanged = DETAIL_FIELDS.every(
      (field) => JSON.stringify(current[field]) === JSON.stringify(next[field]),
    );
    return unchanged ? current : next;
  });
}

/**
 * Links an item, such as an email campaign, to a campaign. Adding a link the
 * campaign already has changes nothing. Throws `NOT_FOUND` if the item does
 * not exist.
 */
export function addLinkedItem(
  db: Firestore,
  actor: ActiveUserProfile,
  input: LinkedItemInput,
): Promise<Campaign> {
  const itemRef = db
    .collection(LINKED_ITEM_COLLECTIONS[input.item.type])
    .doc(input.item.id);

  return editCampaign(
    db,
    actor,
    input.campaignId,
    ["linkedItems"],
    async (current, tx) => {
      const next = withLinkedItem(current, input.item);
      // An existing link is a no-op even if its item has since been deleted,
      // matching how `removeLinkedItem` tolerates dangling links.
      if (next === current) return current;

      const item = await tx.get(itemRef);
      if (!item.exists) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That linked item does not exist.",
        });
      }
      return next;
    },
  );
}

/** Removes a link. Removing one the campaign does not have changes nothing. */
export function removeLinkedItem(
  db: Firestore,
  actor: ActiveUserProfile,
  input: LinkedItemInput,
): Promise<Campaign> {
  return editCampaign(db, actor, input.campaignId, ["linkedItems"], (current) =>
    withoutLinkedItem(current, input.item),
  );
}

/**
 * Adds a UTM code. Adding one the campaign already has changes nothing. Codes
 * are compared exactly, so differing only in case makes a different code.
 */
export function addUtmCode(
  db: Firestore,
  actor: ActiveUserProfile,
  input: UtmCodeInput,
): Promise<Campaign> {
  return editCampaign(db, actor, input.campaignId, ["utmCodes"], (current) =>
    withUtmCode(current, input.utmCode),
  );
}

/** Removes a UTM code. Removing one the campaign does not have changes nothing. */
export function removeUtmCode(
  db: Firestore,
  actor: ActiveUserProfile,
  input: UtmCodeInput,
): Promise<Campaign> {
  return editCampaign(db, actor, input.campaignId, ["utmCodes"], (current) =>
    withoutUtmCode(current, input.utmCode),
  );
}
