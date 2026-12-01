import type { Campaign, UpdateCampaignInput } from "@repo/common";
import {
  MAX_CAMPAIGN_NAME_LENGTH,
  MAX_CAMPAIGN_NOTES_LENGTH,
} from "@repo/common";
import {
  CircleNotchIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import { useMutation } from "@tanstack/react-query";
import { Tabs as TabsPrimitive } from "radix-ui";
import { useId, useState, useRef } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@frontend/components/ui/dialog.tsx";
import { Input } from "@frontend/components/ui/input.tsx";
import {
  CampaignColorSelect,
  FIELD_BOX,
  FIELD_LABEL,
  UTM_CODE_MAX_LENGTH,
} from "@frontend/components/campaigns-list/campaign-form-fields.tsx";
import { refreshCampaigns } from "@frontend/components/campaigns-list/refresh-campaigns.ts";
import type { CampaignDetailsForm } from "@frontend/lib/campaign-edit.ts";
import {
  addUtmCode,
  detailsUpdate,
  editedDetailsForm,
  hasDetailChanges,
} from "@frontend/lib/campaign-edit.ts";
import { LinkedContentTab } from "@frontend/components/campaigns-list/edit-campaign-linked-content.tsx";
import { DeleteCampaignConfirm } from "@frontend/components/campaigns-list/delete-campaign-confirm.tsx";
import type { LinkedItemChanges } from "@frontend/lib/campaign-linked-content.ts";
import {
  applyLinkedItemChanges,
  combineLinkedItemChanges,
  hasLinkedItemChanges,
  linkedItemChanges,
} from "@frontend/lib/campaign-linked-content.ts";
import { errorCode, queryClient, trpc, client } from "@frontend/lib/trpc.ts";

type EditCampaignTab = "details" | "linked";

// The active bar hangs below the tab list's divider, as in the design, so it's
// drawn with `after:` instead of the tab's own bottom border.
const TAB_TRIGGER =
  "relative cursor-pointer pb-1 text-[0.9375rem] text-[#6B6B6B] outline-none after:absolute after:inset-x-0 after:top-[calc(100%+5px)] after:h-[2px] after:rounded-full data-[state=active]:font-semibold data-[state=active]:text-[#1C1917] data-[state=active]:after:bg-primary focus-visible:ring-2 focus-visible:ring-ring/50";

function describeSaveError(error: unknown) {
  switch (errorCode(error)) {
    case "FORBIDDEN":
      return "You don't have permission to edit campaigns.";
    case "NOT_FOUND":
      return "This campaign or one of its linked emails no longer exists.";
    case "BAD_REQUEST":
      return "Check the title, dates and UTM codes, then try again.";
    default:
      return "Couldn't save the campaign. Please try again.";
  }
}

function refreshAfterSave(campaignId: string) {
  return Promise.all([
    refreshCampaigns(),
    // The campaign page reads one campaign rather than the list.
    queryClient.invalidateQueries({
      queryKey: trpc.campaigns.get.queryKey({ campaignId }),
    }),
  ]);
}

type CampaignEdits = {
  // Null when only links changed, so the details aren't rewritten.
  details: UpdateCampaignInput | null;
  links: LinkedItemChanges;
};

// Details save in one call. Links each have their own procedure, so a failure
// partway leaves the earlier changes saved. The refresh after any outcome shows
// what stuck, and the dialog then offers only what's left.
async function saveCampaignEdits(campaignId: string, edits: CampaignEdits) {
  if (edits.details) await client.campaigns.update.mutate(edits.details);
  // One at a time: each is its own transaction on the same document, so
  // running them together would just make them retry against each other.
  for (const item of edits.links.add) {
    await client.campaigns.addLinkedItem.mutate({ campaignId, item });
  }
  for (const item of edits.links.remove) {
    await client.campaigns.removeLinkedItem.mutate({ campaignId, item });
  }
}

// Opened from a menu item (list page) or a button (campaign page), so the
// caller owns `open` rather than this rendering its own trigger.
export function EditCampaignDialog({
  campaign,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  campaign: Campaign;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const save = useMutation({
    mutationFn: (edits: CampaignEdits) =>
      saveCampaignEdits(campaign.campaignId, edits),
    // Waiting on the refresh keeps Save pending until the list shows the
    // new values.
    onSuccess: async () => {
      await refreshAfterSave(campaign.campaignId);
      onOpenChange(false);
    },
    // Some changes may have saved before the failure, and a NOT_FOUND may
    // mean the campaign was deleted, so the list behind needs refreshing.
    onError: () => void refreshAfterSave(campaign.campaignId),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Escape and the overlay would otherwise close it mid-save.
        if (save.isPending) return;
        if (!next) save.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent
        data-testid="edit-campaign-dialog"
        onCloseAutoFocus={onCloseAutoFocus}
        // Fixed height so switching tabs doesn't make the dialog jump.
        className="flex h-[min(720px,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-[640px]"
      >
        {/* Content unmounts on close, so each open starts from the saved campaign. */}
        <EditCampaignBody
          campaign={campaign}
          pending={save.isPending}
          error={save.error ? describeSaveError(save.error) : null}
          onSave={(edits) => save.mutate(edits)}
          onDeleted={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditCampaignBody({
  campaign,
  pending,
  error,
  onSave,
  onDeleted,
}: {
  campaign: Campaign;
  pending: boolean;
  error: string | null;
  onSave: (edits: CampaignEdits) => void;
  onDeleted: () => void;
}) {
  const [tab, setTab] = useState<EditCampaignTab>("details");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
  // Only the user's own edits are kept. The campaign list can refetch while
  // the dialog is open, and everything shown is worked out from the live
  // campaign, so another editor's saved changes aren't written back over.
  const [detailEdits, setDetailEdits] = useState<Partial<CampaignDetailsForm>>(
    {},
  );
  const [linkEdits, setLinkEdits] = useState<LinkedItemChanges>({
    add: [],
    remove: [],
  });
  const form = editedDetailsForm(campaign, detailEdits);
  const linked = applyLinkedItemChanges(campaign.linkedItems, linkEdits);
  // Compared with the live campaign, so after a partial save only what didn't
  // stick counts as a change.
  const update = detailsUpdate(campaign.campaignId, form);
  const detailsChanged = update !== null && hasDetailChanges(campaign, update);
  const links = linkedItemChanges(campaign.linkedItems, linked);
  const canSave =
    update !== null && (detailsChanged || hasLinkedItemChanges(links));

  return (
    <>
      <TabsPrimitive.Root
        asChild
        value={tab}
        onValueChange={(next) => setTab(next as EditCampaignTab)}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave && !pending) {
              onSave({ details: detailsChanged ? update : null, links });
            }
          }}
        >
          <DialogHeader className="gap-6 px-8 pt-8">
            <DialogTitle className="text-2xl leading-normal font-medium text-black">
              Edit Campaign
            </DialogTitle>
            <TabsPrimitive.List className="-mx-8 flex gap-7 border-b border-[#E5E5E5] px-8">
              <TabsPrimitive.Trigger value="details" className={TAB_TRIGGER}>
                Details
              </TabsPrimitive.Trigger>
              <TabsPrimitive.Trigger
                value="linked"
                data-testid="edit-campaign-linked-tab"
                className={`${TAB_TRIGGER} inline-flex items-center gap-2`}
              >
                Linked content
                <span className="rounded-full bg-[#F9F6F1] px-2 text-xs leading-5 text-[#6B6B6B] in-data-[state=active]:bg-primary in-data-[state=active]:text-primary-foreground">
                  {linked.length}
                </span>
              </TabsPrimitive.Trigger>
            </TabsPrimitive.List>
          </DialogHeader>

          <TabsPrimitive.Content
            value="details"
            className="min-h-0 flex-1 overflow-y-auto px-8 py-6 outline-none"
          >
            <fieldset disabled={pending}>
              <DetailsFields
                form={form}
                onChange={(patch) =>
                  setDetailEdits((prev) => ({ ...prev, ...patch }))
                }
              />
            </fieldset>
          </TabsPrimitive.Content>
          <TabsPrimitive.Content
            value="linked"
            className="min-h-0 flex-1 overflow-y-auto px-8 py-6 outline-none"
          >
            <fieldset disabled={pending}>
              <LinkedContentTab
                linked={linked}
                onChange={(next) =>
                  setLinkEdits((prev) =>
                    combineLinkedItemChanges(
                      prev,
                      linkedItemChanges(linked, next),
                    ),
                  )
                }
              />
            </fieldset>
          </TabsPrimitive.Content>

          {error ? (
            <p
              role="alert"
              data-testid="edit-campaign-error"
              className="px-8 pb-3 text-sm leading-normal text-destructive"
            >
              {error}
            </p>
          ) : null}

          <DialogFooter className="items-center border-t border-[#E5E5E5] px-8 py-6 sm:justify-between">
            {/* Keeps its slot on both tabs so Cancel and Save don't shift. */}
            <div>
              {tab === "details" ? (
                <Button
                  ref={deleteRef}
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => setConfirmingDelete(true)}
                  data-testid="edit-campaign-delete"
                  className="text-sm text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  Delete campaign
                </Button>
              ) : null}
            </div>
            <div className="flex gap-2">
              <DialogClose asChild>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  className="rounded-sm border-primary bg-white text-sm text-primary hover:bg-primary/10 hover:text-primary"
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                size="sm"
                disabled={!canSave || pending}
                data-testid="edit-campaign-save"
                className="min-w-36 rounded-sm bg-primary text-sm text-primary-foreground hover:bg-primary/90"
              >
                {pending ? <CircleNotchIcon className="animate-spin" /> : null}
                Save
              </Button>
            </div>
          </DialogFooter>
        </form>
      </TabsPrimitive.Root>
      <DeleteCampaignConfirm
        campaign={campaign}
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        // Back to the Delete button on cancel. After a delete the edit dialog
        // closes too and its own focus handling takes over.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          deleteRef.current?.focus();
        }}
        onDeleted={onDeleted}
      />
    </>
  );
}

