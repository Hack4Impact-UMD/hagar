import {
  REPORT_DATA_KEY,
  REPORT_READY_ATTRIBUTE,
  reportPrintData,
} from "@repo/common";
import type { ChartData, ChartDefinition, ReportPrintData } from "@repo/common";
import { type } from "arktype";
import { useEffect, useMemo } from "react";
import { ChartView } from "@frontend/components/charts/ChartCard.tsx";
import { chartSubtitle } from "@frontend/lib/chartFormat.ts";

// A US Letter page is 11in tall and the margins below take 0.5in off each
// edge, which leaves 7.5in by 10in. Three rows of charts at the height below,
// plus the header, fit on one page.
const PAGE_CSS = `
  @page { size: Letter; margin: 0.5in; }
  html, body { background: white; }
`;

const CHARTS_PER_ROW = 2;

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
 * and saves as a PDF. It draws the same chart components as the app, two to a
 * row.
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
      // The logo would otherwise be missing from the PDF if it loads late. A
      // failed load still prints, just without it.
      await Promise.all(
        [...document.images].map((image) => image.decode().catch(() => {})),
      );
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

  const takenAt = new Date(data.takenAt);
  const rows: ReportPrintData["charts"][] = [];
  for (let i = 0; i < data.charts.length; i += CHARTS_PER_ROW) {
    rows.push(data.charts.slice(i, i + CHARTS_PER_ROW));
  }

  return (
    <main className="mx-auto w-[7.5in] text-foreground">
      <style>{PAGE_CSS}</style>
      <header className="mb-[0.25in] flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-break-word">
            {data.viewName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {takenAt.toLocaleDateString(undefined, { dateStyle: "long" })}
          </p>
        </div>
        <img src="/logo-full.svg" alt="Hagar" className="h-14 shrink-0" />
      </header>
      {data.charts.length === 0 && (
        <p className="text-muted-foreground">This view has no charts.</p>
      )}
      {rows.map((row, rowIndex) => (
        // Whole rows move to the next page together, so a chart is never cut
        // across two pages and the pairs stay side by side.
        <div
          // oxlint-disable-next-line react/no-array-index-key -- rows have no id; the list is fixed for the page's life.
          key={rowIndex}
          className="mb-[0.15in] grid break-inside-avoid grid-cols-2 gap-[0.15in]"
        >
          {row.map(({ chart, data: chartData }, index) => (
            <PrintedChart
              // oxlint-disable-next-line react/no-array-index-key -- charts have no id and names can repeat; the list is fixed for the page's life.
              key={index}
              chart={chart}
              data={chartData}
              takenAt={takenAt}
            />
          ))}
        </div>
      ))}
    </main>
  );
}

function PrintedChart({
  chart,
  data,
  takenAt,
}: {
  chart: ChartDefinition;
  data: ChartData | null;
  takenAt: Date;
}) {
  const sub = chartSubtitle(chart);
  return (
    <section className="flex h-[2.8in] flex-col gap-3 rounded-lg border p-4">
      <header className="shrink-0">
        {/* Wraps rather than truncating, since a PDF can't show the rest on
            hover. */}
        <h2 className="text-sm font-medium wrap-break-word">{chart.name}</h2>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">
        {data === null ? (
          <p className="my-auto text-center text-muted-foreground">
            No data available
          </p>
        ) : (
          <ChartView chart={chart} data={data} now={takenAt} animate={false} />
        )}
      </div>
    </section>
  );
}
