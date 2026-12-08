import type { EmailCampaignMetric, EmailCampaignSnapshot } from "@repo/common";
import { latestSnapshot } from "@repo/common";

export const EMAIL_CAMPAIGN_METRIC_LABELS: Record<EmailCampaignMetric, string> =
  {
    bounced: "Bounces",
    uniqOpens: "Unique opens",
    uniqClicks: "Unique clicks",
    unsubscribers: "Unsubscribes",
    complaints: "Complaints",
  };

/** The metrics the edit dialog offers, in the order it lists them. */
export const EDITABLE_EMAIL_METRICS = [
  "uniqOpens",
  "uniqClicks",
  "bounced",
  "unsubscribers",
  "complaints",
] as const satisfies readonly EmailCampaignMetric[];

export type MetricInputs = Record<EmailCampaignMetric, string>;
export type MetricCounts = Record<EmailCampaignMetric, number>;

/** The latest snapshot's counts as text, blank for an email with none. */
export function metricInputsFrom(email: {
  snapshots: EmailCampaignSnapshot[];
}): MetricInputs {
  const latest = latestSnapshot(email);
  const text = (metric: EmailCampaignMetric) =>
    latest === undefined ? "" : String(latest[metric]);
  return {
    uniqOpens: text("uniqOpens"),
    uniqClicks: text("uniqClicks"),
    bounced: text("bounced"),
    unsubscribers: text("unsubscribers"),
    complaints: text("complaints"),
  };
}

/** Whether the text is blank or a whole number, with commas allowed. */
export function isValidMetricInput(input: string): boolean {
  const typed = input.trim().replaceAll(",", "");
  return (
    typed === "" || (Number.isInteger(Number(typed)) && Number(typed) >= 0)
  );
}

/** The counts typed in, with a blank one as 0. Only call once all are valid. */
export function parseMetricInputs(inputs: MetricInputs): MetricCounts {
  const count = (metric: EmailCampaignMetric) =>
    Number(inputs[metric].trim().replaceAll(",", "") || "0");
  return {
    uniqOpens: count("uniqOpens"),
    uniqClicks: count("uniqClicks"),
    bounced: count("bounced"),
    unsubscribers: count("unsubscribers"),
    complaints: count("complaints"),
  };
}
