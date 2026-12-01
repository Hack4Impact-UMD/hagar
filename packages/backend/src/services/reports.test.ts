import { MAX_REPORT_BYTES, reportFilePath } from "@repo/common";
import type {
  ActiveUserProfile,
  ReportPrintData,
  StoredReport,
  StoredView,
  UserRole,
} from "@repo/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chart } from "@backend/testing/charts.ts";
import { fakeFirestore } from "@backend/testing/fakeFirestore.ts";
import {
  createReport,
  deleteReport,
  getReport,
  listReports,
  reportNotFound,
  toReport,
} from "@backend/services/reports.ts";

const bucket = vi.hoisted(() => {
  const file = {
    save: vi.fn<(data: Buffer, options: object) => Promise<void>>(),
    delete: vi.fn<(options: { ignoreNotFound: boolean }) => Promise<void>>(),
  };
  return { file, fileAt: vi.fn<(path: string) => typeof file>(() => file) };
});
vi.mock("firebase-admin/storage", () => ({
  getStorage: () => ({ bucket: () => ({ file: bucket.fileAt }) }),
}));

// Printing needs a real browser, so the tests stand in a small PDF.
const printer = vi.hoisted(() => ({
  renderReportPdf: vi.fn<(data: ReportPrintData) => Promise<Buffer>>(),
}));
vi.mock("@backend/services/reportPdf.ts", () => printer);

beforeEach(() => {
  vi.clearAllMocks();
  printer.renderReportPdf.mockResolvedValue(Buffer.from("%PDF-1.7"));
  bucket.file.save.mockResolvedValue();
  bucket.file.delete.mockResolvedValue();
});

afterEach(() => {
  vi.useRealTimers();
});

const NOW = "2024-06-01T00:00:00.000Z";

/** A report id the way a client would make one. */
function id(n: number) {
  return `00000000-0000-4000-8000-00000000000${n}`;
}

function view(
  authorUid: string,
  shareOption: StoredView["shareOption"],
  chartNames: string[],
): StoredView {
  return {
    name: `${authorUid}'s ${shareOption} view`,
    authorUid,
    shareOption,
    charts: chartNames.map(chart),
    updatedAt: "2024-01-01T00:00:00.000Z",
  };
}

const VIEWS: Record<string, StoredView> = {
  ownerPrivate: view("owner", "PRIVATE", ["Open rate"]),
  ownerShared: view("owner", "ANYONE_VIEW", ["Open rate", "Clicks"]),
  otherPrivate: view("other", "PRIVATE", ["Bounces"]),
};

function report(
  n: number,
  viewId: string,
  takenAt: string,
  requesterUid = "owner",
): StoredReport {
  return {
    viewId,
    // What the view showed when the report was taken, which is not what it
    // shows now.
    charts: [chart("Snapshot chart")],
    takenAt,
    notes: `Report ${n}`,
    path: reportFilePath(viewId, id(n)),
    requesterUid,
  };
}

// Listed oldest first, so `takenAt` follows this order. The last report's view
// has since been removed.
const REPORTS: Record<string, StoredReport> = {
  [id(1)]: report(1, "ownerPrivate", "2024-01-01T00:00:00.000Z"),
  [id(2)]: report(2, "ownerShared", "2024-02-01T00:00:00.000Z"),
  [id(3)]: report(3, "otherPrivate", "2024-03-01T00:00:00.000Z"),
  [id(4)]: report(4, "ownerShared", "2024-04-01T00:00:00.000Z"),
  [id(5)]: report(5, "gone", "2024-05-01T00:00:00.000Z"),
};

function seeded() {
  return fakeFirestore({ views: VIEWS, reports: REPORTS });
}

/** The profile the middleware would hand the service. */
function actor(uid: string, role: UserRole = "Local Admin"): ActiveUserProfile {
  return {
    uid,
    email: `${uid}@example.com`,
    role,
    createdAt: "2024-01-01T00:00:00.000Z",
    stage: "ACTIVE",
    photoPath: "profile-photos/user-1/avatar",
    phoneNumber: "+15555550100",
    firstName: "Ada",
    lastName: "Lovelace",
    region: "US",
  };
}

const owner = actor("owner");
const other = actor("other");
const viewer = actor("viewer", "Viewer");
const globalAdmin = actor("global", "Global Admin");

function storedOf(reportId: string): StoredReport {
  return REPORTS[reportId] as StoredReport;
}

/** The report a procedure should return for report number `n`. */
function reportOf(n: number) {
  return { reportId: id(n), ...storedOf(id(n)) };
}

function ids(reports: { reportId: string }[]) {
  return reports.map((r) => r.reportId);
}

