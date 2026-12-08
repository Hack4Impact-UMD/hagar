import type {
  ActiveUserProfile,
  UpdateEmailCampaignInput,
  EmailCampaignSummary,
  EmailListSummary,
} from "@repo/common";
import { describe, expect, it } from "vitest";
import { fakeFirestore } from "@backend/testing/fakeFirestore.ts";
import {
  getEmailCampaign,
  listEmailCampaigns,
  listEmailLists,
  updateEmailCampaign,
} from "@backend/services/emails.ts";

const fetchedAt = "2024-06-01T00:00:00.000Z";
const firstSnapshot = {
  fetchedAt,
  bounced: 1,
  uniqOpens: 2,
  uniqClicks: 3,
  unsubscribers: 4,
  complaints: 5,
};
const snapshots = [firstSnapshot];

// Newer than `snapshots`, for an email whose stats were fetched twice.
const laterSnapshot = {
  ...firstSnapshot,
  fetchedAt: "2024-06-08T00:00:00.000Z",
  uniqOpens: 20,
  uniqClicks: 30,
};

/**
 * A stored email. Leave out `sentAt` for one whose platform didn't report it,
 * and pass `snapshots` for stats other than the shared ones.
 */
function email(
  summary: Omit<
    EmailCampaignSummary,
    "emailCampaignId" | "sentAt" | "sent" | "latestSnapshot" | "contentPath"
  > & {
    sentAt?: string;
    snapshots?: typeof snapshots;
  },
) {
  return {
    platformCampaignID: `platform-${summary.name}`,
    listIDs: ["list-1"],
    contentPath: `email-content/klaviyo/${summary.name}.html`,
    sent: 1200,
    lastFetchedAt: fetchedAt,
    notes: "Internal notes",
    snapshots,
    ...summary,
  };
}

const SENT = {
  march: "2024-03-01T09:00:00.000Z",
  april: "2024-04-01T09:00:00.000Z",
  may: "2024-05-01T09:00:00.000Z",
};

const EMAILS = {
  march: email({
    name: "March newsletter",
    region: "US",
    platform: "Klaviyo",
    utmCodes: ["spring", "newsletter"],
    sentAt: SENT.march,
    // Newest first, so picking the last one stored would be wrong.
    snapshots: [laterSnapshot, ...snapshots],
  }),
  april: email({
    name: "April appeal",
    region: "Canada",
    platform: "MailChimp",
    utmCodes: ["spring"],
    sentAt: SENT.april,
  }),
  may: email({
    name: "May update",
    region: "US",
    platform: "Campaign_Monitor",
    utmCodes: [],
    sentAt: SENT.may,
  }),
  unsent: email({
    name: "No send time",
    region: "US",
    platform: "Klaviyo",
    utmCodes: ["spring"],
    snapshots: [],
  }),
};

const LISTS = {
  volunteers: {
    platform: "Klaviyo",
    platformListID: "k-volunteers",
    name: "Volunteers",
    lastFetchedAt: fetchedAt,
    snapshots: [{ count: 50, fetchedAt }],
  },
  donors: {
    platform: "MailChimp",
    platformListID: "m-donors",
    name: "Donors",
    lastFetchedAt: fetchedAt,
    snapshots: [{ count: 900, fetchedAt }],
  },
  alumni: {
    platform: "Campaign_Monitor",
    platformListID: "cm-alumni",
    name: "Alumni",
    lastFetchedAt: fetchedAt,
    snapshots: [{ count: 300, fetchedAt }],
  },
};

function seeded() {
  return fakeFirestore({ "email-campaigns": EMAILS, "email-lists": LISTS });
}

/** The profile the middleware would hand the service. */
function actor(
  role: ActiveUserProfile["role"],
  region: ActiveUserProfile["region"] = "US",
): ActiveUserProfile {
  return {
    uid: `${role}-1`,
    email: "ada@example.com",
    role,
    createdAt: "2024-01-01T00:00:00.000Z",
    stage: "ACTIVE",
    photoPath: "profile-photos/user-1/avatar",
    phoneNumber: "+15555550100",
    firstName: "Ada",
    lastName: "Lovelace",
    region,
  };
}

const admin = actor("Local Admin");
const globalAdmin = actor("Global Admin");

// The newest stats each email has, if any.
const LATEST: Partial<Record<keyof typeof EMAILS, typeof laterSnapshot>> = {
  march: laterSnapshot,
  april: firstSnapshot,
  may: firstSnapshot,
};

