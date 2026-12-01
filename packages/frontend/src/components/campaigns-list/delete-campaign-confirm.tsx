import type { Campaign } from "@repo/common";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmDialog } from "@frontend/components/confirm-dialog.tsx";
import { refreshCampaigns } from "@frontend/components/campaigns-list/refresh-campaigns.ts";
import { trpc } from "@frontend/lib/trpc.ts";

function describeDeleteError(error: { data?: { code?: string } | null }) {
  return error.data?.code === "FORBIDDEN"
    ? "You don't have permission to delete campaigns."
    : "Couldn't delete the campaign. Please try again.";
}

// Opened from a menu item or a plain button rather than a Trigger, so Radix
// has nowhere to send focus on close. Callers pass `onCloseAutoFocus` to say
// where it goes.
export function DeleteCampaignConfirm({
  campaign,
  open,
  onOpenChange,
  onCloseAutoFocus,
  onDeleted,
}: {
  campaign: Campaign;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onDeleted?: () => void;
}) {
  const { campaignId, name } = campaign;
  const [error, setError] = useState<string | null>(null);
  // The refresh lives here rather than in mutate()'s callbacks, which are
  // skipped if the row unmounts before the delete finishes. Returning it keeps
  // the dialog pending until the refreshed list no longer has the row.
  const remove = useMutation(
    trpc.campaigns.delete.mutationOptions({
      onSuccess: () => refreshCampaigns(),
      onError: (failure) => {
        if (failure.data?.code === "NOT_FOUND") void refreshCampaigns();
      },
    }),
  );
  const finish = () => {
    onOpenChange(false);
    onDeleted?.();
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
      onCloseAutoFocus={onCloseAutoFocus}
      title="Delete campaign?"
      description={
        <>
          This removes <span className="font-semibold">{name}</span>. Its linked
          emails are not deleted. This can&apos;t be undone.
        </>
      }
      confirmLabel="Delete campaign"
      destructive
      pending={remove.isPending}
      onConfirm={() => {
        setError(null);
        remove.mutate(
          { campaignId },
          {
            onSuccess: finish,
            onError: (failure) => {
              // Someone else already deleted it, so the outcome is the same:
              // close and let the refreshed list drop the row.
              if (failure.data?.code === "NOT_FOUND") {
                finish();
                return;
              }
              setError(describeDeleteError(failure));
            },
          },
        );
      }}
    >
      {error ? (
        <p
          role="alert"
          data-testid="delete-campaign-error"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
