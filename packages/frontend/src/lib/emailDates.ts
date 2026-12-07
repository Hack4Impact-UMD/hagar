/** A stored send time as the calendar day it falls on in UTC. */
export function utcStringToCalendarDate(utcDate: string): Date {
  const parsed = new Date(utcDate);
  return new Date(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
  );
}

/**
 * A picked calendar day as a send time. Noon UTC keeps it on the same day
 * for viewers in any time zone.
 */
export function calendarDateToUtcString(date: Date): string {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0),
  ).toISOString();
}
