import type {
  CampaignColor,
  CreateCampaignInput,
  UserRegion,
} from "@repo/common";
import {
  MAX_CAMPAIGN_NAME_LENGTH,
  userRegions,
  campaignColors,
} from "@repo/common";
import { CircleNotchIcon, PlusCircleIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@frontend/components/ui/dialog.tsx";
import { Input } from "@frontend/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import { trpc } from "@frontend/lib/trpc.ts";
import { refreshCampaigns } from "@frontend/components/campaigns-list/refresh-campaigns.ts";
import { CAMPAIGN_COLOR_CLASS } from "@frontend/lib/campaign-colors.ts";
import { dayToCampaignDate } from "@frontend/lib/campaign-dates.ts";

const FIELD_LABEL = "flex flex-col gap-1.5 text-sm text-[#464646]";
const FIELD_BOX =
  "h-9 rounded-md border-[#D9D4CE] px-3 text-sm text-[#1F1F1F] shadow-none md:text-sm";

function describeCreateError(error: { data?: { code?: string } | null }) {
  switch (error.data?.code) {
    case "FORBIDDEN":
      return "You don't have permission to add campaigns.";
    case "BAD_REQUEST":
      return "Check the name, region and dates, then try again.";
    default:
      return "Couldn't add the campaign. Please try again.";
  }
}

export function AddCampaignButton() {
  const [open, setOpen] = useState(false);
  const create = useMutation(
    trpc.campaigns.create.mutationOptions({
      onSuccess: () => {
        void refreshCampaigns();
        setOpen(false);
      },
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Escape and the overlay would otherwise close it mid-request.
        if (create.isPending) return;
        if (next) create.reset();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          data-testid="add-campaign-button"
          className="h-9.5 cursor-pointer gap-2 rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <PlusCircleIcon className="size-5" />
          Add Campaign
        </Button>
      </DialogTrigger>
      <DialogContent
        data-testid="add-campaign-dialog"
        className="px-8 sm:max-w-md"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle className="text-2xl leading-normal font-bold text-black">
            Add Campaign
          </DialogTitle>
        </DialogHeader>
        {/* Content unmounts on close, so the form starts empty on every open. */}
        <AddCampaignForm
          pending={create.isPending}
          error={create.error ? describeCreateError(create.error) : null}
          onSubmit={(input) => create.mutate(input)}
        />
      </DialogContent>
    </Dialog>
  );
}

function AddCampaignForm({
  pending,
  error,
  onSubmit,
}: {
  pending: boolean;
  error: string | null;
  onSubmit: (input: CreateCampaignInput) => void;
}) {
  const [name, setName] = useState("");
  const [region, setRegion] = useState<UserRegion | undefined>();
  const [color, setColor] = useState<CampaignColor>("Blue");
  const [startDay, setStartDay] = useState("");
  const [endDay, setEndDay] = useState("");
  const id = useId();
  // A name of only spaces would show up as a blank row in the table.
  const trimmed = name.trim();
  const bothDays = startDay !== "" && endDay !== "";
  // Days from a date input are YYYY-MM-DD, so they compare in date order.
  const endsBeforeStart = bothDays && endDay < startDay;
  const ready =
    trimmed !== "" && region !== undefined && bothDays && !endsBeforeStart;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        onSubmit({
          name: trimmed,
          region,
          color,
          startDate: dayToCampaignDate(startDay),
          endDate: dayToCampaignDate(endDay),
        });
      }}
    >
      <fieldset disabled={pending} className="flex flex-col gap-5">
        <label htmlFor={`${id}-name`} className={FIELD_LABEL}>
          Campaign name
          <Input
            id={`${id}-name`}
            required
            maxLength={MAX_CAMPAIGN_NAME_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Year-End Giving Appeal"
            data-testid="add-campaign-name"
            className={FIELD_BOX}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div className={FIELD_LABEL}>
            <span id={`${id}-region`}>Region</span>
            <Select
              value={region ?? ""}
              onValueChange={(next) => setRegion(next as UserRegion)}
              disabled={pending}
            >
              <SelectTrigger
                className={`w-full data-[size=default]:h-9 ${FIELD_BOX}`}
                aria-labelledby={`${id}-region`}
                data-testid="add-campaign-region"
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
          </div>

          <div className={FIELD_LABEL}>
            <span id={`${id}-color`}>Calendar color</span>
            <Select
              value={color}
              onValueChange={(next) => setColor(next as CampaignColor)}
              disabled={pending}
            >
              <SelectTrigger
                className={`w-full data-[size=default]:h-9 ${FIELD_BOX}`}
                aria-labelledby={`${id}-color`}
                data-testid="add-campaign-color"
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
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label htmlFor={`${id}-start`} className={FIELD_LABEL}>
            Start date
            <Input
              id={`${id}-start`}
              type="date"
              required
              value={startDay}
              onChange={(event) => setStartDay(event.target.value)}
              data-testid="add-campaign-start"
              className={FIELD_BOX}
            />
          </label>
          <label htmlFor={`${id}-end`} className={FIELD_LABEL}>
            End date
            <Input
              id={`${id}-end`}
              type="date"
              required
              min={startDay || undefined}
              value={endDay}
              onChange={(event) => setEndDay(event.target.value)}
              aria-invalid={endsBeforeStart || undefined}
              aria-describedby={endsBeforeStart ? `${id}-end-error` : undefined}
              data-testid="add-campaign-end"
              className={FIELD_BOX}
            />
          </label>
        </div>
        {endsBeforeStart ? (
          <p id={`${id}-end-error`} className="-mt-3 text-sm text-destructive">
            End date must be on or after the start date.
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            data-testid="add-campaign-error"
            className="text-sm leading-normal text-destructive"
          >
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <DialogClose asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-sm border-primary bg-white text-sm text-primary hover:bg-primary/10 hover:text-primary"
            >
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="submit"
            size="sm"
            disabled={!ready}
            data-testid="add-campaign-submit"
            className="rounded-sm bg-primary text-sm text-primary-foreground hover:bg-primary/90"
          >
            {pending ? <CircleNotchIcon className="animate-spin" /> : null}
            Add campaign
          </Button>
        </DialogFooter>
      </fieldset>
    </form>
  );
}
