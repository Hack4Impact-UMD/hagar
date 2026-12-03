import type { ChartDefinition } from "@repo/common";
import { describe, expect, it } from "vitest";
import {
  diffDraft,
  draftFromView,
  moveCard,
  removeCard,
} from "@frontend/lib/viewDraft.ts";
import type { ViewDraft } from "@frontend/lib/viewDraft.ts";

function chart(name: string): ChartDefinition {
  return {
    name,
    chartId: "EMAIL_LIST_SIZE",
    params: {
      emailListId: "list",
      pointInTime: { type: "RELATIVE", anchor: "NOW" },
    },
  };
}

const saved: Parameters<typeof draftFromView>[0] = {
  name: "Overview",
  shareOption: "PRIVATE",
  charts: [chart("A"), chart("B"), chart("C")],
};

const names = (draft: ViewDraft) => draft.cards.map((c) => c.chart.name);
// An id no card has when the lookup misses, so a typo fails the assertion.
const idOf = (draft: ViewDraft, name: string) =>
  draft.cards.find((c) => c.chart.name === name)?.id ?? "no such card";
const idAt = (draft: ViewDraft, index: number) =>
  draft.cards[index]?.id ?? "no such card";

describe("moveCard", () => {
  it("moves a card forward and shifts the ones it passes", () => {
    const draft = draftFromView(saved);
    expect(names(moveCard(draft, idOf(draft, "A"), idOf(draft, "C")))).toEqual([
      "B",
      "C",
      "A",
    ]);
  });

  it("moves a card backward", () => {
    const draft = draftFromView(saved);
    expect(names(moveCard(draft, idOf(draft, "C"), idOf(draft, "A")))).toEqual([
      "C",
      "A",
      "B",
    ]);
  });

  it("returns the same draft when nothing would move", () => {
    const draft = draftFromView(saved);
    const a = idOf(draft, "A");
    expect(moveCard(draft, a, a)).toBe(draft);
    expect(moveCard(draft, a, "missing")).toBe(draft);
    expect(moveCard(draft, "missing", a)).toBe(draft);
  });

  it("keeps duplicate charts apart by card id", () => {
    const draft = draftFromView({
      ...saved,
      charts: [chart("A"), chart("A"), chart("B")],
    });
    const [first, second, third] = [
      idAt(draft, 0),
      idAt(draft, 1),
      idAt(draft, 2),
    ];
    const moved = moveCard(draft, second, first);
    expect(moved.cards.map((c) => c.id)).toEqual([second, first, third]);
  });
});

describe("diffDraft after reordering", () => {
  it("sends the charts in their new order", () => {
    const draft = draftFromView(saved);
    const moved = moveCard(draft, idOf(draft, "A"), idOf(draft, "C"));
    expect(diffDraft(saved, moved).update).toEqual({
      charts: [chart("B"), chart("C"), chart("A")],
    });
  });

  it("sends nothing when a card is dragged back to where it began", () => {
    const draft = draftFromView(saved);
    const there = moveCard(draft, idOf(draft, "A"), idOf(draft, "C"));
    const back = moveCard(there, idOf(there, "A"), idOf(there, "B"));
    expect(names(back)).toEqual(["A", "B", "C"]);
    expect(diffDraft(saved, back)).toEqual({ update: null, shareOption: null });
  });

  it("still sends the order after a card was removed", () => {
    const draft = draftFromView(saved);
    const edited = moveCard(
      removeCard(draft, idOf(draft, "B")),
      idOf(draft, "C"),
      idOf(draft, "A"),
    );
    expect(diffDraft(saved, edited).update?.charts).toEqual([
      chart("C"),
      chart("A"),
    ]);
  });
});
