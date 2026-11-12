import { type } from "arktype";
import type { UtcDateString } from "@common/dates.ts";
import { utcDateString } from "@common/dates.ts";
import type { EmailCampaignSummary } from "@common/emails.ts";
import { firestoreDocId } from "@common/ids.ts";
import { userRegion } from "@common/user.ts";
import { utmCode } from "@common/utm.ts";

/**
 * Something a campaign is tied to. Add a variant per kind of linked item, each
 * with its own `type`, so the union stays discriminated.
 */
export const linkedItem = type({
  type: "'EMAIL'",
  // The id of the item in our own database. For an email campaign that is its
  // `emailCampaignId`, not the platform's own campaign id. It is used as a
  // document id, so it must be one Firestore accepts.
  id: firestoreDocId,
});
export type LinkedItem = typeof linkedItem.infer;

const campaignId = firestoreDocId;
// Length caps exist only to bound abuse. They sit far above any real value.
export const MAX_CAMPAIGN_NAME_LENGTH = 500;
// A blank name would show up as an empty row in the campaign list.
const campaignName = type(`1 <= string <= ${MAX_CAMPAIGN_NAME_LENGTH}`).narrow(
  (name, ctx) =>
    name.trim() !== "" || ctx.mustBe("a name with a non-space character"),
);
/** The most characters a campaign's notes may hold, in UTF-16 code units. */
export const MAX_CAMPAIGN_NOTES_LENGTH = 10_000;
const campaignNotes = type("string").atMostLength(MAX_CAMPAIGN_NOTES_LENGTH);

export const campaignColors = [
  "Blue",
  "Purple",
  "Yellow",
  "Pink",
  "Orange",
  "Green",
] as const;
export const campaignColor = type.enumerated(...campaignColors);
export type CampaignColor = typeof campaignColor.infer;

// A whole day, kept as UTC midnight so it shows as the same date in every
// time zone.
const campaignDay = utcDateString.narrow(
  (value, ctx) =>
    value.endsWith("T00:00:00.000Z") ||
    ctx.mustBe("midnight UTC, like 2026-10-01T00:00:00.000Z"),
);

// Inputs check this rather than `storedCampaign`, since they are the only way
// dates get written.
const datesInOrder = type({
  startDate: campaignDay,
  endDate: campaignDay,
}).narrow(
  (dates, ctx) =>
    dates.endDate >= dates.startDate ||
    ctx.mustBe("a campaign that ends on or after the day it starts"),
);

// The edit form adds codes one at a time and refuses repeats. This stops a
// caller sending the same code twice.
const uniqueUtmCodes = utmCode
  .array()
  .narrow(
    (codes, ctx) =>
      new Set(codes).size === codes.length ||
      ctx.mustBe("a list without repeated codes"),
  );

/** The shape stored at `campaigns/{campaignId}`. `campaignId` is the document id. */
export const storedCampaign = type({
  name: campaignName,
  // Which region the campaign runs in. It describes the campaign and does not
  // limit who can see or change it.
  region: userRegion,
  // Which color the campaign is drawn in on the calendar.
  color: campaignColor,
  startDate: campaignDay,
  endDate: campaignDay,
  notes: campaignNotes,
  updatedAt: utcDateString,
  utmCodes: utmCode.array(),
  linkedItems: linkedItem.array(),
});
export type StoredCampaign = typeof storedCampaign.infer;

export const campaign = type({ campaignId }).and(storedCampaign);
export type Campaign = typeof campaign.infer;

export function isSameLinkedItem(a: LinkedItem, b: LinkedItem): boolean {
  return a.type === b.type && a.id === b.id;
}

/*
 * Pure edits to a campaign's lists. Each returns the very same object when
 * there is nothing to change, so a caller can compare references to skip the
 * write and leave `updatedAt` alone. UTM codes are compared exactly, so codes
 * that differ only in case are different codes.
 */

export function withLinkedItem(
  stored: StoredCampaign,
  item: LinkedItem,
): StoredCampaign {
  if (stored.linkedItems.some((existing) => isSameLinkedItem(existing, item))) {
    return stored;
  }
  return { ...stored, linkedItems: [...stored.linkedItems, item] };
}

