import type { View } from "@repo/common";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmDialog } from "@frontend/components/confirm-dialog.tsx";
import { errorCode, trpc } from "@frontend/lib/trpc.ts";

/**
 * Asks before a view is deleted, then deletes it. Deleting takes the view's
 * reports with it, so the question says so.
 */
export function DeleteViewDialog({
  view,
  open,
  onOpenChange,
  onCloseAutoFocus,
  onDeleted,
}: {
  view: Pick<View, "viewId" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes when the dialog closes without deleting. */
  onCloseAutoFocus?: (event: Event) => void;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const remove = useMutation(trpc.views.delete.mutationOptions());

  async function confirm() {
    setProblem(null);
    try {
      await remove.mutateAsync({ viewId: view.viewId });
    } catch (error) {
      // Someone else got there first, which leaves the same result.
      if (errorCode(error) !== "NOT_FOUND") {
        setProblem(
          errorCode(error) === "FORBIDDEN"
            ? "Only the author or a Global Admin can delete this view."
            : "Couldn't delete the view. Try again.",
        );
        return;
      }
    }
    // The list is refreshed before leaving, so the page doesn't try to show the
    // deleted view and picks another one instead. The reports list is stale too.
    queryClient.removeQueries({
      queryKey: trpc.views.get.queryKey({ viewId: view.viewId }),
    });
    void queryClient.invalidateQueries({
      queryKey: trpc.reports.list.queryKey(),
    });
    await queryClient.invalidateQueries({
      queryKey: trpc.views.list.queryKey(),
    });
    onOpenChange(false);
    onDeleted();
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setProblem(null);
        onOpenChange(next);
      }}
      onCloseAutoFocus={onCloseAutoFocus}
      title="Delete view?"
      description={
        <>
          This permanently deletes{" "}
          <span className="font-semibold">{view.name}</span> for everyone who
          can see it, along with all of its reports and their PDFs. This
          can&apos;t be undone.
        </>
      }
      confirmLabel="Delete view and reports"
      destructive
      pending={remove.isPending}
      onConfirm={() => void confirm()}
    >
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </ConfirmDialog>
  );
}