describe("toReport", () => {
  it("adds the id and drops stray fields", () => {
    expect(toReport(id(2), { ...storedOf(id(2)), legacy: "x" })).toEqual(
      reportOf(2),
    );
  });

  it("throws on a document that is not a report", () => {
    expect(() => toReport(id(2), { viewId: "ownerShared" })).toThrow(/charts/);
  });
});

describe("reportNotFound", () => {
  it("is a NOT_FOUND error", () => {
    expect(reportNotFound()).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("listReports", () => {
  it("lists the reports on every view the actor can see, newest first", async () => {
    const { db } = seeded();

    const reports = await listReports(db, owner);

    expect(reports).toEqual([reportOf(4), reportOf(2), reportOf(1)]);
  });

  it("leaves out reports on someone else's private view", async () => {
    const { db } = seeded();

    expect(ids(await listReports(db, owner))).not.toContain(id(3));
    expect(ids(await listReports(db, other))).toEqual([id(4), id(3), id(2)]);
  });

  it("lists reports on shared views for a Viewer", async () => {
    const { db } = seeded();

    const reports = await listReports(db, viewer);

    expect(ids(reports)).toEqual([id(4), id(2)]);
  });

  it("lists reports on every existing view for a Global Admin", async () => {
    const { db } = seeded();

    const reports = await listReports(db, globalAdmin);

    expect(ids(reports)).toEqual([id(4), id(3), id(2), id(1)]);
  });

  it("leaves out a report whose view no longer exists", async () => {
    const { db } = seeded();

    expect(ids(await listReports(db, globalAdmin))).not.toContain(id(5));
  });

  it("returns an empty list when there are no reports", async () => {
    const { db } = fakeFirestore({ views: VIEWS });

    await expect(listReports(db, owner)).resolves.toEqual([]);
  });

  it("lists only one view's reports when given its id", async () => {
    const { db } = seeded();

    const reports = await listReports(db, owner, { viewId: "ownerShared" });

    expect(reports).toEqual([reportOf(4), reportOf(2)]);
  });

  it("accepts an empty input as no filter", async () => {
    const { db } = seeded();

    const reports = await listReports(db, owner, {});

    expect(ids(reports)).toEqual([id(4), id(2), id(1)]);
  });

  it("throws NOT_FOUND for the reports of a view the actor can't see", async () => {
    const { db } = seeded();

    await expect(
      listReports(db, owner, { viewId: "otherPrivate" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("throws the same NOT_FOUND for an unknown view", async () => {
    const { db } = seeded();

    await expect(
      listReports(db, owner, { viewId: "missing" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("getReport", () => {
  it("returns a report on a view the actor can see", async () => {
    const { db } = seeded();

    await expect(getReport(db, owner, { reportId: id(2) })).resolves.toEqual(
      reportOf(2),
    );
    await expect(getReport(db, owner, { reportId: id(1) })).resolves.toEqual(
      reportOf(1),
    );
  });

  it("returns a report on a shared view to a Viewer", async () => {
    const { db } = seeded();

    await expect(getReport(db, viewer, { reportId: id(2) })).resolves.toEqual(
      reportOf(2),
    );
  });

  it("returns any report on an existing view to a Global Admin", async () => {
    const { db } = seeded();

    await expect(
      getReport(db, globalAdmin, { reportId: id(3) }),
    ).resolves.toEqual(reportOf(3));
  });

  it("throws NOT_FOUND for a report on a view the actor can't see", async () => {
    const { db } = seeded();

    await expect(
      getReport(db, owner, { reportId: id(3) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      getReport(db, viewer, { reportId: id(1) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("throws the same NOT_FOUND for an unknown report", async () => {
    const { db } = seeded();

    await expect(
      getReport(db, owner, { reportId: id(9) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("throws NOT_FOUND for a report whose view no longer exists", async () => {
    const { db } = seeded();

    await expect(
      getReport(db, globalAdmin, { reportId: id(5) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("createReport", () => {
  /** What the print page was asked to draw, and the PDF's destination. */
  function printed() {
    const [data] = printer.renderReportPdf.mock.calls[0] ?? [];
    return data;
  }

  /** How many reports exist, to show a failed attempt recorded none. */
  async function reportCount(db: ReturnType<typeof seeded>["db"]) {
    const snap = await db.collection("reports").get();
    return snap.size;
  }

  it("records a report of the view as it is now", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    const { db, doc } = seeded();

    const created = await createReport(db, owner, {
      viewId: "ownerShared",
      notes: "For the board",
    });

    const expected: StoredReport = {
      viewId: "ownerShared",
      charts: VIEWS.ownerShared?.charts ?? [],
      takenAt: NOW,
      notes: "For the board",
      path: reportFilePath("ownerShared", created.reportId),
      requesterUid: owner.uid,
    };
    expect(created).toEqual({ reportId: created.reportId, ...expected });
    expect(doc("reports", created.reportId)).toEqual(expected);
  });

  it("gives each report its own id, which is its PDF's file name", async () => {
    const { db } = seeded();

    const first = await createReport(db, owner, { viewId: "ownerShared" });
    const second = await createReport(db, owner, { viewId: "ownerShared" });

    expect(first.reportId).not.toBe(second.reportId);
    expect(first.path).toBe(`reports/ownerShared/${first.reportId}.pdf`);
  });

  it("prints the view's name, the time and each chart's numbers", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    const { db } = fakeFirestore({
      views: VIEWS,
      "email-lists": {
        "list-1": {
          platform: "Klaviyo",
          platformListID: "k-donors",
          name: "Donors",
          lastFetchedAt: NOW,
          snapshots: [{ count: 42, fetchedAt: "2024-01-01T00:00:00.000Z" }],
        },
      },
    });

    await createReport(db, owner, { viewId: "ownerShared" });

    expect(printed()).toEqual({
      viewName: VIEWS.ownerShared?.name,
      takenAt: NOW,
      charts: (VIEWS.ownerShared?.charts ?? []).map((c) => ({
        chart: c,
        data: { type: "VALUE", value: 42 },
      })),
    });
  });

  it("stores the PDF it printed at the path it records, to be opened in the browser", async () => {
    const { db } = seeded();

    const created = await createReport(db, owner, { viewId: "ownerShared" });

    expect(bucket.fileAt).toHaveBeenCalledWith(created.path);
    expect(bucket.file.save).toHaveBeenCalledWith(Buffer.from("%PDF-1.7"), {
      contentType: "application/pdf",
      resumable: false,
      metadata: {
        contentDisposition: "inline",
        metadata: { firebaseStorageDownloadTokens: expect.any(String) },
      },
    });
  });

  it("prints a chart with no numbers when its list or email is gone", async () => {
    // `seeded()` has no email lists, so every chart's source is missing.
    const { db } = seeded();

    await createReport(db, owner, { viewId: "ownerShared" });

    expect(printed()?.charts.map((c) => c.data)).toEqual([null, null]);
  });

  it("fails the report when a chart's numbers can't be read for another reason", async () => {
    const { db } = fakeFirestore({
      views: {
        backwards: {
          ...view("owner", "PRIVATE", []),
          charts: [
            {
              name: "Growth",
              chartId: "EMAIL_LIST_SIZE_OVER_TIME",
              params: {
                emailListId: "list-1",
                start: { type: "STATIC", date: "2024-03-01T00:00:00.000Z" },
                end: { type: "STATIC", date: "2024-01-01T00:00:00.000Z" },
              },
            },
          ],
        },
      },
    });

    await expect(
      createReport(db, owner, { viewId: "backwards" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect(printer.renderReportPdf).not.toHaveBeenCalled();
    expect(bucket.file.save).not.toHaveBeenCalled();
  });

  it("defaults the notes to an empty string", async () => {
    const { db } = seeded();

    const created = await createReport(db, owner, { viewId: "ownerShared" });

    expect(created.notes).toBe("");
  });

  it("leaves the view itself untouched", async () => {
    const { db, doc } = seeded();

    await createReport(db, owner, { viewId: "ownerShared" });

    expect(doc("views", "ownerShared")).toEqual(VIEWS.ownerShared);
  });

  it("lets a Viewer take a report of a view they can see", async () => {
    const { db, doc } = seeded();

    const created = await createReport(db, viewer, { viewId: "ownerShared" });

    expect(created.viewId).toBe("ownerShared");
    expect(created.requesterUid).toBe(viewer.uid);
    expect(doc("reports", created.reportId)).toBeDefined();
  });

  it("lets a Global Admin take a report of any existing view", async () => {
    const { db } = seeded();

    const created = await createReport(db, globalAdmin, {
      viewId: "otherPrivate",
    });

    expect(created.charts).toEqual(VIEWS.otherPrivate?.charts);
    expect(created.requesterUid).toBe(globalAdmin.uid);
  });

  it("throws NOT_FOUND for a view the actor can't see, printing nothing", async () => {
    const { db } = seeded();

    await expect(
      createReport(db, owner, { viewId: "otherPrivate" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(printer.renderReportPdf).not.toHaveBeenCalled();
    expect(bucket.file.save).not.toHaveBeenCalled();
  });

  it("throws the same NOT_FOUND for an unknown view", async () => {
    const { db } = seeded();

    await expect(
      createReport(db, owner, { viewId: "missing" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(printer.renderReportPdf).not.toHaveBeenCalled();
  });

  it("refuses a PDF over the size limit but accepts one at it", async () => {
    const { db } = seeded();

    printer.renderReportPdf.mockResolvedValue(
      Buffer.alloc(MAX_REPORT_BYTES + 1),
    );
    await expect(
      createReport(db, owner, { viewId: "ownerShared" }),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
    expect(bucket.file.save).not.toHaveBeenCalled();

    printer.renderReportPdf.mockResolvedValue(Buffer.alloc(MAX_REPORT_BYTES));
    await expect(
      createReport(db, owner, { viewId: "ownerShared" }),
    ).resolves.toBeDefined();
  });

  it("removes the PDF and records nothing when the view disappears while printing", async () => {
    const { db } = seeded();
    const before = await reportCount(db);
    printer.renderReportPdf.mockImplementation(async () => {
      await db.collection("views").doc("ownerShared").delete();
      return Buffer.from("%PDF-1.7");
    });

    await expect(
      createReport(db, owner, { viewId: "ownerShared" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(bucket.file.delete).toHaveBeenCalledWith({ ignoreNotFound: true });
    expect(await reportCount(db)).toBe(before);
  });

  it("removes the PDF and records nothing when the view becomes private while printing", async () => {
    const { db } = seeded();
    const before = await reportCount(db);
    printer.renderReportPdf.mockImplementation(async () => {
      await db
        .collection("views")
        .doc("ownerShared")
        .set({
          ...VIEWS.ownerShared,
          authorUid: "other",
          shareOption: "PRIVATE",
        });
      return Buffer.from("%PDF-1.7");
    });

    await expect(
      createReport(db, owner, { viewId: "ownerShared" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(bucket.file.delete).toHaveBeenCalledTimes(1);
    expect(await reportCount(db)).toBe(before);
  });

  it("still reports the original failure when removing the PDF fails too", async () => {
    const { db } = seeded();
    printer.renderReportPdf.mockImplementation(async () => {
      await db.collection("views").doc("ownerShared").delete();
      return Buffer.from("%PDF-1.7");
    });
    bucket.file.delete.mockRejectedValue(new Error("storage down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      createReport(db, owner, { viewId: "ownerShared" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("deleteReport", () => {
  /** Report 6 was taken by `other` on `owner`'s shared view. */
  function seededWithOthersReport() {
    return fakeFirestore({
      views: VIEWS,
      reports: {
        ...REPORTS,
        [id(6)]: report(6, "ownerShared", "2024-06-01T00:00:00.000Z", "other"),
      },
    });
  }

  it("lets whoever took the report delete it, along with its PDF", async () => {
    const { db, doc } = seededWithOthersReport();

    await deleteReport(db, other, { reportId: id(6) });

    expect(doc("reports", id(6))).toBeUndefined();
    expect(bucket.fileAt).toHaveBeenCalledExactlyOnceWith(
      reportFilePath("ownerShared", id(6)),
    );
    expect(bucket.file.delete).toHaveBeenCalledExactlyOnceWith({
      ignoreNotFound: true,
    });
  });

  it("lets the view's author delete a report someone else took", async () => {
    const { db, doc } = seededWithOthersReport();

    await deleteReport(db, owner, { reportId: id(6) });

    expect(doc("reports", id(6))).toBeUndefined();
  });

  it("lets a Global Admin delete any report on an existing view", async () => {
    const { db, doc } = seeded();

    await deleteReport(db, globalAdmin, { reportId: id(3) });

    expect(doc("reports", id(3))).toBeUndefined();
  });

  it("leaves the other reports alone", async () => {
    const { db, doc } = seeded();

    await deleteReport(db, owner, { reportId: id(1) });

    expect(doc("reports", id(2))).toEqual(storedOf(id(2)));
  });

  it("throws FORBIDDEN for a reader of the view who neither took the report nor owns the view", async () => {
    const { db, doc } = seeded();

    for (const actorWithoutRights of [other, viewer]) {
      await expect(
        deleteReport(db, actorWithoutRights, { reportId: id(2) }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }

    expect(doc("reports", id(2))).toEqual(storedOf(id(2)));
    expect(bucket.file.delete).not.toHaveBeenCalled();
  });

  it("throws NOT_FOUND, not FORBIDDEN, for a report on someone else's private view", async () => {
    const { db, doc } = seeded();

    await expect(
      deleteReport(db, other, { reportId: id(1) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(doc("reports", id(1))).toEqual(storedOf(id(1)));
    expect(bucket.file.delete).not.toHaveBeenCalled();
  });

  it("throws NOT_FOUND for an unknown report and for one whose view is gone", async () => {
    const { db } = seeded();

    await expect(
      deleteReport(db, globalAdmin, { reportId: id(9) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      deleteReport(db, globalAdmin, { reportId: id(5) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("still succeeds when the PDF can't be removed", async () => {
    const { db, doc } = seeded();
    bucket.file.delete.mockRejectedValueOnce(new Error("storage is down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      deleteReport(db, owner, { reportId: id(1) }),
    ).resolves.toBeUndefined();

    expect(doc("reports", id(1))).toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
