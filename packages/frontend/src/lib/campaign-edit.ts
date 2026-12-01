import type {
  Campaign,
  CampaignColor,
  UpdateCampaignInput,
} from "@repo/common";
import {
  campaignDateToDay,
  dayToCampaignDate,
} from "@frontend/lib/campaign-dates.ts";

export type CampaignDetailsForm = {
  name: string;
  notes: string;
  color: CampaignColor;
  // As `<input type="date">` writes them: YYYY-MM-DD, or "" when cleared.
  startDay: string;
  endDay: string;
  utmCodes: string[];
};

export function campaignDetailsForm(campaign: Campaign): CampaignDetailsForm {
  return {
    name: campaign.name,
    notes: campaign.notes,
    color: campaign.color,
    startDay: campaignDateToDay(campaign.startDate),
    endDay: campaignDateToDay(campaign.endDate),
    utmCodes: [...campaign.utmCodes],
  };
}

/**
 * The form as shown: the live campaign with the user's own edits on top.
 * Only edited fields are kept, so a field the user never touched follows the
 * campaign when it refetches, and Save doesn't write back a stale copy over
 * another editor's change.
 */
export function editedDetailsForm(
  campaign: Campaign,
  edits: Partial<CampaignDetailsForm>,
): CampaignDetailsForm {
  return { ...campaignDetailsForm(campaign), ...edits };
}

/** What Save would send, or null while the form can't be saved. */
export function detailsUpdate(
  campaignId: string,
  form: CampaignDetailsForm,
): UpdateCampaignInput | null {
  // A name of only spaces would show up as a blank row in the table.
  const name = form.name.trim();
  if (name === "" || form.startDay === "" || form.endDay === "") return null;
  // YYYY-MM-DD strings compare in date order.
  if (form.endDay < form.startDay) return null;
  return {
    campaignId,
    name,
    notes: form.notes,
    color: form.color,
    startDate: dayToCampaignDate(form.startDay),
    endDate: dayToCampaignDate(form.endDay),
    utmCodes: form.utmCodes,
  };
}

export function hasDetailChanges(
  campaign: Campaign,
  update: UpdateCampaignInput,
): boolean {
  return (
    update.name !== campaign.name ||
    update.notes !== campaign.notes ||
    update.color !== campaign.color ||
    update.startDate !== campaign.startDate ||
    update.endDate !== campaign.endDate ||
    JSON.stringify(update.utmCodes) !== JSON.stringify(campaign.utmCodes)
  );
}

/**
 * Adds a typed UTM code, or says why it can't be added. Codes are compared
 * exactly, as the backend does, so codes that differ only in case are both kept.
 */
export function addUtmCode(
  codes: readonly string[],
  typed: string,
): { codes: string[]; error: string | null } {
  const code = typed.trim();
  if (code === "") return { codes: [...codes], error: null };
  if (codes.includes(code)) {
    return { codes: [...codes], error: `"${code}" is already added.` };
  }
  return { codes: [...codes, code], error: null };
}
