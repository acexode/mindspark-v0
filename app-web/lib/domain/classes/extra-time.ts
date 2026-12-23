import { attemptEnd, closesFor, GRACE_MS, resultsAt, testState } from "./schedule";
import type { ClassTest, ExtraTime, TestAttempt } from "./types";

/**
 * More time for a class test: for everyone while it is open, or for named students whose time ran out (or who never
 * started), even after it has closed. Power cuts happen in the middle of a test and can outlast it.
 *
 * These functions are given the test and all its attempts under one lock (`changeSittings`), and return what to write.
 */
export const EXTRA_CHOICES = [10, 15, 30, 60] as const;
/** The most the class can be given in all, and the most any one student can be given on their own besides. */
export const MAX_EXTRA = 120;
/** After this long a student should sit a new test: the class has had the answers for a week. */
export const REOPEN_DAYS = 7;
/** A browser's clock runs out up to a moment before the server's does. */
const EARLY_MS = 5000;

const MINUTE = 60_000;
const iso = (at: number) => new Date(at).toISOString();
const NONE: ExtraTime = { times: 0, minutes: 0, people: {} };
export const extraOf = (test: Pick<ClassTest, "extra">): ExtraTime => test.extra ?? NONE;

export type AttemptStatus = "not-started" | "working" | "cut-off" | "handed-in";

/** Where a student stands. `cut-off`: time ended it, not them. */
export function attemptStatus(attempt: TestAttempt | null | undefined, test: ClassTest, now: number): AttemptStatus {
  if (!attempt) return "not-started";
  const end = attemptEnd(attempt, test);
  if (!attempt.submittedAt) return now < end ? "working" : "cut-off";
  const byTime = attempt.endedBy ? attempt.endedBy === "time" : Date.parse(attempt.submittedAt) >= end;
  return byTime ? "cut-off" : "handed-in";
}

/** The browser says the clock has run out. True if it has; false when time was added that it had not heard about. */
export function timeIsUp(attempt: TestAttempt, test: ClassTest, now: number): boolean {
  return now >= attemptEnd(attempt, test) - EARLY_MS;
}

/** Time spent on it, leaving out the gap before a reopened attempt carried on. */
export function minutesUsed({ startedAt, resumedAt, satMs = 0, submittedAt }: Pick<TestAttempt, "startedAt" | "resumedAt" | "satMs"> & { submittedAt: string }): number {
  return Math.max(1, Math.round((satMs + Date.parse(submittedAt) - Date.parse(resumedAt ?? startedAt)) / MINUTE));
}

/** Everyone with time of their own that is still running, once the class's own time is over. */
export function waitingUntil(test: ClassTest, now: number): number | null {
  const until = resultsAt(test) - GRACE_MS;
  return testState(test, now) === "closing" && until > now ? until : null;
}

export function canReopen(test: ClassTest, now: number): boolean {
  const state = testState(test, now);
  return state === "open" || state === "closing" || (state === "closed" && now - Date.parse(test.closesAt) < REOPEN_DAYS * 24 * 60 * MINUTE);
}

const isChoice = (minutes: number) => (EXTRA_CHOICES as readonly number[]).includes(minutes);
const hours = `${MAX_EXTRA / 60} hours`;

/** What the teacher's screen showed when they pressed the button. */
export interface Seen {
  times: number;
  /** They were told that classmates can already see the answers. */
  answersOut: boolean;
}

/** Why what the teacher saw is no longer so, or null. Checked under the lock, so of two tabs at once only one adds time. */
export function staleProblem(test: ClassTest, seen: Seen, now: number): string | null {
  if (extraOf(test).times !== seen.times) return "Time has already been added since you opened this. Check the new times, then add more if you still need to.";
  if (testState(test, now) === "closed" && !seen.answersOut) return "The test has closed since you opened this, and classmates can now see the answers. Check, then choose again.";
  return null;
}

export interface Given {
  test: ClassTest;
  /** Only the attempts that changed. */
  attempts: TestAttempt[];
}

/** Moves closing time, and gives the same minutes to everyone in the middle of it. */
export function addForEveryone(test: ClassTest, attempts: readonly TestAttempt[], minutes: number, now: number): Given | string {
  const extra = extraOf(test);
  if (!isChoice(minutes)) return "Choose how many minutes to add.";
  if (testState(test, now) !== "open") return "This test isn't open, so time can't be added for everyone. You can still give time to the students who need it.";
  if (extra.minutes + minutes > MAX_EXTRA) return `You can add ${hours} to a test at most, and this one has had ${extra.minutes} minutes.`;
  const later = (at: string) => iso(Date.parse(at) + minutes * MINUTE);
  return {
    test: {
      ...test,
      closesAt: later(test.closesAt),
      extra: {
        times: extra.times + 1,
        minutes: extra.minutes + minutes,
        // Time a student was given on their own still counts, on top of what everyone gets.
        people: Object.fromEntries(Object.entries(extra.people).map(([id, p]) => [id, Date.parse(p.until) > now ? { ...p, until: later(p.until) } : p])),
        ...(extra.resultsHeldUntil ? { resultsHeldUntil: later(extra.resultsHeldUntil) } : {}),
      },
    },
    attempts: attempts.filter((a) => attemptStatus(a, test, now) === "working").map((a) => ({ ...a, deadline: iso(attemptEnd(a, test) + minutes * MINUTE), extraMinutes: (a.extraMinutes ?? 0) + minutes })),
  };
}

