import type { CampaignColor, UserRegion } from "@repo/common";
import { campaignColors, userRegions } from "@repo/common";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import { CAMPAIGN_COLOR_CLASS } from "@frontend/lib/campaign-colors.ts";

// Shared by the fields of the campaign dialog.
export const FIELD_LABEL =
  "flex flex-col gap-1.5 text-[0.875rem] text-[#1C1917]";
export const FIELD_BOX =
  "h-9 rounded-md border-[#D9D4CE] px-3 text-sm text-[#1C1917] shadow-none md:text-sm";

// Matches the cap on UTM codes in `storedCampaign`, so the backend never has
// to reject one the form let through.
export const UTM_CODE_MAX_LENGTH = 500;

export function CampaignRegionSelect({
  value,
  onChange,
  disabled,
  labelledBy,
  testId,
}: {
  /** "" while none is picked, as for a campaign that isn't added yet. */
  value: UserRegion | "";
  onChange: (region: UserRegion) => void;
  disabled?: boolean;
  labelledBy: string;
  testId: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => onChange(next as UserRegion)}
      disabled={disabled}
    >
      <SelectTrigger
        className={`w-full data-[size=default]:h-9 ${FIELD_BOX}`}
        aria-labelledby={labelledBy}
        data-testid={testId}
      >
        <SelectValue placeholder="Select a region" />
      </SelectTrigger>
      <SelectContent position="popper">
        {userRegions.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CampaignColorSelect({
  value,
  onChange,
  disabled,
  labelledBy,
  testId,
}: {
  value: CampaignColor;
  onChange: (color: CampaignColor) => void;
  disabled?: boolean;
  labelledBy: string;
  testId: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => onChange(next as CampaignColor)}
      disabled={disabled}
    >
      <SelectTrigger
        className={`w-full data-[size=default]:h-9 ${FIELD_BOX}`}
        aria-labelledby={labelledBy}
        data-testid={testId}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {campaignColors.map((option) => (
          <SelectItem key={option} value={option}>
            <span
              aria-hidden="true"
              className={`size-3 rounded-full ${CAMPAIGN_COLOR_CLASS[option]}`}
            />
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
