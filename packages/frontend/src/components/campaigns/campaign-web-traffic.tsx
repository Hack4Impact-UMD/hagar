import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import type { ChartConfig } from "@frontend/components/ui/chart.tsx";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@frontend/components/ui/chart.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import { lastDays } from "@frontend/lib/campaignDetails.ts";

/**
 * One day of web traffic driven by a campaign. `date` is a `YYYY-MM-DD`
 * calendar day. Every conversion comes from a visitor, so `conversions` never
 * exceeds `visitors`.
 */
export type WebTrafficDay = {
  date: string;
  visitors: number;
  conversions: number;
};

// Visitors come first so the smaller conversions area is drawn over them.
const SERIES = ["visitors", "conversions"] as const;

const chartConfig = {
  visitors: { label: "Visitors", color: "var(--chart-visitors)" },
  conversions: {
    label: "Conversion events",
    color: "var(--chart-conversions)",
  },
} satisfies Record<(typeof SERIES)[number], ChartConfig[string]>;

const RANGES = {
  "90d": { days: 90, label: "Last 3 months" },
  "30d": { days: 30, label: "Last 30 days" },
  "7d": { days: 7, label: "Last 7 days" },
} as const;
type Range = keyof typeof RANGES;

function isRange(value: string): value is Range {
  return value in RANGES;
}

// Dates are calendar days with no time zone, so they're shown in UTC to keep
// a viewer west of UTC from seeing each one as the day before.
function formatDay(value: unknown): string {
  return new Date(`${String(value)}T00:00:00.000Z`).toLocaleDateString(
    "en-US",
    { month: "short", day: "numeric", timeZone: "UTC" },
  );
}

export function CampaignWebTraffic({
  data,
}: {
  data: readonly WebTrafficDay[];
}) {
  const [range, setRange] = useState<Range>("90d");
  const visible = lastDays(data, RANGES[range].days);

  return (
    <section
      data-testid="campaign-web-traffic"
      className="rounded-[1.25rem] border border-black/20 bg-card"
    >
      <header className="flex flex-wrap items-center gap-2 border-b px-6 py-4">
        <div className="grid flex-1 gap-1">
          <h3 className="text-2xl leading-none font-bold">
            Campaign web traffic
          </h3>
          <p className="text-muted-foreground text-sm">
            Web Traffic Driven by This Campaign
          </p>
        </div>
        <Select
          value={range}
          onValueChange={(value) => {
            if (isRange(value)) setRange(value);
          }}
        >
          <SelectTrigger
            className="w-40"
            aria-label="Date range"
            data-testid="campaign-web-traffic-range"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(RANGES).map(([value, { label }]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>
      <div className="px-2 pt-4 pb-2 sm:px-6">
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-64 w-full"
        >
          <AreaChart data={visible}>
            <defs>
              {SERIES.map((key) => (
                <linearGradient
                  key={key}
                  id={`fill-${key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="5%"
                    stopColor={`var(--color-${key})`}
                    stopOpacity={0.8}
                  />
                  <stop
                    offset="95%"
                    stopColor={`var(--color-${key})`}
                    stopOpacity={0.1}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={formatDay}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  // The first argument is the series label from the chart
                  // config, not the x value, so the day comes from the hovered
                  // point.
                  labelFormatter={(_, payload) =>
                    typeof payload[0]?.payload?.date === "string"
                      ? formatDay(payload[0].payload.date)
                      : ""
                  }
                  indicator="dot"
                />
              }
            />
            {SERIES.map((key) => (
              <Area
                key={key}
                dataKey={key}
                type="monotone"
                fill={`url(#fill-${key})`}
                stroke={`var(--color-${key})`}
              />
            ))}
            <ChartLegend content={<ChartLegendContent />} />
          </AreaChart>
        </ChartContainer>
      </div>
    </section>
  );
}
