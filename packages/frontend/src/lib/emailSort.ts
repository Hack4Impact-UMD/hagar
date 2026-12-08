import type { EmailCampaignRecord } from "@repo/common";
import { emailCampaignStats } from "@repo/common";
import type { SortDirection } from "@frontend/lib/listFilters.ts";

/** The columns of the emails table that can be sorted, by the cell's main value. */
export const EMAIL_SORT_KEYS = [
  "sentAt",
  "sent",
  "openRate",
  "clickRate",
  "clickToOpenRate",
] as const;
export type EmailSortKey = (typeof EMAIL_SORT_KEYS)[number];

/** `undefined` when the email has no value for the column. */
function sortValue(
  email: EmailCampaignRecord,
  key: EmailSortKey,
): number | undefined {
  switch (key) {
    case "sentAt":
      return email.sentAt === undefined
        ? undefined
        : new Date(email.sentAt).getTime();
    case "sent":
      return email.sent;
    default:
      return emailCampaignStats(email)?.[key] ?? undefined;
  }
}

/**
 * Sorts by the value the column shows most prominently, which for the rates
 * is the rate and not the count beside it. Emails with no value for the column
 * come last in either direction, since a missing value is neither high nor low.
 */
export function sortEmails(
  emails: readonly EmailCampaignRecord[],
  key: EmailSortKey,
  direction: SortDirection,
): EmailCampaignRecord[] {
  return emails.toSorted((a, b) => {
    const left = sortValue(a, key);
    const right = sortValue(b, key);
    if (left === undefined && right === undefined) return 0;
    if (left === undefined) return 1;
    if (right === undefined) return -1;
    return direction === "asc" ? left - right : right - left;
  });
}
