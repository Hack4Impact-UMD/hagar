import { PlusCircleIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { EditCampaignDialog } from "@frontend/components/campaigns-list/edit-campaign-dialog.tsx";
import { Button } from "@frontend/components/ui/button.tsx";

/** Opens the campaign dialog empty, to add a campaign. */
export function AddCampaignButton() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        data-testid="add-campaign-button"
        onClick={() => setOpen(true)}
        className="h-9.5 cursor-pointer gap-2 rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        <PlusCircleIcon className="size-5" />
        Add Campaign
      </Button>
      <EditCampaignDialog
        campaign={null}
        open={open}
        onOpenChange={setOpen}
        // Opened from a plain button rather than a Trigger, so Radix has
        // nowhere to send focus back to on close.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          buttonRef.current?.focus();
        }}
      />
    </>
  );
}
