import { localDate } from "@/lib/domain/student/activity";
import { seededRng, shuffled } from "@/lib/domain/utme/random";

/**
 * The weekly tournament: one fixed question set per Lagos week, subject and class, so every student in SS2 on any
 * laptop gets the same twelve questions in the same order, and a class can compare scores by hand. Nothing about the
 * student goes into the choice; only the week, the subject, the class and the question bank do.
 */
export const WEEKLY_SIZE = 12;
const DIFFICULTY_MIX: Record<1 | 2 | 3, number> = { 1: 3, 2: 6, 3: 3 };
const MAX_PER_TOPIC = 2;

export interface LagosWeek {
  /** ISO week id, "2026-W52". */
  id: string;
  /** Monday and Sunday of the week, YYYY-MM-DD, Lagos time. */
  start: string;
  end: string;
}

function isoParts(date: string): { year: number; week: number; monday: Date } {
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday 0
  const monday = new Date(d.getTime() - dow * 86_400_000);
  const thursday = new Date(monday.getTime() + 3 * 86_400_000);
  const year = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week1Monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000);
  const week = Math.round((monday.getTime() - week1Monday.getTime()) / (7 * 86_400_000)) + 1;
  return { year, week, monday };
}

/** The ISO week the given moment falls in, in Lagos (the week turns at midnight Sunday to Monday, Lagos time). */
export function lagosWeek(now: Date = new Date()): LagosWeek {
  const { year, week, monday } = isoParts(localDate(now));
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return { id: `${year}-W${String(week).padStart(2, "0")}`, start: monday.toISOString().slice(0, 10), end: sunday.toISOString().slice(0, 10) };
}

export function weeklyKey(week: string, subjectId: string): string {
  return `${week}:${subjectId}`;
}

export interface WeeklyCandidate {
  id: string;
  topicId: string;
  difficulty: number;
}

/** The seed every laptop agrees on for this week, subject and class. */
export function weeklySeed(week: string, subjectId: string, classLevel: string): string {
  return `arena-weekly:${week}:${subjectId}:${classLevel}`;
}

/**
 * Chooses the week's set: shuffled with the week's seed (from the bank sorted by id, so file order does not matter),
 * then three easy, six medium and three hard, no more than two from one topic while others are left. Short of a
 * level, the gap is filled from the rest. The set is played easiest first.
 */
export function weeklySet(pool: WeeklyCandidate[], seed: string, size = WEEKLY_SIZE): string[] {
  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const order = shuffled(sorted, seededRng(seed));
  const chosen: WeeklyCandidate[] = [];
  const perTopic = new Map<string, number>();
  const take = (q: WeeklyCandidate) => {
    chosen.push(q);
    perTopic.set(q.topicId, (perTopic.get(q.topicId) ?? 0) + 1);
  };
  const free = (q: WeeklyCandidate) => !chosen.includes(q);

  for (const d of [1, 2, 3] as const) {
    let want = Math.round((DIFFICULTY_MIX[d] * size) / WEEKLY_SIZE);
    for (const q of order) {
      if (want === 0) break;
      if (q.difficulty === d && free(q) && (perTopic.get(q.topicId) ?? 0) < MAX_PER_TOPIC) {
        take(q);
        want -= 1;
      }
    }
  }
  // Fill any gap: first still respecting the topic cap, then without it.
  for (const capped of [true, false]) {
    for (const q of order) {
      if (chosen.length >= size) break;
      if (free(q) && (!capped || (perTopic.get(q.topicId) ?? 0) < MAX_PER_TOPIC)) take(q);
    }
  }
  return chosen
    .slice(0, size)
    .sort((a, b) => a.difficulty - b.difficulty || order.indexOf(a) - order.indexOf(b))
    .map((q) => q.id);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * A short code for a question set, printed on the card: two students with the same code had the same questions.
 * FNV-1a over the ids, written in an alphabet without look-alike characters (no 0/O, 1/I).
 */
export function setCode(questionIds: string[]): string {
  const text = questionIds.join("|");
  const fnv = (basis: number) => {
    let h = basis;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  };
  // Three characters (15 bits) from each of two differently seeded hashes.
  const chars = (h: number) => [0, 5, 10].map((shift) => CODE_ALPHABET[(h >>> shift) & 31]).join("");
  return `${chars(fnv(0x811c9dc5))}-${chars(fnv(0x2f1a7c3b))}`;
}

/** "Week 52 · 21 to 27 December 2026". */
export function weekLabel(week: LagosWeek): string {
  const n = Number(week.id.slice(-2));
  const fmt = (iso: string, withYear: boolean) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
  const sameMonth = week.start.slice(0, 7) === week.end.slice(0, 7);
  const from = sameMonth ? String(Number(week.start.slice(8))) : fmt(week.start, week.start.slice(0, 4) !== week.end.slice(0, 4));
  return `Week ${n} · ${from} to ${fmt(week.end, true)}`;
}

/** The week an id names: "2026-W52" back to its Monday and Sunday. */
export function weekById(id: string): LagosWeek {
  const [year, week] = [Number(id.slice(0, 4)), Number(id.slice(-2))];
  const jan4 = isoParts(`${year}-01-04`).monday.getTime();
  return lagosWeek(new Date(jan4 + (week - 1) * 7 * 86_400_000 + 12 * 3_600_000));
}

/** Finished weeks before this one, newest first, each with its cards in the order they were taken. */
export function pastWeeks<E extends { week: string; at: string }>(entries: Record<string, E>, now: string, kept = 8): Array<{ week: LagosWeek; cards: E[] }> {
  const past = Object.values(entries).filter((e) => e.week < now);
  return [...new Set(past.map((e) => e.week))]
    .sort((a, b) => b.localeCompare(a))
    .slice(0, kept)
    .map((id) => ({ week: weekById(id), cards: past.filter((e) => e.week === id).sort((a, b) => a.at.localeCompare(b.at)) }));
}
