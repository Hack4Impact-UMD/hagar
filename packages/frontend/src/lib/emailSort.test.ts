import { describe, expect, it } from "vitest";
import type { EmailCampaignRecord } from "@repo/common";
import { sortEmails } from "@frontend/lib/emailSort.ts";

function email(
  emailCampaignId: string,
  fields: {
    sentAt?: string;
    sent?: number;
    uniqOpens?: number;
    uniqClicks?: number;
  },
): EmailCampaignRecord {
  const { uniqOpens, uniqClicks, ...rest } = fields;
  return {
    emailCampaignId,
    platform: "Klaviyo",
    region: "US",
    platformCampaignID: emailCampaignId,
    listIDs: [],
    name: emailCampaignId,
    contentPath: "email-content/x.html",
    utmCodes: [],
    lastFetchedAt: "2024-06-01T00:00:00.000Z",
    notes: "",
    snapshots:
      uniqOpens === undefined
        ? []
        : [
            {
              fetchedAt: "2024-06-01T00:00:00.000Z",
              bounced: 0,
              uniqOpens,
              uniqClicks: uniqClicks ?? 0,
              unsubscribers: 0,
              complaints: 0,
            },
          ],
    ...rest,
  };
}

const ids = (emails: readonly EmailCampaignRecord[]) =>
  emails.map((e) => e.emailCampaignId);

describe("sortEmails", () => {
  it("sorts by recipients in either direction", () => {
    const emails = [
      email("mid", { sent: 500 }),
      email("big", { sent: 9000 }),
      email("small", { sent: 10 }),
    ];
    expect(ids(sortEmails(emails, "sent", "desc"))).toEqual([
      "big",
      "mid",
      "small",
    ]);
    expect(ids(sortEmails(emails, "sent", "asc"))).toEqual([
      "small",
      "mid",
      "big",
    ]);
  });

  it("sorts the rates by the rate, not the count beside it", () => {
    // `many` has more opens but a lower rate, since it went to more people.
    const emails = [
      email("many", { sent: 10000, uniqOpens: 2000 }),
      email("few", { sent: 100, uniqOpens: 50 }),
    ];
    expect(ids(sortEmails(emails, "openRate", "desc"))).toEqual([
      "few",
      "many",
    ]);
  });

  it("sorts click-to-open by clicks out of opens", () => {
    const emails = [
      email("low", { sent: 1000, uniqOpens: 500, uniqClicks: 10 }),
      email("high", { sent: 1000, uniqOpens: 100, uniqClicks: 50 }),
    ];
    expect(ids(sortEmails(emails, "clickToOpenRate", "desc"))).toEqual([
      "high",
      "low",
    ]);
  });

  it("puts emails with no value last in both directions", () => {
    const emails = [
      email("none", {}),
      email("zero", { sent: 100, uniqOpens: 0 }),
      email("some", { sent: 100, uniqOpens: 40 }),
      // A rate needs a recipient count, so this one has none.
      email("norecipients", { uniqOpens: 40 }),
    ];
    expect(ids(sortEmails(emails, "openRate", "desc")).slice(0, 2)).toEqual([
      "some",
      "zero",
    ]);
    expect(ids(sortEmails(emails, "openRate", "asc")).slice(0, 2)).toEqual([
      "zero",
      "some",
    ]);
    expect(ids(sortEmails(emails, "sent", "asc")).slice(-2)).toEqual([
      "none",
      "norecipients",
    ]);
  });

  it("sorts by send date and leaves the input alone", () => {
    const emails = [
      email("may", { sentAt: "2024-05-01T12:00:00.000Z" }),
      email("undated", {}),
      email("june", { sentAt: "2024-06-01T12:00:00.000Z" }),
    ];
    expect(ids(sortEmails(emails, "sentAt", "desc"))).toEqual([
      "june",
      "may",
      "undated",
    ]);
    expect(ids(emails)).toEqual(["may", "undated", "june"]);
  });
});
