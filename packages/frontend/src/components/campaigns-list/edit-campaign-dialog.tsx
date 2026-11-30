import type { Campaign } from "@repo/common";
import { Tabs as TabsPrimitive } from "radix-ui";
import { useState } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@frontend/components/ui/dialog.tsx";

type EditCampaignTab = "details" | "linked";

// The active bar hangs below the tab list's divider, as in the design, so it's
// drawn with `after:` instead of the tab's own bottom border.
const TAB_TRIGGER =
  "relative cursor-pointer pb-1 text-[0.9375rem] text-[#6B6B6B] outline-none after:absolute after:inset-x-0 after:top-[calc(100%+5px)] after:h-[2px] after:rounded-full data-[state=active]:font-semibold data-[state=active]:text-[#1C1917] data-[state=active]:after:bg-primary focus-visible:ring-2 focus-visible:ring-ring/50";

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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="edit-campaign-dialog"
        onCloseAutoFocus={onCloseAutoFocus}
        // Fixed height so switching tabs doesn't make the dialog jump.
        className="flex h-[min(720px,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-[640px]"
      >
        {/* Content unmounts on close, so each open starts from the saved campaign. */}
        <EditCampaignBody campaign={campaign} />
      </DialogContent>
    </Dialog>
  );
}

function EditCampaignBody({ campaign }: { campaign: Campaign }) {
  const [tab, setTab] = useState<EditCampaignTab>("details");
  const linkedCount = campaign.linkedItems.length;

  return (
    <TabsPrimitive.Root
      value={tab}
      onValueChange={(next) => setTab(next as EditCampaignTab)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogHeader className="gap-6 px-8 pt-8">
        <DialogTitle className="text-2xl leading-normal font-medium text-black">
          Edit Campaign
        </DialogTitle>
        <TabsPrimitive.List className="flex gap-7 border-b border-[#E5E5E5] -mx-8 px-8">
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
              {linkedCount}
            </span>
          </TabsPrimitive.Trigger>
        </TabsPrimitive.List>
      </DialogHeader>

      <TabsPrimitive.Content
        value="details"
        className="min-h-0 flex-1 overflow-y-auto px-8 py-6 outline-none"
      >
        {/* Details form goes here. */}
      </TabsPrimitive.Content>
      <TabsPrimitive.Content
        value="linked"
        className="min-h-0 flex-1 overflow-y-auto px-8 py-6 outline-none"
      >
        {/* Linked content list goes here. */}
      </TabsPrimitive.Content>

      <DialogFooter className="items-center px-8 pb-8 sm:justify-between">
        {/* Design only shows delete on the Details tab. Keeps the slot so
            Cancel/Save don't shift between tabs. */}
        <div>
          {tab === "details" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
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
              className="rounded-sm border-primary bg-white text-sm text-primary hover:bg-primary/10 hover:text-primary"
            >
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            size="sm"
            disabled
            data-testid="edit-campaign-save"
            className="min-w-36 rounded-sm bg-primary text-sm text-primary-foreground hover:bg-primary/90"
          >
            Save
          </Button>
        </div>
      </DialogFooter>
    </TabsPrimitive.Root>
  );
}