import {
  canDeleteReport,
  canSeeView,
  MAX_REPORT_BYTES,
  reportFilePath,
  storedReport,
} from "@repo/common";
import type {
  ActiveUserProfile,
  ChartDefinition,
  CreateReportInput,
  DeleteReportInput,
  GetReportInput,
  ListReportsInput,
  Report,
  ReportPrintData,
  StoredReport,
} from "@repo/common";
import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getChartData } from "@backend/services/charts.ts";
import { renderReportPdf } from "@backend/services/reportPdf.ts";
import {
  COLLECTION as VIEWS_COLLECTION,
  toView,
} from "@backend/services/views.ts";

export const COLLECTION = "reports";

// Drops any stray fields in the document so they never reach the client.
export const parseStoredReport = storedReport.onUndeclaredKey("delete");

/** Turns a `reports/{id}` document into the shape procedures return. */
export function toReport(id: string, data: unknown): Report {
  return { reportId: id, ...parseStoredReport.assert(data) };
}

/**
 * Thrown for a report that does not exist and for one whose view the caller may
 * not see. The two look the same, so nobody can tell whether a report on a
 * private view exists.
 */
export function reportNotFound(): TRPCError {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "That report does not exist.",
  });
}

/**
 * Lists the reports on views `actor` can see, most recently taken first. With a
 * `viewId` it lists only that view's reports, and throws `NOT_FOUND` if the view
 * is missing or not visible. No pagination.
 */
export async function listReports(
  db: Firestore,
  actor: ActiveUserProfile,
  input?: ListReportsInput,
): Promise<Report[]> {
  if (input?.viewId !== undefined) {
    const viewSnap = await db
      .collection(VIEWS_COLLECTION)
      .doc(input.viewId)
      .get();
    if (!viewSnap.exists) {
      throw reportNotFound();
    }

    const view = toView(viewSnap.id, viewSnap.data());
    if (!canSeeView(actor, view)) {
      throw reportNotFound();
    }

    const snap = await db
      .collection(COLLECTION)
      .where("viewId", "==", input.viewId)
      .orderBy("takenAt", "desc")
      .get();

    return snap.docs.map((doc) => toReport(doc.id, doc.data()));
  }

  const snap = await db.collection(COLLECTION).orderBy("takenAt", "desc").get();

  if (snap.empty) {
    return [];
  }

  const reports = snap.docs.map((doc) => toReport(doc.id, doc.data()));
  const distinctViewIds = [...new Set(reports.map((r) => r.viewId))];
  const viewRefs = distinctViewIds.map((id) =>
    db.collection(VIEWS_COLLECTION).doc(id),
  );

  const viewSnaps = await db.getAll(...viewRefs);
  const visibleViewIds = new Set<string>();

  for (const viewSnap of viewSnaps) {
    if (viewSnap.exists) {
      const view = toView(viewSnap.id, viewSnap.data());
      if (canSeeView(actor, view)) {
        visibleViewIds.add(view.viewId);
      }
    }
  }

  return reports.filter((r) => visibleViewIds.has(r.viewId));
}

/**
 * Returns one report, or throws `NOT_FOUND` if it is missing or its view is not
 * visible to the caller.
 */
export async function getReport(
  db: Firestore,
  actor: ActiveUserProfile,
  input: GetReportInput,
): Promise<Report> {
  const reportSnap = await db.collection(COLLECTION).doc(input.reportId).get();
  if (!reportSnap.exists) {
    throw reportNotFound();
  }

  const report = toReport(reportSnap.id, reportSnap.data());

  const viewSnap = await db
    .collection(VIEWS_COLLECTION)
    .doc(report.viewId)
    .get();
  if (!viewSnap.exists) {
    throw reportNotFound();
  }

  const view = toView(viewSnap.id, viewSnap.data());
  if (!canSeeView(actor, view)) {
    throw reportNotFound();
  }

  return report;
}

/**
 * A chart's numbers for the print page, or `null` if its email or list has
 * since been deleted, so one gone source doesn't stop the whole report. Any
 * other failure is real and still fails the report.
 */
async function printableChart(
  db: Firestore,
  actor: ActiveUserProfile,
  chart: ChartDefinition,
  now: Date,
): Promise<ReportPrintData["charts"][number]> {
  try {
    return { chart, data: await getChartData(db, actor, { chart }, now) };
  } catch (error) {
    if (error instanceof TRPCError && error.code === "NOT_FOUND") {
      return { chart, data: null };
    }
    throw error;
  }
}

