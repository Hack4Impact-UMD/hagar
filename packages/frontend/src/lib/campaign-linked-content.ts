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

/** Unlinked emails whose name contains `query`, newest first. */
export function searchUnlinked(
  emails: readonly EmailCampaignSummary[],
  linked: readonly LinkedItem[],
  query: string,
  limit = 8,
): LinkedContent[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  return emails
    .map(emailContent)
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
