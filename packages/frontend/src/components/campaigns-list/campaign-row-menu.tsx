import { DotsThreeVerticalIcon, NotePencilIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@frontend/components/ui/dropdown-menu.tsx";
import type { Campaign } from "@repo/common";
import { EditCampaignDialog } from "@frontend/components/campaigns-list/edit-campaign-dialog.tsx";
import { DeleteCampaignConfirm } from "@frontend/components/campaigns-list/delete-campaign-confirm.tsx";

// A row's ⋮ button, its menu, the edit dialog, and the confirmation before
// deleting. Only render it for people who can edit.
export function CampaignRowMenu({ campaign }: { campaign: Campaign }) {
  const { campaignId, name } = campaign;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const actionsRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      {/* Not modal, so closing the menu doesn't fight the dialog it opens
          over focus and page scroll locking. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            ref={actionsRef}
            type="button"
            aria-label={`Actions for ${name}`}
            data-testid={`campaign-actions-${campaignId}`}
            className="relative z-10 ml-auto flex size-8 cursor-pointer items-center justify-center rounded-md text-[#1F1F1F] outline-none hover:bg-[#F1EDE8] focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <DotsThreeVerticalIcon weight="bold" className="size-5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-36 rounded-md border-[#D9D4CE] bg-white p-1"
        >
          <DropdownMenuItem
            data-testid={`campaign-edit-${campaignId}`}
            onSelect={() => setEditing(true)}
            className="cursor-pointer text-sm text-[#1F1F1F] focus:bg-[#F1DED2]"
          >
            Edit
            <NotePencilIcon
              aria-hidden="true"
              className="ml-auto size-4 text-[#1C1917]"
            />
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid={`campaign-delete-${campaignId}`}
            onSelect={() => setConfirming(true)}
            className="cursor-pointer text-sm text-[#1F1F1F] focus:bg-[#F1DED2]"
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <EditCampaignDialog
        campaign={campaign}
        open={editing}
        onOpenChange={setEditing}
        // Opened from a menu item, so Radix has nowhere to send focus back
        // to on close. Same fix as the delete confirmation below.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          actionsRef.current?.focus();
        }}
      />
      <DeleteCampaignConfirm
        campaign={campaign}
        open={confirming}
        onOpenChange={setConfirming}
        // After a delete the row is gone and the ref is null, so focus goes
        // nowhere in particular.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          actionsRef.current?.focus();
        }}
      />
    </>
  );
}
