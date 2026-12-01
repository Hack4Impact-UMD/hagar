import {
  chartDefinition,
  emailCampaignMetricChart,
  emailCampaignMetricOverTimeChart,
  emailListSizeChart,
  emailListSizeOverTimeChart,
  resolvePointInTime,
} from "@repo/common";
import type {
  ChartDefinition,
  ChartId,
  PointInTime,
  UtcDateString,
} from "@repo/common";

export type Ago = NonNullable<
  Extract<PointInTime, { type: "RELATIVE" }>["ago"]
>;

/* One date control in the editor. A relative one with no `ago` is "Now". */
export type DateControl =
  | { mode: "FIXED"; date: Date | undefined }
  | { mode: "RELATIVE"; ago: Ago | undefined };

type ChartParams = ChartDefinition["params"];
type KeysOf<T> = T extends unknown ? keyof T : never;
// every param any chart type takes, like metric or start
export type ParamKey = KeysOf<ChartParams>;
type ParamValue<K extends ParamKey> = Extract<
  ChartParams,
  Record<K, unknown>
>[K];

// what the form holds for each param. dates are controls until saved
export type FieldValues = {
  [K in ParamKey]?: ParamValue<K> extends PointInTime
    ? DateControl
    : ParamValue<K>;
};

/* Everything the chart editor holds while the user fills it in. */
export type ChartForm = {
  title: string;
  // left out until picked, so the chart keeps following DEFAULT_CHART_COLOR
  color?: string;
  chartId: ChartId;
  values: FieldValues;
};

export type Field =
  | { kind: "LIST" | "EMAIL" | "METRIC" }
  | {
      kind: "DATE";
      label: string;
      edge: "START" | "END";
      initial: DateControl;
    };

export const NOW: DateControl = { mode: "RELATIVE", ago: undefined };

// the input for each param. a Record so a new param fails to compile until it
// gets an input here
export const FIELDS: Record<ParamKey, Field> = {
  emailListId: { kind: "LIST" },
  emailCampaignId: { kind: "EMAIL" },
  metric: { kind: "METRIC" },
  pointInTime: { kind: "DATE", label: "As of", edge: "END", initial: NOW },
  start: {
    kind: "DATE",
    label: "Start",
    edge: "START",
    initial: { mode: "RELATIVE", ago: { amount: 30, unit: "DAY" } },
  },
  end: { kind: "DATE", label: "End", edge: "END", initial: NOW },
};

export const PRESETS: { label: string; ago: Ago }[] = [
  { label: "Last 7 days", ago: { amount: 7, unit: "DAY" } },
  { label: "Last 30 days", ago: { amount: 30, unit: "DAY" } },
  { label: "Last 3 months", ago: { amount: 3, unit: "MONTH" } },
  { label: "Last 12 months", ago: { amount: 12, unit: "MONTH" } },
];
export const CUSTOM = "Custom";

// a preset is a relative start that ends now. saved dates that match none
// show as custom
export function presetOf(start: DateControl, end: DateControl): string {
  const preset = PRESETS.find(
    ({ ago }) =>
      start.mode === "RELATIVE" &&
      start.ago?.amount === ago.amount &&
      start.ago.unit === ago.unit &&
      end.mode === "RELATIVE" &&
      !end.ago,
  );
  return preset?.label ?? CUSTOM;
}

// Hagar orange, the same as --primary in index.css
export const DEFAULT_CHART_COLOR = "#c75c3b";

