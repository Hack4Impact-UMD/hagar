import { createFileRoute } from "@tanstack/react-router";
import { ReportPrintPage } from "@frontend/components/reports/ReportPrintPage.tsx";
import { pageTitle } from "@frontend/lib/pageTitle.ts";

/**
 * Outside the app layout, so the printed page has no sidebar. The backend
 * opens it to make a report's PDF; see `ReportPrintPage`.
 */
export const Route = createFileRoute("/print/report")({
  head: () => pageTitle("Report"),
  component: ReportPrintPage,
});
