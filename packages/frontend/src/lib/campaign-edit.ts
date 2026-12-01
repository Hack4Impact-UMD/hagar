import type {
  Campaign,
  CampaignColor,
  CreateCampaignInput,
  UpdateCampaignInput,
  UserRegion,
} from "@repo/common";
import {
  campaignDateToDay,
  dayToCampaignDate,
} from "@frontend/lib/campaign-dates.ts";

export type CampaignDetailsForm = {
  name: string;
  // "" until one is picked, which only happens for a campaign that isn't made yet.
  region: UserRegion | "";
  color: CampaignColor;
  // As `<input type="date">` writes them: YYYY-MM-DD, or "" when cleared.
  startDay: string;
  endDay: string;
  utmCodes: string[];
};

export function campaignDetailsForm(campaign: Campaign): CampaignDetailsForm {
  return {
    name: campaign.name,
    region: campaign.region,
    color: campaign.color,
    startDay: campaignDateToDay(campaign.startDate),
    endDay: campaignDateToDay(campaign.endDate),
    utmCodes: [...campaign.utmCodes],
  };
}

/** What the form starts as when adding a campaign. */
export function blankDetailsForm(): CampaignDetailsForm {
  return {
    name: "",
    region: "",
    color: "Blue",
    startDay: "",
    endDay: "",
    utmCodes: [],
  };
}

/**
 * The form as shown: the live campaign, or a blank one when adding, with the
 * user's own edits on top. Only edited fields are kept, so a field the user
 * never touched follows the campaign when it refetches, and Save doesn't write
 * back a stale copy over another editor's change.
 */
export function editedDetailsForm(
  campaign: Campaign | null,
  edits: Partial<CampaignDetailsForm>,
): CampaignDetailsForm {
  return {
    ...(campaign ? campaignDetailsForm(campaign) : blankDetailsForm()),
    ...edits,
  };
}

/** Whether the name and dates are in a state worth saving. */
function hasValidBasics(form: CampaignDetailsForm): boolean {
  // A name of only spaces would show up as a blank row in the table.
  if (form.name.trim() === "") return false;
  if (form.startDay === "" || form.endDay === "") return false;
  // YYYY-MM-DD strings compare in date order.
  return form.endDay >= form.startDay;
}

/** What adding the campaign would send, or null while the form can't be saved. */
export function newCampaignInput(
  form: CampaignDetailsForm,
): CreateCampaignInput | null {
  if (!hasValidBasics(form) || form.region === "") return null;
  return {
    name: form.name.trim(),
    region: form.region,
    color: form.color,
    startDate: dayToCampaignDate(form.startDay),
    endDate: dayToCampaignDate(form.endDay),
  };
}

/**
 * What Save would send, or null while the form can't be saved. Only the
 * details that differ from `campaign` are included, so one the user never
 * touched can't write an out-of-date copy over another editor's change.
 */
export function detailsUpdate(
  campaign: Campaign,
  form: CampaignDetailsForm,
): UpdateCampaignInput | null {
  if (!hasValidBasics(form) || form.region === "") return null;

  const name = form.name.trim();
  const startDate = dayToCampaignDate(form.startDay);
  const endDate = dayToCampaignDate(form.endDay);
  const update: UpdateCampaignInput = { campaignId: campaign.campaignId };
  // A name saved with stray spaces stays as it is until the user changes it,
  // and adding or removing only spaces around it isn't a change.
  if (form.name !== campaign.name && name !== campaign.name) {
    update.name = name;
  }
  if (form.region !== campaign.region) update.region = form.region;
  if (form.color !== campaign.color) update.color = form.color;
  if (startDate !== campaign.startDate) update.startDate = startDate;
  if (endDate !== campaign.endDate) update.endDate = endDate;
  if (JSON.stringify(form.utmCodes) !== JSON.stringify(campaign.utmCodes)) {
    update.utmCodes = form.utmCodes;
  }
  return update;
}

export function hasDetailChanges(update: UpdateCampaignInput): boolean {
  return Object.keys(update).length > 1;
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
