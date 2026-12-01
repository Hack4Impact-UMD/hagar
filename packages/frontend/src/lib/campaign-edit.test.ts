import type { Campaign } from "@repo/common";
import { describe, expect, it } from "vitest";
import {
  addUtmCode,
  campaignDetailsForm,
  detailsUpdate,
  editedDetailsForm,
  hasDetailChanges,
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
    const update = detailsUpdate("c1", form);
    expect(update?.name).toBe("Renamed elsewhere");
  });
});

describe("detailsUpdate", () => {
  it("turns days back into UTC midnight and trims the name", () => {
    expect(detailsUpdate("c1", form({ name: "  Spring  " }))).toMatchObject({
      name: "Spring",
      startDate: "2026-10-01T00:00:00.000Z",
      endDate: "2026-12-31T00:00:00.000Z",
    });
  });

  it("can't save a blank name or a missing date", () => {
    expect(detailsUpdate("c1", form({ name: "   " }))).toBeNull();
    expect(detailsUpdate("c1", form({ endDay: "" }))).toBeNull();
  });

  it("can't save an end date before the start date, but allows the same day", () => {
    expect(detailsUpdate("c1", form({ endDay: "2026-09-30" }))).toBeNull();
    expect(detailsUpdate("c1", form({ endDay: "2026-10-01" }))).not.toBeNull();
  });
});

describe("hasDetailChanges", () => {
  const changed = (changes: Parameters<typeof form>[0]) => {
    const update = detailsUpdate("c1", form(changes));
    if (update === null) throw new Error("Expected the form to be saveable.");
    return hasDetailChanges(CAMPAIGN, update);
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
