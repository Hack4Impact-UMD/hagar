import type { ChartDefinition, UtcDateString } from "@repo/common";
import { EMAIL_CAMPAIGN_METRIC_LABELS } from "@frontend/lib/emailMetrics.ts";

/** The metric under a chart's title, for charts that show one. */
export function chartSubtitle(chart: ChartDefinition): string | null {
  switch (chart.chartId) {
    case "EMAIL_CAMPAIGN_METRIC":
    case "EMAIL_CAMPAIGN_METRIC_OVER_TIME":
      return EMAIL_CAMPAIGN_METRIC_LABELS[chart.params.metric];
    default:
      return null;
  }
}

const countFormat = new Intl.NumberFormat();

export function formatCount(value: number): string {
  return countFormat.format(value);
}

// UTC, not local time, because snapshots are stored as UTC instants and a
// local zone would show a snapshot taken just after midnight UTC on the
// previous day.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * The top of a chart's y axis: a little above the highest value, so a line
 * that levels off at its peak doesn't run along the top edge, then rounded up
 * to a 1, 2, 2.5 or 5 step so the axis labels stay round numbers.
 */
export function chartCeiling(dataMax: number): number {
  const target = dataMax * 1.1;
  if (target <= 0) return 1;
  // four steps, matching the axis's default of five ticks
  const rough = target / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  // at least 1, since the values are counts and can't be fractional
  const step = Math.max(
    1,
    [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ??
      10 * magnitude,
  );
  return Math.ceil(target / step) * step;
}

export function formatChartDate(at: UtcDateString | number): string {
  return dateFormat.format(new Date(at));
}
