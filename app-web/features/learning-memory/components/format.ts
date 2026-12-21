/** "16 Dec" from yyyy-mm-dd, read as a calendar date so no timezone moves it. */
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}
