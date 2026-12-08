import type {
  ActiveUserProfile,
  StoredCampaign,
  UpdateCampaignInput,
} from "@repo/common";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeFirestore } from "@backend/testing/fakeFirestore.ts";
import {
  addLinkedItem,
  addUtmCode,
  campaignNotFound,
  createCampaign,
  deleteCampaign,
  getCampaign,
  listCampaigns,
  removeLinkedItem,
  removeUtmCode,
  setCampaignNotes,
  toCampaign,
  updateCampaign,
} from "@backend/services/campaigns.ts";

const NOW = "2024-06-01T00:00:00.000Z";

function campaign(
  changes: Partial<StoredCampaign> & Pick<StoredCampaign, "updatedAt">,
): StoredCampaign {
  return {
    name: "Spring launch",
    region: "US",
    color: "Blue",
    startDate: "2024-03-01T00:00:00.000Z",
    endDate: "2024-05-31T00:00:00.000Z",
    notes: "Targets returning donors",
    utmCodes: ["spring_launch"],
    linkedItems: [{ type: "EMAIL", id: "email-1" }],
    ...changes,
  };
}

// Listed oldest first, so `updatedAt` follows this order.
const CAMPAIGNS: Record<string, StoredCampaign> = {
  oldest: campaign({
    name: "Winter appeal",
    updatedAt: "2024-01-01T00:00:00.000Z",
    utmCodes: [],
    linkedItems: [],
  }),
  middle: campaign({ updatedAt: "2024-03-01T00:00:00.000Z" }),
  newest: campaign({
    name: "Summer drive",
    updatedAt: "2024-05-01T00:00:00.000Z",
    utmCodes: ["summer", "summer_email"],
    linkedItems: [
      { type: "EMAIL", id: "email-1" },
      { type: "EMAIL", id: "email-2" },
    ],
  }),
};

function seeded() {
  return fakeFirestore({
    campaigns: CAMPAIGNS,
    // Linking only needs the linked item to exist.
    "email-campaigns": { "email-1": {}, "email-2": {}, "email-3": {} },
  });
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

/** In the region the fixture campaigns are in. */
const admin = actor("Local Admin");
const globalAdmin = actor("Global Admin");
/** Nobody here can change a campaign in the US. */
const canadianAdmin = actor("Local Admin", "Canada");

/** The campaign a procedure should return for `id` after a change. */
function campaignOf(id: string, changes: Partial<StoredCampaign> = {}) {
  return { campaignId: id, ...CAMPAIGNS[id], ...changes };
}

/** Pins the clock so a test can see which `updatedAt` a change wrote. */
function freezeTime() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
}

afterEach(() => {
  vi.useRealTimers();
});

describe("toCampaign", () => {
  it("adds the id and drops stray fields", () => {
    expect(toCampaign("middle", { ...CAMPAIGNS.middle, legacy: "x" })).toEqual(
      campaignOf("middle"),
    );
  });

  it("throws on a document that is not a campaign", () => {
    expect(() => toCampaign("middle", { name: "No other fields" })).toThrow(
      /utmCodes/,
    );
  });
});