function DetailsFields({
  form,
  onChange,
}: {
  form: CampaignDetailsForm;
  onChange: (patch: Partial<CampaignDetailsForm>) => void;
}) {
  const id = useId();
  const endsBeforeStart =
    form.startDay !== "" && form.endDay !== "" && form.endDay < form.startDay;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-[1fr_11rem] gap-3">
        <label htmlFor={`${id}-name`} className={FIELD_LABEL}>
          Title
          <Input
            id={`${id}-name`}
            required
            maxLength={MAX_CAMPAIGN_NAME_LENGTH}
            value={form.name}
            onChange={(event) => onChange({ name: event.target.value })}
            data-testid="edit-campaign-name"
            className={FIELD_BOX}
          />
        </label>
        <div className={FIELD_LABEL}>
          <span id={`${id}-color`}>Calendar color</span>
          <CampaignColorSelect
            value={form.color}
            onChange={(color) => onChange({ color })}
            labelledBy={`${id}-color`}
            testId="edit-campaign-color"
          />
        </div>
      </div>

      <label
        htmlFor={`${id}-notes`}
        className={cn(FIELD_LABEL, "text-[#6B6B6B]")}
      >
        Description
        <textarea
          id={`${id}-notes`}
          rows={4}
          maxLength={MAX_CAMPAIGN_NOTES_LENGTH}
          value={form.notes}
          onChange={(event) => onChange({ notes: event.target.value })}
          placeholder="Describe the goal of this campaign"
          data-testid="edit-campaign-notes"
          className="min-h-24 resize-y rounded-md border border-[#D9D4CE] px-3 py-2 text-sm text-[#60646C] outline-none placeholder:text-[#6B6B6B] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label htmlFor={`${id}-start`} className={FIELD_LABEL}>
          Start date
          <Input
            id={`${id}-start`}
            type="date"
            required
            value={form.startDay}
            onChange={(event) => onChange({ startDay: event.target.value })}
            data-testid="edit-campaign-start"
            className={FIELD_BOX}
          />
        </label>
        <label htmlFor={`${id}-end`} className={FIELD_LABEL}>
          End date
          <Input
            id={`${id}-end`}
            type="date"
            required
            min={form.startDay || undefined}
            value={form.endDay}
            onChange={(event) => onChange({ endDay: event.target.value })}
            aria-invalid={endsBeforeStart || undefined}
            aria-describedby={endsBeforeStart ? `${id}-end-error` : undefined}
            data-testid="edit-campaign-end"
            className={FIELD_BOX}
          />
        </label>
      </div>
      {endsBeforeStart ? (
        <p id={`${id}-end-error`} className="-mt-3 text-sm text-destructive">
          End date must be on or after the start date.
        </p>
      ) : null}

      <UtmCodesField
        codes={form.utmCodes}
        onChange={(utmCodes) => onChange({ utmCodes })}
      />
    </div>
  );
}