export function withoutLinkedItem(
  stored: StoredCampaign,
  item: LinkedItem,
): StoredCampaign {
  const linkedItems = stored.linkedItems.filter(
    (existing) => !isSameLinkedItem(existing, item),
  );
  return linkedItems.length === stored.linkedItems.length
    ? stored
    : { ...stored, linkedItems };
}

export function withUtmCode(
  stored: StoredCampaign,
  code: string,
): StoredCampaign {
  if (stored.utmCodes.includes(code)) return stored;
  return { ...stored, utmCodes: [...stored.utmCodes, code] };
}

export function withoutUtmCode(
  stored: StoredCampaign,
  code: string,
): StoredCampaign {
  const utmCodes = stored.utmCodes.filter((existing) => existing !== code);
  return utmCodes.length === stored.utmCodes.length
    ? stored
    : { ...stored, utmCodes };
}

// Every procedure input rejects undeclared keys. ArkType passes them through
// by default, which would let a caller send fields like `updatedAt` along.
export const getCampaignInput = type({ campaignId }).onUndeclaredKey("reject");
export type GetCampaignInput = typeof getCampaignInput.infer;

export const setCampaignNotesInput = type({
  campaignId,
  notes: campaignNotes,
}).onUndeclaredKey("reject");
export type SetCampaignNotesInput = typeof setCampaignNotesInput.infer;

export const linkedItemInput = type({
  campaignId,
  item: linkedItem.onUndeclaredKey("reject"),
}).onUndeclaredKey("reject");
export type LinkedItemInput = typeof linkedItemInput.infer;

export const utmCodeInput = type({ campaignId, utmCode }).onUndeclaredKey(
  "reject",
);
export type UtmCodeInput = typeof utmCodeInput.infer;

// The end-after-start rule lives on the inputs rather than `storedCampaign`,
// since inputs are the only way dates get written.
export const createCampaignInput = storedCampaign
  .pick("name", "region", "color", "startDate", "endDate")
  .and(datesInOrder)
  .onUndeclaredKey("reject");
export type CreateCampaignInput = typeof createCampaignInput.infer;

// Links change through `addLinkedItem` and `removeLinkedItem`, and notes
// through `setCampaignNotes`.
//
// Only the fields being changed are sent, so a field the caller never touched
// can't overwrite another editor's change. When just one date is sent, the
// service checks it against the stored other one.
export const updateCampaignInput = type({
  campaignId,
  "name?": campaignName,
  "region?": userRegion,
  "color?": campaignColor,
  "startDate?": campaignDay,
  "endDate?": campaignDay,
  "utmCodes?": uniqueUtmCodes,
})
  .onUndeclaredKey("reject")
  .narrow(
    (input, ctx) =>
      input.startDate === undefined ||
      input.endDate === undefined ||
      input.endDate >= input.startDate ||
      ctx.mustBe("a campaign that ends on or after the day it starts"),
  );
export type UpdateCampaignInput = typeof updateCampaignInput.infer;

export type CampaignDateRange = {
  campaignId: string;
  startDate: UtcDateString;
  endDate: UtcDateString;
};

/**
 * Each campaign runs from its earliest linked email's `sentAt` to its latest.
 * The dates are worked out on read, not stored, since email syncs can change
 * `sentAt`. Campaigns with no dated emails are left out.
 */

export function campaignDateRanges(
  _campaigns: readonly Campaign[],
  _emails: readonly Pick<EmailCampaignSummary, "emailCampaignId" | "sentAt">[],
): CampaignDateRange[] {
  const sentAtById = new Map(
    _emails.map((email) => [email.emailCampaignId, email.sentAt]),
  );

  const ranges: CampaignDateRange[] = [];
  for (const campaign of _campaigns) {
    let startDate: UtcDateString | undefined;
    let endDate: UtcDateString | undefined;

    for (const item of campaign.linkedItems) {
      // this only reads EMAILS for now, other linked item types will be added later
      if (item.type !== "EMAIL") continue;
      const sentAt = sentAtById.get(item.id);
      if (!sentAt) continue;

      if (startDate === undefined || sentAt < startDate) {
        startDate = sentAt;
      }
      if (endDate === undefined || sentAt > endDate) {
        endDate = sentAt;
      }
    }

    if (startDate !== undefined && endDate !== undefined) {
      ranges.push({
        campaignId: campaign.campaignId,
        startDate,
        endDate,
      });
    }
  }
  return ranges;
}
