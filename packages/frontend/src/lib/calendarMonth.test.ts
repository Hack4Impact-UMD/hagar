import { describe, expect, it } from "vitest";
import { parseMonth } from "@frontend/lib/calendarMonth.ts";

describe("parseMonth", () => {
  it("keeps a valid month", () => {
    expect(parseMonth("2026-11")).toBe("2026-11");
  });

  it.each(["2026-13", "2026-00", "2026-1", "2026-11-04", "", 202611, null])(
    "drops %j",
    (raw) => {
      expect(parseMonth(raw)).toBeUndefined();
    },
  );
});
