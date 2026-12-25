/** Safety copies of a school's server: what they are called, when one is due, and which to keep. No disk here. */
export type CopyReason = "night" | "asked" | "update" | "restore";

export interface CopyFile {
  name: string;
  /** When it was made, from its name. */
  at: number;
  reason: CopyReason;
  bytes: number;
}

export const COPY_ENDING = ".mscopy";
export const KEEP_DAYS = 14;
/** Never go below this many, however old: a server that was off for a month still has something to go back to. */
export const KEEP_AT_LEAST = 3;
/** On any one day the newest few are kept, so pressing the button all afternoon cannot fill the disk. */
export const KEEP_PER_DAY = 3;
/** Room always left for Windows and for the school's own work. */
export const ROOM_TO_LEAVE = 1024 ** 3;
/** When the page starts to warn: 5 GB. */
export const LOW_ROOM = 5 * 1024 ** 3;
export const NIGHT_HOUR = 2;

const DAY = 24 * 60 * 60 * 1000;
const REASONS: Record<CopyReason, string> = { night: "nightly", asked: "asked-for", update: "before-update", restore: "before-restore" };
const two = (n: number) => String(n).padStart(2, "0");

/** "Mindspark 2026-12-25 02-00-07 nightly.mscopy", in the computer's own time, so the folder reads well by itself. */
export function copyName(at: Date, reason: CopyReason): string {
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  return `Mindspark ${day} ${two(at.getHours())}-${two(at.getMinutes())}-${two(at.getSeconds())} ${REASONS[reason]}${COPY_ENDING}`;
}

const NAME = /^Mindspark (\d{4})-(\d{2})-(\d{2}) (\d{2})-(\d{2})-(\d{2}) ([a-z-]+)\.mscopy$/;

/** Reads a name back. Null for anything we did not write, which is therefore never deleted. */
export function readCopyName(name: string): Pick<CopyFile, "at" | "reason"> | null {
  const match = NAME.exec(name);
  if (!match) return null;
  const [y, mo, d, h, mi, s] = match.slice(1, 7).map(Number) as [number, number, number, number, number, number];
  const reason = (Object.keys(REASONS) as CopyReason[]).find((r) => REASONS[r] === match[7]);
  const at = new Date(y, mo - 1, d, h, mi, s).getTime();
  return reason && Number.isFinite(at) ? { at, reason } : null;
}

export const newestFirst = (files: readonly CopyFile[]): CopyFile[] => [...files].sort((a, b) => b.at - a.at);

const dayOf = (at: number) => new Date(at).toDateString();

/** The ones that have had their time. */
export function copiesToRemove(files: readonly CopyFile[], now: number): CopyFile[] {
  const perDay = new Map<string, number>();
  return newestFirst(files).filter((file, i) => {
    const day = dayOf(file.at);
    const nth = (perDay.get(day) ?? 0) + 1;
    perDay.set(day, nth);
    if (i < KEEP_AT_LEAST) return false;
    return now - file.at > KEEP_DAYS * DAY || nth > KEEP_PER_DAY;
  });
}

/** When room is short: the oldest go early, one at a time, but never the newest. */
export function firstToGo(files: readonly CopyFile[]): CopyFile | null {
  return files.length > 1 ? newestFirst(files).at(-1)! : null;
}

export const roomNeeded = (copyBytes: number): number => copyBytes + ROOM_TO_LEAVE;

/** The last 2 o'clock in the morning that has gone by. */
export function lastNight(now: number): number {
  const at = new Date(now);
  at.setHours(NIGHT_HOUR, 0, 0, 0);
  if (at.getTime() > now) at.setDate(at.getDate() - 1);
  return at.getTime();
}

/** Due once a night. A computer switched off at 2 makes it when it is next on. */
export const copyDue = (lastAt: number | null, now: number): boolean => lastAt === null || lastAt < lastNight(now);