/** An attempt that time ended, running again. Its answers stay; its marks go, and what was counted is remembered. */
function reopened(attempt: TestAttempt, test: ClassTest, now: number): TestAttempt {
  const { submittedAt, countedAt, ...rest } = attempt;
  delete rest.endedBy;
  delete rest.marks;
  const stopped = submittedAt ? Date.parse(submittedAt) : attemptEnd(attempt, test);
  const counted = countedAt ? [...new Set([...(attempt.counted ?? []), ...Object.keys(attempt.answers)])] : attempt.counted;
  return {
    ...rest,
    ...(counted ? { counted } : {}),
    satMs: (attempt.satMs ?? 0) + Math.max(0, stopped - Date.parse(attempt.resumedAt ?? attempt.startedAt)),
    resumedAt: iso(now),
  };
}

export interface GivenToSome extends Given {
  given: string[];
  /** Chosen, but handed in by themselves in the meantime, or already given the most. */
  skipped: string[];
}

/**
 * Time for named students. One in the middle of it gets the minutes on top; one whose time ran out carries on for that
 * long from now; one who never started has that much longer to do so, with the usual time limit.
 */
export function addForSome(test: ClassTest, attempts: readonly TestAttempt[], profileIds: readonly string[], minutes: number, now: number): GivenToSome | string {
  if (!isChoice(minutes)) return "Choose how many minutes to give.";
  if (profileIds.length === 0) return "Choose at least one student.";
  if (!canReopen(test, now)) return testState(test, now) === "closed" ? `This test closed more than ${REOPEN_DAYS} days ago. Set a new one instead.` : "This test hasn't opened yet. Change its times instead.";

  const extra = extraOf(test);
  const people = { ...extra.people };
  const changed: TestAttempt[] = [];
  const given: string[] = [];
  const skipped: string[] = [];
  let latest = 0;
  for (const id of new Set(profileIds)) {
    const attempt = attempts.find((a) => a.profileId === id);
    const status = attemptStatus(attempt, test, now);
    const had = people[id]?.minutes ?? 0;
    if (status === "handed-in" || had + minutes > MAX_EXTRA) {
      skipped.push(id);
      continue;
    }
    const from = !attempt ? Math.max(now, closesFor(test, id)) : status === "working" ? attemptEnd(attempt, test) : now;
    const end = from + minutes * MINUTE;
    if (attempt) {
      const running = status === "working" ? attempt : reopened(attempt, test, now);
      changed.push({ ...running, deadline: iso(end), extraMinutes: (attempt.extraMinutes ?? 0) + minutes });
    }
    people[id] = { minutes: had + minutes, until: iso(Math.max(end, people[id] ? Date.parse(people[id].until) : 0)) };
    latest = Math.max(latest, Date.parse(people[id].until));
    given.push(id);
  }
  if (given.length === 0) return `No time was added. Students who have handed it in themselves can't go back to it, and nobody can be given more than ${hours}.`;

  // Before the answers are out, the class waits for them. Afterwards they can't be taken back.
  const waits = now < resultsAt(test) && latest > Date.parse(test.closesAt);
  const held = waits ? iso(Math.max(latest, extra.resultsHeldUntil ? Date.parse(extra.resultsHeldUntil) : 0)) : extra.resultsHeldUntil;
  return {
    test: { ...test, extra: { times: extra.times + 1, minutes: extra.minutes, people, ...(held ? { resultsHeldUntil: held } : {}) } },
    attempts: changed,
    given,
    skipped,
  };
}

/** The test ended now, for everyone: extra time as well. */
export function endedNow(test: ClassTest, now: number): ClassTest {
  const sooner = (at: string) => iso(Math.min(now, Date.parse(at)));
  if (!test.extra) return { ...test, closesAt: sooner(test.closesAt) };
  const { resultsHeldUntil, ...extra } = test.extra;
  return {
    ...test,
    closesAt: sooner(test.closesAt),
    extra: {
      ...extra,
      people: Object.fromEntries(Object.entries(extra.people).map(([id, p]) => [id, { ...p, until: sooner(p.until) }])),
      ...(resultsHeldUntil ? { resultsHeldUntil: sooner(resultsHeldUntil) } : {}),
    },
  };
}
