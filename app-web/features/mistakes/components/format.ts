/** "Tuesday 15 December", or "15 Dec" when short. The date is a yyyy-mm-dd day, so it is formatted in UTC. */
export function formatDay(day: string, short = false): string {
  const options: Intl.DateTimeFormatOptions = short
    ? { day: "numeric", month: "short", timeZone: "UTC" }
    : { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-GB", options).format(new Date(`${day}T00:00:00Z`));
}