/** What `emails.campaigns` should return for an email. */
function summaryOf(id: keyof typeof EMAILS): EmailCampaignSummary {
  const { name, region, platform, utmCodes, sent, contentPath } = EMAILS[id];
  return {
    emailCampaignId: id,
    name,
    region,
    platform,
    utmCodes,
    sent,
    contentPath,
    ...(LATEST[id] === undefined ? {} : { latestSnapshot: LATEST[id] }),
    ...(id in SENT ? { sentAt: SENT[id as keyof typeof SENT] } : {}),
  };
}

describe("listEmailCampaigns", () => {
  it("lists only the summary of each email sent in the range, bounds included, newest first, then those with no send time", async () => {
    const { db } = seeded();

    const emails = await listEmailCampaigns(db, admin, {
      sentFrom: SENT.march,
      sentTo: SENT.april,
    });

    expect(emails).toEqual([
      summaryOf("april"),
      summaryOf("march"),
      summaryOf("unsent"),
    ]);
  });

  it("lists every email sent up to the end when there is no start", async () => {
    const { db } = seeded();

    const emails = await listEmailCampaigns(db, admin, {
      sentTo: SENT.april,
    });

    expect(emails).toEqual([
      summaryOf("april"),
      summaryOf("march"),
      summaryOf("unsent"),
    ]);
  });

  it("puts emails with no send time last, by name, whatever the range", async () => {
    const { db } = fakeFirestore({
      "email-campaigns": {
        ...EMAILS,
        zebra: email({
          name: "Zebra",
          region: "US",
          platform: "Klaviyo",
          utmCodes: [],
        }),
      },
    });

    const emails = await listEmailCampaigns(db, admin, { sentTo: fetchedAt });

    expect(emails.map((e) => e.emailCampaignId)).toEqual([
      "may",
      "april",
      "march",
      "unsent",
      "zebra",
    ]);
  });

  it("lists emails for a Viewer too", async () => {
    const { db } = seeded();

    const emails = await listEmailCampaigns(db, actor("Viewer"), {
      sentTo: fetchedAt,
    });

    expect(emails).toHaveLength(4);
  });

  it("returns only the emails with no send time when nothing was sent in the range", async () => {
    const { db } = seeded();

    const emails = await listEmailCampaigns(db, admin, {
      sentTo: "2024-01-01T00:00:00.000Z",
    });

    expect(emails.map((e) => e.emailCampaignId)).toEqual(["unsent"]);
  });
});

