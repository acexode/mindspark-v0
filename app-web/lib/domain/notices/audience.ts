import { listWords } from "@/lib/domain/schools/staff-rules";
import type { Notice, NoticeAudience } from "./types";

/**
 * Who a notice is for: the one place it is decided, for sending, showing and counting alike. A reader is one part a person
 * plays at one school now. Someone who has left plays none, so nothing is ever found for them.
 */
export type Reader =
  /** The class they are in now. */
  | { as: "student"; classId: string | null }
  /** The classes their children are in now, one entry for each child. */
  | { as: "parent"; classIds: ReadonlyArray<string | null> }
  | { as: "staff" };

const WHO: Record<NoticeAudience["who"], ReadonlyArray<Reader["as"]>> = { "students-and-parents": ["student", "parent"], students: ["student"], parents: ["parent"], staff: ["staff"] };

export function isFor({ who, classIds }: NoticeAudience, reader: Reader): boolean {
  if (!WHO[who].includes(reader.as)) return false;
  if (reader.as === "staff") return true;
  const theirs = reader.as === "student" ? [reader.classId] : reader.classIds;
  if (theirs.length === 0) return false;
  return classIds.length === 0 || theirs.some((id) => id !== null && classIds.includes(id));
}

/** Notices for this person at this school, newest first. Each once, however many children it is about; none taken back. */
export function noticesFor<N extends Pick<Notice, "audience" | "createdAt" | "withdrawnAt">>(notices: readonly N[], readers: readonly Reader[]): N[] {
  return notices.filter((n) => n.withdrawnAt === null && readers.some((r) => isFor(n.audience, r))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const WHO_CHOICES = [
  { who: "students-and-parents", label: "Students and parents", hint: "Students see it on their home page, parents beside their child" },
  { who: "students", label: "Students only", hint: "Parents don't see it" },
  { who: "parents", label: "Parents only", hint: "Students don't see it" },
  { who: "staff", label: "Staff only", hint: "Everyone who works at the school" },
] as const satisfies ReadonlyArray<{ who: NoticeAudience["who"]; label: string; hint: string }>;

const PEOPLE: Record<NoticeAudience["who"], string> = { "students-and-parents": "Students and parents", students: "Students", parents: "Parents", staff: "All staff" };

/** "Parents of SS2 Gold and SS2 Silver", "Students and parents, whole school". A class deleted since is left out. */
export function audienceWords({ who, classIds }: NoticeAudience, classNames: ReadonlyMap<string, string>): string {
  if (who === "staff") return PEOPLE.staff;
  if (classIds.length === 0) return `${PEOPLE[who]}, whole school`;
  const names = [...classNames].flatMap(([id, name]) => (classIds.includes(id) ? [name] : []));
  const shown = names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more classes` : listWords(names);
  return `${PEOPLE[who]}${who === "students" ? " in" : who === "parents" ? " of" : ","} ${shown || "classes that are gone"}`;
}

/* ------------------------------------------------ what is shown where */

const DAY_MS = 86_400_000;
/** A notice nobody opened stops asking after this long. */
const STILL_NEW = 30 * DAY_MS;
/** One that was read stays on the front page this long, then waits under "Earlier notices". */
const STAYS = 7 * DAY_MS;
export const MOST_SHOWN = 30;

export function split<N extends { at: string; isNew: boolean }>(notices: readonly N[], now: number): { now: N[]; earlier: N[] } {
  const current = notices.filter((n) => now - Date.parse(n.at) < (n.isNew ? STILL_NEW : STAYS));
  return { now: current, earlier: notices.filter((n) => !current.includes(n)).slice(0, MOST_SHOWN) };
}

/** Under this many readers, a count of who opened it would say who did. */
export const MIN_COUNTED = 3;
export function openedWords(opened: number, canOpen: number): string {
  if (canOpen < MIN_COUNTED) return canOpen === 0 ? "Nobody can open it yet" : "Too few people to count";
  return opened === 0 ? `Nobody has opened it yet, of ${canOpen}` : `${Math.min(opened, canOpen)} of ${canOpen} have opened it`;
}
