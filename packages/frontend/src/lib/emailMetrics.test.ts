import { describe, expect, it } from "vitest";
import {
  isValidMetricInput,
  metricInputsFrom,
  parseMetricInputs,
} from "@frontend/lib/emailMetrics.ts";

const ZERO = {
  uniqOpens: 0,
  uniqClicks: 0,
  bounced: 0,
  unsubscribers: 0,
  complaints: 0,
};

describe("isValidMetricInput", () => {
  it("accepts blank and whole numbers, with commas", () => {
    expect(["", "  ", "0", "1,200"].every(isValidMetricInput)).toBe(true);
  });

  it("rejects negatives, decimals and text", () => {
    expect(["-1", "1.5", "12a"].some(isValidMetricInput)).toBe(false);
  });
});

describe("parseMetricInputs", () => {
  it("reads a blank box as 0 and strips commas", () => {
    expect(
      parseMetricInputs({
        ...metricInputsFrom({ snapshots: [] }),
        uniqOpens: "1,200",
      }),
    ).toEqual({ ...ZERO, uniqOpens: 1200 });
  });
});
