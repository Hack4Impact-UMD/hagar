import { type } from "arktype";
import { describe, expect, it } from "vitest";
import {
  emailEngagementMetrics,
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

describe("emailEngagementMetrics", () => {
  it("returns undefined when recipient count or snapshots are missing", () => {
    expect(
      emailEngagementMetrics({ ...stored, sent: undefined }),
    ).toBeUndefined();
    expect(
      emailEngagementMetrics({ ...stored, snapshots: [] }),
    ).toBeUndefined();
  });

  it("computes open rate, click rate, and CTOR from the latest snapshot", () => {
    const metrics = emailEngagementMetrics({
      sent: 1000,
      snapshots: [
        {
          fetchedAt: "2024-04-30T10:00:00.000Z",
          bounced: 0,
          uniqOpens: 100,
          uniqClicks: 10,
          unsubscribers: 0,
          complaints: 0,
        },
        {
          fetchedAt,
          bounced: 5,
          uniqOpens: 250,
          uniqClicks: 50,
          unsubscribers: 2,
          complaints: 0,
        },
      ],
    });

    expect(metrics).toBeDefined();
    expect(metrics?.openRate).toBeCloseTo(25);
    expect(metrics?.clickRate).toBeCloseTo(5);
    expect(metrics?.ctor).toBeCloseTo(20);
    expect(metrics?.uniqOpens).toBe(250);
    expect(metrics?.uniqClicks).toBe(50);
  });

  it("returns 0 rates without NaN when sent or uniqOpens is 0", () => {
    expect(
      emailEngagementMetrics({
        sent: 0,
        snapshots: [
          {
            fetchedAt,
            bounced: 0,
            uniqOpens: 0,
            uniqClicks: 0,
            unsubscribers: 0,
            complaints: 0,
          },
        ],
      }),
    ).toEqual({
      openRate: 0,
      clickRate: 0,
      ctor: 0,
      uniqOpens: 0,
      uniqClicks: 0,
    });
  });
});
