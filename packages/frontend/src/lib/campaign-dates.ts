// `<input type="date">` works in whole days like "2026-10-01". Campaigns
// store the same day as UTC midnight.
export function dayToCampaignDate(day: string): string {
  return `${day}T00:00:00.000Z`;
}

export function campaignDateToDay(date: string): string {
  return date.slice(0, 10);
}
