import { type } from "arktype";
import { describe, expect, it } from "vitest";
import type { Campaign } from "@common/campaigns.ts";
import {
  campaignDateRanges,
  createCampaignInput,
  getCampaignInput,
  linkedItemInput,
  setCampaignNotesInput,
  storedCampaign,
  utmCodeInput,
  withLinkedItem,
  withUtmCode,
  withoutLinkedItem,
  withoutUtmCode,
  updateCampaignInput,
} from "@common/campaigns.ts";

const stored = {
  name: "Spring launch",
  region: "US",
  color: "Green",
  startDate: "2024-05-01T00:00:00.000Z",
  endDate: "2024-06-30T00:00:00.000Z",
  notes: "Targets returning donors",
  updatedAt: "2024-05-01T12:30:00.000Z",
  utmCodes: ["spring_launch", "spring_launch_email"],
  linkedItems: [{ type: "EMAIL", id: "email-1" }],
};

describe("campaign procedure inputs", () => {
  it("reject undeclared keys, including inside a linked item", () => {
    const item = { type: "EMAIL", id: "email-1" };
    for (const result of [
      getCampaignInput({ campaignId: "c-1", extra: 1 }),
      setCampaignNotesInput({
        campaignId: "c-1",
        notes: "x",
        updatedAt: stored.updatedAt,
      }),
      linkedItemInput({ campaignId: "c-1", item: { ...item, extra: 1 } }),
      utmCodeInput({ campaignId: "c-1", utmCode: "x", extra: 1 }),
      createCampaignInput({
        name: "x",
        region: "US",
        color: "Blue",
        startDate: stored.startDate,
        endDate: stored.endDate,
        linkedItems: [],
      }),
    ]) {
      expect(result).toBeInstanceOf(type.errors);
    }
  });
});

describe("campaign ids and names", () => {
  it("reject ids Firestore would throw on, so they never reach `.doc()`", () => {
    const item = { type: "EMAIL", id: "email-1" };
    for (const bad of ["a/b", ".", "..", "__id__"]) {
      expect(getCampaignInput({ campaignId: bad })).toBeInstanceOf(type.errors);
      expect(
        linkedItemInput({ campaignId: "c-1", item: { ...item, id: bad } }),
      ).toBeInstanceOf(type.errors);
    }
  });

  it("reject a name with only whitespace, but keep the name as written", () => {
    // Everything but the name is valid, so only the name can fail.
    const rest = {
      region: "US",
      color: "Blue",
      startDate: stored.startDate,
      endDate: stored.endDate,
    };
    for (const blank of [" ", "\t\n", "   "]) {
      expect(createCampaignInput({ ...rest, name: blank })).toBeInstanceOf(
        type.errors,
      );
    }
    const padded = { ...rest, name: "  Spring launch " };
    expect(createCampaignInput(padded)).toEqual(padded);
  });
});

describe("campaign list edits", () => {
  const email1 = { type: "EMAIL", id: "email-1" } as const;
  const email2 = { type: "EMAIL", id: "email-2" } as const;
  const base = storedCampaign.assert(stored);

  it("adds a link, or returns the same object if it is already there", () => {
    expect(withLinkedItem(base, email2).linkedItems).toEqual([email1, email2]);
    expect(withLinkedItem(base, email1)).toBe(base);
  });

  it("removes a link, or returns the same object if it is not there", () => {
    expect(withoutLinkedItem(base, email1).linkedItems).toEqual([]);
    expect(withoutLinkedItem(base, email2)).toBe(base);
  });

  it("adds a UTM code, or returns the same object if it is already there", () => {
    expect(withUtmCode(base, "new").utmCodes).toEqual([
      ...base.utmCodes,
      "new",
    ]);
    expect(withUtmCode(base, "spring_launch")).toBe(base);
    expect(withUtmCode(base, "SPRING_LAUNCH").utmCodes).toHaveLength(3);
  });

  it("removes a UTM code, or returns the same object if it is not there", () => {
    expect(withoutUtmCode(base, "spring_launch").utmCodes).toEqual([
      "spring_launch_email",
    ]);
    expect(withoutUtmCode(base, "SPRING_LAUNCH")).toBe(base);
  });

  it("never changes the campaign it was given", () => {
    const before = JSON.parse(JSON.stringify(base));
    withLinkedItem(base, email2);
    withoutLinkedItem(base, email1);
    withUtmCode(base, "new");
    withoutUtmCode(base, "spring_launch");
    expect(base).toEqual(before);
  });
});

