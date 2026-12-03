import { type } from "arktype";
import { canDeleteView } from "@common/views.ts";
import { utcDateString } from "@common/dates.ts";
import { chartData, chartDefinition } from "@common/charts.ts";
import { firestoreDocId } from "@common/ids.ts";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/**
 * Report PDFs live in Cloud Storage at `reports/<viewId>/<reportId>.pdf`, and
 * the report document stores that path. The backend picks the `reportId` (a
 * UUID), renders the PDF and writes it there, so the file name is also the id
 * of the report document. The view folder keeps every report of a view
 * together.
 */
export const reportPath = type(
  new RegExp(`^reports/[^/]{1,128}/${UUID}\\.pdf$`),
);

/** The id of a report, which is also its PDF's file name. */
export const reportUuid = type(new RegExp(`^${UUID}$`));

/** A view id a client may send. Its length matches the folder segment in `reportPath`. */
export const viewIdInput = firestoreDocId;

export const MAX_REPORT_BYTES = 200 * 1024 * 1024;

/**
 * The page the backend loads in a headless browser to print a report. It is
 * the same app as everyone else uses, so it reads what to draw from
 * `window[REPORT_DATA_KEY]`, which the backend sets before the page loads,
 * instead of signing in and fetching it.
 */
export const REPORT_PRINT_PATH = "/print/report";
export const REPORT_DATA_KEY = "__REPORT_DATA__";

/**
 * The attribute the page sets on `<html>` once every chart is drawn. The
 * backend waits for it before printing, because a PDF taken earlier would
 * catch charts half drawn.
 */
export const REPORT_READY_ATTRIBUTE = "data-report-ready";

/**
 * Everything the print page draws. A chart whose numbers couldn't be read has
 * `data: null`, so one missing email doesn't stop the rest of the report.
 */
export const reportPrintData = type({
  viewName: "string",
  takenAt: utcDateString,
  charts: type({
    chart: chartDefinition,
    data: chartData.or("null"),
  }).array(),
});
export type ReportPrintData = typeof reportPrintData.infer;

export function reportFolder(viewId: string): string {
  return `reports/${viewId}/`;
}

export function reportFilePath(viewId: string, reportId: string): string {
  return `${reportFolder(viewId)}${reportId}.pdf`;
}

/**
 * A snapshot of a view saved as a PDF. It is not tied to the view's current
 * state: `charts` is the view's chart list when the report was taken, so later
 * edits to the view do not change it.
 *
 * The shape stored at `reports/{reportId}`. `reportId` is the document id.
 */
export const storedReport = type({
  viewId: "string >= 1",
  charts: chartDefinition.array(),
  takenAt: utcDateString,
  notes: "string <= 10000",
  path: reportPath,
  requesterUid: "0 < string <= 128",
});

export type StoredReport = typeof storedReport.infer;

export const report = type({ reportId: "string >= 1" }).and(storedReport);
export type Report = typeof report.infer;

// Every procedure input rejects undeclared keys. ArkType passes them through
// by default, which would let a caller send fields like `charts` or `takenAt`
// along. Both come from the backend, so a report can't be forged.
export const getReportInput = type({ reportId: reportUuid }).onUndeclaredKey(
  "reject",
);
export type GetReportInput = typeof getReportInput.infer;

/** With a `viewId`, lists that view's reports. Without one, lists them all. */
export const listReportsInput = type({ "viewId?": viewIdInput })
  .onUndeclaredKey("reject")
  .or("undefined");
export type ListReportsInput = typeof listReportsInput.infer;

/** Renders and records a report of a view as it is now. */
export const createReportInput = type({
  viewId: viewIdInput,
  "notes?": "string <= 10000",
}).onUndeclaredKey("reject");
export type CreateReportInput = typeof createReportInput.infer;

export const deleteReportInput = type({ reportId: reportUuid }).onUndeclaredKey(
  "reject",
);
export type DeleteReportInput = typeof deleteReportInput.infer;

/**
 * Whoever took a report may delete it, and so may anyone who could delete its
 * view: the view's author and Global Admins. Other readers of the view can't
 * remove reports they didn't take.
 */
export function canDeleteReport(
  user: Parameters<typeof canDeleteView>[0],
  report: Pick<Report, "requesterUid">,
  view: Parameters<typeof canDeleteView>[1],
): boolean {
  return report.requesterUid === user.uid || canDeleteView(user, view);
}
