import type { View } from "@repo/common";
import { FilePlusIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { GenerateReportDialog } from "@frontend/components/reports/GenerateReportDialog.tsx";
import type { GeneratedReport } from "@frontend/components/reports/GenerateReportDialog.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { failureMessage } from "@frontend/lib/reportErrors.ts";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";

/**
 * Saves a report of the view as it is now. Render it with `key={viewId}` so
 * switching views drops the previous view's pending report and dialog, rather
 * than opening them over the new view.
 */
export function GenerateReportButton({ view }: { view: View }) {
  const createReport = useMutation(trpc.reports.create.mutationOptions());
  const [dialogOpen, setDialogOpen] = useState(false);

  const generate = useMutation({
    mutationFn: async (): Promise<GeneratedReport> => {
      // Checked against the server's latest copy, not the cached one, so a
      // view emptied elsewhere doesn't produce a blank report.
      const fresh = await queryClient.fetchQuery({
        ...trpc.views.get.queryOptions({ viewId: view.viewId }),
        staleTime: 0,
      });
      if (fresh.charts.length === 0) {
        throw new Error("This view has no charts yet.");
      }
      // The backend prints the PDF, stores it and records the report.
      const report = await createReport.mutateAsync({ viewId: fresh.viewId });
      return {
        path: report.path,
        takenAt: report.takenAt,
        viewName: fresh.name,
      };
    },
  });

  function start() {
    // The dialog covers the page while a report is generating, so this guard
    // only matters for a click that lands before it renders.
    if (generate.isPending) return;
    setDialogOpen(true);
    generate.mutate();
  }

  return (
    <>
      <Button
        variant="outlinePrimary"
        size="toolbar"
        disabled={view.charts.length === 0}
        onClick={start}
        // The same width as the editor's share menu, which takes its place.
        className="w-40"
      >
        <FilePlusIcon />
        Generate report
      </Button>
      {/* The dialog reads the mutation's result, so it keeps its content while closing. */}
      <GenerateReportDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        pending={generate.isPending}
        error={generate.isError ? failureMessage(generate.error) : null}
        report={generate.data ?? null}
        onRetry={start}
      />
    </>
  );
}