/**
 * Takes a report of a view the actor can see: reads its charts' numbers,
 * prints them to a PDF, stores the PDF and records the report. The charts and
 * the time come from the backend, not the caller. Anyone who can see the view
 * may, Viewers included.
 *
 * The PDF is written before the document so a report never points at a file
 * that isn't there. If recording then fails, the PDF is removed.
 */
export async function createReport(
  db: Firestore,
  actor: ActiveUserProfile,
  input: CreateReportInput,
): Promise<Report> {
  const viewRef = db.collection(VIEWS_COLLECTION).doc(input.viewId);
  const viewSnap = await viewRef.get();
  if (!viewSnap.exists) {
    throw reportNotFound();
  }

  const view = toView(viewSnap.id, viewSnap.data());
  if (!canSeeView(actor, view)) {
    throw reportNotFound();
  }

  const reportId = randomUUID();
  const path = reportFilePath(input.viewId, reportId);
  const now = new Date();
  const takenAt = now.toISOString();

  const pdf = await renderReportPdf({
    viewName: view.name,
    takenAt,
    charts: await Promise.all(
      view.charts.map((chart) => printableChart(db, actor, chart, now)),
    ),
  });
  if (pdf.length > MAX_REPORT_BYTES) {
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: `A report can be at most ${MAX_REPORT_BYTES / (1024 * 1024)} MB.`,
    });
  }

  const file = getStorage().bucket().file(path);
  await file.save(pdf, {
    contentType: "application/pdf",
    resumable: false,
    // The client SDK sets both of these on its own uploads, but the Admin SDK
    // doesn't. Without the disposition the Storage emulator serves the file as
    // an attachment, so "View" downloads it instead of opening it in a tab.
    // Without a token the client's `getDownloadURL` fails on a deployed bucket.
    metadata: {
      contentDisposition: "inline",
      metadata: { firebaseStorageDownloadTokens: randomUUID() },
    },
  });

  // Taken from the view as it was read above, because that is what the PDF
  // shows; a later edit to the view must not make the record disagree with it.
  const stored: StoredReport = {
    viewId: input.viewId,
    charts: view.charts,
    takenAt,
    notes: input.notes ?? "",
    path,
    requesterUid: actor.uid,
  };

  try {
    await db.runTransaction(async (tx) => {
      // Rendering takes seconds, in which the view may have been deleted or
      // unshared.
      const latest = await tx.get(viewRef);
      if (!latest.exists) throw reportNotFound();
      if (!canSeeView(actor, toView(latest.id, latest.data()))) {
        throw reportNotFound();
      }
      tx.create(db.collection(COLLECTION).doc(reportId), stored);
    });
  } catch (error) {
    await file.delete({ ignoreNotFound: true }).catch((cleanupError) => {
      console.error(`Couldn't delete the report PDF at ${path}.`, cleanupError);
    });
    throw error;
  }

  return toReport(reportId, stored);
}

/**
 * Deletes a report and its PDF. Only the person who took it, the view's author
 * or a Global Admin may. Someone who can't see the view gets `NOT_FOUND`, the
 * same as for a missing report.
 *
 * The document goes first. If removing the PDF then fails, the report is still
 * gone and the file is only left unreachable, so the failure is logged instead
 * of failing a delete that already happened.
 */
export async function deleteReport(
  db: Firestore,
  actor: ActiveUserProfile,
  input: DeleteReportInput,
): Promise<void> {
  const reportRef = db.collection(COLLECTION).doc(input.reportId);

  // A transaction makes the permission check use the report as it is when deleted.
  const path = await db.runTransaction(async (tx) => {
    const reportSnap = await tx.get(reportRef);
    if (!reportSnap.exists) throw reportNotFound();
    const report = toReport(reportSnap.id, reportSnap.data());

    const viewSnap = await tx.get(
      db.collection(VIEWS_COLLECTION).doc(report.viewId),
    );
    if (!viewSnap.exists) throw reportNotFound();
    const view = toView(viewSnap.id, viewSnap.data());
    // Seeing comes first so a private view's report reads as missing, not forbidden.
    if (!canSeeView(actor, view)) throw reportNotFound();
    if (!canDeleteReport(actor, report, view)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message:
          "Only the person who took this report, the view's author or a Global Admin can delete it.",
      });
    }

    tx.delete(reportRef);
    return report.path;
  });

  try {
    await getStorage().bucket().file(path).delete({ ignoreNotFound: true });
  } catch (error) {
    console.error(`Couldn't delete the report PDF at ${path}.`, error);
  }
}
