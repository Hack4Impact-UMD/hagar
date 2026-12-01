import {
  chartWidth,
  REPORT_DATA_KEY,
  REPORT_READY_ATTRIBUTE,
  reportPrintData,
} from "@repo/common";
import type { ChartData, ReportPrintData } from "@repo/common";
import { type } from "arktype";
import { useEffect, useMemo } from "react";
import { ReportTestChart } from "@frontend/components/reports/ReportTestChart.tsx";

// A US Letter page is 8.5in wide and the margins below take 0.5in off each
// side, which leaves 7.5in for the three chart columns.
const PAGE_CSS = `
  @page { size: Letter; margin: 0.5in; }
  html, body { background: white; }
`;

/**
 * Reads what the backend set on the page before it loaded. It is checked
 * because the page is public: anything else on the page is not the report.
 */
function readPrintData(): ReportPrintData | null {
  const result = reportPrintData(Reflect.get(globalThis, REPORT_DATA_KEY));
  return result instanceof type.errors ? null : result;
}

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Whether every shadcn chart has drawn at its final size. A chart first draws
 * at a placeholder size, then again once its container is measured, so an SVG
 * existing is not enough: its width has to match its container's.
 */
function chartsDrawn(): boolean {
  return [...document.querySelectorAll<HTMLElement>("[data-slot=chart]")].every(
    (container) => {
      const surface = container.querySelector(".recharts-surface");
      return (
        surface !== null &&
        container.clientWidth > 0 &&
        Math.abs(
          surface.getBoundingClientRect().width - container.clientWidth,
        ) < 1
      );
    },
  );
}

/**
 * The report as it is printed, which the backend opens in a headless browser
 * and saves as a PDF. It draws the same chart components as the app, in a
 * fixed layout.
 *
 * The page tells the backend it is done by setting `REPORT_READY_ATTRIBUTE` on
 * `<html>`. Charts must not animate in, or the PDF would catch them half drawn.
 */
export function ReportPrintPage() {
  // Read once: the ready attribute below must not reset on a re-render.
  const data = useMemo(() => readPrintData(), []);

  useEffect(() => {
    if (!data) return;
    let cancelled = false;

    async function signalWhenDrawn() {
      // Text is measured with the loaded fonts, so printing earlier would wrap
      // lines differently from the finished page.
      await document.fonts.ready;
      while (!cancelled && !chartsDrawn()) {
        await nextFrame();
      }
      if (!cancelled) {
        document.documentElement.setAttribute(REPORT_READY_ATTRIBUTE, "");
      }
    }
    void signalWhenDrawn();

    return () => {
      cancelled = true;
      document.documentElement.removeAttribute(REPORT_READY_ATTRIBUTE);
    };
  }, [data]);

  if (!data) {
    return (
      <p className="p-8">This page prints reports and has nothing to show.</p>
    );
  }

  return (
    <main className="mx-auto w-[7.5in] text-foreground">
      <style>{PAGE_CSS}</style>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{data.viewName}</h1>
        <p className="text-sm text-muted-foreground">
          {new Date(data.takenAt).toLocaleDateString(undefined, {
            dateStyle: "long",
          })}
        </p>
      </header>
      <div className="grid grid-cols-3 gap-4">
        <ReportTestChart />
        {data.charts.map(({ chart, data: chartData }, index) => (
          // `break-inside-avoid` keeps a chart from being cut across two pages.
          <section
            // oxlint-disable-next-line react/no-array-index-key -- charts have no id and names can repeat; the list is fixed for the page's life.
            key={index}
            className="aspect-square break-inside-avoid rounded-lg border p-4"
            style={{ gridColumn: `span ${chartWidth(chart)}` }}
          >
            <h2 className="text-sm font-medium">{chart.name}</h2>
            <ChartPlaceholder data={chartData} />
          </section>
        ))}
      </div>
    </main>
  );
}

// Stands in until each chart kind has its component.
function ChartPlaceholder({ data }: { data: ChartData | null }) {
  return (
    <p className="mt-2 text-sm text-muted-foreground">
      {data === null
        ? "No data available"
        : data.type === "VALUE"
          ? (data.value ?? "No data yet")
          : `${data.points.length} data points`}
    </p>
  );
}
