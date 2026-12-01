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

type ReportGeneratedDialogProps = {
  report: GeneratedReport | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const buttonClass = "h-8 rounded-sm px-2.5 text-sm font-normal";
const outlineClass = `${buttonClass} border-primary text-primary`;

export function ReportGeneratedDialog({
  report,
  open,
  onOpenChange,
}: ReportGeneratedDialogProps) {
  return (
    <Dialog open={open && report !== null} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Report Generated!</DialogTitle>
          <DialogDescription>
            You can find it later in Past Reports.
          </DialogDescription>
        </DialogHeader>
        {/* keyed so a new report starts with fresh link and download state */}
        {report && <Actions key={report.path} report={report} />}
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
