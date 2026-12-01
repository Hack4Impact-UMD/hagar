import type {
  EmailCampaignSummary,
  LinkedItem,
  UserRegion,
} from "@repo/common";
import { isSameLinkedItem } from "@repo/common";
import type { Channel } from "@frontend/lib/campaign-list.ts";

export type LinkedContent = {
  item: LinkedItem;
  title: string;
  // Unknown when the linked email is no longer in the email list.
  region: UserRegion | undefined;
  date: string | undefined;
};

export type LinkedContentFilters = {
  region: UserRegion | "ALL";
  channel: Channel | "ALL";
};

export type LinkedItemChanges = { add: LinkedItem[]; remove: LinkedItem[] };

export function emailContent(email: EmailCampaignSummary): LinkedContent {
  return {
    item: { type: "EMAIL", id: email.emailCampaignId },
    title: email.name,
    region: email.region,
    date: email.sentAt,
  };
}

// A link can outlive what the email list returns, for example an email that
// was deleted. It still shows, so the user can see it and remove it.
export function describeLinkedItems(
  items: readonly LinkedItem[],
  emails: readonly EmailCampaignSummary[],
): LinkedContent[] {
  const byId = new Map(emails.map((email) => [email.emailCampaignId, email]));
  return items.map((item) => {
    const email = byId.get(item.id);
    return email
      ? emailContent(email)
      : {
          item,
          title: "Unavailable email",
          region: undefined,
          date: undefined,
        };
  });
}

/**
 * Links to every email that carries any of `codes`. Codes match exactly, as
 * they do on a campaign, so codes that differ only in case are different.
 */
export function linksForUtmCodes(
  emails: readonly EmailCampaignSummary[],
  codes: readonly string[],
): LinkedItem[] {
  return emails
    .filter((email) => email.utmCodes.some((code) => codes.includes(code)))
    .map((email) => emailContent(email).item);
}

/**
 * Unlinked emails whose name contains `query` and that pass `filters`, newest
 * first. The filters narrow what the search offers; they don't touch what is
 * already linked.
 */
export function searchUnlinked(
  emails: readonly EmailCampaignSummary[],
  linked: readonly LinkedItem[],
  query: string,
  filters: LinkedContentFilters,
  limit = 8,
): LinkedContent[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  return filterLinkedContent(emails.map(emailContent), filters)
    .filter(
      (content) =>
        content.title.toLowerCase().includes(needle) &&
        !linked.some((item) => isSameLinkedItem(item, content.item)),
    )
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, limit);
}

export function filterLinkedContent(
  content: readonly LinkedContent[],
  { region, channel }: LinkedContentFilters,
): LinkedContent[] {
  return content.filter(
    (entry) =>
      (region === "ALL" || entry.region === region) &&
      (channel === "ALL" || entry.item.type === channel),
  );
}

export function linkedItemChanges(
  saved: readonly LinkedItem[],
  next: readonly LinkedItem[],
): LinkedItemChanges {
  const missingFrom = (list: readonly LinkedItem[]) => (item: LinkedItem) =>
    !list.some((other) => isSameLinkedItem(other, item));
  return {
    add: next.filter(missingFrom(saved)),
    remove: saved.filter(missingFrom(next)),
  };
}

export function hasLinkedItemChanges(changes: LinkedItemChanges): boolean {
  return changes.add.length > 0 || changes.remove.length > 0;
}

const includesItem = (list: readonly LinkedItem[], item: LinkedItem) =>
  list.some((other) => isSameLinkedItem(other, item));

/**
 * The live links with the user's unsaved adds and removes applied. Keeping the
 * user's changes apart from the live list means a link another editor adds
 * while the dialog is open stays, instead of looking like one the user removed.
 */
export function applyLinkedItemChanges(
  live: readonly LinkedItem[],
  pending: LinkedItemChanges,
): LinkedItem[] {
  return [
    ...live.filter((item) => !includesItem(pending.remove, item)),
    ...pending.add.filter((item) => !includesItem(live, item)),
  ];
}

/**
 * Folds one more add or remove into the pending changes. Undoing a pending
 * change cancels it rather than recording the opposite one.
 */
export function combineLinkedItemChanges(
  pending: LinkedItemChanges,
  step: LinkedItemChanges,
): LinkedItemChanges {
  return {
    add: [
      ...pending.add.filter((item) => !includesItem(step.remove, item)),
      ...step.add.filter((item) => !includesItem(pending.remove, item)),
    ],
    remove: [
      ...pending.remove.filter((item) => !includesItem(step.add, item)),
      ...step.remove.filter((item) => !includesItem(pending.add, item)),
    ],
  };
}
