import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ReportGeneratedDialog } from "@frontend/components/reports/ReportGeneratedDialog.tsx";
import type { GeneratedReport } from "@frontend/components/reports/ReportGeneratedDialog.tsx";
import { ReportPreviewView } from "@frontend/components/reports/ReportPreviewView.tsx";
import type { ReportPreviewStatus } from "@frontend/components/reports/ReportPreviewView.tsx";
import { buildReportPdf, uploadReportPdf } from "@frontend/lib/reports.ts";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import {
  failureMessage,
  trpcCode,
  viewListStatus,
} from "@frontend/lib/reportPreviewErrors.ts";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";

/**
 * Previews what a report of one view will look like, and generates it. The view
 * comes from the URL, so a preview can be linked to and reloaded.
 */
export const Route = createFileRoute("/_app/reports/preview/$viewId")({
  head: () => pageTitle("Report preview"),
  component: ReportPreview,
});

function ReportPreview() {
  const { viewId } = Route.useParams();
  const navigate = useNavigate();
  const viewQuery = useQuery(trpc.views.get.queryOptions({ viewId }));
  const listQuery = useQuery(trpc.views.list.queryOptions());
  const createReport = useMutation(trpc.reports.create.mutationOptions());
  // The button disables on the next render, which is too late for a double click.
  const generateInFlight = useRef(false);
  // Bumped when the view changes so a report finishing late can't open the
  // dialog over a different view.
  const generation = useRef(0);
  const seenViewId = useRef(viewId);
  // Kept after the dialog closes so its content doesn't vanish mid-animation.
  const [generated, setGenerated] = useState<GeneratedReport | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const generate = useMutation({
    mutationFn: async (): Promise<GeneratedReport> => {
      const view = await queryClient.fetchQuery({
        ...trpc.views.get.queryOptions({ viewId }),
        staleTime: 0,
      });
      if (view.charts.length === 0) {
        throw new Error("This view has no charts yet.");
      }
      const reportId = crypto.randomUUID();
      const pdf = await buildReportPdf(view);
      try {
        await uploadReportPdf(view.viewId, reportId, pdf);
      } catch {
        throw new Error(
          "The report could not be uploaded. Try again in a moment.",
        );
      }
      // The backend rejects charts, the path, and the time. It records those itself.
      const report = await createReport.mutateAsync({
        viewId: view.viewId,
        reportId,
      });
      return {
        path: report.path,
        takenAt: report.takenAt,
        viewName: view.name,
      };
    },
  });

  const { reset: resetGenerate } = generate;
  useEffect(() => {
    if (seenViewId.current === viewId) return;
    seenViewId.current = viewId;
    generation.current += 1;
    generateInFlight.current = false;
    setDialogOpen(false);
    resetGenerate();
  }, [viewId, resetGenerate]);

  const status = previewStatus(viewQuery.isPending, viewQuery.error);
  const view = viewQuery.data ?? null;

  const generateReport = () => {
    if (generateInFlight.current) return;
    const current = generation.current;
    generateInFlight.current = true;
    generate.mutate(undefined, {
      onSuccess: (report) => {
        if (generation.current !== current) return;
        setGenerated(report);
        setDialogOpen(true);
      },
      onSettled: () => {
        if (generation.current === current) {
          generateInFlight.current = false;
        }
      },
    });
  };

  return (
    <>
      <ReportPreviewView
        views={listQuery.data ?? []}
        currentViewId={viewId}
        listStatus={viewListStatus(listQuery.isPending, listQuery.isError)}
        view={view}
        status={status}
        errorMessage={
          status === "error" ? failureMessage(viewQuery.error) : null
        }
        listError={
          status === "ready" &&
          listQuery.isError &&
          trpcCode(listQuery.error) !== "NOT_IMPLEMENTED"
            ? failureMessage(listQuery.error)
            : null
        }
        generatePending={generate.isPending}
        generateError={generate.isError ? failureMessage(generate.error) : null}
        onSelectView={(nextViewId) => {
          void navigate({
            to: "/reports/preview/$viewId",
            params: { viewId: nextViewId },
          });
        }}
        onRetry={() => {
          void viewQuery.refetch();
          void listQuery.refetch();
        }}
        onGenerate={generateReport}
      />
      <ReportGeneratedDialog
        report={generated}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  );
}

function previewStatus(pending: boolean, error: unknown): ReportPreviewStatus {
  if (pending) return "loading";
  if (!error) return "ready";
  if (trpcCode(error) === "NOT_FOUND") return "not-found";
  // Nothing to draw until this endpoint returns a view. Retrying cannot produce one.
  if (trpcCode(error) === "NOT_IMPLEMENTED") return "empty";
  return "error";
}
