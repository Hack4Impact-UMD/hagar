import { describe, expect, it } from "vitest";
import type { EmailCampaignSnapshot } from "@common/emails.ts";
import { emailCampaignStats } from "@common/emailStats.ts";

function snapshot(
  fetchedAt: string,
  uniqOpens: number,
  uniqClicks: number,
): EmailCampaignSnapshot {
  return {
    fetchedAt,
    bounced: 0,
    uniqOpens,
    uniqClicks,
    unsubscribers: 0,
    complaints: 0,
  };
}

describe("emailCampaignStats", () => {
  it("works out the rates from the latest snapshot", () => {
    expect(
      emailCampaignStats({
        sent: 1000,
        snapshots: [snapshot("2024-05-01T00:00:00.000Z", 500, 100)],
      }),
    ).toEqual({
      recipients: 1000,
      uniqOpens: 500,
      uniqClicks: 100,
      openRate: 0.5,
      clickRate: 0.1,
      clickToOpenRate: 0.2,
    });
  });

  it("uses the most recently fetched snapshot whatever the stored order", () => {
    const stats = emailCampaignStats({
      sent: 1000,
      snapshots: [
        snapshot("2024-05-03T00:00:00.000Z", 300, 30),
        snapshot("2024-05-01T00:00:00.000Z", 100, 10),
        snapshot("2024-05-02T00:00:00.000Z", 200, 20),
      ],
    });

    expect(stats).toMatchObject({ uniqOpens: 300, uniqClicks: 30 });
  });

  it("returns null when the email has no snapshots", () => {
    expect(emailCampaignStats({ sent: 1000, snapshots: [] })).toBeNull();
  });

  it("leaves the recipient-based rates out when the send count is unknown", () => {
    const stats = emailCampaignStats({
      snapshots: [snapshot("2024-05-01T00:00:00.000Z", 50, 10)],
    });

    expect(stats).toMatchObject({
      recipients: null,
      openRate: null,
      clickRate: null,
      clickToOpenRate: 0.2,
    });
  });

  it("leaves every rate out rather than dividing by zero", () => {
    const stats = emailCampaignStats({
      sent: 0,
      snapshots: [snapshot("2024-05-01T00:00:00.000Z", 0, 0)],
    });

    expect(stats).toMatchObject({
      openRate: null,
      clickRate: null,
      clickToOpenRate: null,
    });
  });
});
