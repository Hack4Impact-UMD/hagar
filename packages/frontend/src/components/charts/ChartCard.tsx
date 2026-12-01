import type { ChartData, ChartDefinition } from "@repo/common";
import { chartWidth, resolvePointInTime } from "@repo/common";
import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import type { ChartConfig } from "@frontend/components/ui/chart.tsx";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@frontend/components/ui/card.tsx";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@frontend/components/ui/chart.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { EMAIL_CAMPAIGN_METRIC_LABELS } from "@frontend/lib/emailMetrics.ts";
import {
  chartCeiling,
  formatChartDate,
  formatCount,
} from "@frontend/lib/chartFormat.ts";
import { trpc } from "@frontend/lib/trpc.ts";

// Written out in full because Tailwind only generates classes it can find in
// the source, and cannot see ones built from strings.
const COLUMN_SPAN = {
  1: "md:col-span-1",
  2: "md:col-span-2",
  3: "md:col-span-3",
} as const;

const SERIES_CONFIG = {
  value: { label: "Value", color: "var(--chart-1)" },
} satisfies ChartConfig;

function subtitle(chart: ChartDefinition): string | null {
  switch (chart.chartId) {
    case "EMAIL_CAMPAIGN_METRIC":
    case "EMAIL_CAMPAIGN_METRIC_OVER_TIME":
      return EMAIL_CAMPAIGN_METRIC_LABELS[chart.params.metric];
    default:
      return null;
  }
}

function asOf(chart: ChartDefinition): string | null {
  switch (chart.chartId) {
    case "EMAIL_LIST_SIZE":
    case "EMAIL_CAMPAIGN_METRIC":
      return formatChartDate(
        resolvePointInTime(chart.params.pointInTime, new Date()),
      );
    default:
      return null;
  }
}

function NoData() {
  return (
    <p className="py-8 text-center text-muted-foreground">
      No data for this date
    </p>
  );
}

function SeriesChart({
  points,
}: {
  points: Extract<ChartData, { type: "SERIES" }>["points"];
}) {
  // Plotted on a time axis, not by index, so the gaps between points match the
  // time between snapshots.
  const data = points.map((p) => ({ at: Date.parse(p.at), value: p.value }));
  return (
    <ChartContainer
      config={SERIES_CONFIG}
      className="aspect-auto min-h-0 w-full flex-1"
    >
      <AreaChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="at"
          type="number"
          scale="time"
          domain={["dataMin", "dataMax"]}
          tickFormatter={formatChartDate}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={32}
        />
        <YAxis
          width={48}
          domain={[0, chartCeiling]}
          tickLine={false}
          axisLine={false}
          tickFormatter={formatCount}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) =>
                typeof payload[0]?.payload?.at === "number"
                  ? formatChartDate(payload[0].payload.at)
                  : ""
              }
            />
          }
        />
        {/* Monotone, unlike other smooth curves, never bulges above or below the
            snapshots on either side, so the line stays between real values. */}
        <Area
          dataKey="value"
          type="monotone"
          stroke="var(--color-value)"
          fill="var(--color-value)"
          fillOpacity={0.3}
        />
      </AreaChart>
    </ChartContainer>
  );
}

function Body({ chart, data }: { chart: ChartDefinition; data: ChartData }) {
  if (data.type === "VALUE") {
    if (data.value === null) return <NoData />;
    const date = asOf(chart);
    return (
      <div className="my-auto text-center">
        <p className="text-6xl font-semibold tabular-nums">
          {formatCount(data.value)}
        </p>
        {date && (
          <p className="mt-2 text-base text-muted-foreground">As of {date}</p>
        )}
      </div>
    );
  }
  if (data.points.length === 0) return <NoData />;
  return <SeriesChart points={data.points} />;
}

/** A chart's plot or number, with its own loading and error states. */
export function ChartBody({ chart }: { chart: ChartDefinition }) {
  const query = useQuery(trpc.charts.data.queryOptions({ chart }));
  if (query.isPending) {
    return (
      <Skeleton data-testid="chart-loading" className="min-h-0 w-full flex-1" />
    );
  }
  if (query.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-2 text-destructive"
      >
        <p>Could not load this chart.</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return <Body chart={chart} data={query.data} />;
}

/** One chart from a view. It loads its own numbers. */
export function ChartCard({ chart }: { chart: ChartDefinition }) {
  const sub = subtitle(chart);

  return (
    <Card
      data-testid="chart-card"
      className={cn(COLUMN_SPAN[chartWidth(chart)], "h-67.5 gap-0 py-0")}
    >
      <CardHeader className="min-w-0 shrink-0 px-4.25 py-3.75">
        <CardTitle className="truncate" title={chart.name}>
          {chart.name}
        </CardTitle>
        {/* An empty line keeps list cards the same header height as campaign
            cards, which always have a metric label. */}
        <CardDescription aria-hidden={sub ? undefined : true}>
          {sub ?? "\u00a0"}
        </CardDescription>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 px-4.25 py-3.75">
        <ChartBody chart={chart} />
      </CardContent>
    </Card>
  );
}