describe("campaignDateRanges", () => {
  function campaignWith(campaignId: string, emailIds: string[]): Campaign {
    return {
      ...storedCampaign.assert(stored),
      campaignId,
      linkedItems: emailIds.map((id) => ({ type: "EMAIL", id })),
    };
  }

  const emails = [
    { emailCampaignId: "march", sentAt: "2024-03-01T09:00:00.000Z" },
    { emailCampaignId: "april", sentAt: "2024-04-01T09:00:00.000Z" },
    { emailCampaignId: "may", sentAt: "2024-05-01T09:00:00.000Z" },
  ];

  it("returns nothing when there are no campaigns", () => {
    expect(campaignDateRanges([], emails)).toEqual([]);
  });

  it("leaves out a campaign with no dated emails", () => {
    expect(campaignDateRanges([campaignWith("c-1", [])], emails)).toEqual([]);
  });

  it("skips a linked email that is not in the list", () => {
    expect(
      campaignDateRanges([campaignWith("c-1", ["deleted", "april"])], emails),
    ).toEqual([
      {
        campaignId: "c-1",
        startDate: "2024-04-01T09:00:00.000Z",
        endDate: "2024-04-01T09:00:00.000Z",
      },
    ]);
  });

  it("starts and ends on the same date for one email", () => {
    expect(campaignDateRanges([campaignWith("c-1", ["may"])], emails)).toEqual([
      {
        campaignId: "c-1",
        startDate: "2024-05-01T09:00:00.000Z",
        endDate: "2024-05-01T09:00:00.000Z",
      },
    ]);
  });

  it("runs from the earliest email to the latest, whatever the link order", () => {
    expect(
      campaignDateRanges(
        [campaignWith("c-1", ["april", "may", "march"])],
        emails,
      ),
    ).toEqual([
      {
        campaignId: "c-1",
        startDate: "2024-03-01T09:00:00.000Z",
        endDate: "2024-05-01T09:00:00.000Z",
      },
    ]);
  });

  it("counts an email linked by two campaigns in both", () => {
    expect(
      campaignDateRanges(
        [
          campaignWith("c-1", ["march", "april"]),
          campaignWith("c-2", ["april"]),
        ],
        emails,
      ),
    ).toEqual([
      {
        campaignId: "c-1",
        startDate: "2024-03-01T09:00:00.000Z",
        endDate: "2024-04-01T09:00:00.000Z",
      },
      {
        campaignId: "c-2",
        startDate: "2024-04-01T09:00:00.000Z",
        endDate: "2024-04-01T09:00:00.000Z",
      },
    ]);
  });
});

describe("createCampaignInput", () => {
  const input = {
    name: "Spring launch",
    region: "US",
    color: "Blue",
    startDate: "2024-05-01T00:00:00.000Z",
    endDate: "2024-06-30T00:00:00.000Z",
  };

  it("accepts a campaign that starts and ends on the same day", () => {
    expect(
      createCampaignInput({ ...input, endDate: input.startDate }),
    ).not.toBeInstanceOf(type.errors);
  });

  it("rejects an end date before the start date", () => {
    expect(
      createCampaignInput({ ...input, endDate: "2024-04-30T00:00:00.000Z" }),
    ).toBeInstanceOf(type.errors);
  });

  it("rejects dates that aren't midnight UTC", () => {
    expect(
      createCampaignInput({
        ...input,
        startDate: "2024-05-01T09:30:00.000Z",
      }),
    ).toBeInstanceOf(type.errors);
  });
});

describe("updateCampaignInput", () => {
  const input = {
    campaignId: "c-1",
    name: "Spring launch",
    color: "Blue",
    startDate: "2024-05-01T00:00:00.000Z",
    endDate: "2024-06-30T00:00:00.000Z",
    utmCodes: ["spring", "spring_email"],
  };

  it("accepts a full set of details, including no UTM codes", () => {
    expect(updateCampaignInput(input)).not.toBeInstanceOf(type.errors);
    expect(updateCampaignInput({ ...input, utmCodes: [] })).not.toBeInstanceOf(
      type.errors,
    );
  });

  it("accepts any subset of the details, so untouched ones aren't sent", () => {
    expect(updateCampaignInput({ campaignId: "c-1" })).not.toBeInstanceOf(
      type.errors,
    );
    expect(
      updateCampaignInput({ campaignId: "c-1", color: "Pink" }),
    ).not.toBeInstanceOf(type.errors);
    // Checked against the stored start date by the service instead.
    expect(
      updateCampaignInput({ campaignId: "c-1", endDate: input.endDate }),
    ).not.toBeInstanceOf(type.errors);
  });

  it("rejects an end date before the start date when both are sent", () => {
    expect(
      updateCampaignInput({ ...input, endDate: "2024-04-30T00:00:00.000Z" }),
    ).toBeInstanceOf(type.errors);
  });

  it("rejects the same UTM code twice", () => {
    expect(
      updateCampaignInput({ ...input, utmCodes: ["spring", "spring"] }),
    ).toBeInstanceOf(type.errors);
  });

  it("rejects fields that have their own procedures", () => {
    expect(updateCampaignInput({ ...input, notes: "x" })).toBeInstanceOf(
      type.errors,
    );
    expect(updateCampaignInput({ ...input, linkedItems: [] })).toBeInstanceOf(
      type.errors,
    );
  });
});
