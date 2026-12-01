import type { CampaignColor } from "@repo/common";

/** Typed against `CampaignColor` so a new color fails to compile until it has a swatch. */
export const CAMPAIGN_COLOR_CLASS: Record<CampaignColor, string> = {
  Blue: "bg-[#5EB1EF]",
  Purple: "bg-[#BE93E4]",
  Yellow: "bg-[#D6AE51]",
  Pink: "bg-[#F472B6]",
  Orange: "bg-[#C75C3B]",
  Green: "bg-[#30A46C]",
};
