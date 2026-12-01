import { describe, expect, it } from "vitest";
import {
  formatCount,
  formatRate,
  MISSING_STAT,
} from "@frontend/lib/emailFormat.ts";

describe("formatCount", () => {
  it("adds thousands separators", () => {
    expect(formatCount(156432)).toBe("156,432");
  });

  it("shows a placeholder for an unknown count", () => {
    expect(formatCount(null)).toBe(MISSING_STAT);
  });
});

describe("formatRate", () => {
  it("shows a rate as a percentage to one decimal place", () => {
    expect(formatRate(0.51173)).toBe("51.2%");
    expect(formatRate(0.5)).toBe("50.0%");
  });

  it("shows a placeholder for a rate that couldn't be worked out", () => {
    expect(formatRate(null)).toBe(MISSING_STAT);
  });
});