function UtmCodesField({
  codes,
  onChange,
}: {
  codes: string[];
  onChange: (codes: string[]) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Runs on Enter and when the box loses focus, so a code typed just before
  // clicking Save is still added.
  const commit = () => {
    const result = addUtmCode(codes, typed);
    setError(result.error);
    if (result.error !== null) return;
    if (result.codes.length !== codes.length) onChange(result.codes);
    setTyped("");
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-utm`} className={FIELD_LABEL}>
        UTM code
        <Input
          id={`${id}-utm`}
          maxLength={UTM_CODE_MAX_LENGTH}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            // The whole dialog is one form, so Enter here would otherwise save.
            if (event.key !== "Enter") return;
            event.preventDefault();
            commit();
          }}
          onBlur={commit}
          aria-describedby={`${id}-utm-hint`}
          aria-invalid={error !== null || undefined}
          data-testid="edit-campaign-utm"
          className={FIELD_BOX}
        />
      </label>
      <p id={`${id}-utm-hint`} className="text-[0.875rem] text-[#6B6B6B]">
        Add UTM codes to find content linked to this campaign.
      </p>

      {codes.length > 0 ? (
        <ul aria-label="UTM codes" className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <li
              key={code}
              className="inline-flex items-center gap-1 rounded-full bg-[#F1DED2] py-1 pr-2 pl-2.5 text-xs font-medium text-amber-700"
            >
              {code}
              <button
                type="button"
                aria-label={`Remove ${code}`}
                onClick={() =>
                  onChange(codes.filter((other) => other !== code))
                }
                className="flex size-4 cursor-pointer items-center justify-center rounded-full text-amber-700 hover:bg-amber-700/10 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <XIcon weight="bold" className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p
          role="alert"
          data-testid="edit-campaign-utm-error"
          className="flex items-center gap-1.5 text-xs text-destructive"
        >
          <WarningCircleIcon className="size-4" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
