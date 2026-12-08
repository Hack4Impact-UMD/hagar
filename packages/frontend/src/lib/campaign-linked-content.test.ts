import type { EmailCampaignSummary, LinkedItem } from "@repo/common";
import { describe, expect, it } from "vitest";
import {
  applyLinkedItemChanges,
  combineLinkedItemChanges,
  describeLinkedItems,
  filterLinkedContent,
  hasLinkedItemChanges,
  linkedItemChanges,
  linksForUtmCodes,
  searchUnlinked,
} from "@frontend/lib/campaign-linked-content.ts";

function email(
  id: string,
  name: string,
  changes: Partial<EmailCampaignSummary> = {},
): EmailCampaignSummary {
  return {
    emailCampaignId: id,
    name,
    region: "US",
    platform: "MailChimp",
    utmCodes: [],
    contentPath: `email-content/mailchimp/${id}.html`,
    sentAt: "2026-10-02T00:00:00.000Z",
    ...changes,
  };
}

const link = (id: string): LinkedItem => ({ type: "EMAIL", id });

const EMAILS = [
  email("e1", "Year-End Giving Appeal", { sentAt: "2026-10-02T00:00:00.000Z" }),
  email("e2", "Giving Tuesday Reminder", {
    sentAt: "2026-11-28T00:00:00.000Z",
  }),
  email("e3", "December Newsletter", { region: "Canada" }),
];

describe("describeLinkedItems", () => {
  it("keeps links whose email is missing so they can be removed", () => {
    const content = describeLinkedItems([link("e1"), link("gone")], EMAILS);
    expect(content.map((entry) => entry.title)).toEqual([
      "Year-End Giving Appeal",
      "Unavailable email",
    ]);
    expect(content[1]?.region).toBeUndefined();
  });
});

describe("linksForUtmCodes", () => {
  const tagged = [
    email("e1", "One", { utmCodes: ["spring", "social"] }),
    email("e2", "Two", { utmCodes: ["Spring"] }),
    email("e3", "Three", { utmCodes: ["gala"] }),
  ];
  const untagged = email("e4", "Four");

  it("finds every email with any of the codes", () => {
    expect(linksForUtmCodes(tagged, ["social", "gala"])).toEqual([
      link("e1"),
      link("e3"),
    ]);
  });

  it("matches codes exactly, so case matters", () => {
    expect(linksForUtmCodes(tagged, ["spring"])).toEqual([link("e1")]);
  });

  it("finds nothing for no codes, or for emails with none", () => {
    expect(linksForUtmCodes(tagged, [])).toEqual([]);
    expect(linksForUtmCodes([untagged], ["spring"])).toEqual([]);
  });
});

const ANYTHING = { region: "ALL", channel: "ALL" } as const;

describe("searchUnlinked", () => {
  it("matches names ignoring case and outer spaces, newest first", () => {
    const results = searchUnlinked(EMAILS, [], "  GIVING ", ANYTHING);
    expect(results.map((entry) => entry.item.id)).toEqual(["e2", "e1"]);
  });

  it("leaves out emails already linked", () => {
    const results = searchUnlinked(EMAILS, [link("e2")], "giving", ANYTHING);
    expect(results.map((entry) => entry.item.id)).toEqual(["e1"]);
  });

  it("returns nothing for a blank query", () => {
    expect(searchUnlinked(EMAILS, [], "   ", ANYTHING)).toEqual([]);
  });

  it("stops at the limit", () => {
    expect(searchUnlinked(EMAILS, [], "e", ANYTHING, 1)).toHaveLength(1);
  });

  it("offers only emails that pass the filters, before the limit applies", () => {
    const canada = { region: "Canada", channel: "ALL" } as const;
    expect(
      searchUnlinked(EMAILS, [], "e", canada, 1).map((entry) => entry.item.id),
    ).toEqual(["e3"]);
  });
});

describe("filterLinkedContent", () => {
  const content = describeLinkedItems([link("e1"), link("e3")], EMAILS);

  it("keeps everything when both filters are ALL", () => {
    expect(
      filterLinkedContent(content, { region: "ALL", channel: "ALL" }),
    ).toHaveLength(2);
  });

  it("filters by region", () => {
    const result = filterLinkedContent(content, {
      region: "Canada",
      channel: "ALL",
    });
    expect(result.map((entry) => entry.item.id)).toEqual(["e3"]);
  });
});

describe("linkedItemChanges", () => {
  it("lists what to add and what to remove", () => {
    const changes = linkedItemChanges(
      [link("e1"), link("e2")],
      [link("e2"), link("e3")],
    );
    expect(changes).toEqual({ add: [link("e3")], remove: [link("e1")] });
    expect(hasLinkedItemChanges(changes)).toBe(true);
  });

  it("ignores order", () => {
    const changes = linkedItemChanges(
      [link("e1"), link("e2")],
      [link("e2"), link("e1")],
    );
    expect(hasLinkedItemChanges(changes)).toBe(false);
  });
});

describe("applyLinkedItemChanges", () => {
  it("removes and adds on top of the live links", () => {
    expect(
      applyLinkedItemChanges([link("e1"), link("e2")], {
        add: [link("e3")],
        remove: [link("e1")],
      }),
    ).toEqual([link("e2"), link("e3")]);
  });

  it("keeps a link another editor added while the dialog was open", () => {
    const pending = { add: [link("e3")], remove: [] };
    const live = [link("e1"), link("other")];
    const shown = applyLinkedItemChanges(live, pending);
    expect(linkedItemChanges(live, shown)).toEqual({
      add: [link("e3")],
      remove: [],
    });
  });

  it("doesn't add a link twice when someone else already added it", () => {
    expect(
      applyLinkedItemChanges([link("e3")], { add: [link("e3")], remove: [] }),
    ).toEqual([link("e3")]);
  });
});

describe("combineLinkedItemChanges", () => {
  it("cancels a pending removal when the link is added back", () => {
    expect(
      combineLinkedItemChanges(
        { add: [], remove: [link("e1")] },
        { add: [link("e1")], remove: [] },
      ),
    ).toEqual({ add: [], remove: [] });
  });

  it("cancels a pending add when the link is removed again", () => {
    expect(
      combineLinkedItemChanges(
        { add: [link("e3")], remove: [] },
        { add: [], remove: [link("e3")] },
      ),
    ).toEqual({ add: [], remove: [] });
  });
});
