import type { Campaign } from "@repo/common";
import { describe, expect, it } from "vitest";
import {
  addUtmCode,
  campaignDetailsForm,
  detailsUpdate,
  editedDetailsForm,
  hasDetailChanges,
  newCampaignInput,
} from "@frontend/lib/campaign-edit.ts";

const CAMPAIGN: Campaign = {
  campaignId: "c1",
  name: "Year-End Giving",
  region: "US",
  color: "Blue",
  startDate: "2026-10-01T00:00:00.000Z",
  endDate: "2026-12-31T00:00:00.000Z",
  notes: "Targets returning donors",
  updatedAt: "2026-10-01T00:00:00.000Z",
  utmCodes: ["year_end"],
  linkedItems: [],
};

const form = (
  changes: Partial<ReturnType<typeof campaignDetailsForm>> = {},
) => ({
  ...campaignDetailsForm(CAMPAIGN),
  ...changes,
});

describe("editedDetailsForm", () => {
  it("follows the live campaign for fields the user hasn't edited", () => {
    const renamed = { ...CAMPAIGN, name: "Renamed elsewhere" };
    const form = editedDetailsForm(renamed, { color: "Pink" });
    expect(form.name).toBe("Renamed elsewhere");
    expect(form.color).toBe("Pink");
    // The rename isn't the user's change, so it isn't sent back.
    expect(detailsUpdate(renamed, form)).toEqual({
      campaignId: "c1",
      color: "Pink",
    });
  });
});

describe("detailsUpdate", () => {
  const update = (changes: Parameters<typeof form>[0]) =>
    detailsUpdate(CAMPAIGN, form(changes));

  it("sends only the details that changed", () => {
    expect(update({})).toEqual({ campaignId: "c1" });
    expect(update({ color: "Pink" })).toEqual({
      campaignId: "c1",
      color: "Pink",
    });
    expect(update({ utmCodes: ["year_end", "giving_tuesday"] })).toEqual({
      campaignId: "c1",
      utmCodes: ["year_end", "giving_tuesday"],
    });
  });

  it("sends a changed region", () => {
    expect(update({ region: "Canada" })).toEqual({
      campaignId: "c1",
      region: "Canada",
    });
  });

  it("can't save without a region", () => {
    expect(update({ region: "" })).toBeNull();
  });

  it("turns days back into UTC midnight and trims the name", () => {
    expect(update({ name: "  Spring  ", endDay: "2027-01-15" })).toEqual({
      campaignId: "c1",
      name: "Spring",
      endDate: "2027-01-15T00:00:00.000Z",
    });
  });

  it("doesn't count spaces around the name as a change", () => {
    expect(update({ name: " Year-End Giving " })).toEqual({ campaignId: "c1" });
  });

  it("leaves a name saved with stray spaces alone until it is changed", () => {
    const padded = { ...CAMPAIGN, name: "  Year-End Giving " };
    const untouched = campaignDetailsForm(padded);
    expect(detailsUpdate(padded, untouched)).toEqual({ campaignId: "c1" });
    expect(
      detailsUpdate(padded, { ...untouched, name: "Year-End Giving" }),
    ).toEqual({ campaignId: "c1", name: "Year-End Giving" });
  });

  it("can't save a blank name or a missing date", () => {
    expect(update({ name: "   " })).toBeNull();
    expect(update({ endDay: "" })).toBeNull();
  });

  it("can't save an end date before the start date, but allows the same day", () => {
    expect(update({ endDay: "2026-09-30" })).toBeNull();
    expect(update({ endDay: "2026-10-01" })).not.toBeNull();
  });
});

describe("newCampaignInput", () => {
  const filled = {
    ...editedDetailsForm(null, {}),
    name: "  Spring launch ",
    region: "US" as const,
    startDay: "2026-10-01",
    endDay: "2026-12-31",
  };

  it("starts blank, so nothing can be saved until the basics are filled in", () => {
    expect(newCampaignInput(editedDetailsForm(null, {}))).toBeNull();
  });

  it("trims the name and turns days into UTC midnight", () => {
    expect(newCampaignInput(filled)).toEqual({
      name: "Spring launch",
      region: "US",
      color: "Blue",
      startDate: "2026-10-01T00:00:00.000Z",
      endDate: "2026-12-31T00:00:00.000Z",
    });
  });

  it("needs a region, a name with a real character and both dates in order", () => {
    expect(newCampaignInput({ ...filled, region: "" })).toBeNull();
    expect(newCampaignInput({ ...filled, name: "   " })).toBeNull();
    expect(newCampaignInput({ ...filled, endDay: "" })).toBeNull();
    expect(newCampaignInput({ ...filled, endDay: "2026-09-30" })).toBeNull();
    expect(
      newCampaignInput({ ...filled, endDay: "2026-10-01" }),
    ).not.toBeNull();
  });
});

describe("hasDetailChanges", () => {
  const changed = (changes: Parameters<typeof form>[0]) => {
    const update = detailsUpdate(CAMPAIGN, form(changes));
    if (update === null) throw new Error("Expected the form to be saveable.");
    return hasDetailChanges(update);
  };

  it("finds nothing when the form is untouched", () => {
    expect(changed({})).toBe(false);
  });

  it("notices a whitespace-only name edit is no change", () => {
    expect(changed({ name: " Year-End Giving " })).toBe(false);
  });

  it("notices any single field changing", () => {
    expect(changed({ color: "Pink" })).toBe(true);
    expect(changed({ endDay: "2027-01-15" })).toBe(true);
    expect(changed({ utmCodes: ["year_end", "giving_tuesday"] })).toBe(true);
  });
});

describe("addUtmCode", () => {
  it("trims and adds a new code to the end", () => {
    expect(addUtmCode(["a"], "  b ")).toEqual({
      codes: ["a", "b"],
      error: null,
    });
  });

  it("refuses a code that's already there", () => {
    expect(addUtmCode(["utmcode"], "utmcode")).toEqual({
      codes: ["utmcode"],
      error: '"utmcode" is already added.',
    });
  });

  it("ignores a blank entry", () => {
    expect(addUtmCode(["a"], "   ")).toEqual({ codes: ["a"], error: null });
  });

  it("keeps codes that differ only in case, like the backend", () => {
    expect(addUtmCode(["Spring"], "spring").codes).toEqual([
      "Spring",
      "spring",
    ]);
  });
});
