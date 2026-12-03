import { SpinnerGapIcon } from "@phosphor-icons/react";
import { useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@frontend/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@frontend/components/ui/dialog.tsx";
import {
  downloadReport,
  reportFileName,
  reportPdfUrlOptions,
} from "@frontend/lib/reportDownloads.ts";

export type GeneratedReport = {
  path: string;
  takenAt: string;
  viewName: string;
};

type GenerateReportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  /** Why generating failed, if it did. */
  error: string | null;
  /** Set once the report is saved. */
  report: GeneratedReport | null;
  onRetry: () => void;
};

const buttonClass = "h-8 rounded-sm px-2.5 text-sm font-normal";
const outlineClass = `${buttonClass} border-primary text-primary`;

/**
 * Opens as soon as a report starts generating, so it shows the whole run: a
 * spinner, then either the finished report's actions or what went wrong.
 */
export function GenerateReportDialog({
  open,
  onOpenChange,
  pending,
  error,
  report,
  onRetry,
}: GenerateReportDialogProps) {
  // Closing mid-run would hide a report that is still being saved.
  const keepOpen = (event: Event) => {
    if (pending) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={keepOpen}
        onInteractOutside={keepOpen}
        className="sm:max-w-sm"
      >
        {pending ? (
          <>
            <DialogHeader>
              <DialogTitle>Generating report…</DialogTitle>
              <DialogDescription>This can take a moment.</DialogDescription>
            </DialogHeader>
            <div className="flex justify-center py-2">
              <SpinnerGapIcon
                aria-hidden
                className="size-8 animate-spin text-primary"
              />
            </div>
          </>
        ) : error ? (
          <>
            <DialogHeader>
              <DialogTitle>Couldn&apos;t generate the report</DialogTitle>
              <DialogDescription role="alert">{error}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  className={outlineClass}
                >
                  Dismiss
                </Button>
              </DialogClose>
              <Button type="button" className={buttonClass} onClick={onRetry}>
                Try again
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Report generated!</DialogTitle>
              <DialogDescription>
                You can find it later in your report history.
              </DialogDescription>
            </DialogHeader>
            {/* keyed so a new report starts with fresh link and download state */}
            {report && <Actions key={report.path} report={report} />}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Actions({ report }: { report: GeneratedReport }) {
  // fetched up front because browsers block a tab opened after an await
  const url = useQuery(reportPdfUrlOptions(report.path));
  const download = useMutation({
    mutationFn: () =>
      downloadReport(
        report.path,
        reportFileName(report.viewName, report.takenAt),
      ),
  });
  // disabled only applies after the next render, too late for a double click
  const downloading = useRef(false);

  function startDownload() {
    if (downloading.current) return;
    downloading.current = true;
    download.mutate(undefined, {
      onSettled: () => {
        downloading.current = false;
      },
    });
  }

  return (
    <>
      {url.isError && (
        <p role="alert" className="flex items-center gap-1 text-destructive">
          The report couldn&apos;t be opened.
          <Button variant="link" size="xs" onClick={() => void url.refetch()}>
            Retry
          </Button>
        </p>
      )}
      {download.isError && (
        <p role="alert" className="text-destructive">
          The download failed. Try again.
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" className={outlineClass}>
            Dismiss
          </Button>
        </DialogClose>
        {url.data ? (
          <Button variant="outline" className={outlineClass} asChild>
            <a href={url.data} target="_blank" rel="noopener noreferrer">
              View
            </a>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className={outlineClass}
            disabled
          >
            View
          </Button>
        )}
        <Button
          type="button"
          className={buttonClass}
          onClick={startDownload}
          disabled={download.isPending}
          aria-busy={download.isPending}
        >
          {download.isPending ? "Downloading…" : "Download"}
        </Button>
      </DialogFooter>
    </>
  );
}
