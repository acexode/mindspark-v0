/** Dates on a school's pages are read off the clock on its own wall: `timeZone` comes from its country. */
export const dayIn = (iso: string, timeZone: string): string => new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
export const momentIn = (iso: string, timeZone: string): string =>
  `${new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "long" }).format(new Date(iso))} at ${new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso))}`;
