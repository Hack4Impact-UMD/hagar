/** The rates the email page shows, in the order it lists them. */
export const EMAIL_RATE_KEYS = [
  "openRate",
  "clickRate",
  "clickToOpenRate",
] as const;
export type EmailRate = (typeof EMAIL_RATE_KEYS)[number];

/**
 * How each rate is named and colored. The key metrics and the rates chart
 * both read this, so their colors always match.
 */
export const EMAIL_RATES: Record<EmailRate, { label: string; color: string }> =
  {
    openRate: { label: "Open Rate", color: "var(--chart-open-rate)" },
    clickRate: { label: "Click Rate", color: "var(--chart-click-rate)" },
    clickToOpenRate: { label: "CTOR", color: "var(--chart-ctor)" },
  };
