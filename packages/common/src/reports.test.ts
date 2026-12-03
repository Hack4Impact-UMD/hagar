import { type } from "arktype";
import { describe, expect, it } from "vitest";
import {
  canDeleteReport,
  createReportInput,
  getReportInput,
  listReportsInput,
  reportFilePath,
  reportFolder,
  reportPath,
  reportUuid,
  viewIdInput,
} from "@common/reports.ts";

const uuid = "123e4567-e89b-42d3-a456-426614174000";
const path = `reports/view-1/${uuid}.pdf`;

describe("reportPath", () => {
  it("accepts a PDF named by a UUID in a view's folder", () => {
    expect(reportPath(path)).toBe(path);
  });

  it("rejects anything outside the report layout", () => {
    for (const bad of [
      "https://example.com/report.pdf",
      `reports/${uuid}.pdf`,
      `reports/view-1/nested/${uuid}.pdf`,
      `reports/view-1/${uuid}.png`,
      "reports/view-1/report-1.pdf",
      "reports/view-1/.pdf",
      `other/view-1/${uuid}.pdf`,
    ]) {
      expect(reportPath(bad)).toBeInstanceOf(type.errors);
    }
  });
});

describe("reportUuid", () => {
  it("accepts a lowercase UUID only", () => {
    expect(reportUuid(uuid)).toBe(uuid);
    for (const bad of ["", "report-1", uuid.toUpperCase(), `${uuid}.pdf`]) {
      expect(reportUuid(bad)).toBeInstanceOf(type.errors);
    }
  });
});

describe("viewIdInput", () => {
  it("accepts an id Firestore can store as a document id", () => {
    for (const ok of ["view-1", "Kx9fQ2mZpL0aB7", "a.b", ".hidden", "_x_"]) {
      expect(viewIdInput(ok)).toBe(ok);
    }
    expect(viewIdInput("v".repeat(128))).toBe("v".repeat(128));
  });

  it("rejects ids that make Firestore throw or break the report path", () => {
    for (const bad of [
      "",
      "a/b",
      "/",
      ".",
      "..",
      "__name__",
      "v".repeat(129),
    ]) {
      expect(viewIdInput(bad)).toBeInstanceOf(type.errors);
    }
  });
});

describe("reportFolder and reportFilePath", () => {
  it("put a report in its view's folder", () => {
    expect(reportFilePath("view-1", uuid)).toBe(path);
    expect(
      reportFilePath("view-1", uuid).startsWith(reportFolder("view-1")),
    ).toBe(true);
    // A view id that is a prefix of another must not match its folder.
    expect(
      reportFilePath("view-1", uuid).startsWith(reportFolder("view")),
    ).toBe(false);
  });

  it("make a path that reportPath accepts", () => {
    expect(reportPath(reportFilePath("view-1", uuid))).toBe(path);
  });
});

describe("report procedure inputs", () => {
  it("reject undeclared keys, so a caller cannot forge a report", () => {
    for (const result of [
      getReportInput({ reportId: uuid, extra: 1 }),
      listReportsInput({ viewId: "view-1", extra: 1 }),
      createReportInput({ viewId: "view-1", reportId: uuid, charts: [] }),
      createReportInput({
        viewId: "view-1",
        reportId: uuid,
        takenAt: "2024-05-01T12:30:00.000Z",
      }),
      createReportInput({ viewId: "view-1", reportId: uuid, path }),
    ]) {
      expect(result).toBeInstanceOf(type.errors);
    }
  });

  it("reject a report id that is not a UUID", () => {
    expect(
      createReportInput({ viewId: "view-1", reportId: "report-1" }),
    ).toBeInstanceOf(type.errors);
    expect(getReportInput({ reportId: "a/b" })).toBeInstanceOf(type.errors);
  });

  it("reject a view id that is not a valid document id", () => {
    expect(createReportInput({ viewId: "a/b", reportId: uuid })).toBeInstanceOf(
      type.errors,
    );
    expect(listReportsInput({ viewId: ".." })).toBeInstanceOf(type.errors);
  });
});

describe("canDeleteReport", () => {
  const view = { authorUid: "author", shareOption: "ANYONE_EDIT" } as const;
  const report = { requesterUid: "requester" };

  it("lets whoever took the report, the view's author and a Global Admin delete it", () => {
    expect(
      canDeleteReport({ uid: "requester", role: "Viewer" }, report, view),
    ).toBe(true);
    expect(
      canDeleteReport({ uid: "author", role: "Viewer" }, report, view),
    ).toBe(true);
    expect(
      canDeleteReport({ uid: "admin", role: "Global Admin" }, report, view),
    ).toBe(true);
  });

  it("keeps other readers out, even when the view is open for editing", () => {
    expect(
      canDeleteReport({ uid: "other", role: "Local Admin" }, report, view),
    ).toBe(false);
  });
});
