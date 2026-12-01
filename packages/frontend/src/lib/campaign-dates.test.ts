import { describe, expect, it } from "vitest";
import { exclusiveEndDay } from "@frontend/lib/campaign-dates.ts";

describe("exclusiveEndDay", () => {
  it("returns the next day", () => {
    expect(exclusiveEndDay("2026-11-04T00:00:00.000Z")).toBe("2026-11-05");
  });

  it("rolls over month and year ends", () => {
    expect(exclusiveEndDay("2026-11-30T00:00:00.000Z")).toBe("2026-12-01");
    expect(exclusiveEndDay("2026-12-31T00:00:00.000Z")).toBe("2027-01-01");
  });

  it("includes the leap day", () => {
    expect(exclusiveEndDay("2028-02-28T00:00:00.000Z")).toBe("2028-02-29");
  });
});
