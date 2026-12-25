import type { OfflineDevice } from "./types";

/** How far back the first events of a device we have never heard from may go. */
export const FIRST_CONTACT_DAYS = 30;
/** A phone's clock is often a minute out. Only more than this is put right. */
const SKEW_IGNORED_MS = 2 * 60_000;

/** How far the device's clock is behind ours, in milliseconds, or 0 when it is near enough or did not say. */
export function clockSkew(deviceClock: string | undefined, now: Date): number {
  if (!deviceClock) return 0;
  const skew = now.getTime() - Date.parse(deviceClock);
  return Number.isFinite(skew) && Math.abs(skew) > SKEW_IGNORED_MS ? skew : 0;
}

/** The earliest an event from this device can have happened: it had already told us everything before then. */
export function earliestFor(device: OfflineDevice | undefined, now: Date): Date {
  const known = device ? Date.parse(device.from ?? device.seenAt) : Number.NaN;
  return new Date(Number.isFinite(known) ? Math.min(known, now.getTime()) : now.getTime() - FIRST_CONTACT_DAYS * 86_400_000);
}

/** When an event happened: by the device's clock, put right, and never outside what is possible. */
export function eventTime(claimed: string, skew: number, earliest: Date, now: Date): Date {
  const at = Date.parse(claimed) + skew;
  return new Date(Math.min(now.getTime(), Math.max(earliest.getTime(), Number.isFinite(at) ? at : now.getTime())));
}