describe("campaignNotFound", () => {
  it("is a NOT_FOUND error", () => {
    expect(campaignNotFound()).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("listCampaigns", () => {
  it("lists every campaign, most recently updated first", async () => {
    const { db } = seeded();

    const campaigns = await listCampaigns(db, admin);

    expect(campaigns).toEqual([
      campaignOf("newest"),
      campaignOf("middle"),
      campaignOf("oldest"),
    ]);
  });

  it("lists campaigns for a Viewer too", async () => {
    const { db } = seeded();

    const campaigns = await listCampaigns(db, actor("Viewer"));

    expect(campaigns.map((c) => c.campaignId)).toEqual([
      "newest",
      "middle",
      "oldest",
    ]);
  });

  it("returns an empty list when there are no campaigns", async () => {
    const { db } = fakeFirestore();

    await expect(listCampaigns(db, admin)).resolves.toEqual([]);
  });
});

describe("createCampaign", () => {
  const AUTUMN = {
    name: "Autumn appeal",
    region: "Canada",
    color: "Orange",
    startDate: "2024-09-01T00:00:00.000Z",
    endDate: "2024-11-30T00:00:00.000Z",
  } as const;

  it("stores an empty campaign under a fresh id and returns it", async () => {
    freezeTime();
    const { db, doc } = fakeFirestore();

    const created = await createCampaign(db, globalAdmin, AUTUMN);

    const expected: StoredCampaign = {
      ...AUTUMN,
      notes: "",
      utmCodes: [],
      linkedItems: [],
      updatedAt: NOW,
    };
    expect(created).toEqual({ campaignId: created.campaignId, ...expected });
    expect(doc("campaigns", created.campaignId)).toEqual(expected);
  });

  it("gives each new campaign its own id", async () => {
    const { db } = fakeFirestore();

    const first = await createCampaign(db, globalAdmin, AUTUMN);
    const second = await createCampaign(db, globalAdmin, AUTUMN);

    expect(first.campaignId).not.toBe(second.campaignId);
  });
});

describe("deleteCampaign", () => {
  it("removes the campaign and leaves its linked emails", async () => {
    const { db, doc } = seeded();

    await deleteCampaign(db, admin, { campaignId: "newest" });

    expect(doc("campaigns", "newest")).toBeUndefined();
    expect(doc("email-campaigns", "email-1")).toEqual({});
    expect(doc("email-campaigns", "email-2")).toEqual({});
  });

  it("leaves every other campaign untouched", async () => {
    const { db, doc } = seeded();

    await deleteCampaign(db, admin, { campaignId: "newest" });

    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
    expect(doc("campaigns", "oldest")).toEqual(CAMPAIGNS.oldest);
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      deleteCampaign(db, admin, { campaignId: "missing" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("getCampaign", () => {
  it("returns the campaign with its id", async () => {
    const { db } = seeded();

    await expect(
      getCampaign(db, admin, { campaignId: "middle" }),
    ).resolves.toEqual(campaignOf("middle"));
  });

  it("returns a campaign to a Viewer", async () => {
    const { db } = seeded();

    await expect(
      getCampaign(db, actor("Viewer"), { campaignId: "middle" }),
    ).resolves.toEqual(campaignOf("middle"));
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      getCampaign(db, admin, { campaignId: "missing" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("updateCampaign", () => {
  const details: Required<Omit<UpdateCampaignInput, "campaignId" | "region">> =
    {
      name: "Spring launch, extended",
      color: "Purple",
      startDate: "2024-03-15T00:00:00.000Z",
      endDate: "2024-06-30T00:00:00.000Z",
      utmCodes: ["spring_launch", "spring_june"],
    };

  it("replaces the details and stamps the update time", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await updateCampaign(db, admin, {
      campaignId: "middle",
      ...details,
    });

    const expected = { ...CAMPAIGNS.middle, ...details, updatedAt: NOW };
    expect(updated).toEqual({ campaignId: "middle", ...expected });
    expect(doc("campaigns", "middle")).toEqual(expected);
  });

  it("leaves the notes, region and links alone when it isn't sent them", async () => {
    freezeTime();
    const { db, doc } = seeded();

    await updateCampaign(db, admin, { campaignId: "newest", ...details });

    expect(doc("campaigns", "newest")).toEqual({
      ...CAMPAIGNS.newest,
      ...details,
      updatedAt: NOW,
    });
  });

  it("can move a campaign to another region", async () => {
    freezeTime();
    const { db, doc } = seeded();

    await updateCampaign(db, globalAdmin, {
      campaignId: "middle",
      region: "Canada",
    });

    expect(doc("campaigns", "middle")).toEqual({
      ...CAMPAIGNS.middle,
      region: "Canada",
      updatedAt: NOW,
    });
  });

  it("changes only the details it is sent", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await updateCampaign(db, admin, {
      campaignId: "middle",
      color: "Pink",
    });

    const expected = { ...CAMPAIGNS.middle, color: "Pink", updatedAt: NOW };
    expect(updated).toEqual({ campaignId: "middle", ...expected });
    expect(doc("campaigns", "middle")).toEqual(expected);
  });

  it("checks a lone date against the stored one", async () => {
    const { db, doc } = seeded();

    // `middle` starts 2024-03-01 and ends 2024-05-31.
    await expect(
      updateCampaign(db, admin, {
        campaignId: "middle",
        endDate: "2024-02-29T00:00:00.000Z",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      updateCampaign(db, admin, {
        campaignId: "middle",
        startDate: "2024-06-01T00:00:00.000Z",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("changes nothing when the details are the same", async () => {
    freezeTime();
    const { db, doc } = seeded();

    // `middle` uses the defaults from `campaign()`.
    const updated = await updateCampaign(db, admin, {
      campaignId: "middle",
      name: "Spring launch",
      region: "US",
      color: "Blue",
      startDate: "2024-03-01T00:00:00.000Z",
      endDate: "2024-05-31T00:00:00.000Z",
      utmCodes: ["spring_launch"],
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      updateCampaign(db, admin, { campaignId: "missing", ...details }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("setCampaignNotes", () => {
  it("replaces the notes and stamps the update time", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await setCampaignNotes(db, admin, {
      campaignId: "middle",
      notes: "Moved to June",
    });

    const expected = campaignOf("middle", {
      notes: "Moved to June",
      updatedAt: NOW,
    });
    expect(updated).toEqual(expected);
    expect(doc("campaigns", "middle")).toEqual({
      ...CAMPAIGNS.middle,
      notes: "Moved to June",
      updatedAt: NOW,
    });
  });

  it("changes nothing when the notes are the same", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await setCampaignNotes(db, admin, {
      campaignId: "middle",
      notes: "Targets returning donors",
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("leaves every other campaign untouched", async () => {
    const { db, doc } = seeded();

    await setCampaignNotes(db, admin, { campaignId: "middle", notes: "New" });

    expect(doc("campaigns", "newest")).toEqual(CAMPAIGNS.newest);
    expect(doc("campaigns", "oldest")).toEqual(CAMPAIGNS.oldest);
  });

  it("clears the notes when given an empty string", async () => {
    const { db } = seeded();

    const updated = await setCampaignNotes(db, admin, {
      campaignId: "middle",
      notes: "",
    });

    expect(updated.notes).toBe("");
  });

  it("lets a Global Admin edit too", async () => {
    const { db } = seeded();

    const updated = await setCampaignNotes(db, actor("Global Admin"), {
      campaignId: "middle",
      notes: "Hello",
    });

    expect(updated.notes).toBe("Hello");
  });

  it("throws NOT_FOUND for an unknown campaign, creating nothing", async () => {
    const { db, doc } = seeded();

    await expect(
      setCampaignNotes(db, admin, { campaignId: "missing", notes: "x" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(doc("campaigns", "missing")).toBeUndefined();
  });
});

describe("addLinkedItem", () => {
  it("appends the link and stamps the update time", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await addLinkedItem(db, admin, {
      campaignId: "middle",
      item: { type: "EMAIL", id: "email-2" },
    });

    const linkedItems: StoredCampaign["linkedItems"] = [
      { type: "EMAIL", id: "email-1" },
      { type: "EMAIL", id: "email-2" },
    ];
    expect(updated).toEqual(
      campaignOf("middle", { linkedItems, updatedAt: NOW }),
    );
    expect(doc("campaigns", "middle")).toMatchObject({ linkedItems });
  });

  it("links a campaign that had no links", async () => {
    const { db } = seeded();

    const updated = await addLinkedItem(db, admin, {
      campaignId: "oldest",
      item: { type: "EMAIL", id: "email-3" },
    });

    expect(updated.linkedItems).toEqual([{ type: "EMAIL", id: "email-3" }]);
  });

  it("changes nothing when the link already exists", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await addLinkedItem(db, admin, {
      campaignId: "middle",
      item: { type: "EMAIL", id: "email-1" },
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("changes nothing when the link already exists but its item is gone", async () => {
    freezeTime();
    const { db, doc } = fakeFirestore({ campaigns: CAMPAIGNS });

    const updated = await addLinkedItem(db, admin, {
      campaignId: "middle",
      item: { type: "EMAIL", id: "email-1" },
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("throws NOT_FOUND when the linked item does not exist", async () => {
    const { db, doc } = seeded();

    await expect(
      addLinkedItem(db, admin, {
        campaignId: "middle",
        item: { type: "EMAIL", id: "no-such-email" },
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      addLinkedItem(db, admin, {
        campaignId: "missing",
        item: { type: "EMAIL", id: "email-1" },
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("removeLinkedItem", () => {
  it("removes only the matching link and stamps the update time", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await removeLinkedItem(db, admin, {
      campaignId: "newest",
      item: { type: "EMAIL", id: "email-1" },
    });

    const linkedItems: StoredCampaign["linkedItems"] = [
      { type: "EMAIL", id: "email-2" },
    ];
    expect(updated).toEqual(
      campaignOf("newest", { linkedItems, updatedAt: NOW }),
    );
    expect(doc("campaigns", "newest")).toMatchObject({ linkedItems });
  });

  it("changes nothing when the campaign does not have the link", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await removeLinkedItem(db, admin, {
      campaignId: "middle",
      item: { type: "EMAIL", id: "email-2" },
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("removes a link whose item no longer exists", async () => {
    const { db } = fakeFirestore({ campaigns: CAMPAIGNS });

    const updated = await removeLinkedItem(db, admin, {
      campaignId: "middle",
      item: { type: "EMAIL", id: "email-1" },
    });

    expect(updated.linkedItems).toEqual([]);
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      removeLinkedItem(db, admin, {
        campaignId: "missing",
        item: { type: "EMAIL", id: "email-1" },
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("addUtmCode", () => {
  it("appends the code and stamps the update time", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await addUtmCode(db, admin, {
      campaignId: "middle",
      utmCode: "spring_launch_social",
    });

    const utmCodes = ["spring_launch", "spring_launch_social"];
    expect(updated).toEqual(campaignOf("middle", { utmCodes, updatedAt: NOW }));
    expect(doc("campaigns", "middle")).toMatchObject({ utmCodes });
  });

  it("adds a code to a campaign that had none", async () => {
    const { db } = seeded();

    const updated = await addUtmCode(db, admin, {
      campaignId: "oldest",
      utmCode: "winter",
    });

    expect(updated.utmCodes).toEqual(["winter"]);
  });

  it("changes nothing when the code already exists", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await addUtmCode(db, admin, {
      campaignId: "middle",
      utmCode: "spring_launch",
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("treats a code that differs only in case as a different code", async () => {
    const { db } = seeded();

    const updated = await addUtmCode(db, admin, {
      campaignId: "middle",
      utmCode: "Spring_Launch",
    });

    expect(updated.utmCodes).toEqual(["spring_launch", "Spring_Launch"]);
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      addUtmCode(db, admin, { campaignId: "missing", utmCode: "x" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("removeUtmCode", () => {
  it("removes only the matching code and stamps the update time", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await removeUtmCode(db, admin, {
      campaignId: "newest",
      utmCode: "summer",
    });

    const utmCodes = ["summer_email"];
    expect(updated).toEqual(campaignOf("newest", { utmCodes, updatedAt: NOW }));
    expect(doc("campaigns", "newest")).toMatchObject({ utmCodes });
  });

  it("changes nothing when the campaign does not have the code", async () => {
    freezeTime();
    const { db, doc } = seeded();

    const updated = await removeUtmCode(db, admin, {
      campaignId: "middle",
      utmCode: "summer",
    });

    expect(updated).toEqual(campaignOf("middle"));
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("matches the code exactly, including case", async () => {
    const { db } = seeded();

    const updated = await removeUtmCode(db, admin, {
      campaignId: "middle",
      utmCode: "SPRING_LAUNCH",
    });

    expect(updated.utmCodes).toEqual(["spring_launch"]);
  });

  it("throws NOT_FOUND for an unknown campaign", async () => {
    const { db } = seeded();

    await expect(
      removeUtmCode(db, admin, { campaignId: "missing", utmCode: "x" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("who may change a campaign", () => {
  const changes = [
    [
      "create one",
      (who: ActiveUserProfile) =>
        createCampaign(fakeFirestore().db, who, {
          name: "Autumn appeal",
          region: "US",
          color: "Orange",
          startDate: "2024-09-01T00:00:00.000Z",
          endDate: "2024-11-30T00:00:00.000Z",
        }),
    ],
    [
      "delete it",
      (who: ActiveUserProfile) =>
        deleteCampaign(seeded().db, who, { campaignId: "middle" }),
    ],
    [
      "edit its details",
      (who: ActiveUserProfile) =>
        updateCampaign(seeded().db, who, {
          campaignId: "middle",
          name: "Renamed",
        }),
    ],
    [
      "set its notes",
      (who: ActiveUserProfile) =>
        setCampaignNotes(seeded().db, who, {
          campaignId: "middle",
          notes: "New notes",
        }),
    ],
    [
      "add a UTM code",
      (who: ActiveUserProfile) =>
        addUtmCode(seeded().db, who, { campaignId: "middle", utmCode: "new" }),
    ],
  ] as const;

  it.each(changes)(
    "refuses a Local Admin from another region and a Viewer when they %s",
    async (_name, change) => {
      await expect(change(canadianAdmin)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(change(actor("Viewer"))).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    },
  );

  it.each(changes)(
    "lets a Local Admin in the campaign's region and a Global Admin %s",
    async (_name, change) => {
      await expect(change(admin)).resolves.not.toThrow();
      await expect(change(globalAdmin)).resolves.not.toThrow();
    },
  );

  it("leaves the campaign as it was when a change is refused", async () => {
    const { db, doc } = seeded();
    await expect(
      setCampaignNotes(db, canadianAdmin, {
        campaignId: "middle",
        notes: "New notes",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("lets only a Global Admin change a campaign's region", async () => {
    const { db, doc } = seeded();
    await expect(
      updateCampaign(db, admin, { campaignId: "middle", region: "Canada" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(doc("campaigns", "middle")).toEqual(CAMPAIGNS.middle);
  });

  it("lets a Local Admin send the region the campaign already has", async () => {
    const { db } = seeded();
    await expect(
      updateCampaign(db, admin, {
        campaignId: "middle",
        region: "US",
        name: "Renamed",
      }),
    ).resolves.toMatchObject({ name: "Renamed", region: "US" });
  });
});