describe("getEmailCampaign", () => {
  const stored = {
    platform: "MailChimp",
    region: "Australia",
    platformCampaignID: "mc-1",
    listIDs: ["list-1"],
    name: "Spring appeal",
    contentPath: "email-content/mailchimp/mc-1.html",
    utmCodes: ["spring"],
    sentAt: SENT.april,
    sent: 1200,
    lastFetchedAt: fetchedAt,
    notes: "",
    snapshots,
  };

  it("returns the whole email under its id, without stray stored fields", async () => {
    const { db } = fakeFirestore({
      "email-campaigns": { spring: { ...stored, internal: "secret" } },
    });

    await expect(
      getEmailCampaign(db, actor("Viewer"), { emailCampaignId: "spring" }),
    ).resolves.toEqual({ emailCampaignId: "spring", ...stored });
  });

  it("throws NOT_FOUND for an id with no email", async () => {
    const { db } = seeded();

    await expect(
      getEmailCampaign(db, admin, { emailCampaignId: "missing" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("listEmailLists", () => {
  it("lists only the summary of every list, sorted by name", async () => {
    const { db } = seeded();

    const lists = await listEmailLists(db, admin);

    expect(lists).toEqual<EmailListSummary[]>([
      { emailListId: "alumni", name: "Alumni", platform: "Campaign_Monitor" },
      { emailListId: "donors", name: "Donors", platform: "MailChimp" },
      { emailListId: "volunteers", name: "Volunteers", platform: "Klaviyo" },
    ]);
  });

  it("lists email lists for a Viewer too", async () => {
    const { db } = seeded();

    await expect(listEmailLists(db, actor("Viewer"))).resolves.toHaveLength(3);
  });

  it("returns an empty list when there are no lists", async () => {
    const { db } = fakeFirestore();

    await expect(listEmailLists(db, admin)).resolves.toEqual([]);
  });
});

describe("updateEmailCampaign", () => {
  const stored = {
    platform: "Klaviyo",
    region: "US",
    platformCampaignID: "k-1",
    listIDs: ["list-1"],
    name: "March newsletter",
    contentPath: "email-content/march.html",
    utmCodes: ["spring"],
    sentAt: SENT.march,
    sent: 1200,
    lastFetchedAt: fetchedAt,
    notes: "",
    snapshots,
  };
  const edit: UpdateEmailCampaignInput = {
    emailCampaignId: "march",
    region: "Canada",
    sentAt: SENT.april,
    sent: 1500,
    utmCodes: ["spring", "appeal"],
    notes: "Resent",
  };

  function seededWithMarch() {
    return fakeFirestore({ "email-campaigns": { march: stored } });
  }

  it("saves the details and leaves the platform's fields alone", async () => {
    const { db, doc } = seededWithMarch();
    const updated = await updateEmailCampaign(db, globalAdmin, edit);
    expect(updated).toEqual({ ...stored, ...edit });
    expect(doc("email-campaigns", "march")).toEqual({
      ...stored,
      region: "Canada",
      sentAt: SENT.april,
      sent: 1500,
      utmCodes: ["spring", "appeal"],
      notes: "Resent",
    });
  });

  it("clears the send time and recipients when they are left out", async () => {
    const { db, doc } = seededWithMarch();
    const { sentAt: _sentAt, sent: _sent, ...cleared } = edit;
    const updated = await updateEmailCampaign(db, globalAdmin, cleared);
    expect(updated).not.toHaveProperty("sentAt");
    expect(updated).not.toHaveProperty("sent");
    expect(doc("email-campaigns", "march")).not.toHaveProperty("sentAt");
    expect(doc("email-campaigns", "march")).not.toHaveProperty("sent");
  });

  it("adds a snapshot, stamped now, when the counts differ from the latest", async () => {
    const { db } = seededWithMarch();
    const before = Date.now();
    const updated = await updateEmailCampaign(db, globalAdmin, {
      ...edit,
      counts: {
        bounced: 1,
        uniqOpens: 900,
        uniqClicks: 3,
        unsubscribers: 4,
        complaints: 5,
      },
    });
    expect(updated.snapshots).toHaveLength(2);
    expect(updated.snapshots[0]).toEqual(snapshots[0]);
    expect(updated.snapshots[1]).toMatchObject({ uniqOpens: 900 });
    expect(
      new Date(updated.snapshots[1]?.fetchedAt ?? "").getTime(),
    ).toBeGreaterThanOrEqual(before);
    expect(updated.lastFetchedAt).toBe(fetchedAt);
  });

  it("adds no snapshot when the counts match the latest", async () => {
    const { db } = seededWithMarch();
    const updated = await updateEmailCampaign(db, globalAdmin, {
      ...edit,
      counts: {
        bounced: 1,
        uniqOpens: 2,
        uniqClicks: 3,
        unsubscribers: 4,
        complaints: 5,
      },
    });
    expect(updated.snapshots).toEqual(snapshots);
  });

  it("throws NOT_FOUND for an email that doesn't exist", async () => {
    const { db } = seededWithMarch();
    await expect(
      updateEmailCampaign(db, globalAdmin, {
        ...edit,
        emailCampaignId: "nope",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("who may change an email", () => {
  const stored = {
    platform: "Klaviyo",
    region: "US",
    platformCampaignID: "k-1",
    listIDs: [],
    name: "March newsletter",
    contentPath: "email-content/march.html",
    utmCodes: [],
    lastFetchedAt: fetchedAt,
    notes: "",
    snapshots,
  };
  const sameRegion: UpdateEmailCampaignInput = {
    emailCampaignId: "march",
    region: "US",
    utmCodes: [],
    notes: "Resent",
  };

  function seededWithMarch() {
    return fakeFirestore({ "email-campaigns": { march: stored } });
  }

  it("refuses a Local Admin from another region and a Viewer", async () => {
    for (const who of [actor("Local Admin", "Canada"), actor("Viewer")]) {
      const { db, doc } = seededWithMarch();
      await expect(
        updateEmailCampaign(db, who, sameRegion),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(doc("email-campaigns", "march")).toEqual(stored);
    }
  });

  it("lets a Local Admin in the email's region change it, keeping its region", async () => {
    const { db } = seededWithMarch();
    await expect(
      updateEmailCampaign(db, admin, sameRegion),
    ).resolves.toMatchObject({ notes: "Resent", region: "US" });
  });

  it("lets only a Global Admin change an email's region", async () => {
    const moved = { ...sameRegion, region: "Canada" } as const;
    const { db, doc } = seededWithMarch();
    await expect(updateEmailCampaign(db, admin, moved)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(doc("email-campaigns", "march")).toEqual(stored);
    await expect(
      updateEmailCampaign(db, globalAdmin, moved),
    ).resolves.toMatchObject({ region: "Canada" });
  });
});
