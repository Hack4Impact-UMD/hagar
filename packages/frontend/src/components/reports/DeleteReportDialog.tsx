import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmDialog } from "@frontend/components/confirm-dialog.tsx";
import { errorCode, trpc } from "@frontend/lib/trpc.ts";

/** Asks before a report and its PDF are deleted, then deletes them. */
export function DeleteReportDialog({
  reportId,
  path,
  description,
  open,
  onOpenChange,
}: {
  reportId: string;
  /** The PDF's storage path, whose cached download link goes with the report. */
  path: string;
  /** Names the report, e.g. by its view and date, in the question. */
  description: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const remove = useMutation(trpc.reports.delete.mutationOptions());

  async function confirm() {
    setProblem(null);
    try {
      await remove.mutateAsync({ reportId });
    } catch (error) {
      // Someone else got there first, which leaves the same result.
      if (errorCode(error) !== "NOT_FOUND") {
        setProblem(
          errorCode(error) === "FORBIDDEN"
            ? "Only the person who took this report, the view's author or a Global Admin can delete it."
            : "Couldn't delete the report. Try again.",
        );
        return;
      }
    }
    queryClient.removeQueries({ queryKey: ["reportPdfUrl", path] });
    await queryClient.invalidateQueries({
      queryKey: trpc.reports.list.queryKey(),
    });
    onOpenChange(false);
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setProblem(null);
        onOpenChange(next);
      }}
      title="Delete report?"
      description={`This permanently deletes ${description}, along with its PDF, for everyone who can see it. This can't be undone.`}
      confirmLabel="Delete report"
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
