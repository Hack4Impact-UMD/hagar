import { type } from "arktype";
import { describe, expect, it } from "vitest";
import {
  listEmailCampaignsInput,
  StoredEmailCampaignRecord,
} from "@common/emails.ts";

const fetchedAt = "2024-05-01T12:30:00.000Z";
const stored = {
  platform: "Klaviyo",
  region: "US",
  platformCampaignID: "k-1",
  listIDs: ["list-1"],
  name: "Spring launch",
  contentPath: "email-content/campaign.html",
  utmCodes: ["spring_launch"],
  sentAt: "2024-04-30T09:00:00.000Z",
  sent: 1200,
  lastFetchedAt: fetchedAt,
  notes: "",
  snapshots: [
    {
      fetchedAt,
      bounced: 1,
      uniqOpens: 2,
      uniqClicks: 3,
      unsubscribers: 4,
      complaints: 5,
    },
  ],
};

describe("StoredEmailCampaignRecord", () => {
  it("accepts a campaign whose platform reports no send time or count", () => {
    const { sentAt: _sentAt, sent: _sent, ...withoutSendInfo } = stored;
    expect(StoredEmailCampaignRecord(withoutSendInfo)).toEqual(withoutSendInfo);
  });

  it("still validates the send time and count when they are present", () => {
    expect(
      StoredEmailCampaignRecord({ ...stored, sentAt: "2024-04-30" }),
    ).toBeInstanceOf(type.errors);
    expect(StoredEmailCampaignRecord({ ...stored, sent: -1 })).toBeInstanceOf(
      type.errors,
    );
    expect(
      StoredEmailCampaignRecord({ ...stored, sentAt: undefined }),
    ).toBeInstanceOf(type.errors);
  });
});

describe("listEmailCampaignsInput", () => {
  it("rejects undeclared keys", () => {
    expect(
      listEmailCampaignsInput({ sentTo: fetchedAt, region: "US" }),
    ).toBeInstanceOf(type.errors);
  });
});
