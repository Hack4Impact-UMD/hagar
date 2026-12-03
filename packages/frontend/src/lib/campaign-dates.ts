// `<input type="date">` works in whole days like "2026-10-01". Campaigns
// store the same day as UTC midnight.
export function dayToCampaignDate(day: string): string {
  return `${day}T00:00:00.000Z`;
}

export function campaignDateToDay(date: string): string {
  return date.slice(0, 10);
}

/**
 * The day after `date`, as `YYYY-MM-DD`. FullCalendar treats an all-day
 * event's end as exclusive, so this is what makes the last day show.
 */
export function exclusiveEndDay(date: string): string {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + 1);
  return campaignDateToDay(next.toISOString());
}

/** The viewer's calendar day for `date`, as `YYYY-MM-DD`. */
export function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