// in rainbow order, two rows of six in the picker. darker shades so lines
// stay readable on a white card
export const CHART_COLORS: { name: string; hex: string }[] = [
  { name: "Red", hex: "#dc2626" },
  { name: "Hagar orange", hex: DEFAULT_CHART_COLOR },
  { name: "Amber", hex: "#d97706" },
  { name: "Yellow", hex: "#ca8a04" },
  { name: "Lime", hex: "#65a30d" },
  { name: "Green", hex: "#16a34a" },
  { name: "Teal", hex: "#0d9488" },
  { name: "Cyan", hex: "#0891b2" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Indigo", hex: "#4f46e5" },
  { name: "Purple", hex: "#9333ea" },
  { name: "Pink", hex: "#db2777" },
];

export type Channel = "INSTAGRAM" | "WEBSITE" | "EMAIL" | "LINKEDIN";

// the params come from each chart's schema, so the rest is written by hand.
// each entry is one row on the add step, and a new chart of that type starts
// with its title, which the user can change
export const CHART_TYPES: Record<
  ChartId,
  {
    label: string;
    description: string;
    title: string;
    channel: Channel;
    params: readonly ParamKey[];
  }
> = {
  EMAIL_LIST_SIZE: {
    label: "Email list size",
    description: "How many people are on an email list",
    title: "Email Subscribers",
    channel: "EMAIL",
    params: emailListSizeChart.definition.get("params").props.map((p) => p.key),
  },
  EMAIL_LIST_SIZE_OVER_TIME: {
    label: "Email list size over time",
    description: "How an email list has grown or shrunk",
    title: "Email Subscriber Growth",
    channel: "EMAIL",
    params: emailListSizeOverTimeChart.definition
      .get("params")
      .props.map((p) => p.key),
  },
  EMAIL_CAMPAIGN_METRIC: {
    label: "Email metric",
    description: "How one email did, like how many people opened it",
    title: "Email Results",
    channel: "EMAIL",
    params: emailCampaignMetricChart.definition
      .get("params")
      .props.map((p) => p.key),
  },
  EMAIL_CAMPAIGN_METRIC_OVER_TIME: {
    label: "Email metric over time",
    description: "How one email's opens, clicks and more added up over time",
    title: "Email Results Over Time",
    channel: "EMAIL",
    params: emailCampaignMetricOverTimeChart.definition
      .get("params")
      .props.map((p) => p.key),
  },
};

// in FIELDS order, so inputs always render in the same order
export function paramsOf(chartId: ChartId): ParamKey[] {
  const params = CHART_TYPES[chartId].params;
  return (Object.keys(FIELDS) as ParamKey[]).filter((key) =>
    params.includes(key),
  );
}

// keeps only the values the type takes, filling in starting dates
function valuesFor(chartId: ChartId, current: FieldValues): FieldValues {
  const values: Record<string, unknown> = {};
  for (const key of paramsOf(chartId)) {
    const field = FIELDS[key];
    values[key] =
      current[key] ?? (field.kind === "DATE" ? field.initial : undefined);
  }
  return values as FieldValues;
}

export function newChartForm(chartId: ChartId = "EMAIL_LIST_SIZE"): ChartForm {
  return {
    title: CHART_TYPES[chartId].title,
    chartId,
    values: valuesFor(chartId, {}),
  };
}

// fixed start saves the start of the day and fixed end saves the end of the
// day, so the picked day is included. undefined if no day is picked yet
function controlToPoint(
  control: DateControl,
  edge: "START" | "END",
): PointInTime | undefined {
  if (control.mode === "RELATIVE") {
    return control.ago
      ? { type: "RELATIVE", anchor: "NOW", ago: control.ago }
      : { type: "RELATIVE", anchor: "NOW" };
  }
  if (!control.date) return undefined;
  const date = new Date(control.date);
  if (edge === "START") date.setHours(0, 0, 0, 0);
  else date.setHours(23, 59, 59, 999);
  return { type: "STATIC", date: date.toISOString() };
}

function pointToControl(point: PointInTime): DateControl {
  if (point.type === "STATIC")
    return { mode: "FIXED", date: new Date(point.date) };
  // form only offers "Now", so a saved TODAY anchor shows as "Now"
  return { mode: "RELATIVE", ago: point.ago };
}

/* The chart the form describes, or `undefined` until the form is complete. */
export function formToChart(form: ChartForm): ChartDefinition | undefined {
  const params: Record<string, unknown> = {};
  for (const key of paramsOf(form.chartId)) {
    const field = FIELDS[key];
    const value = form.values[key];
    params[key] =
      field.kind === "DATE" && value
        ? controlToPoint(value as DateControl, field.edge)
        : value;
  }
  const candidate = {
    name: form.title.trim(),
    // Firestore rejects undefined fields, so an unpicked color is left out
    ...(form.color && { color: form.color }),
    chartId: form.chartId,
    params,
  };
  // Unfinished fields are `undefined` which `chartDefinition` then rejects.
  return chartDefinition.allows(candidate) ? candidate : undefined;
}

export function chartToForm(chart: ChartDefinition): ChartForm {
  const params: Partial<Record<ParamKey, unknown>> = chart.params;
  const values: Record<string, unknown> = {};
  for (const key of paramsOf(chart.chartId)) {
    values[key] =
      FIELDS[key].kind === "DATE"
        ? pointToControl(params[key] as PointInTime)
        : params[key];
  }
  return {
    title: chart.name,
    ...(chart.color && { color: chart.color }),
    chartId: chart.chartId,
    values,
  };
}

// from is only set for types with a start date. an unfinished date makes
// complete false but still counts as in order
export function resolveDates(form: ChartForm, now: Date) {
  let from: UtcDateString | undefined;
  let to: UtcDateString | undefined;
  let complete = true;
  for (const key of paramsOf(form.chartId)) {
    const field = FIELDS[key];
    if (field.kind !== "DATE") continue;
    const control = form.values[key] as DateControl | undefined;
    const point = control && controlToPoint(control, field.edge);
    const resolved = point && resolvePointInTime(point, now);
    if (!resolved) complete = false;
    if (field.edge === "START") from = resolved;
    else to = resolved;
  }
  return { from, to, complete, inOrder: !from || !to || from < to };
}
