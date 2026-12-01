import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import type { ChartConfig } from "@frontend/components/ui/chart.tsx";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
} from "@frontend/components/ui/chart.tsx";

const DATA = [
  { month: "Jan", opens: 186, clicks: 80 },
  { month: "Feb", opens: 305, clicks: 200 },
  { month: "Mar", opens: 237, clicks: 120 },
  { month: "Apr", opens: 273, clicks: 190 },
  { month: "May", opens: 209, clicks: 130 },
  { month: "Jun", opens: 314, clicks: 140 },
];

const chartConfig = {
  opens: { label: "Opens", color: "var(--chart-visitors)" },
  clicks: { label: "Clicks", color: "var(--chart-conversions)" },
} satisfies ChartConfig;

/**
 * A fixed chart that shows a shadcn chart makes it into the PDF. Remove it
 * once the real chart kinds are drawn on the print page.
 */
export function ReportTestChart() {
  return (
    <section className="col-span-3 break-inside-avoid rounded-lg border p-4">
      <h2 className="text-sm font-medium">Test chart</h2>
      <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
        {/* Animations are off so the PDF can't catch the bars mid-growth. */}
        <BarChart data={DATA}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} />
          <Bar
            dataKey="opens"
            fill="var(--color-opens)"
            radius={4}
            isAnimationActive={false}
          />
          <Bar
            dataKey="clicks"
            fill="var(--color-clicks)"
            radius={4}
            isAnimationActive={false}
          />
          <ChartLegend content={<ChartLegendContent />} />
        </BarChart>
      </ChartContainer>
    </section>
  );
}
